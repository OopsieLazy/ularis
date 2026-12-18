//! # tabular-server
//!
//! A small self-hosted server that will:
//! 1. serve the built React UI (`apps/ui/dist`) to any browser on the LAN or
//!    internet, including phones as an installable PWA, and
//! 2. expose the `/api/v1/*` JSON API backed by `tabular-core`.
//!
//! Milestone 0 (this skeleton) only ships the health endpoint and static file
//! hosting. Task endpoints arrive in Milestone 3 and sync endpoints in
//! Milestone 5, as listed in `docs/roadmap.md`.

use std::path::PathBuf;

use axum::{http::StatusCode, response::IntoResponse, routing::get, Json, Router};
use serde::Serialize;
use tower_http::services::{ServeDir, ServeFile};

/// Response returned by `GET /api/v1/health`.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
    version: &'static str,
}

/// Build the complete server router.
///
/// `web_dir` is the folder containing the built UI (`index.html` and
/// `assets/`). Requests under `/api` always get JSON, never the SPA's
/// `index.html`. Every other path is served from `web_dir`; unknown paths fall
/// back to `index.html` with HTTP 200 so client-side routes survive a page
/// refresh. (`ServeDir::not_found_service` would force the fallback to 404,
/// which is why `.fallback(...)` is used here instead.)
pub fn app(web_dir: PathBuf) -> Router {
    let index_file = web_dir.join("index.html");
    let static_files = ServeDir::new(web_dir).fallback(ServeFile::new(index_file));

    let api = Router::new()
        .route("/v1/health", get(health))
        .fallback(api_not_found);

    Router::new()
        .nest("/api", api)
        .fallback_service(static_files)
}

async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        service: "tabular-server",
        version: env!("CARGO_PKG_VERSION"),
    })
}

/// JSON 404 for unknown API routes so clients never try to parse HTML as JSON.
async fn api_not_found() -> impl IntoResponse {
    (
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "not_found" })),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::Request,
    };
    use tower::ServiceExt;

    fn test_request(uri: &str) -> Request<Body> {
        Request::builder()
            .uri(uri)
            .body(Body::empty())
            .expect("build request")
    }

    async fn body_text(response: axum::response::Response) -> String {
        let bytes = to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("read body");
        String::from_utf8(bytes.to_vec()).expect("body is utf-8")
    }

    #[tokio::test]
    async fn health_endpoint_reports_ok() {
        let router = app(PathBuf::from("web-dir-that-does-not-exist"));

        let response = router
            .oneshot(test_request("/api/v1/health"))
            .await
            .expect("request should complete");

        assert_eq!(response.status(), StatusCode::OK);

        let body = body_text(response).await;
        let json: serde_json::Value = serde_json::from_str(&body).expect("health returns JSON");
        assert_eq!(json["status"], "ok");
        assert_eq!(json["service"], "tabular-server");
        assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
    }

    #[tokio::test]
    async fn unknown_api_routes_return_json_404() {
        let router = app(PathBuf::from("web-dir-that-does-not-exist"));

        let response = router
            .oneshot(test_request("/api/v1/does-not-exist"))
            .await
            .expect("request should complete");

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        let json: serde_json::Value =
            serde_json::from_str(&body_text(response).await).expect("404 body is JSON");
        assert_eq!(json["error"], "not_found");
    }

    #[tokio::test]
    async fn serves_the_spa_index_for_client_side_routes() {
        // A unique throwaway folder avoids conflicts between parallel test runs.
        let web_dir =
            std::env::temp_dir().join(format!("tabular-server-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&web_dir);
        std::fs::create_dir_all(&web_dir).expect("create temp web dir");
        std::fs::write(
            web_dir.join("index.html"),
            "<!doctype html><title>Tabular test shell</title>",
        )
        .expect("write temp index");

        let response = app(web_dir.clone())
            .oneshot(test_request("/some/client/route"))
            .await
            .expect("request should complete");

        assert_eq!(response.status(), StatusCode::OK);
        assert!(body_text(response).await.contains("Tabular test shell"));

        std::fs::remove_dir_all(&web_dir).expect("clean up temp web dir");
    }
}
