//! Entry point for the self-hosted Tabular server.
//!
//! Configuration comes from environment variables (no CLI parser needed yet):
//! - `TABULAR_BIND`    address to listen on (default `127.0.0.1:4173`)
//! - `TABULAR_DB_PATH` SQLite file to open/create (default `tabular.db`)
//! - `TABULAR_WEB_DIR` folder with the built UI (default `apps/ui/dist`)
//! - `RUST_LOG`        optional log filter, e.g. `tabular_server=debug`
//!
//! Binding to `127.0.0.1` keeps the server private to the host machine until
//! the owner deliberately opts into LAN access in Milestone 3.

use std::{env, net::SocketAddr, path::PathBuf};

use tabular_core::Database;
use tracing_subscriber::EnvFilter;

/// Read an environment variable, falling back to a default when unset or blank.
fn env_or(name: &str, default: &str) -> String {
    env::var(name)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| default.to_owned())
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

    // Open and migrate the database once at startup so a broken path or schema
    // fails loudly now instead of on the first request. The value is kept alive
    // for the lifetime of the server; Milestone 3 will share it with handlers.
    let _database = Database::open(&db_path)?;

    let listener = tokio::net::TcpListener::bind(bind).await?;
    tracing::info!(%bind, db = %db_path.display(), web = %web_dir.display(), "Tabular server listening");

    axum::serve(listener, tabular_server::app(web_dir)).await?;
    Ok(())
}
