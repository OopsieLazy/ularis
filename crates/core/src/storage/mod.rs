//! SQLite storage: connection setup, schema migrations, and repositories.
//!
//! - [`db`] opens/configures [`Database`] and runs migrations.
//! - [`migrations`] applies the numbered SQL files in `crates/core/migrations/`.
//! - [`task_repo`] adds task CRUD + heatmap summary methods on [`Database`].
//!
//! Keeping all SQL behind this module means the rest of the app never depends
//! on rusqlite directly. Day-note storage will be added in Milestone 2.

pub mod db;
pub mod migrations;
mod task_repo;

pub use db::Database;
