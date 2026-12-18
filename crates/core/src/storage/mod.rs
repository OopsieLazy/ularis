//! SQLite storage: connection setup and schema migrations.
//!
//! Repositories for tasks and day notes will be added here in Milestone 1.
//! Keeping all SQL behind this module means the rest of the app never depends
//! on rusqlite directly.

pub mod db;
pub mod migrations;

pub use db::Database;
