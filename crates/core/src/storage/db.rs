//! Opening and preparing a SQLite database.
//!
//! `Database::open` is the only entry point shells need. It configures the
//! connection, then applies every pending migration in order, so callers can
//! never forget a schema step.

use std::path::Path;
use std::time::Duration;

use rusqlite::Connection;

use crate::error::CoreError;

use super::migrations::migrate;

/// An open, migrated SQLite database.
///
/// The connection is owned by this struct. Repository methods (for example
/// `create_task`, `list_tasks`, and `list_day_summaries` in `task_repo.rs`)
/// are implemented on `Database` so callers never run SQL themselves.
pub struct Database {
    /// `pub(super)` lets sibling storage modules reuse the connection without
    /// exposing it outside `tabular-core`.
    pub(super) conn: Connection,
}

impl Database {
    /// Open (or create) a database file and bring its schema up to date.
    pub fn open(path: impl AsRef<Path>) -> Result<Self, CoreError> {
        let mut conn = Connection::open(path)?;
        prepare_connection(&conn)?;
        migrate(&mut conn)?;
        Ok(Self { conn })
    }

    /// Open a private in-memory database. Intended for tests and throwaway
    /// previews; all data disappears when the value is dropped.
    pub fn open_in_memory() -> Result<Self, CoreError> {
        let mut conn = Connection::open_in_memory()?;
        prepare_connection(&conn)?;
        migrate(&mut conn)?;
        Ok(Self { conn })
    }

    /// Schema version currently recorded in the database (`PRAGMA user_version`).
    ///
    /// Useful for diagnostics and for confirming a migration ran. After
    /// `open` succeeds this equals the crate's latest migration version.
    pub fn schema_version(&self) -> Result<u32, CoreError> {
        self.conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .map_err(CoreError::from)
    }

    /// Borrow the underlying connection for `#[cfg(test)]` checks only.
    /// Repository methods will use this directly instead of exposing it.
    #[cfg(test)]
    pub(crate) fn connection(&self) -> &Connection {
        &self.conn
    }
}

/// Connection-level settings that must be applied to every new connection.
fn prepare_connection(conn: &Connection) -> Result<(), CoreError> {
    // SQLite disables foreign keys per connection by default. Enabling them
    // now means later tables with references are protected automatically.
    conn.pragma_update(None, "foreign_keys", "ON")?;

    // Wait briefly instead of failing immediately if another process (for
    // example a backup or the future sync server) holds a write lock.
    conn.busy_timeout(Duration::from_secs(5))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_in_memory_returns_a_migrated_database() {
        let database = Database::open_in_memory().expect("open in-memory database");

        assert_eq!(
            database.schema_version().expect("read schema version"),
            super::super::migrations::latest_version()
        );
    }

    #[test]
    fn foreign_keys_are_enabled_on_every_new_connection() {
        let database = Database::open_in_memory().expect("open in-memory database");
        let enabled: bool = database
            .connection()
            .pragma_query_value(None, "foreign_keys", |row| row.get(0))
            .expect("read foreign_keys pragma");

        assert!(enabled);
    }
}
