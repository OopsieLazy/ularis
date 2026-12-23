//! Entry point for the self-hosted Ularis server.
//!
//! Configuration comes from environment variables (no CLI parser needed):
//! - `ULARIS_BIND`       address to listen on (default `127.0.0.1:4173`)
//! - `ULARIS_DB_PATH`    SQLite file to open/create (default `ularis.db`)
//! - `ULARIS_WEB_DIR`    folder with the built UI/PWA (default `apps/ui/dist`)
//! - `ULARIS_AUTH_TOKEN` optional access token (>= 16 chars after trimming),
//!   **required** when binding to a non-loopback address. When set,
//!   `/api/v1/*` (except `/health`) requires `Authorization: Bearer <token>`.
//! - `ULARIS_BACKUP_DIR` optional folder for automatic JSON server backups
//!   (disabled when unset). `ULARIS_BACKUP_INTERVAL_HOURS` default 24 (1..=168),
//!   `ULARIS_BACKUP_KEEP` default 7 (1..=365).
//! - `RUST_LOG` optional log filter, e.g. `ularis_server=debug`
//!
//! Safety rule: the server refuses to start on a non-loopback address unless an
//! access token is configured. Binding to `127.0.0.1` stays frictionless for
//! local use but is not reachable from a phone. For LAN/phone access, set a
//! long random token and put HTTPS in front (see `docs/hosting.md`).

use std::{env, net::SocketAddr, path::PathBuf};

use tracing_subscriber::EnvFilter;
use ularis_core::Database;
use ularis_server::{app, backup_config_from_env, start_backup_scheduler, AppState};

/// Read a non-blank environment variable, if set.
fn env_lookup(name: &str) -> Option<String> {
    env::var(name).ok().filter(|value| !value.trim().is_empty())
}

/// Pick the primary env var, then the legacy working-name env var, then a
/// default. The bool reports whether the legacy variable supplied the value so
/// callers can print a one-line deprecation note.
fn pick_env<F: Fn(&str) -> Option<String>>(
    lookup: &F,
    name: &str,
    legacy_name: &str,
    default: &str,
) -> (String, bool) {
    if let Some(value) = lookup(name) {
        (value, false)
    } else if let Some(value) = lookup(legacy_name) {
        (value, true)
    } else {
        (default.to_owned(), false)
    }
}

fn warn_legacy(legacy_name: &str, replacement: &str) {
    eprintln!("[ularis-server] {legacy_name} is deprecated; set {replacement} instead.");
}

/// Print a configuration error and exit with a non-zero status.
fn fail_config(message: &str) -> ! {
    eprintln!("[ularis-server] configuration error: {message}");
    std::process::exit(2);
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let lookup = env_lookup;
    let (bind_text, legacy_bind) =
        pick_env(&lookup, "ULARIS_BIND", "TABULAR_BIND", "127.0.0.1:4173");
    if legacy_bind {
        warn_legacy("TABULAR_BIND", "ULARIS_BIND");
    }
    let bind: SocketAddr = bind_text.parse()?;

    // Explicit env path wins (new name first, legacy working-name fallback).
    // With no env path, use ularis.db unless only a legacy tabular.db exists in
    // the working directory, in which case keep using that database so an
    // existing server data file is never silently ignored.
    let (db_env, legacy_db_env) = pick_env(&lookup, "ULARIS_DB_PATH", "TABULAR_DB_PATH", "");
    let db_path = if db_env.is_empty() {
        let new_default = PathBuf::from("ularis.db");
        let legacy_default = PathBuf::from("tabular.db");
        if !new_default.exists() && legacy_default.exists() {
            eprintln!(
                "[ularis-server] using legacy tabular.db; rename it to ularis.db or set ULARIS_DB_PATH"
            );
            legacy_default
        } else {
            new_default
        }
    } else {
        if legacy_db_env {
            warn_legacy("TABULAR_DB_PATH", "ULARIS_DB_PATH");
        }
        PathBuf::from(db_env)
    };

    let (web_text, legacy_web) =
        pick_env(&lookup, "ULARIS_WEB_DIR", "TABULAR_WEB_DIR", "apps/ui/dist");
    if legacy_web {
        warn_legacy("TABULAR_WEB_DIR", "ULARIS_WEB_DIR");
    }
    let web_dir = PathBuf::from(web_text);

    let (token_text, legacy_token) =
        pick_env(&lookup, "ULARIS_AUTH_TOKEN", "TABULAR_AUTH_TOKEN", "");
    if legacy_token {
        warn_legacy("TABULAR_AUTH_TOKEN", "ULARIS_AUTH_TOKEN");
    }
    let auth_token = if token_text.is_empty() {
        None
    } else {
        Some(token_text)
    };

    let backup_config = match backup_config_from_env(&lookup) {
        Ok(config) => config,
        Err(message) => fail_config(&message),
    };

    // Hard safety gate: never expose the API to a network interface without a
    // token. Loopback-only use is allowed without one for local convenience.
    if auth_token.is_none() && !bind.ip().is_loopback() {
        fail_config(&format!(
            "refusing to listen on non-loopback address {bind} without ULARIS_AUTH_TOKEN. \
             Set a random token of at least 16 characters, or bind to 127.0.0.1 for local-only use."
        ));
    }

    let database = match Database::open(&db_path) {
        Ok(database) => database,
        Err(error) => {
            eprintln!(
                "[ularis-server] could not open database {}: {error}. Restore from a backup or see docs/hosting.md (Backups and restore).",
                db_path.display()
            );
            std::process::exit(2);
        }
    };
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
        "Ularis server listening"
    );

    if let Some(config) = backup_config {
        tracing::info!(
            directory = %config.directory.display(),
            interval_hours = config.interval.as_secs() / 3600,
            retention = config.retention,
            "scheduled server backups enabled"
        );
        start_backup_scheduler(state.clone(), config);
    }

    axum::serve(listener, app(state, web_dir)).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::pick_env;

    #[test]
    fn env_prefers_new_name_then_legacy_name_then_default() {
        let new_lookup = |name: &str| (name == "ULARIS_AUTH_TOKEN").then(|| "new-token".to_owned());
        assert_eq!(
            pick_env(&new_lookup, "ULARIS_AUTH_TOKEN", "TABULAR_AUTH_TOKEN", ""),
            ("new-token".to_owned(), false)
        );

        let old_lookup =
            |name: &str| (name == "TABULAR_AUTH_TOKEN").then(|| "old-token".to_owned());
        assert_eq!(
            pick_env(&old_lookup, "ULARIS_AUTH_TOKEN", "TABULAR_AUTH_TOKEN", ""),
            ("old-token".to_owned(), true)
        );

        let empty_lookup = |_name: &str| None;
        assert_eq!(
            pick_env(
                &empty_lookup,
                "ULARIS_BIND",
                "TABULAR_BIND",
                "127.0.0.1:4173"
            ),
            ("127.0.0.1:4173".to_owned(), false)
        );
    }
}
