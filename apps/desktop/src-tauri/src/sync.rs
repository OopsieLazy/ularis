//! Desktop sync settings + HTTP client (ADR 0014 phase 2).
//!
//! The owner approved reusing the server access token and a direct Rust
//! `reqwest` client in the desktop crate (the JS/Tauri capability list stays
//! unchanged). Settings live in app data (`sync-settings.json`) and include the
//! server URL, token, device name, and the fingerprint of the last merged
//! snapshot so local changes can be detected without a schema migration.
//! Sync is always a full-snapshot merge through `POST {server}/api/v1/sync`:
//! local rows export -> server merges last-write-wins -> returned canonical
//! snapshot merges into the local DB. Failures never block local logging.

use std::fs;
use std::path::Path;
use std::time::Duration;

use chrono::{SecondsFormat, Utc};
use reqwest::{Client, StatusCode, Url};
use serde::{Deserialize, Serialize};
use ularis_core::{Database, SyncSnapshot};
use ularis_server::MIN_TOKEN_LENGTH;

use crate::{AppState, CommandError};

const SETTINGS_FILE: &str = "sync-settings.json";

/// Persisted desktop sync settings. The token is stored locally only (mode 600
/// on Unix) and is never logged or bundled into the app.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StoredSyncSettings {
    #[serde(default)]
    server_url: String,
    #[serde(default)]
    token: String,
    #[serde(default)]
    device_name: String,
    #[serde(default)]
    last_synced_at: Option<String>,
    #[serde(default)]
    last_synced_fingerprint: Option<String>,
}

/// Settings + derived status shown in the desktop Sync dialog.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncInfo {
    pub configured: bool,
    pub server_url: String,
    pub token: String,
    pub device_name: String,
    pub last_synced_at: Option<String>,
    pub pending: bool,
}

/// Result of one sync attempt. Network/auth/server failures are returned as
/// `Ok(SyncOutcome)` with `status` `"offline"` or `"error"` so the UI can show
/// calm status without treating local logging as broken.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncOutcome {
    pub status: &'static str,
    pub message: String,
    pub last_synced_at: Option<String>,
    pub pending: bool,
    pub tasks: usize,
    pub notes: usize,
    pub routines: usize,
}

fn default_device_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .map(|name| name.trim().to_owned())
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| "This PC".to_owned())
}

fn unconfigured_info() -> SyncInfo {
    SyncInfo {
        configured: false,
        server_url: String::new(),
        token: String::new(),
        device_name: default_device_name(),
        last_synced_at: None,
        pending: false,
    }
}

fn load_settings(data_dir: &Path) -> Result<Option<StoredSyncSettings>, CommandError> {
    let path = data_dir.join(SETTINGS_FILE);
    if !path.exists() {
        return Ok(None);
    }
    let bytes = fs::read(&path).map_err(|error| {
        eprintln!("[ularis] could not read sync settings: {error}");
        CommandError::new(
            "storage",
            "Ularis could not read the sync settings on this PC.",
        )
    })?;
    let settings: StoredSyncSettings = serde_json::from_slice(&bytes).map_err(|error| {
        eprintln!("[ularis] sync settings file is invalid: {error}");
        CommandError::new(
            "storage",
            "The sync settings file on this PC is invalid. Save the settings again to replace it.",
        )
    })?;
    Ok(Some(settings))
}

fn save_settings(data_dir: &Path, settings: &StoredSyncSettings) -> Result<(), CommandError> {
    let bytes = serde_json::to_vec_pretty(settings).map_err(|error| {
        eprintln!("[ularis] could not serialize sync settings: {error}");
        CommandError::storage()
    })?;
    let path = data_dir.join(SETTINGS_FILE);
    crate::write_private_file(&path, &bytes).map_err(|error| {
        eprintln!("[ularis] could not write sync settings: {error}");
        CommandError::storage()
    })?;
    Ok(())
}

fn validate_settings(
    server_url: &str,
    token: &str,
    device_name: &str,
) -> Result<(String, String, String), CommandError> {
    let raw_url = server_url.trim();
    let parsed = Url::parse(raw_url).map_err(|_| {
        CommandError::validation("Enter a server URL starting with http:// or https://.")
    })?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(CommandError::validation(
            "The server URL must start with http:// or https://.",
        ));
    }
    if parsed.host_str().is_none() {
        return Err(CommandError::validation(
            "The server URL needs a host name or IP address.",
        ));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(CommandError::validation(
            "Do not put a user name or password in the server URL.",
        ));
    }
    if parsed.query().is_some() || parsed.fragment().is_some() {
        return Err(CommandError::validation(
            "The server URL cannot include a query string or # fragment.",
        ));
    }
    let normalized_url = parsed.as_str().trim_end_matches('/').to_owned();

    let trimmed_token = token.trim();
    if trimmed_token.chars().count() < MIN_TOKEN_LENGTH {
        return Err(CommandError::validation(format!(
            "The access token must be at least {MIN_TOKEN_LENGTH} characters long."
        )));
    }
    if trimmed_token
        .chars()
        .any(|character| character.is_whitespace() || character.is_control())
    {
        return Err(CommandError::validation(
            "The access token cannot contain spaces or line breaks.",
        ));
    }

    let trimmed_name = device_name.trim();
    if trimmed_name.chars().count() > 80 {
        return Err(CommandError::validation(
            "Device name must be 80 characters or fewer.",
        ));
    }
    let normalized_name = if trimmed_name.is_empty() {
        default_device_name()
    } else {
        trimmed_name.to_owned()
    };

    Ok((normalized_url, trimmed_token.to_owned(), normalized_name))
}

fn sync_endpoint(server_url: &str) -> Result<Url, CommandError> {
    Url::parse(&format!("{}/api/v1/sync", server_url.trim_end_matches('/'))).map_err(|_| {
        CommandError::validation("The saved server URL is not valid. Update it in Sync settings.")
    })
}

/// Stable FNV-1a fingerprint over canonical snapshot JSON (rows already sorted).
fn snapshot_fingerprint(snapshot: &SyncSnapshot) -> Result<String, CommandError> {
    let bytes = serde_json::to_vec(snapshot).map_err(|error| {
        eprintln!("[ularis] could not fingerprint sync snapshot: {error}");
        CommandError::storage()
    })?;
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in bytes {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    Ok(format!("{hash:016x}"))
}

fn stored_info(stored: &StoredSyncSettings, pending: bool) -> SyncInfo {
    SyncInfo {
        configured: !stored.server_url.trim().is_empty(),
        server_url: stored.server_url.clone(),
        token: stored.token.clone(),
        device_name: if stored.device_name.trim().is_empty() {
            default_device_name()
        } else {
            stored.device_name.clone()
        },
        last_synced_at: stored.last_synced_at.clone(),
        pending,
    }
}

fn pending_for(db: &Database, stored: &StoredSyncSettings) -> Result<bool, CommandError> {
    let snapshot = db.export_sync_snapshot()?;
    let fingerprint = snapshot_fingerprint(&snapshot)?;
    Ok(stored.last_synced_fingerprint.as_deref() != Some(fingerprint.as_str()))
}

fn snapshot_counts(snapshot: &SyncSnapshot) -> (usize, usize, usize) {
    (
        snapshot.tasks.len(),
        snapshot.notes.len(),
        snapshot.routines.len(),
    )
}

/// Read persisted sync settings and whether local data differs from the last
/// successful sync. Returns unconfigured defaults when no file exists yet.
pub fn get_sync_info(state: &AppState) -> Result<SyncInfo, CommandError> {
    let Some(stored) = load_settings(&state.data_dir)? else {
        return Ok(unconfigured_info());
    };
    if stored.server_url.trim().is_empty() {
        return Ok(unconfigured_info());
    }
    let pending = {
        let db = state.lock()?;
        pending_for(&db, &stored)?
    };
    Ok(stored_info(&stored, pending))
}

/// Validate and persist sync settings. Saving resets the last-synced
/// fingerprint so the next sync (manual or automatic) sends the full snapshot.
pub fn save_sync_settings(
    state: &AppState,
    server_url: &str,
    token: &str,
    device_name: &str,
) -> Result<SyncInfo, CommandError> {
    let (server_url, token, device_name) = validate_settings(server_url, token, device_name)?;
    let stored = StoredSyncSettings {
        server_url,
        token,
        device_name,
        last_synced_at: None,
        last_synced_fingerprint: None,
    };
    save_settings(&state.data_dir, &stored)?;
    Ok(stored_info(&stored, true))
}

/// Run one full-snapshot sync against the configured server.
///
/// Every call performs the network round-trip, including the automatic 30 s /
/// focus / online triggers. There is deliberately no "skip when local data is
/// unchanged" shortcut: additions made on another device (for example a phone
/// over Tailscale writing to the server) do not change this device's local
/// fingerprint, so skipping would never pull them. The snapshot is small and
/// the server merge is idempotent, so always syncing is the correct trade.
pub async fn run_sync(state: &AppState) -> Result<SyncOutcome, CommandError> {
    let Some(stored) = load_settings(&state.data_dir)? else {
        return Err(CommandError::validation(
            "Add a sync server in Sync settings first.",
        ));
    };
    if stored.server_url.trim().is_empty() {
        return Err(CommandError::validation(
            "Add a sync server in Sync settings first.",
        ));
    }
    let endpoint = sync_endpoint(&stored.server_url)?;
    let local_snapshot = {
        let db = state.lock()?;
        db.export_sync_snapshot()?
    };
    let (tasks, notes, routines) = snapshot_counts(&local_snapshot);

    let offline = |message: &str| SyncOutcome {
        status: "offline",
        message: message.to_owned(),
        last_synced_at: stored.last_synced_at.clone(),
        pending: true,
        tasks,
        notes,
        routines,
    };
    let error = |message: String| SyncOutcome {
        status: "error",
        message,
        last_synced_at: stored.last_synced_at.clone(),
        pending: true,
        tasks,
        notes,
        routines,
    };

    // Never follow redirects: the bearer token must only go to the exact
    // configured server URL (prevents redirect-based token forwarding/SSRF).
    let client = match Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
    {
        Ok(client) => client,
        Err(client_error) => {
            eprintln!("[ularis] could not build sync HTTP client: {client_error}");
            return Ok(error("Could not set up the sync connection.".to_owned()));
        }
    };
    let mut request = client
        .post(endpoint)
        .header(reqwest::header::ACCEPT, "application/json")
        .json(&local_snapshot);
    if !stored.token.trim().is_empty() {
        request = request.bearer_auth(stored.token.trim());
    }
    let response = match request.send().await {
        Ok(response) => response,
        Err(send_error) => {
            eprintln!(
                "[ularis] sync request could not reach the server (timeout={}, connect={})",
                send_error.is_timeout(),
                send_error.is_connect()
            );
            return Ok(offline(
                "Could not reach the sync server. Local changes are saved; retry when it is back.",
            ));
        }
    };
    let status = response.status();
    if status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN {
        return Ok(error(
            "The sync server rejected the access token. Check the token in Sync settings."
                .to_owned(),
        ));
    }
    if status == StatusCode::PAYLOAD_TOO_LARGE {
        return Ok(error(
            "The sync data is larger than the server accepts (4 MB limit).".to_owned(),
        ));
    }
    if status == StatusCode::TOO_MANY_REQUESTS {
        return Ok(error(
            "The sync server is rate-limiting attempts. Wait a minute and try again.".to_owned(),
        ));
    }
    if !status.is_success() {
        return Ok(error(format!(
            "The sync server could not merge the data (HTTP {}).",
            status.as_u16()
        )));
    }
    let merged: SyncSnapshot = match response.json().await {
        Ok(snapshot) => snapshot,
        Err(parse_error) => {
            eprintln!("[ularis] sync response was not valid snapshot JSON: {parse_error}");
            return Ok(error(
                "The sync server returned an unexpected response. Check that the URL points to Ularis."
                    .to_owned(),
            ));
        }
    };
    let merged = merged.sorted();

    let (local_fingerprint, counts) = {
        let mut db = state.lock()?;
        db.merge_sync_snapshot(&merged)?;
        let stored_snapshot = db.export_sync_snapshot()?;
        let fingerprint = snapshot_fingerprint(&stored_snapshot)?;
        (fingerprint, snapshot_counts(&stored_snapshot))
    };
    let synced_at = Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true);
    let mut next = stored.clone();
    next.last_synced_at = Some(synced_at.clone());
    next.last_synced_fingerprint = Some(local_fingerprint);
    save_settings(&state.data_dir, &next)?;
    Ok(SyncOutcome {
        status: "synced",
        message: "Synced with the server.".to_owned(),
        last_synced_at: Some(synced_at),
        pending: false,
        tasks: counts.0,
        notes: counts.1,
        routines: counts.2,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    fn temp_dir(label: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("ularis-sync-{label}-{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    #[test]
    fn settings_validate_normalize_and_persist() {
        let dir = temp_dir("settings");
        assert!(load_settings(&dir).expect("missing file").is_none());
        let (url, token, name) = validate_settings(
            "  https://apps.example.com/ularis/ ",
            "  0123456789abcdef  ",
            "  My PC  ",
        )
        .expect("valid settings");
        assert_eq!(url, "https://apps.example.com/ularis");
        assert_eq!(token, "0123456789abcdef");
        assert_eq!(name, "My PC");
        assert_eq!(
            sync_endpoint(&url).expect("endpoint").as_str(),
            "https://apps.example.com/ularis/api/v1/sync"
        );

        assert_eq!(
            validate_settings("ftp://host", "0123456789abcdef", "PC")
                .expect_err("bad scheme")
                .code,
            "validation"
        );
        assert!(validate_settings("https://user:pass@host", "0123456789abcdef", "PC").is_err());
        assert!(validate_settings("https://host?x=1", "0123456789abcdef", "PC").is_err());
        assert!(validate_settings("https://host", "short", "PC").is_err());
        assert!(validate_settings("https://host", "has space 12345678", "PC").is_err());
        assert!(validate_settings("https://host", "0123456789abcdef", &"x".repeat(81)).is_err());

        let stored = StoredSyncSettings {
            server_url: url.clone(),
            token: token.clone(),
            device_name: name.clone(),
            last_synced_at: None,
            last_synced_fingerprint: None,
        };
        save_settings(&dir, &stored).expect("save settings");
        let reloaded = load_settings(&dir)
            .expect("reload settings")
            .expect("settings exist");
        assert_eq!(reloaded.server_url, url);
        assert_eq!(reloaded.token, token);
        assert_eq!(reloaded.device_name, name);
    }

    #[test]
    fn fingerprint_changes_when_local_snapshot_changes() {
        let mut db = Database::open_in_memory().expect("memory db");
        let before = snapshot_fingerprint(&db.export_sync_snapshot().expect("before"))
            .expect("fingerprint before");
        assert_eq!(
            before,
            snapshot_fingerprint(&db.export_sync_snapshot().expect("again")).expect("again")
        );
        db.create_task(
            "Sync me",
            "",
            chrono::NaiveDate::from_ymd_opt(2026, 12, 20).expect("date"),
        )
        .expect("create task");
        let after = snapshot_fingerprint(&db.export_sync_snapshot().expect("after"))
            .expect("fingerprint after");
        assert_ne!(before, after);
    }

    #[tokio::test]
    async fn sync_roundtrip_reaches_real_server_and_merges_both_ways() {
        let desktop_dir = temp_dir("desktop");
        let server_dir = temp_dir("server");
        let token = "test-sync-token-0123456789";
        let server_db = Database::open(server_dir.join("server.db")).expect("server db");
        let server_state =
            ularis_server::AppState::new(server_db, Some(token.to_owned())).expect("state");
        // A path with a missing index simply falls back to normal 404 handling
        // for non-API requests; /api/v1/sync works independently.
        let router = ularis_server::app(server_state, server_dir.join("web"));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind test server");
        let port = listener.local_addr().expect("local addr").port();
        let server_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, router).await;
        });

        let dir = temp_dir("app");
        let db = Database::open(desktop_dir.join("desktop.db")).expect("desktop db");
        let state = AppState {
            db: std::sync::Mutex::new(db),
            phone_host: std::sync::Mutex::new(None),
            data_dir: dir.clone(),
            db_path: desktop_dir.join("desktop.db"),
            web_dir: None,
        };
        let base = format!("http://127.0.0.1:{port}/");
        let info = save_sync_settings(&state, &base, token, "Test PC").expect("save settings");
        assert!(info.configured && info.pending);
        {
            let mut db = state.lock().expect("lock");
            db.create_task(
                "Desktop task",
                "",
                chrono::NaiveDate::from_ymd_opt(2026, 12, 20).expect("date"),
            )
            .expect("desktop task");
        }
        let outcome = run_sync(&state).await.expect("first sync");
        assert_eq!(outcome.status, "synced");
        assert!(!outcome.pending);
        assert_eq!(outcome.tasks, 1);
        let info = get_sync_info(&state).expect("info after sync");
        assert!(!info.pending);
        assert!(info.last_synced_at.is_some());

        // Regression: an addition made on another device (phone PWA over
        // Tailscale writing straight to the server) changes only server state.
        // Local data is unchanged, yet automatic sync must still pull it.
        let date = chrono::NaiveDate::from_ymd_opt(2026, 12, 20).expect("date");
        {
            let mut server_writer = Database::open(server_dir.join("server.db")).expect("phone db");
            server_writer
                .create_task("Phone-added task", "", date)
                .expect("phone task");
        }
        let before_auto = get_sync_info(&state).expect("info before auto");
        assert!(!before_auto.pending);
        let auto = run_sync(&state).await.expect("auto sync pulls phone task");
        assert_eq!(auto.status, "synced");
        assert_eq!(auto.tasks, 2, "remote-only addition must be pulled");
        assert!(!auto.pending);
        {
            let db = state.lock().expect("lock");
            let tasks = db.list_tasks(date).expect("local tasks");
            assert!(
                tasks.iter().any(|task| task.title == "Phone-added task"),
                "phone addition missing from local desktop DB"
            );
        }

        // Wrong token reports an error outcome and keeps local pending.
        save_sync_settings(&state, &base, "wrong-token-0123456789", "Test PC")
            .expect("save bad token");
        let rejected = run_sync(&state).await.expect("bad token outcome");
        assert_eq!(rejected.status, "error");
        assert!(rejected.message.contains("token"));
        assert!(rejected.pending);

        // Save correct settings again and sync to prove the roundtrip is
        // idempotent after a failed auth attempt.
        save_sync_settings(&state, &base, token, "Test PC").expect("save good token");
        let converged = run_sync(&state).await.expect("second sync");
        assert_eq!(converged.status, "synced");
        assert_eq!(converged.tasks, 2);
        assert!(!converged.pending);

        // A wrong URL yields an offline outcome instead of crashing.
        save_sync_settings(&state, "http://127.0.0.1:1/", token, "Test PC")
            .expect("save unreachable");
        let offline = run_sync(&state).await.expect("offline outcome");
        assert_eq!(offline.status, "offline");
        assert!(offline.pending);

        server_handle.abort();
    }

    #[tokio::test]
    async fn sync_rejects_redirects_without_following_them() {
        let dir = temp_dir("redirect");
        let db = Database::open(dir.join("desktop.db")).expect("desktop db");
        let state = AppState {
            db: std::sync::Mutex::new(db),
            phone_host: std::sync::Mutex::new(None),
            data_dir: dir.clone(),
            db_path: dir.join("desktop.db"),
            web_dir: None,
        };
        let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("bind redirect server");
        let port = listener.local_addr().expect("addr").port();
        let server = std::thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                use std::io::{Read, Write};
                let mut buffer = [0u8; 2048];
                let _ = stream.read(&mut buffer);
                let _ = stream.write_all(
                    b"HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:1/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                );
            }
        });
        save_sync_settings(
            &state,
            &format!("http://127.0.0.1:{port}/"),
            "0123456789abcdef",
            "Test PC",
        )
        .expect("save settings");
        let outcome = run_sync(&state).await.expect("redirect outcome");
        assert_eq!(outcome.status, "error");
        assert!(outcome.message.contains("HTTP 302"));
        assert!(outcome.pending);
        server.join().expect("redirect server thread");
    }
}
