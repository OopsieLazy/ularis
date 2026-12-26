//! SQLite storage: connection setup, schema migrations, and repositories.
//!
//! - [`db`] opens/configures [`Database`] and runs migrations.
//! - [`migrations`] applies the numbered SQL files in `crates/core/migrations/`.
//! - [`task_repo`] adds task CRUD + heatmap summary methods on [`Database`].
//! - `day_note_repo` adds daily note read/save/clear methods on [`Database`].
//! - `codec` centralises the SQLite date/timestamp text formats.
//!
//! Keeping all SQL behind this module means the rest of the app never depends
//! on rusqlite directly.

mod codec;
mod day_note_repo;
mod day_tag_repo;
pub mod db;
mod export_repo;
pub mod migrations;
mod project_repo;
mod routine_repo;
mod sync_repo;
mod task_repo;

pub use db::Database;
