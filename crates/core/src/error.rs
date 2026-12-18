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

    /// User input broke a domain rule. The message is safe to show to the user.
    #[error("{0}")]
    Validation(String),

    /// The requested row does not exist (or has been soft-deleted).
    #[error("{entity} not found: {id}")]
    NotFound {
        /// Human-readable entity name, e.g. `task`.
        entity: &'static str,
        /// Identifier that was looked up.
        id: String,
    },

    /// Data already in the database could not be parsed (for example a
    /// hand-edited row with an impossible date). We surface this instead of
    /// silently dropping the row.
    #[error("stored data is invalid: {0}")]
    CorruptData(String),
}
