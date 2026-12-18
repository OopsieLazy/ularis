//! # tabular-core
//!
//! The single source of truth for Tabular's rules and data.
//!
//! Both the desktop app (`tabular-desktop`) and the self-hosted server
//! (`tabular-server`) depend on this crate. Keeping domain logic here means a
//! task saved from the desktop app follows the exact same rules as one saved
//! from a phone through the server.
//!
//! Layers:
//! - [`domain`]: plain data types shared with the UI (`Task`, `DaySummary`).
//! - [`heatmap`]: the fixed rule that turns a daily completion count into a
//!   green level (0–4).
//! - [`validation`]: title/notes rules used by every shell.
//! - [`storage`]: opening SQLite, applying migrations, and reading/writing
//!   tasks through [`Database`].
//! - [`error`]: typed errors returned across the crate boundary.

pub mod domain;
pub mod error;
pub mod heatmap;
pub mod storage;
pub mod validation;

pub use domain::{DaySummary, Task};
pub use error::CoreError;
pub use storage::Database;
