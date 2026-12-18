//! Typed errors for `tabular-core`.
//!
//! Shells (Tauri commands or HTTP handlers) translate these errors into their
//! own transport format. Nothing in the core panics on bad user input or I/O.

use thiserror::Error;

/// Everything that can go wrong inside the core crate.
#[derive(Debug, Error)]
pub enum CoreError {
    /// SQLite returned an error while running a query or opening a file.
    #[error("database error: {0}")]
    Database(#[from] rusqlite::Error),

    /// One of the numbered migrations failed; the transaction was rolled back.
    #[error("migration '{name}' (version {version}) failed: {source}")]
    Migration {
        /// Human-readable migration name, e.g. `initial_schema`.
        name: &'static str,
        /// Migration number from the filename, e.g. `1` for `0001_*.sql`.
        version: u32,
        /// The underlying SQLite error.
        #[source]
        source: rusqlite::Error,
    },

    /// The database was written by a newer build than the one running now.
    /// Refusing to continue protects data from being silently misread.
    #[error("database schema version {found} is newer than this build supports ({supported})")]
    UnsupportedSchema {
        /// Schema version found in the database.
        found: u32,
        /// Highest schema version known to this build.
        supported: u32,
    },
}
