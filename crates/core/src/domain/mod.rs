//! Plain data types shared between the core, the shells, and the UI.
//!
//! Serialisation uses camelCase keys so the JSON consumed by the TypeScript UI
//! looks natural (`taskDate`, `heatLevel`) without a translation layer.

pub mod day_note;
pub mod day_summary;
pub mod routine;
pub mod task;

pub use day_note::DayNote;
pub use day_summary::DaySummary;
pub use routine::{Routine, RoutineDay, RoutineHeatmap, RoutineStats};
pub use task::Task;
