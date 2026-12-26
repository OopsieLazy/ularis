//! # ularis-server
//!
//! Self-hosted Ularis host: a small Axum server that serves the shared React
//! UI (`apps/ui/dist`, including PWA assets) and the `/api/v1/*` JSON API backed
//! by `ularis-core`. The desktop app and this server use the same core crate,
//! so validation, timestamps, note clearing, routine materialisation, and
//! consistency stats behave identically everywhere.
//!
//! ## Architecture (ADR 0004)
//! - **One database behind a mutex**: `AppState { db: Arc<Mutex<Database>> }`.
//!   A personal Ularis server has tiny traffic; serialising short SQLite calls
//!   keeps transactions simple and avoids a second connection-management layer.
//!   DB work runs on `spawn_blocking` so the async runtime is never blocked.
//! - **Auth**: set `ULARIS_AUTH_TOKEN` (â‰¥ 16 characters). When set, every
//!   `/api/v1/*` route except `GET /api/v1/health` requires
//!   `Authorization: Bearer <token>`; comparisons are constant-time. Repeated
//!   failures are rate-limited (10 per 60 s window â†’ HTTP 429). Without a token,
//!   requests are allowed only when the bind address is loopback; `main.rs`
//!   refuses to start on a non-loopback address without a token.
//! - **Errors**: always JSON `{ "code": "...", "message": "..." }` matching the
//!   desktop's `CommandError`, including malformed JSON, missing query params,
//!   and oversized bodies (128 KiB limit). Storage errors are logged server-side
//!   and replaced with a generic 500 message.
//! - **Security headers**: every response gets a strict CSP (compatible with the
//!   built UI + service worker), `X-Content-Type-Options: nosniff`,
//!   `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, and
//!   `Permissions-Policy`. API responses get `Cache-Control: no-store`.
//! - **Same-origin only**: no CORS headers are sent; deploy the UI and API behind
//!   the same origin (the server itself or a reverse proxy).

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

mod backup;

pub use backup::{
    backup_config_from_env, backup_file_name, start_backup_scheduler, write_server_backup,
    BackupConfig, BACKUP_DIR_ENV, BACKUP_INTERVAL_HOURS_ENV, BACKUP_KEEP_ENV,
    DEFAULT_BACKUP_INTERVAL_HOURS, DEFAULT_BACKUP_KEEP,
};

use axum::extract::{DefaultBodyLimit, FromRequest, FromRequestParts, Query, Request, State};
use axum::http::request::Parts;
use axum::http::{header, HeaderValue, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use chrono::NaiveDate;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tower_http::services::{ServeDir, ServeFile};
use ularis_core::{
    CoreError, Database, DayNote, DaySummary, DayTag, DependencyType, Project, ProjectDependency,
    ProjectDetail, ProjectSummary, Routine, RoutineHeatmap, SyncSnapshot, Task, YearExport,
};
use uuid::Uuid;

/// Maximum accepted JSON body size. Large enough for a maximal 10,000-character
/// daily note even when JSON escaping expands it, small enough to stop abuse.
const MAX_BODY_BYTES: usize = 128 * 1024;

/// Full-row sync snapshots can be larger than ordinary CRUD bodies; the merge
/// route gets a higher limit while all other API routes keep 128 KiB.
const SYNC_MAX_BODY_BYTES: usize = 4 * 1024 * 1024;

/// Minimum access-token length accepted by `AuthState`.
pub const MIN_TOKEN_LENGTH: usize = 16;

/// Failed auth attempts allowed per window before HTTP 429.
const AUTH_MAX_FAILURES: u32 = 10;
const AUTH_WINDOW: Duration = Duration::from_secs(60);

// ---------------------------------------------------------------------------
// State and authentication
// ---------------------------------------------------------------------------

#[derive(Debug)]
struct AuthFailures {
    window_start: Instant,
    count: u32,
}

/// Access-control configuration shared by the auth middleware.
#[derive(Clone)]
struct AuthState {
    token: Option<Arc<str>>,
    failures: Arc<Mutex<AuthFailures>>,
}

impl AuthState {
    /// Build auth state from an optional token. A supplied token must be at
    /// least [`MIN_TOKEN_LENGTH`] characters after trimming surrounding space.
    fn new(token: Option<String>) -> Result<Self, String> {
        let token = match token {
            Some(raw) => {
                let trimmed = raw.trim();
                if trimmed.chars().count() < MIN_TOKEN_LENGTH {
                    return Err(format!(
                        "ULARIS_AUTH_TOKEN must be at least {MIN_TOKEN_LENGTH} characters long."
                    ));
                }
                Some(Arc::from(trimmed))
            }
            None => None,
        };
        Ok(Self {
            token,
            failures: Arc::new(Mutex::new(AuthFailures {
                window_start: Instant::now(),
                count: 0,
            })),
        })
    }

    fn required(&self) -> bool {
        self.token.is_some()
    }

    fn check(&self, candidate: &str) -> bool {
        match &self.token {
            Some(expected) => constant_time_eq(candidate.as_bytes(), expected.as_bytes()),
            None => true,
        }
    }

    fn rate_limited(&self) -> bool {
        let mut failures = self
            .failures
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if failures.window_start.elapsed() >= AUTH_WINDOW {
            failures.window_start = Instant::now();
            failures.count = 0;
        }
        failures.count >= AUTH_MAX_FAILURES
    }

    fn record_failure(&self) {
        let mut failures = self
            .failures
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if failures.window_start.elapsed() >= AUTH_WINDOW {
            failures.window_start = Instant::now();
            failures.count = 0;
        }
        failures.count = failures.count.saturating_add(1);
    }

    fn record_success(&self) {
        let mut failures = self
            .failures
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        failures.count = 0;
        failures.window_start = Instant::now();
    }
}

/// Compare two byte slices without short-circuiting on the first mismatch.
/// Length inequality is handled first because lengths differ visibly in the
/// request; the secret's bytes are never leaked through timing.
fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut difference = 0u8;
    for (a, b) in left.iter().zip(right.iter()) {
        difference |= a ^ b;
    }
    difference == 0
}

/// Shared application state: database + auth configuration.
#[derive(Clone)]
pub struct AppState {
    db: Arc<Mutex<Database>>,
    auth: AuthState,
}

impl AppState {
    /// Create application state from an opened/migrated database and an
    /// optional access token. Returns a configuration error message for a
    /// too-short token.
    pub fn new(database: Database, auth_token: Option<String>) -> Result<Self, String> {
        Ok(Self {
            db: Arc::new(Mutex::new(database)),
            auth: AuthState::new(auth_token)?,
        })
    }

    /// True when an access token is configured and API routes require it.
    pub fn auth_required(&self) -> bool {
        self.auth.required()
    }

    /// Clone the shared database handle for background server tasks (backups).
    pub(crate) fn db_handle(&self) -> Arc<Mutex<Database>> {
        Arc::clone(&self.db)
    }
}

// ---------------------------------------------------------------------------
// JSON errors + extractors
// ---------------------------------------------------------------------------

/// JSON error response: `{ "code": "...", "message": "..." }`.
struct ApiError {
    status: StatusCode,
    code: &'static str,
    message: String,
}

impl ApiError {
    fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self {
            status,
            code,
            message: message.into(),
        }
    }

    fn internal() -> Self {
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
            "The server could not complete that request. Your change was not saved.",
        )
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (
            self.status,
            Json(json!({ "code": self.code, "message": self.message })),
        )
            .into_response()
    }
}

impl From<CoreError> for ApiError {
    fn from(error: CoreError) -> Self {
        match error {
            CoreError::Validation(message) => {
                ApiError::new(StatusCode::BAD_REQUEST, "validation", message)
            }
            CoreError::NotFound { .. } => ApiError::new(
                StatusCode::NOT_FOUND,
                "notFound",
                "That item no longer exists.",
            ),
            CoreError::Database(_)
            | CoreError::Migration { .. }
            | CoreError::UnsupportedSchema { .. }
            | CoreError::CorruptData(_) => {
                eprintln!("[ularis-server] storage error: {error}");
                ApiError::internal()
            }
        }
    }
}

/// `Json<T>` extractor whose rejections use Ularis's JSON error shape.
struct ApiJson<T>(T);

impl<S, T> FromRequest<S> for ApiJson<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, Self::Rejection> {
        match Json::<T>::from_request(request, state).await {
            Ok(Json(value)) => Ok(ApiJson(value)),
            Err(rejection) => {
                let status = rejection.status();
                if status == StatusCode::PAYLOAD_TOO_LARGE {
                    Err(ApiError::new(
                        StatusCode::PAYLOAD_TOO_LARGE,
                        "payloadTooLarge",
                        "Request body is too large.",
                    ))
                } else if status == StatusCode::UNSUPPORTED_MEDIA_TYPE {
                    Err(ApiError::new(
                        StatusCode::UNSUPPORTED_MEDIA_TYPE,
                        "validation",
                        "Send JSON with Content-Type: application/json.",
                    ))
                } else {
                    Err(ApiError::new(
                        StatusCode::BAD_REQUEST,
                        "validation",
                        "Request body is missing or not valid JSON for this endpoint.",
                    ))
                }
            }
        }
    }
}

/// `Query<T>` extractor whose rejections use Ularis's JSON error shape.
struct ApiQuery<T>(T);

impl<S, T> FromRequestParts<S> for ApiQuery<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        match Query::<T>::from_request_parts(parts, state).await {
            Ok(Query(value)) => Ok(ApiQuery(value)),
            Err(_) => Err(ApiError::new(
                StatusCode::BAD_REQUEST,
                "validation",
                "Query parameters are missing or invalid.",
            )),
        }
    }
}

// ---------------------------------------------------------------------------
// Helper parsing + database bridge
// ---------------------------------------------------------------------------

fn parse_date(value: &str) -> Result<NaiveDate, ApiError> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d").map_err(|_| {
        ApiError::new(
            StatusCode::BAD_REQUEST,
            "validation",
            "Expected a date in YYYY-MM-DD format.",
        )
    })
}

fn parse_id(value: &str) -> Result<Uuid, ApiError> {
    Uuid::parse_str(value).map_err(|_| {
        ApiError::new(
            StatusCode::BAD_REQUEST,
            "validation",
            "That id is not valid.",
        )
    })
}

/// Run a synchronous database closure on Tokio's blocking pool while holding
/// the shared connection lock inside that closure.
async fn with_db<T, F>(state: &AppState, action: F) -> Result<T, ApiError>
where
    T: Send + 'static,
    F: FnOnce(&mut Database) -> Result<T, CoreError> + Send + 'static,
{
    let db = state.db.clone();
    tokio::task::spawn_blocking(move || {
        let mut guard = db.lock().map_err(|poisoned| {
            drop(poisoned);
            eprintln!("[ularis-server] database lock was poisoned by an earlier panic");
            ApiError::internal()
        })?;
        action(&mut guard).map_err(ApiError::from)
    })
    .await
    .map_err(|join_error| {
        eprintln!("[ularis-server] database task failed: {join_error}");
        ApiError::internal()
    })?
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

/// Require a bearer token on every API route except the public health probe
/// when a token is configured. Also enforces the failure rate limit.
async fn require_auth(State(state): State<AppState>, request: Request, next: Next) -> Response {
    let path = request.uri().path();
    // `nest("/api", ...)` may expose either the stripped or original path here,
    // so allow both spellings for the public health probe and nothing else.
    if path == "/api/v1/health" || path == "/v1/health" {
        return next.run(request).await;
    }
    if !state.auth.required() {
        return next.run(request).await;
    }

    if state.auth.rate_limited() {
        return ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "rateLimited",
            "Too many access attempts. Wait a minute and try again.",
        )
        .into_response();
    }

    let candidate = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| {
            let (scheme, token) = value.split_once(' ')?;
            scheme
                .eq_ignore_ascii_case("bearer")
                .then_some(token.trim())
        });

    if candidate.is_some_and(|token| state.auth.check(token)) {
        state.auth.record_success();
        next.run(request).await
    } else {
        state.auth.record_failure();
        ApiError::new(
            StatusCode::UNAUTHORIZED,
            "unauthorized",
            "Access denied. Check your access token.",
        )
        .into_response()
    }
}

/// Reject cross-origin browser API requests.
///
/// CORS response headers are already absent, so other websites cannot *read*
/// API responses. This guard closes the remaining CSRF gap: a `POST` with no
/// custom headers (for example `.../toggle`) is a CORS "simple request", which
/// a browser still sends cross-site. When a request carries an `Origin`
/// header, its host must match the `Host` header (same origin). Requests with
/// no `Origin` (curl, native clients) are allowed; a reverse proxy should pass
/// the original `Host` through (standard default in nginx/Caddy).
async fn reject_cross_origin(request: Request, next: Next) -> Response {
    if let Some(origin) = request.headers().get(header::ORIGIN) {
        let origin_host = origin
            .to_str()
            .ok()
            .and_then(|value| value.trim().split_once("://"))
            .map(|(_, rest)| rest.split('/').next().unwrap_or("").to_ascii_lowercase());
        let host = request
            .headers()
            .get(header::HOST)
            .and_then(|value| value.to_str().ok())
            .map(|value| value.trim().to_ascii_lowercase());

        let allowed = matches!(
            (origin_host, host),
            (Some(origin), Some(host)) if !origin.is_empty() && origin == host
        );
        if !allowed {
            return ApiError::new(
                StatusCode::FORBIDDEN,
                "forbidden",
                "Cross-origin requests are not allowed. Open the Ularis UI from this server's address.",
            )
            .into_response();
        }
    }
    next.run(request).await
}
async fn security_headers(request: Request, next: Next) -> Response {
    let is_api = request.uri().path().starts_with("/api");
    let mut response = next.run(request).await;
    let headers = response.headers_mut();

    // Strict CSP for the built SPA: scripts only from this origin, inline styles
    // allowed because the heatmap positions cells/tooltip with style attributes,
    // same-origin API/fetch, service worker + manifest from self.
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; \
             img-src 'self' data:; font-src 'self'; connect-src 'self'; \
             manifest-src 'self'; worker-src 'self'; object-src 'none'; \
             base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
        ),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::HeaderName::from_static("cross-origin-opener-policy"),
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        header::HeaderName::from_static("cross-origin-resource-policy"),
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        header::HeaderName::from_static("permissions-policy"),
        HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
    );
    if is_api {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

// ---------------------------------------------------------------------------
// Request bodies / queries
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
    version: &'static str,
    auth_required: bool,
}

#[derive(Debug, Deserialize)]
struct DayQuery {
    date: String,
}

#[derive(Debug, Deserialize)]
struct YearQuery {
    year: i32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateTaskBody {
    title: String,
    #[serde(default)]
    notes: String,
    task_date: String,
}

#[derive(Debug, Deserialize)]
struct UpdateTaskBody {
    title: String,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default)]
    waiting_on: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TransferTaskBody {
    task_date: String,
}

#[derive(Debug, Deserialize)]
struct SaveNoteBody {
    body: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RoutineQuery {
    year: i32,
    today: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateRoutineBody {
    title: String,
    start_date: String,
    #[serde(default)]
    weekdays: Option<Vec<u8>>,
    #[serde(default)]
    end_date: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RenameRoutineBody {
    title: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArchiveRoutineBody {
    on_date: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateRoutineScheduleBody {
    weekdays: Vec<u8>,
    today: String,
}

#[derive(Debug, Deserialize)]
struct ProjectTitleBody {
    title: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProjectSettingsBody {
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    work_weekdays: Option<Vec<u8>>,
    #[serde(default)]
    non_working_dates: Option<Vec<String>>,
    #[serde(default)]
    currency: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateProjectTaskBody {
    title: String,
    task_date: String,
    #[serde(default)]
    end_date: Option<String>,
    #[serde(default)]
    is_milestone: bool,
    #[serde(default)]
    parent_task_id: Option<String>,
    #[serde(default)]
    assignee: String,
    #[serde(default)]
    cost_cents: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProjectTaskBody {
    title: String,
    task_date: String,
    #[serde(default)]
    end_date: Option<String>,
    #[serde(default)]
    is_milestone: bool,
    #[serde(default)]
    assignee: String,
    #[serde(default)]
    cost_cents: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AddProjectDependencyBody {
    predecessor_task_id: String,
    successor_task_id: String,
    #[serde(default)]
    dependency_type: Option<String>,
    #[serde(default)]
    lag_days: Option<i32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateDayTagBody {
    #[serde(default)]
    label: String,
    #[serde(default)]
    assigned_date: Option<String>,
}

fn deserialize_optional_nullable<'de, D>(
    deserializer: D,
) -> Result<Option<Option<String>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    <Option<String> as serde::Deserialize>::deserialize(deserializer).map(Some)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateDayTagBody {
    #[serde(default)]
    label: Option<String>,
    #[serde(default, deserialize_with = "deserialize_optional_nullable")]
    assigned_date: Option<Option<String>>,
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

/// Public health probe; reports whether API routes require a bearer token.
async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        service: "ularis-server",
        version: env!("CARGO_PKG_VERSION"),
        auth_required: state.auth.required(),
    })
}

async fn auth_check() -> Json<Value> {
    Json(json!({ "ok": true }))
}

async fn list_tasks(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<DayQuery>,
) -> Result<Json<Vec<Task>>, ApiError> {
    let date = parse_date(&query.date)?;
    let tasks = with_db(&state, move |db| db.list_day_tasks(date)).await?;
    Ok(Json(tasks))
}

async fn create_task(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<CreateTaskBody>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let date = parse_date(&body.task_date)?;
    let task = with_db(&state, move |db| {
        db.create_task(&body.title, &body.notes, date)
    })
    .await?;
    Ok((StatusCode::CREATED, Json(task)))
}

async fn update_task(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<UpdateTaskBody>,
) -> Result<Json<Task>, ApiError> {
    let id = parse_id(&id)?;
    let task = with_db(&state, move |db| {
        db.update_task(
            id,
            &body.title,
            body.notes.as_deref(),
            body.waiting_on.as_deref(),
        )
    })
    .await?;
    Ok(Json(task))
}

async fn transfer_task(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<TransferTaskBody>,
) -> Result<Json<Task>, ApiError> {
    let id = parse_id(&id)?;
    let task_date = parse_date(&body.task_date)?;
    let task = with_db(&state, move |db| db.transfer_task(id, task_date)).await?;
    Ok(Json(task))
}

async fn toggle_task(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<Json<Task>, ApiError> {
    let id = parse_id(&id)?;
    let task = with_db(&state, move |db| db.toggle_task(id)).await?;
    Ok(Json(task))
}

async fn delete_task(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<StatusCode, ApiError> {
    let id = parse_id(&id)?;
    with_db(&state, move |db| db.delete_task(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn restore_task(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<Json<Task>, ApiError> {
    let id = parse_id(&id)?;
    let task = with_db(&state, move |db| db.restore_task(id)).await?;
    Ok(Json(task))
}

async fn list_day_summaries(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<YearQuery>,
) -> Result<Json<Vec<DaySummary>>, ApiError> {
    let summaries = with_db(&state, move |db| db.list_day_summaries(query.year)).await?;
    Ok(Json(summaries))
}

async fn get_day_note(
    State(state): State<AppState>,
    axum::extract::Path(date): axum::extract::Path<String>,
) -> Result<Json<Option<DayNote>>, ApiError> {
    let date = parse_date(&date)?;
    let note = with_db(&state, move |db| db.get_day_note(date)).await?;
    Ok(Json(note))
}

async fn save_day_note(
    State(state): State<AppState>,
    axum::extract::Path(date): axum::extract::Path<String>,
    ApiJson(body): ApiJson<SaveNoteBody>,
) -> Result<Json<Option<DayNote>>, ApiError> {
    let date = parse_date(&date)?;
    let note = with_db(&state, move |db| db.save_day_note(date, &body.body)).await?;
    Ok(Json(note))
}

async fn list_routines(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<RoutineQuery>,
) -> Result<Json<Vec<RoutineHeatmap>>, ApiError> {
    let today = parse_date(&query.today)?;
    let heatmaps = with_db(&state, move |db| {
        db.list_routine_heatmaps(query.year, today)
    })
    .await?;
    Ok(Json(heatmaps))
}

async fn create_routine(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<CreateRoutineBody>,
) -> Result<(StatusCode, Json<Routine>), ApiError> {
    let start_date = parse_date(&body.start_date)?;
    let end_date = body.end_date.as_deref().map(parse_date).transpose()?;
    let weekdays = body
        .weekdays
        .unwrap_or_else(|| ularis_core::ALL_WEEKDAYS.to_vec());
    let routine = with_db(&state, move |db| {
        db.create_routine_with_schedule(&body.title, start_date, &weekdays, end_date)
    })
    .await?;
    Ok((StatusCode::CREATED, Json(routine)))
}

async fn rename_routine(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<RenameRoutineBody>,
) -> Result<Json<Routine>, ApiError> {
    let id = parse_id(&id)?;
    let routine = with_db(&state, move |db| db.rename_routine(id, &body.title)).await?;
    Ok(Json(routine))
}

async fn archive_routine(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<ArchiveRoutineBody>,
) -> Result<Json<Routine>, ApiError> {
    let id = parse_id(&id)?;
    let on_date = parse_date(&body.on_date)?;
    let routine = with_db(&state, move |db| db.archive_routine(id, on_date)).await?;
    Ok(Json(routine))
}

async fn update_routine_schedule(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<UpdateRoutineScheduleBody>,
) -> Result<Json<Routine>, ApiError> {
    let id = parse_id(&id)?;
    let today = parse_date(&body.today)?;
    let weekdays = body.weekdays;
    let routine = with_db(&state, move |db| {
        db.set_routine_weekdays(id, &weekdays, today)
    })
    .await?;
    Ok(Json(routine))
}

async fn list_projects(
    State(state): State<AppState>,
) -> Result<Json<Vec<ProjectSummary>>, ApiError> {
    let projects = with_db(&state, |db| db.list_projects()).await?;
    Ok(Json(projects))
}

async fn create_project(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<ProjectTitleBody>,
) -> Result<(StatusCode, Json<Project>), ApiError> {
    let project = with_db(&state, move |db| db.create_project(&body.title)).await?;
    Ok((StatusCode::CREATED, Json(project)))
}

async fn rename_project(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<ProjectTitleBody>,
) -> Result<Json<Project>, ApiError> {
    let id = parse_id(&id)?;
    let project = with_db(&state, move |db| db.rename_project(id, &body.title)).await?;
    Ok(Json(project))
}

async fn update_project_settings(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<UpdateProjectSettingsBody>,
) -> Result<Json<Project>, ApiError> {
    let id = parse_id(&id)?;
    let non_working_dates = body
        .non_working_dates
        .as_ref()
        .map(|values| {
            values
                .iter()
                .map(|raw| parse_date(raw))
                .collect::<Result<Vec<_>, _>>()
        })
        .transpose()?;
    let project = with_db(&state, move |db| {
        db.update_project_settings(
            id,
            body.title.as_deref(),
            body.work_weekdays.as_deref(),
            non_working_dates.as_deref(),
            body.currency.as_deref(),
        )
    })
    .await?;
    Ok(Json(project))
}

async fn save_project_baseline(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<Json<ProjectDetail>, ApiError> {
    let id = parse_id(&id)?;
    let detail = with_db(&state, move |db| db.save_project_baseline(id)).await?;
    Ok(Json(detail))
}

async fn clear_project_baseline(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<Json<ProjectDetail>, ApiError> {
    let id = parse_id(&id)?;
    let detail = with_db(&state, move |db| db.clear_project_baseline(id)).await?;
    Ok(Json(detail))
}

async fn delete_project(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<StatusCode, ApiError> {
    let id = parse_id(&id)?;
    with_db(&state, move |db| db.delete_project(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn get_project_detail(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<Json<ProjectDetail>, ApiError> {
    let id = parse_id(&id)?;
    let detail = with_db(&state, move |db| db.get_project_detail(id)).await?;
    Ok(Json(detail))
}

async fn create_project_task(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<CreateProjectTaskBody>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let project_id = parse_id(&id)?;
    let task_date = parse_date(&body.task_date)?;
    let end_date = body.end_date.as_deref().map(parse_date).transpose()?;
    let parent_task_id = body.parent_task_id.as_deref().map(parse_id).transpose()?;
    let task = with_db(&state, move |db| {
        db.create_project_task_with_details(
            project_id,
            &body.title,
            task_date,
            end_date,
            body.is_milestone,
            parent_task_id,
            &body.assignee,
            body.cost_cents,
        )
    })
    .await?;
    Ok((StatusCode::CREATED, Json(task)))
}

async fn update_project_task(
    State(state): State<AppState>,
    axum::extract::Path((project_id, task_id)): axum::extract::Path<(String, String)>,
    ApiJson(body): ApiJson<UpdateProjectTaskBody>,
) -> Result<Json<Task>, ApiError> {
    let project_id = parse_id(&project_id)?;
    let task_id = parse_id(&task_id)?;
    let task_date = parse_date(&body.task_date)?;
    let end_date = body.end_date.as_deref().map(parse_date).transpose()?;
    let task = with_db(&state, move |db| {
        let detail = db.get_project_detail(project_id)?;
        if !detail.tasks.iter().any(|task| task.id == task_id) {
            return Err(CoreError::NotFound {
                entity: "task",
                id: task_id.to_string(),
            });
        }
        db.update_project_task_with_details(
            task_id,
            &body.title,
            task_date,
            end_date,
            body.is_milestone,
            &body.assignee,
            body.cost_cents,
        )
    })
    .await?;
    Ok(Json(task))
}

async fn add_project_dependency(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<AddProjectDependencyBody>,
) -> Result<(StatusCode, Json<ProjectDependency>), ApiError> {
    let project_id = parse_id(&id)?;
    let predecessor = parse_id(&body.predecessor_task_id)?;
    let successor = parse_id(&body.successor_task_id)?;
    let dependency_type = DependencyType::parse(body.dependency_type.as_deref().unwrap_or("FS"))?;
    let lag_days = body.lag_days.unwrap_or(0);
    let dependency = with_db(&state, move |db| {
        db.add_project_dependency_typed(
            project_id,
            predecessor,
            successor,
            dependency_type,
            lag_days,
        )
    })
    .await?;
    Ok((StatusCode::CREATED, Json(dependency)))
}

async fn remove_project_dependency(
    State(state): State<AppState>,
    axum::extract::Path((project_id, dependency_id)): axum::extract::Path<(String, String)>,
) -> Result<StatusCode, ApiError> {
    let project_id = parse_id(&project_id)?;
    let dependency_id = parse_id(&dependency_id)?;
    with_db(&state, move |db| {
        let detail = db.get_project_detail(project_id)?;
        if !detail
            .dependencies
            .iter()
            .any(|dep| dep.id == dependency_id)
        {
            return Err(CoreError::NotFound {
                entity: "project dependency",
                id: dependency_id.to_string(),
            });
        }
        db.remove_project_dependency(dependency_id)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn list_day_tags(State(state): State<AppState>) -> Result<Json<Vec<DayTag>>, ApiError> {
    let tags = with_db(&state, |db| db.list_day_tags()).await?;
    Ok(Json(tags))
}

async fn get_day_tag(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<Json<Option<DayTag>>, ApiError> {
    let id = parse_id(&id)?;
    let tag = with_db(&state, move |db| db.get_day_tag(id)).await?;
    Ok(Json(tag))
}

async fn create_day_tag(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<CreateDayTagBody>,
) -> Result<(StatusCode, Json<DayTag>), ApiError> {
    let assigned_date = body.assigned_date.as_deref().map(parse_date).transpose()?;
    let tag = with_db(&state, move |db| {
        db.create_day_tag(&body.label, assigned_date)
    })
    .await?;
    Ok((StatusCode::CREATED, Json(tag)))
}

async fn update_day_tag(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    ApiJson(body): ApiJson<UpdateDayTagBody>,
) -> Result<Json<DayTag>, ApiError> {
    let id = parse_id(&id)?;
    let assigned_date = match body.assigned_date {
        None => None,
        Some(None) => Some(None),
        Some(Some(raw)) => Some(Some(parse_date(&raw)?)),
    };
    let tag = with_db(&state, move |db| {
        db.update_day_tag(id, body.label.as_deref(), assigned_date)
    })
    .await?;
    Ok(Json(tag))
}

async fn delete_day_tag(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Result<StatusCode, ApiError> {
    let id = parse_id(&id)?;
    with_db(&state, move |db| db.delete_day_tag(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Read-only snapshot of one year's tasks + daily notes for M3.8 exports.
async fn get_year_export(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<YearQuery>,
) -> Result<Json<YearExport>, ApiError> {
    let snapshot = with_db(&state, move |db| db.get_year_export(query.year)).await?;
    Ok(Json(snapshot))
}

/// Merge an incoming full sync snapshot (tasks/notes/routines incl. tombstones)
/// with the server database and return the winning merged snapshot.
async fn sync_snapshot(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<SyncSnapshot>,
) -> Result<Json<SyncSnapshot>, ApiError> {
    let merged = with_db(&state, move |db| db.merge_sync_snapshot(&body)).await?;
    Ok(Json(merged))
}

/// Export a complete portable JSON backup snapshot (all rows incl. tombstones).
async fn export_backup(State(state): State<AppState>) -> Result<Json<SyncSnapshot>, ApiError> {
    let snapshot = with_db(&state, |db| db.export_sync_snapshot()).await?;
    Ok(Json(snapshot))
}

/// Replace all server rows with a validated portable backup snapshot.
async fn import_backup(
    State(state): State<AppState>,
    ApiJson(body): ApiJson<SyncSnapshot>,
) -> Result<Json<SyncSnapshot>, ApiError> {
    let restored = with_db(&state, move |db| db.restore_sync_snapshot(&body)).await?;
    Ok(Json(restored))
}

/// JSON 404 for unknown API routes so clients never try to parse HTML as JSON.
async fn api_not_found() -> impl IntoResponse {
    ApiError::new(
        StatusCode::NOT_FOUND,
        "notFound",
        "That API route does not exist.",
    )
}

// ---------------------------------------------------------------------------
// Router construction
// ---------------------------------------------------------------------------

/// Build the complete server router.
///
/// `web_dir` is the folder containing the built UI (`index.html`, `assets/`,
/// PWA `manifest.webmanifest`, `sw.js`, and icons). Requests under `/api`
/// always get JSON, never the SPA's `index.html`. Every other path is served
/// from `web_dir`; unknown paths fall back to `index.html` with HTTP 200 so
/// client-side routes survive refresh.
pub fn app(state: AppState, web_dir: PathBuf) -> Router {
    let index_file = web_dir.join("index.html");
    let static_files = ServeDir::new(web_dir).fallback(ServeFile::new(index_file));

    let standard_api = Router::new()
        .route("/v1/health", get(health))
        .route("/v1/auth/check", get(auth_check))
        .route("/v1/tasks", get(list_tasks).post(create_task))
        .route("/v1/tasks/{id}", patch(update_task).delete(delete_task))
        .route("/v1/tasks/{id}/transfer", post(transfer_task))
        .route("/v1/tasks/{id}/toggle", post(toggle_task))
        .route("/v1/tasks/{id}/restore", post(restore_task))
        .route("/v1/days", get(list_day_summaries))
        .route("/v1/notes/{date}", get(get_day_note).put(save_day_note))
        .route("/v1/routines", get(list_routines).post(create_routine))
        .route("/v1/routines/{id}", patch(rename_routine))
        .route("/v1/routines/{id}/archive", post(archive_routine))
        .route("/v1/routines/{id}/schedule", patch(update_routine_schedule))
        .route("/v1/projects", get(list_projects).post(create_project))
        .route(
            "/v1/projects/{id}",
            get(get_project_detail)
                .patch(rename_project)
                .delete(delete_project),
        )
        .route(
            "/v1/projects/{id}/settings",
            axum::routing::patch(update_project_settings),
        )
        .route(
            "/v1/projects/{id}/baseline",
            post(save_project_baseline).delete(clear_project_baseline),
        )
        .route("/v1/projects/{id}/tasks", post(create_project_task))
        .route(
            "/v1/projects/{id}/tasks/{task_id}",
            patch(update_project_task),
        )
        .route(
            "/v1/projects/{id}/dependencies",
            post(add_project_dependency),
        )
        .route(
            "/v1/projects/{id}/dependencies/{dependency_id}",
            axum::routing::delete(remove_project_dependency),
        )
        .route("/v1/export", get(get_year_export))
        .route("/v1/day-tags", get(list_day_tags).post(create_day_tag))
        .route(
            "/v1/day-tags/{id}",
            get(get_day_tag)
                .patch(update_day_tag)
                .delete(delete_day_tag),
        )
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES));
    let sync_api = Router::new()
        .route("/v1/sync", post(sync_snapshot))
        .route("/v1/backup", get(export_backup).put(import_backup))
        .layer(DefaultBodyLimit::max(SYNC_MAX_BODY_BYTES));
    let api = standard_api
        .merge(sync_api)
        .fallback(api_not_found)
        .layer(middleware::from_fn_with_state(state.clone(), require_auth))
        .layer(middleware::from_fn(reject_cross_origin));

    Router::new()
        .nest("/api", api)
        .fallback_service(static_files)
        .layer(middleware::from_fn(security_headers))
        .with_state(state)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::{to_bytes, Body};
    use axum::http::Method;
    use serde_json::json;
    use tower::ServiceExt;

    const DATE: &str = "2026-12-18";
    const TODAY: &str = "2026-12-18";

    fn test_state(auth_token: Option<&str>) -> AppState {
        let database = Database::open_in_memory().expect("open in-memory database");
        AppState::new(database, auth_token.map(str::to_owned)).expect("valid test state")
    }

    fn test_app_with(auth_token: Option<&str>) -> Router {
        app(
            test_state(auth_token),
            PathBuf::from("web-dir-that-does-not-exist"),
        )
    }

    fn test_app() -> Router {
        test_app_with(None)
    }

    async fn send(
        router: &Router,
        method: Method,
        uri: &str,
        body: Option<Value>,
        token: Option<&str>,
    ) -> (StatusCode, axum::http::HeaderMap, Value) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(token) = token {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let request = if let Some(body) = body {
            builder
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(body.to_string()))
                .expect("build request")
        } else {
            builder.body(Body::empty()).expect("build request")
        };

        let response = router
            .clone()
            .oneshot(request)
            .await
            .expect("request should complete");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = to_bytes(response.into_body(), 2 * 1024 * 1024)
            .await
            .expect("read body");
        let value = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes)
                .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()))
        };
        (status, headers, value)
    }

    fn assert_error(value: &Value, code: &str) {
        assert_eq!(value["code"], code, "unexpected error payload: {value}");
        assert!(
            value["message"]
                .as_str()
                .is_some_and(|message| !message.is_empty()),
            "error must include a user-facing message: {value}"
        );
    }

    // ---- health, static hosting, security headers -------------------------

    #[tokio::test]
    async fn health_endpoint_is_public_and_reports_auth_state() {
        let router = test_app();
        let (status, _, body) = send(&router, Method::GET, "/api/v1/health", None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["status"], "ok");
        assert_eq!(body["service"], "ularis-server");
        assert_eq!(body["version"], env!("CARGO_PKG_VERSION"));
        assert_eq!(body["authRequired"], false);

        let secured = test_app_with(Some("correct-horse-battery-staple"));
        let (status, _, body) = send(&secured, Method::GET, "/api/v1/health", None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["authRequired"], true);
    }

    #[tokio::test]
    async fn unknown_api_routes_return_json_404() {
        let router = test_app();
        let (status, _, body) =
            send(&router, Method::GET, "/api/v1/does-not-exist", None, None).await;
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_error(&body, "notFound");
    }

    #[tokio::test]
    async fn serves_the_spa_index_with_security_headers() {
        let web_dir =
            std::env::temp_dir().join(format!("ularis-server-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&web_dir);
        std::fs::create_dir_all(&web_dir).expect("create temp web dir");
        std::fs::write(
            web_dir.join("index.html"),
            "<!doctype html><title>Ularis test shell</title>",
        )
        .expect("write temp index");

        let router = app(test_state(None), web_dir.clone());
        let (status, headers, body) =
            send(&router, Method::GET, "/some/client/route", None, None).await;

        assert_eq!(status, StatusCode::OK);
        assert!(body
            .as_str()
            .unwrap_or_default()
            .contains("Ularis test shell"));
        assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
        assert_eq!(headers[header::REFERRER_POLICY], "no-referrer");
        assert_eq!(headers[header::X_FRAME_OPTIONS], "DENY");
        let csp = headers[header::CONTENT_SECURITY_POLICY]
            .to_str()
            .expect("csp header");
        assert!(csp.contains("default-src 'self'"));
        assert!(csp.contains("connect-src 'self'"));
        assert!(csp.contains("object-src 'none'"));
        assert!(csp.contains("frame-ancestors 'none'"));
        assert_eq!(headers["cross-origin-opener-policy"], "same-origin");
        assert_eq!(headers["cross-origin-resource-policy"], "same-origin");

        std::fs::remove_dir_all(&web_dir).expect("clean up temp web dir");
    }

    // ---- auth -------------------------------------------------------------

    #[tokio::test]
    async fn cross_origin_api_requests_are_rejected_but_same_origin_and_cli_are_allowed() {
        let router = test_app();

        // Cross-site browser request (simple POST would otherwise reach the
        // toggle handler): rejected with a JSON 403 before any handler runs.
        let request = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/days?year=2026")
            .header(header::ORIGIN, "https://evil.example")
            .header(header::HOST, "127.0.0.1:4173")
            .body(Body::empty())
            .expect("request");
        let response = router.clone().oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
        let bytes = to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("body");
        let payload: Value = serde_json::from_slice(&bytes).expect("json error");
        assert_error(&payload, "forbidden");

        // Missing Host with an Origin header is also rejected.
        let request = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/days?year=2026")
            .header(header::ORIGIN, "http://127.0.0.1:4173")
            .body(Body::empty())
            .expect("request");
        let response = router.clone().oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::FORBIDDEN);

        // Same-origin browser request passes.
        let request = Request::builder()
            .method(Method::GET)
            .uri("/api/v1/days?year=2026")
            .header(header::ORIGIN, "http://127.0.0.1:4173")
            .header(header::HOST, "127.0.0.1:4173")
            .body(Body::empty())
            .expect("request");
        let response = router.clone().oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::OK);

        // No Origin header (curl / native client) still works.
        let (status, _, _) = send(&router, Method::GET, "/api/v1/days?year=2026", None, None).await;
        assert_eq!(status, StatusCode::OK);
    }

    #[test]
    fn token_length_is_validated_and_comparison_is_constant_time_style() {
        assert!(AuthState::new(Some("too-short".to_owned())).is_err());
        assert!(AuthState::new(Some("   short   ".to_owned())).is_err());
        let auth = AuthState::new(Some("  0123456789abcdef  ".to_owned())).expect("valid token");
        assert!(auth.required());
        assert!(auth.check("0123456789abcdef"));
        assert!(!auth.check("0123456789abcdeF"));
        assert!(!auth.check(""));
        assert!(!auth.check("0123456789abcdef-extra"));

        assert!(constant_time_eq(b"same-bytes", b"same-bytes"));
        assert!(!constant_time_eq(b"same-bytes", b"same-bytez"));
        assert!(!constant_time_eq(b"short", b"longer"));
    }

    #[tokio::test]
    async fn protected_routes_require_a_bearer_token() {
        let token = "correct-horse-battery-staple";
        let router = test_app_with(Some(token));

        let (status, _, body) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={DATE}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_error(&body, "unauthorized");

        let (status, _, body) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={DATE}"),
            None,
            Some("wrong-token-wrong-token"),
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_error(&body, "unauthorized");

        let (status, headers, body) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={DATE}"),
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, json!([]));
        assert_eq!(headers[header::CACHE_CONTROL], "no-store");

        // The auth-check endpoint validates a token for the UI's token gate.
        let (status, _, _) = send(&router, Method::GET, "/api/v1/auth/check", None, None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        let (status, _, body) = send(
            &router,
            Method::GET,
            "/api/v1/auth/check",
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["ok"], true);
    }

    #[tokio::test]
    async fn repeated_failed_attempts_are_rate_limited_and_success_resets() {
        let token = "correct-horse-battery-staple";
        let router = test_app_with(Some(token));
        let uri = format!("/api/v1/tasks?date={DATE}");

        // Three failures then a success resets the counter.
        for _ in 0..3 {
            let (status, _, _) = send(
                &router,
                Method::GET,
                &uri,
                None,
                Some("wrong-token-wrong-token"),
            )
            .await;
            assert_eq!(status, StatusCode::UNAUTHORIZED);
        }
        let (status, _, _) = send(&router, Method::GET, &uri, None, Some(token)).await;
        assert_eq!(status, StatusCode::OK);

        // Nine more failures are still 401s; the tenth is accepted, the eleventh
        // request is blocked with 429 even if it carries the right token.
        for _ in 0..9 {
            let (status, _, _) = send(
                &router,
                Method::GET,
                &uri,
                None,
                Some("wrong-token-wrong-token"),
            )
            .await;
            assert_eq!(status, StatusCode::UNAUTHORIZED);
        }
        let (status, _, _) = send(
            &router,
            Method::GET,
            &uri,
            None,
            Some("wrong-token-wrong-token"),
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        let (status, _, body) = send(&router, Method::GET, &uri, None, Some(token)).await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
        assert_error(&body, "rateLimited");
    }

    // ---- tasks + heatmap API ----------------------------------------------

    #[tokio::test]
    async fn task_crud_toggle_summary_and_revival_flow() {
        let router = test_app();

        let (status, _, created) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "  API task  ", "notes": "via http", "taskDate": DATE })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(created["title"], "API task");
        assert_eq!(created["taskDate"], DATE);
        assert_eq!(created["routineId"], Value::Null);
        let id = created["id"].as_str().expect("task id").to_owned();

        let (status, _, listed) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={DATE}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(listed.as_array().expect("array").len(), 1);
        assert_eq!(listed[0]["title"], "API task");

        let (status, _, toggled) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{id}/toggle"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(toggled["completedAt"].is_string());

        let (status, _, summaries) =
            send(&router, Method::GET, "/api/v1/days?year=2026", None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(summaries[0]["date"], DATE);
        assert_eq!(summaries[0]["completed"], 1);
        assert_eq!(summaries[0]["heatLevel"], 1);

        let (status, _, updated) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/tasks/{id}"),
            Some(json!({ "title": "Renamed via API" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(updated["title"], "Renamed via API");
        assert_eq!(
            updated["notes"], "via http",
            "omitting notes preserves them"
        );

        let (status, _, body) = send(
            &router,
            Method::DELETE,
            &format!("/api/v1/tasks/{id}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        assert_eq!(body, Value::Null);

        let (status, _, restored) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{id}/restore"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(restored["id"], id);
        assert!(
            restored["completedAt"].is_string(),
            "restore keeps completion"
        );
    }

    #[tokio::test]
    async fn validation_and_malformed_requests_return_json_errors() {
        let router = test_app();

        let (status, _, body) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "   ", "taskDate": DATE })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&body, "validation");

        let (status, _, body) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "Bad date", "taskDate": "18/12/2026" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&body, "validation");

        // Malformed JSON body still produces the JSON error shape.
        let request = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/tasks")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from("{not json"))
            .expect("request");
        let response = router.clone().oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        let bytes = to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("body");
        let payload: Value = serde_json::from_slice(&bytes).expect("json error");
        assert_error(&payload, "validation");

        // Missing query parameter â†’ JSON validation error.
        let (status, _, body) = send(&router, Method::GET, "/api/v1/tasks", None, None).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&body, "validation");

        // Unknown / invalid task id â†’ 400 validation; missing valid id â†’ 404.
        let (status, _, body) = send(
            &router,
            Method::POST,
            "/api/v1/tasks/not-a-uuid/toggle",
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&body, "validation");
        let missing = Uuid::now_v7();
        let (status, _, body) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{missing}/toggle"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_error(&body, "notFound");
    }

    #[tokio::test]
    async fn oversized_json_bodies_are_rejected_with_json_413() {
        let router = test_app();
        let huge = "x".repeat(MAX_BODY_BYTES + 32);
        let body = json!({ "title": huge, "taskDate": DATE }).to_string();
        let request = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/tasks")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body))
            .expect("request");
        let response = router.clone().oneshot(request).await.expect("response");
        assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
        let bytes = to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("body");
        let payload: Value = serde_json::from_slice(&bytes).expect("json error");
        assert_error(&payload, "payloadTooLarge");
    }

    // ---- daily notes API --------------------------------------------------

    #[tokio::test]
    async fn daily_notes_save_load_and_clear_over_http() {
        let router = test_app();

        let (status, _, body) = send(
            &router,
            Method::GET,
            &format!("/api/v1/notes/{DATE}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, Value::Null);

        let (status, _, saved) = send(
            &router,
            Method::PUT,
            &format!("/api/v1/notes/{DATE}"),
            Some(json!({ "body": "  First line\nSecond line  " })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(saved["date"], DATE);
        assert_eq!(saved["body"], "  First line\nSecond line  ");

        let (status, _, loaded) = send(
            &router,
            Method::GET,
            &format!("/api/v1/notes/{DATE}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(loaded["body"], "  First line\nSecond line  ");

        // Empty body clears: JSON null, and later GET is null too.
        let (status, _, cleared) = send(
            &router,
            Method::PUT,
            &format!("/api/v1/notes/{DATE}"),
            Some(json!({ "body": "   " })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(cleared, Value::Null);
        let (_, _, after) = send(
            &router,
            Method::GET,
            &format!("/api/v1/notes/{DATE}"),
            None,
            None,
        )
        .await;
        assert_eq!(after, Value::Null);
    }

    // ---- routines API -----------------------------------------------------

    #[tokio::test]
    async fn routines_create_materialize_consistency_rename_and_archive_over_http() {
        let router = test_app();

        let (status, _, routine) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({ "title": "Exercise", "startDate": TODAY })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(routine["title"], "Exercise");
        let id = routine["id"].as_str().expect("routine id").to_owned();

        // Today's task list includes the generated occurrence.
        let (status, _, tasks) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={TODAY}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let tasks = tasks.as_array().expect("tasks array");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0]["routineId"], id);
        let occurrence_id = tasks[0]["id"].as_str().expect("occurrence id").to_owned();

        // Complete it, then read the consistency board.
        let (status, _, completed) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{occurrence_id}/toggle"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(completed["completedAt"].is_string());

        let (status, _, board) = send(
            &router,
            Method::GET,
            &format!("/api/v1/routines?year=2026&today={TODAY}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let cards = board.as_array().expect("board array");
        assert_eq!(cards.len(), 1);
        assert_eq!(cards[0]["routine"]["id"], id);
        assert_eq!(cards[0]["stats"]["scheduledDays"], 1);
        assert_eq!(cards[0]["stats"]["completedDays"], 1);
        assert_eq!(cards[0]["stats"]["consistencyPercent"], 100);
        assert_eq!(cards[0]["stats"]["currentStreak"], 1);
        assert_eq!(cards[0]["stats"]["bestStreak"], 1);
        assert_eq!(cards[0]["stats"]["last30CompletedDays"], 1);
        assert_eq!(cards[0]["days"].as_array().expect("days").len(), 365);

        // Rename propagates to today's occurrence.
        let (status, _, renamed) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/routines/{id}"),
            Some(json!({ "title": "Morning exercise" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(renamed["title"], "Morning exercise");
        let (_, _, tasks) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={TODAY}"),
            None,
            None,
        )
        .await;
        assert_eq!(tasks[0]["title"], "Morning exercise");

        // Archive starting tomorrow: today's completed day stays in the stats.
        let (status, _, archived) = send(
            &router,
            Method::POST,
            &format!("/api/v1/routines/{id}/archive"),
            Some(json!({ "onDate": "2026-12-19" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(archived["archivedOn"], "2026-12-19");

        let (_, _, board) = send(
            &router,
            Method::GET,
            "/api/v1/routines?year=2026&today=2026-12-25",
            None,
            None,
        )
        .await;
        let stats = &board[0]["stats"];
        assert_eq!(stats["scheduledDays"], 1);
        assert_eq!(stats["completedDays"], 1);
        assert_eq!(
            stats["currentStreak"], 0,
            "archived routines have no current streak"
        );
        assert_eq!(board[0]["routine"]["archivedOn"], "2026-12-19");

        // Tomorrow produces no new occurrence for the archived routine.
        let (_, _, tomorrow_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-19",
            None,
            None,
        )
        .await;
        assert_eq!(tomorrow_tasks, json!([]));
    }

    #[tokio::test]
    async fn scheduled_routines_accept_weekdays_and_skip_unscheduled_days_over_http() {
        let router = test_app();

        let (status, _, routine) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({
                "title": "Gym",
                "startDate": "2026-12-14",
                "weekdays": [1, 3, 5]
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(routine["weekdays"], json!([1, 3, 5]));

        // Monday 2026-12-14 is scheduled; Tuesday 2026-12-15 is not.
        let (_, _, monday_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-14",
            None,
            None,
        )
        .await;
        assert_eq!(monday_tasks.as_array().expect("monday tasks").len(), 1);
        let (_, _, tuesday_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-15",
            None,
            None,
        )
        .await;
        assert_eq!(tuesday_tasks, json!([]));

        // Empty weekday selections are rejected with the standard JSON error.
        let (status, _, error) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({
                "title": "Bad",
                "startDate": "2026-12-14",
                "weekdays": []
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");
    }

    #[tokio::test]
    async fn finite_routines_honor_end_date_over_http() {
        let router = test_app();

        let (status, _, routine) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({
                "title": "Record a video",
                "startDate": "2026-12-14",
                "endDate": "2026-12-20"
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(routine["endDate"], "2026-12-20");
        let id = routine["id"].as_str().expect("routine id").to_owned();

        // Every day in the inclusive week exists; the day after does not.
        for date in [
            "2026-12-14",
            "2026-12-15",
            "2026-12-16",
            "2026-12-17",
            "2026-12-18",
            "2026-12-19",
            "2026-12-20",
        ] {
            let (_, _, tasks) = send(
                &router,
                Method::GET,
                &format!("/api/v1/tasks?date={date}"),
                None,
                None,
            )
            .await;
            assert_eq!(tasks.as_array().expect("tasks").len(), 1, "{date}");
        }
        let (_, _, after) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-21",
            None,
            None,
        )
        .await;
        assert_eq!(after, json!([]));

        let (_, _, board) = send(
            &router,
            Method::GET,
            "/api/v1/routines?year=2026&today=2026-12-21",
            None,
            None,
        )
        .await;
        assert_eq!(board[0]["routine"]["id"], id);
        assert_eq!(board[0]["routine"]["endDate"], "2026-12-20");
        assert_eq!(board[0]["stats"]["scheduledDays"], 7);
        assert_eq!(board[0]["stats"]["currentStreak"], 0);
        let dec20 = board[0]["days"]
            .as_array()
            .expect("days")
            .iter()
            .find(|day| day["date"] == "2026-12-20")
            .expect("Dec 20");
        assert_eq!(dec20["scheduled"], true);

        // End before start and a finite window with no selected weekday fail.
        let (status, _, error) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({
                "title": "Bad",
                "startDate": "2026-12-14",
                "endDate": "2026-12-13"
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");

        let (status, _, error) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({
                "title": "Bad weekdays",
                "startDate": "2026-12-14",
                "endDate": "2026-12-15",
                "weekdays": [3]
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");
    }

    #[tokio::test]
    async fn rescheduling_routine_weekdays_updates_today_and_rejects_archived_over_http() {
        let router = test_app();
        // TODAY is Friday 2026-12-18.
        let (status, _, routine) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({
                "title": "Gym",
                "startDate": TODAY,
                "weekdays": [5]
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let id = routine["id"].as_str().expect("routine id").to_owned();

        let (_, _, friday_before) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={TODAY}"),
            None,
            None,
        )
        .await;
        assert_eq!(friday_before.as_array().expect("tasks").len(), 1);

        // Move to Saturday/Sunday: Friday's open occurrence is removed.
        let (status, _, moved) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/routines/{id}/schedule"),
            Some(json!({ "weekdays": [7, 6], "today": TODAY })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(moved["weekdays"], json!([6, 7]));

        let (_, _, friday_after) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={TODAY}"),
            None,
            None,
        )
        .await;
        assert_eq!(friday_after, json!([]));
        let (_, _, saturday) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-19",
            None,
            None,
        )
        .await;
        assert_eq!(saturday.as_array().expect("saturday tasks").len(), 1);

        // Moving back to Friday materializes today's occurrence again.
        let (status, _, moved_back) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/routines/{id}/schedule"),
            Some(json!({ "weekdays": [5], "today": TODAY })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(moved_back["weekdays"], json!([5]));
        let (_, _, friday_again) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={TODAY}"),
            None,
            None,
        )
        .await;
        assert_eq!(friday_again.as_array().expect("tasks").len(), 1);

        // Empty weekdays and invalid dates fail validation.
        let (status, _, error) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/routines/{id}/schedule"),
            Some(json!({ "weekdays": [], "today": TODAY })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");

        let (status, _, error) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/routines/{id}/schedule"),
            Some(json!({ "weekdays": [1], "today": "not-a-date" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");

        // Archived routines cannot be rescheduled.
        let (status, _, _) = send(
            &router,
            Method::POST,
            &format!("/api/v1/routines/{id}/archive"),
            Some(json!({ "onDate": TODAY })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let (status, _, error) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/routines/{id}/schedule"),
            Some(json!({ "weekdays": [1], "today": TODAY })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");
    }

    #[tokio::test]
    async fn project_routes_create_tasks_subtasks_dependencies_and_delete() {
        let router = test_app();

        let (status, _, project) = send(
            &router,
            Method::POST,
            "/api/v1/projects",
            Some(json!({ "title": "  Launch  " })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(project["title"], "Launch");
        assert_eq!(project["workWeekdays"], json!([1, 2, 3, 4, 5, 6, 7]));
        assert_eq!(project["nonWorkingDates"], json!([]));
        assert_eq!(project["currency"], "");
        assert!(project["baselineSavedAt"].is_null());
        let project_id = project["id"].as_str().expect("project id").to_owned();

        let (status, _, renamed) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/projects/{project_id}"),
            Some(json!({ "title": "Launch v2" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(renamed["title"], "Launch v2");

        let (status, _, settings) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/projects/{project_id}/settings"),
            Some(json!({
                "workWeekdays": [1, 2, 3, 4, 5],
                "nonWorkingDates": ["2026-12-25"],
                "currency": "USD"
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(settings["workWeekdays"], json!([1, 2, 3, 4, 5]));
        assert_eq!(settings["nonWorkingDates"], json!(["2026-12-25"]));
        assert_eq!(settings["currency"], "USD");

        // Parent task, milestone, and subtask with v1 metadata.
        let (status, _, parent) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/tasks"),
            Some(json!({
                "title": "Build",
                "taskDate": "2026-12-20",
                "endDate": "2026-12-22"
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(parent["projectId"], project_id);
        let parent_id = parent["id"].as_str().expect("parent id").to_owned();

        let (status, _, milestone) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/tasks"),
            Some(json!({
                "title": "Ship",
                "taskDate": "2026-12-21",
                "isMilestone": true
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(milestone["isMilestone"], true);
        let milestone_id = milestone["id"].as_str().expect("milestone id").to_owned();

        let (status, _, subtask) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/tasks"),
            Some(json!({
                "title": "Draft",
                "taskDate": "2026-12-20",
                "parentTaskId": parent_id
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(subtask["parentTaskId"], parent_id);
        let subtask_id = subtask["id"].as_str().expect("subtask id").to_owned();

        // Parent dates auto-span the subtask.
        let (_, _, detail) = send(
            &router,
            Method::GET,
            &format!("/api/v1/projects/{project_id}"),
            None,
            None,
        )
        .await;
        let parent_row = detail["tasks"]
            .as_array()
            .expect("detail tasks")
            .iter()
            .find(|task| task["id"] == parent_id)
            .expect("parent row");
        assert_eq!(parent_row["taskDate"], "2026-12-20");

        // Project tasks stay normal day tasks.
        let (_, _, day_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-20",
            None,
            None,
        )
        .await;
        assert_eq!(day_tasks.as_array().expect("tasks").len(), 2);

        // Parent endpoints are rejected; typed leaf dependency with lag shifts
        // the milestone in working days (Dec 20 Sun -> next Mon Dec 21 +1 lag).
        let (status, _, error) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/dependencies"),
            Some(json!({
                "predecessorTaskId": parent_id,
                "successorTaskId": milestone_id
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");

        let (status, _, dependency) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/dependencies"),
            Some(json!({
                "predecessorTaskId": subtask_id,
                "successorTaskId": milestone_id,
                "dependencyType": "FS",
                "lagDays": 1
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(dependency["dependencyType"], "FS");
        assert_eq!(dependency["lagDays"], 1);
        let dependency_id = dependency["id"].as_str().expect("dep id").to_owned();

        let (_, _, detail) = send(
            &router,
            Method::GET,
            &format!("/api/v1/projects/{project_id}"),
            None,
            None,
        )
        .await;
        let milestone_row = detail["tasks"]
            .as_array()
            .expect("detail tasks")
            .iter()
            .find(|task| task["id"] == milestone_id)
            .expect("milestone row");
        assert_eq!(milestone_row["taskDate"], "2026-12-22");
        assert!(!detail["criticalTaskIds"]
            .as_array()
            .expect("critical")
            .is_empty());

        // Update task metadata/dates; FS+1 from Thu Dec 24 crosses excluded
        // Fri Dec 25 + weekend, so the milestone shifts to Tue Dec 29.
        let (status, _, updated) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/projects/{project_id}/tasks/{subtask_id}"),
            Some(json!({
                "title": "Draft v2",
                "taskDate": "2026-12-24",
                "assignee": "Me",
                "costCents": 12500
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(updated["title"], "Draft v2");
        assert_eq!(updated["assignee"], "Me");
        assert_eq!(updated["costCents"], 12500);
        let (_, _, detail) = send(
            &router,
            Method::GET,
            &format!("/api/v1/projects/{project_id}"),
            None,
            None,
        )
        .await;
        let milestone_row = detail["tasks"]
            .as_array()
            .expect("detail tasks")
            .iter()
            .find(|task| task["id"] == milestone_id)
            .expect("milestone row");
        assert_eq!(milestone_row["taskDate"], "2026-12-29");

        // Baseline routes snapshot dates and clear them again.
        let (status, _, baseline) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/baseline"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(baseline["project"]["baselineSavedAt"].is_string());
        let draft_row = baseline["tasks"]
            .as_array()
            .expect("baseline tasks")
            .iter()
            .find(|task| task["id"] == subtask_id)
            .expect("draft row");
        assert_eq!(draft_row["baselineStartDate"], "2026-12-24");
        assert_eq!(draft_row["baselineEndDate"], "2026-12-24");
        let (status, _, cleared) = send(
            &router,
            Method::DELETE,
            &format!("/api/v1/projects/{project_id}/baseline"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(cleared["project"]["baselineSavedAt"].is_null());

        // Completing the subtask rolls completion up to the parent.
        let (status, _, _) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{subtask_id}/toggle"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let (_, _, detail) = send(
            &router,
            Method::GET,
            &format!("/api/v1/projects/{project_id}"),
            None,
            None,
        )
        .await;
        let parent_row = detail["tasks"]
            .as_array()
            .expect("detail tasks")
            .iter()
            .find(|task| task["id"] == parent_id)
            .expect("parent row");
        assert!(parent_row["completedAt"].is_string());

        // Summary reflects top-level task counts and date span.
        let (_, _, list) = send(&router, Method::GET, "/api/v1/projects", None, None).await;
        assert_eq!(list[0]["project"]["title"], "Launch v2");
        assert_eq!(list[0]["taskCount"], 2);
        assert_eq!(list[0]["completedCount"], 1);

        // Cycle dependency is a validation error.
        let (status, _, error) = send(
            &router,
            Method::POST,
            &format!("/api/v1/projects/{project_id}/dependencies"),
            Some(json!({
                "predecessorTaskId": milestone_id,
                "successorTaskId": subtask_id
            })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");

        let (status, _, _) = send(
            &router,
            Method::DELETE,
            &format!("/api/v1/projects/{project_id}/dependencies/{dependency_id}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);

        // Deleting the project keeps its tasks as ordinary tasks.
        let (status, _, _) = send(
            &router,
            Method::DELETE,
            &format!("/api/v1/projects/{project_id}"),
            None,
            None,
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        let (_, _, after) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-24",
            None,
            None,
        )
        .await;
        assert_eq!(after.as_array().expect("tasks").len(), 2);
        assert!(after[0]["projectId"].is_null());
        assert_eq!(after[0]["assignee"], "");
        assert!(after[0]["costCents"].is_null());
        let (_, _, list) = send(&router, Method::GET, "/api/v1/projects", None, None).await;
        assert_eq!(list, json!([]));
    }

    #[tokio::test]
    async fn year_export_endpoint_returns_active_tasks_and_notes_for_the_year() {
        let router = test_app();
        let (_, _, task) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "Exported", "notes": "details", "taskDate": TODAY })),
            None,
        )
        .await;
        let task_id = task["id"].as_str().expect("task id");
        send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{task_id}/toggle"),
            None,
            None,
        )
        .await;
        send(
            &router,
            Method::PUT,
            &format!("/api/v1/notes/{TODAY}"),
            Some(json!({ "body": "A year note" })),
            None,
        )
        .await;
        let (_, _, deleted) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "Deleted", "taskDate": TODAY })),
            None,
        )
        .await;
        let deleted_id = deleted["id"].as_str().expect("deleted id");
        send(
            &router,
            Method::DELETE,
            &format!("/api/v1/tasks/{deleted_id}"),
            None,
            None,
        )
        .await;

        let (status, headers, export) =
            send(&router, Method::GET, "/api/v1/export?year=2026", None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(headers["cache-control"], "no-store");
        assert_eq!(export["year"], 2026);
        let tasks = export["tasks"].as_array().expect("tasks array");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0]["title"], "Exported");
        assert_eq!(tasks[0]["notes"], "details");
        let notes = export["notes"].as_array().expect("notes array");
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0]["body"], "A year note");

        let (status, _, error) =
            send(&router, Method::GET, "/api/v1/export?year=0", None, None).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");
    }

    #[tokio::test]
    async fn task_transfer_route_moves_one_off_and_rejects_routine_occurrence() {
        let router = test_app();
        let (_, _, created) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "Move me", "taskDate": DATE })),
            None,
        )
        .await;
        let id = created["id"].as_str().expect("task id");
        let (status, _, moved) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{id}/transfer"),
            Some(json!({ "taskDate": "2026-12-20" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(moved["taskDate"], "2026-12-20");
        let (_, _, old_tasks) = send(
            &router,
            Method::GET,
            &format!("/api/v1/tasks?date={DATE}"),
            None,
            None,
        )
        .await;
        assert!(old_tasks.as_array().expect("old").is_empty());
        let (_, _, new_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-20",
            None,
            None,
        )
        .await;
        assert_eq!(new_tasks.as_array().expect("new").len(), 1);

        // Routine occurrences cannot be moved through transfer.
        let (status, _, _) = send(
            &router,
            Method::POST,
            "/api/v1/routines",
            Some(json!({ "title": "Daily", "startDate": "2026-12-20" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let (_, _, day_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-20",
            None,
            None,
        )
        .await;
        let occurrence_id = day_tasks
            .as_array()
            .expect("tasks")
            .iter()
            .find(|task| !task["routineId"].is_null())
            .and_then(|task| task["id"].as_str())
            .expect("routine occurrence id");
        let (status, _, error) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{occurrence_id}/transfer"),
            Some(json!({ "taskDate": "2026-12-21" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&error, "validation");

        let (status, _, error) = send(
            &router,
            Method::POST,
            &format!("/api/v1/tasks/{id}/transfer"),
            Some(json!({ "taskDate": "not-a-date" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&error, "validation");
    }

    #[tokio::test]
    async fn day_tag_routes_create_resolve_reassign_and_delete() {
        let token = "correct-horse-battery-staple";
        let router = test_app_with(Some(token));

        let (status, _, _) = send(&router, Method::GET, "/api/v1/day-tags", None, None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);

        let (status, _, created) = send(
            &router,
            Method::POST,
            "/api/v1/day-tags",
            Some(json!({ "label": "  Week 1  ", "assignedDate": "2026-12-20" })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(created["label"], "Week 1");
        assert_eq!(created["assignedDate"], "2026-12-20");
        let tag_id = created["id"].as_str().expect("tag id");

        let (status, _, list) =
            send(&router, Method::GET, "/api/v1/day-tags", None, Some(token)).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(list.as_array().expect("tags").len(), 1);

        let (status, _, resolved) = send(
            &router,
            Method::GET,
            &format!("/api/v1/day-tags/{tag_id}"),
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(resolved["assignedDate"], "2026-12-20");

        // PATCH rename only keeps the assigned date; null clears it.
        let (status, _, renamed) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/day-tags/{tag_id}"),
            Some(json!({ "label": "Sunday" })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(renamed["label"], "Sunday");
        assert_eq!(renamed["assignedDate"], "2026-12-20");
        let (status, _, cleared) = send(
            &router,
            Method::PATCH,
            &format!("/api/v1/day-tags/{tag_id}"),
            Some(json!({ "assignedDate": null })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(cleared["assignedDate"].is_null());

        let (status, _, error) = send(
            &router,
            Method::POST,
            "/api/v1/day-tags",
            Some(json!({ "label": "x".repeat(81) })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&error, "validation");

        let (status, _, _) = send(
            &router,
            Method::DELETE,
            &format!("/api/v1/day-tags/{tag_id}"),
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        let (status, _, gone) = send(
            &router,
            Method::GET,
            &format!("/api/v1/day-tags/{tag_id}"),
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(gone.is_null());
    }

    #[tokio::test]
    async fn sync_endpoint_requires_auth_merges_lww_and_accepts_large_snapshots() {
        let token = "correct-horse-battery-staple";
        let router = test_app_with(Some(token));
        let empty = json!({ "tasks": [], "notes": [], "routines": [] });
        let (status, _, _) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(empty.clone()),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);

        let (status, _, merged) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(empty),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            merged,
            json!({
                "schemaVersion": 8,
                "tasks": [],
                "notes": [],
                "routines": [],
                "dayTags": [],
                "projects": [],
                "projectDependencies": []
            })
        );

        let task_id = Uuid::now_v7();
        let task = json!({
            "updatedAt": "2026-12-20T10:00:00.123Z",
            "createdAt": "2026-12-20T09:00:00.000Z",
            "deletedAt": null,
            "taskDate": "2026-12-20",
            "completedAt": null,
            "id": task_id,
            "routineId": null,
            "title": "Synced task",
            "notes": "from device A"
        });
        let snapshot = json!({
            "tasks": [task],
            "notes": [{
                "updatedAt": "2026-12-20T10:00:00.000Z",
                "createdAt": "2026-12-20T09:00:00.000Z",
                "deletedAt": null,
                "date": "2026-12-20",
                "body": "Synced note"
            }],
            "routines": []
        });
        let (status, _, merged) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(snapshot),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(merged["tasks"][0]["title"], "Synced task");
        assert_eq!(merged["notes"][0]["body"], "Synced note");

        // Newer edit wins; older edit is ignored (last-write-wins, symmetric).
        let mut newer = json!({
            "updatedAt": "2026-12-20T11:00:00.000Z",
            "createdAt": "2026-12-20T09:00:00.000Z",
            "deletedAt": null,
            "taskDate": "2026-12-20",
            "completedAt": "2026-12-20T11:00:00.000Z",
            "id": task_id,
            "routineId": null,
            "title": "Edited title",
            "notes": "from device A"
        });
        let (status, _, merged) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(json!({ "tasks": [newer], "notes": [], "routines": [] })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(merged["tasks"][0]["title"], "Edited title");
        newer["updatedAt"] = json!("2026-12-20T10:30:00.000Z");
        newer["title"] = json!("Stale title");
        let (_, _, merged) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(json!({ "tasks": [newer], "notes": [], "routines": [] })),
            Some(token),
        )
        .await;
        assert_eq!(merged["tasks"][0]["title"], "Edited title");

        // The server's ordinary reads see the merged day note + export task.
        let (status, _, notes) = send(
            &router,
            Method::GET,
            "/api/v1/notes/2026-12-20",
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(notes["body"], "Synced note");

        // Large sync snapshots (>128 KiB) are accepted by the sync route.
        let mut many = Vec::new();
        for index in 0..400u128 {
            let notes = "n".repeat(380);
            many.push(json!({
                "updatedAt": "2026-12-20T10:00:00.000Z",
                "createdAt": "2026-12-20T09:00:00.000Z",
                "deletedAt": null,
                "taskDate": "2026-12-20",
                "completedAt": null,
                "id": Uuid::from_u128(index + 100),
                "routineId": null,
                "title": format!("Bulk {index}"),
                "notes": notes
            }));
        }
        let (status, _, merged) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(json!({ "tasks": many, "notes": [], "routines": [] })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(merged["tasks"].as_array().expect("tasks").len() >= 400);

        // Invalid incoming rows are rejected with JSON validation errors.
        let (status, _, error) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(json!({
                "tasks": [{
                    "updatedAt": "2026-12-20T10:00:00.000Z",
                    "createdAt": "2026-12-20T09:00:00.000Z",
                    "deletedAt": null,
                    "taskDate": "2026-12-20",
                    "completedAt": null,
                    "id": task_id,
                    "routineId": null,
                    "title": "   ",
                    "notes": ""
                }],
                "notes": [],
                "routines": []
            })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");

        // Schema version mismatch is rejected clearly instead of mis-merging.
        let (status, _, error) = send(
            &router,
            Method::POST,
            "/api/v1/sync",
            Some(json!({
                "schemaVersion": 999,
                "tasks": [],
                "notes": [],
                "routines": []
            })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(error["code"], "validation");
        assert!(error["message"]
            .as_str()
            .expect("message")
            .contains("schema version"));
    }

    #[tokio::test]
    async fn backup_endpoint_exports_and_restores_snapshot_atomically() {
        let token = "correct-horse-battery-staple";
        let router = test_app_with(Some(token));

        // Auth is required for both backup routes.
        let (status, _, _) = send(&router, Method::GET, "/api/v1/backup", None, None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        let (status, _, _) = send(
            &router,
            Method::PUT,
            "/api/v1/backup",
            Some(json!({ "schemaVersion": 6, "tasks": [], "notes": [], "routines": [] })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);

        // Seed task + daily note + routine occurrence + day tag.
        let (status, _, created_task) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(
                json!({ "title": "Backup task", "notes": "Keep notes", "taskDate": "2026-12-20" }),
            ),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let task_id = created_task["id"].as_str().expect("task id").to_owned();
        let (status, _, _) = send(
            &router,
            Method::PUT,
            "/api/v1/notes/2026-12-20",
            Some(json!({ "body": "Backup daily note" })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let (status, _, created_tag) = send(
            &router,
            Method::POST,
            "/api/v1/day-tags",
            Some(json!({ "label": "Backup tag", "assignedDate": "2026-12-20" })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        assert_eq!(created_tag["label"], "Backup tag");

        let (status, _, backup) =
            send(&router, Method::GET, "/api/v1/backup", None, Some(token)).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(backup["schemaVersion"], 8);
        assert_eq!(backup["tasks"][0]["title"], "Backup task");
        assert_eq!(backup["notes"][0]["body"], "Backup daily note");
        assert_eq!(backup["dayTags"][0]["label"], "Backup tag");

        // Mutate server data after the backup: delete the task, add another,
        // and change the note.
        let (status, _, _) = send(
            &router,
            Method::DELETE,
            &format!("/api/v1/tasks/{task_id}"),
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        let (status, _, _) = send(
            &router,
            Method::POST,
            "/api/v1/tasks",
            Some(json!({ "title": "Extra task", "notes": "", "taskDate": "2026-12-19" })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::CREATED);
        let (status, _, _) = send(
            &router,
            Method::PUT,
            "/api/v1/notes/2026-12-20",
            Some(json!({ "body": "Changed note" })),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);

        // PUT backup restores the exported snapshot exactly.
        let (status, _, restored) = send(
            &router,
            Method::PUT,
            "/api/v1/backup",
            Some(backup.clone()),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(restored, backup);

        let (status, _, notes) = send(
            &router,
            Method::GET,
            "/api/v1/notes/2026-12-20",
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(notes["body"], "Backup daily note");

        let (status, _, tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-20",
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let tasks = tasks.as_array().expect("tasks");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0]["title"], "Backup task");
        assert_eq!(tasks[0]["notes"], "Keep notes");

        let (status, _, extra_tasks) = send(
            &router,
            Method::GET,
            "/api/v1/tasks?date=2026-12-19",
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(extra_tasks.as_array().expect("extra tasks").is_empty());

        let (status, _, tag) = send(
            &router,
            Method::GET,
            &format!(
                "/api/v1/day-tags/{}",
                created_tag["id"].as_str().expect("tag id")
            ),
            None,
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(tag["label"], "Backup tag");

        // Invalid rows and mismatched schemas return validation errors and
        // leave the restored database unchanged.
        let mut invalid = backup.clone();
        invalid["tasks"][0]["title"] = json!("   ");
        let (status, _, error) = send(
            &router,
            Method::PUT,
            "/api/v1/backup",
            Some(invalid),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&error, "validation");
        let mut mismatch = backup.clone();
        mismatch["schemaVersion"] = json!(999);
        let (status, _, error) = send(
            &router,
            Method::PUT,
            "/api/v1/backup",
            Some(mismatch),
            Some(token),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_error(&error, "validation");
        let (_, _, after) = send(&router, Method::GET, "/api/v1/backup", None, Some(token)).await;
        assert_eq!(after, backup);
    }
}
