//! Entry point for the self-hosted Tabular server.
//!
//! Configuration comes from environment variables (no CLI parser needed):
//! - `TABULAR_BIND`       address to listen on (default `127.0.0.1:4173`)
//! - `TABULAR_DB_PATH`    SQLite file to open/create (default `tabular.db`)
//! - `TABULAR_WEB_DIR`    folder with the built UI/PWA (default `apps/ui/dist`)
//! - `TABULAR_AUTH_TOKEN` optional access token (≥ 16 chars after trimming),
//!   **required** when binding to a non-loopback address. When set,
//!   `/api/v1/*` (except `/health`) requires `Authorization: Bearer <token>`.
//! - `RUST_LOG` optional log filter, e.g. `tabular_server=debug`
//!
//! Safety rule: the server refuses to start on a non-loopback address unless an
//! access token is configured. Binding to `127.0.0.1` stays frictionless for
//! local use but is not reachable from a phone. For LAN/phone access, set a
//! long random token and put HTTPS in front (see `docs/hosting.md`).

use std::{env, net::SocketAddr, path::PathBuf};

use tabular_core::Database;
use tabular_server::{app, AppState};
use tracing_subscriber::EnvFilter;

/// Read an environment variable, falling back to a default when unset or blank.
fn env_or(name: &str, default: &str) -> String {
    env::var(name)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| default.to_owned())
}

/// Print a configuration error and exit with a non-zero status.
fn fail_config(message: &str) -> ! {
    eprintln!("[tabular-server] configuration error: {message}");
    std::process::exit(2);
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let bind: SocketAddr = env_or("TABULAR_BIND", "127.0.0.1:4173").parse()?;
    let db_path = PathBuf::from(env_or("TABULAR_DB_PATH", "tabular.db"));
    let web_dir = PathBuf::from(env_or("TABULAR_WEB_DIR", "apps/ui/dist"));
    let auth_token = env::var("TABULAR_AUTH_TOKEN")
        .ok()
        .filter(|value| !value.trim().is_empty());

    // Hard safety gate: never expose the API to a network interface without a
    // token. Loopback-only use is allowed without one for local convenience.
    if auth_token.is_none() && !bind.ip().is_loopback() {
        fail_config(&format!(
            "refusing to listen on non-loopback address {bind} without TABULAR_AUTH_TOKEN. \
             Set a random token of at least 16 characters, or bind to 127.0.0.1 for local-only use."
        ));
    }

    let database = Database::open(&db_path)?;
    let state = match AppState::new(database, auth_token) {
        Ok(state) => state,
        Err(message) => fail_config(&message),
    };
    let auth_required = state.auth_required();

    let listener = tokio::net::TcpListener::bind(bind).await?;
    tracing::info!(
        %bind,
        db = %db_path.display(),
        web = %web_dir.display(),
        auth_required,
        "Tabular server listening"
    );

    axum::serve(listener, app(state, web_dir)).await?;
    Ok(())
}
