//! # ularis-core
//!
//! The single source of truth for Ularis's rules and data.
//!
//! Both the desktop app (`ularis-desktop`) and the self-hosted server
//! (`ularis-server`) depend on this crate. Keeping domain logic here means a
//! task saved from the desktop app follows the exact same rules as one saved
//! from a phone through the server.
//!
//! Layers:
//! - [`domain`]: plain data types shared with the UI (`Task`, `DaySummary`,
//!   `DayNote`).
//! - [`heatmap`]: the fixed rule that turns a daily completion count into a
//!   green level (0–4).
//! - [`validation`]: title/task-notes/daily-note rules used by every shell.
//! - [`storage`]: opening SQLite, applying migrations, and reading/writing
//!   tasks and daily notes through [`Database`].
//! - [`error`]: typed errors returned across the crate boundary.

pub mod domain;
pub mod error;
pub mod heatmap;
pub mod storage;
pub mod validation;

pub use domain::{
    DayNote, DaySummary, DayTag, DependencyType, Project, ProjectDependency, ProjectDetail,
    ProjectSummary, Routine, RoutineDay, RoutineHeatmap, RoutineStats, SyncDayTag, SyncNote,
    SyncProject, SyncProjectDependency, SyncRoutine, SyncSnapshot, SyncTask, Task, YearExport,
    ALL_WEEKDAYS, SYNC_SCHEMA_VERSION,
};
pub use error::CoreError;
pub use storage::Database;
