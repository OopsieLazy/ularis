//! Plain data types shared between the core, the shells, and the UI.
//!
//! Serialisation uses camelCase keys so the JSON consumed by the TypeScript UI
//! looks natural (`taskDate`, `heatLevel`) without a translation layer.

pub mod day_note;
pub mod day_summary;
pub mod day_tag;
pub mod project;
pub mod routine;
pub mod sync;
pub mod task;
pub mod year_export;

pub use day_note::DayNote;
pub use day_summary::DaySummary;
pub use day_tag::DayTag;
pub use project::{
    compute_critical_path, normalize_non_working_dates, normalize_work_weekdays,
    project_weekdays_from_mask, CriticalPath, DependencyType, Project, ProjectDependency,
    ProjectDetail, ProjectSummary, WorkCalendar,
};
pub use routine::{
    mask_contains_date, validate_routine_schedule, weekdays_from_mask, weekdays_to_mask, Routine,
    RoutineDay, RoutineHeatmap, RoutineStats, ALL_WEEKDAYS,
};
pub use sync::{
    SyncDayTag, SyncNote, SyncProject, SyncProjectDependency, SyncRoutine, SyncSnapshot, SyncTask,
    SYNC_SCHEMA_VERSION,
};
pub use task::Task;
pub use year_export::YearExport;
