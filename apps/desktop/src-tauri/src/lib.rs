//! # tabular-desktop
//!
//! Tauri 2 desktop shell. It embeds the shared React UI and a local SQLite
//! database inside `tabular-core`, so the app works fully offline and does not
//! need a browser tab or a running server.
//!
//! Milestone 1 connects the UI to the core through the thin commands below:
//! task CRUD, heatmap summaries, and window sizing for the hideable Today
//! panel. Commands only parse transport values and delegate to
//! `tabular_core::Database`; all rules and SQL live in the core crate.

use std::fs;
use std::sync::{Mutex, MutexGuard};

use chrono::NaiveDate;
use serde::Serialize;
use tabular_core::{
    CoreError, Database, DayNote, DaySummary, Routine, RoutineHeatmap, Task, YearExport,
};
use tauri::{Manager, State};
use uuid::Uuid;

/// Outer logical window size for the compact heatmap-only layout. Since the
/// frameless transparent widget card (ADR 0008, amended 2026-12-19) adds a
/// 12 px transparent shadow margin on every side (no separate title rail; the
/// app header is the drag/window-control row), 844 x 328 leaves the inner app
/// card at the approved 820 x 304 working geometry. Must match
/// `tauri.conf.json`'s initial size minus the panel delta.
const WINDOW_COMPACT: (f64, f64) = (844.0, 328.0);

/// Outer logical window size when the day panel is open (launch default).
/// Includes 24 px shadow margins (no extra title-rail height) so the rounded
/// card keeps the approved 1140 x 420 working area (ADR 0003/0008). Must match
/// `tauri.conf.json`'s default width/height.
const WINDOW_WITH_PANEL: (f64, f64) = (1164.0, 444.0);

/// Shared application state managed by Tauri.
///
/// SQLite's `Connection` is `Send` but not `Sync`, so a `Mutex` lets Tauri
/// share it safely between command invocations. Every command takes the lock
/// only for the short, synchronous database call it needs.
struct AppState {
    db: Mutex<Database>,
}

impl AppState {
    /// Lock the database, converting a poisoned mutex into a user-safe error.
    /// Poisoning only happens if another command panicked while holding the
    /// lock; asking the user to restart is safer than panicking again.
    fn lock(&self) -> Result<MutexGuard<'_, Database>, CommandError> {
        self.db.lock().map_err(|_| {
            eprintln!("[tabular] database mutex was poisoned by an earlier panic");
            CommandError::storage()
        })
    }
}

/// Error shape sent to the React UI when an `invoke` call fails.
///
/// `code` lets the UI branch on the kind of failure; `message` is always safe
/// to show to the user. Low-level SQLite details are logged on stderr and
/// never forwarded to the window.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CommandError {
    code: &'static str,
    message: String,
}

impl CommandError {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }

    fn validation(message: impl Into<String>) -> Self {
        Self::new("validation", message)
    }

    /// Generic message for storage problems; the real error is logged instead.
    fn storage() -> Self {
        Self::new(
            "storage",
            "Tabular could not access local storage. Your change was not saved.",
        )
    }
}

impl From<CoreError> for CommandError {
    fn from(error: CoreError) -> Self {
        match error {
            // Domain validation messages are written for users.
            CoreError::Validation(message) => Self::validation(message),
            CoreError::NotFound { entity, .. } => {
                let message = if entity == "routine" {
                    "That routine no longer exists."
                } else {
                    "That task no longer exists."
                };
                Self::new("notFound", message)
            }
            // Everything else is an internal/storage problem: log for debugging
            // and show one calm, non-technical message to the UI.
            CoreError::Database(_)
            | CoreError::Migration { .. }
            | CoreError::UnsupportedSchema { .. }
            | CoreError::CorruptData(_) => {
                eprintln!("[tabular] storage error: {error}");
                Self::storage()
            }
        }
    }
}

/// Parse a `YYYY-MM-DD` string from the UI into a calendar date.
fn parse_date(value: &str) -> Result<NaiveDate, CommandError> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map_err(|_| CommandError::validation("Expected a date in YYYY-MM-DD format."))
}

/// Parse a task identifier from the UI into a UUID.
fn parse_task_id(value: &str) -> Result<Uuid, CommandError> {
    Uuid::parse_str(value).map_err(|_| CommandError::validation("That task id is not valid."))
}

// ---------------------------------------------------------------------------
// Commands (called from apps/ui/src/data/tauriBackend.ts)
// ---------------------------------------------------------------------------

/// Active tasks for one local day, oldest first. Any daily routine occurrences
/// scheduled for that date are created first, so recurring tasks appear in
/// today's list automatically.
#[tauri::command]
fn list_tasks(state: State<'_, AppState>, date: String) -> Result<Vec<Task>, CommandError> {
    let date = parse_date(&date)?;
    let mut db = state.lock()?;
    Ok(db.list_day_tasks(date)?)
}

/// Create an open task for a local day. `notes` is optional.
#[tauri::command]
fn create_task(
    state: State<'_, AppState>,
    title: String,
    notes: Option<String>,
    task_date: String,
) -> Result<Task, CommandError> {
    let date = parse_date(&task_date)?;
    let mut db = state.lock()?;
    Ok(db.create_task(&title, notes.as_deref().unwrap_or_default(), date)?)
}

/// Edit a task's title and optionally its notes (leaving notes alone when
/// `notes` is omitted).
#[tauri::command]
fn update_task(
    state: State<'_, AppState>,
    id: String,
    title: String,
    notes: Option<String>,
) -> Result<Task, CommandError> {
    let id = parse_task_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.update_task(id, &title, notes.as_deref())?)
}

/// Flip a task between open and complete.
#[tauri::command]
fn toggle_task(state: State<'_, AppState>, id: String) -> Result<Task, CommandError> {
    let id = parse_task_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.toggle_task(id)?)
}

/// Soft-delete a task. The UI can call `restore_task` to undo.
#[tauri::command]
fn delete_task(state: State<'_, AppState>, id: String) -> Result<(), CommandError> {
    let id = parse_task_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.delete_task(id)?)
}

/// Undo a soft delete.
#[tauri::command]
fn restore_task(state: State<'_, AppState>, id: String) -> Result<Task, CommandError> {
    let id = parse_task_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.restore_task(id)?)
}

/// Heatmap data for one calendar year.
#[tauri::command]
fn list_day_summaries(
    state: State<'_, AppState>,
    year: i32,
) -> Result<Vec<DaySummary>, CommandError> {
    let db = state.lock()?;
    Ok(db.list_day_summaries(year)?)
}

/// Read the active daily note for a local date, or `null` when none is saved.
#[tauri::command]
fn get_day_note(state: State<'_, AppState>, date: String) -> Result<Option<DayNote>, CommandError> {
    let date = parse_date(&date)?;
    let db = state.lock()?;
    Ok(db.get_day_note(date)?)
}

/// Save or clear a daily note. An empty/whitespace body clears it and returns
/// `null`; otherwise the stored note is returned.
#[tauri::command]
fn save_day_note(
    state: State<'_, AppState>,
    date: String,
    body: String,
) -> Result<Option<DayNote>, CommandError> {
    let date = parse_date(&date)?;
    let mut db = state.lock()?;
    Ok(db.save_day_note(date, &body)?)
}

/// Consistency heatmaps + all-time stats for every routine in `year`, as of
/// the caller's local `today`.
#[tauri::command]
fn list_routine_heatmaps(
    state: State<'_, AppState>,
    year: i32,
    today: String,
) -> Result<Vec<RoutineHeatmap>, CommandError> {
    let today = parse_date(&today)?;
    let db = state.lock()?;
    Ok(db.list_routine_heatmaps(year, today)?)
}

/// Create a recurring task starting on `start_date` (the UI passes today).
/// `weekdays` is an optional ISO weekday list (1 = Monday … 7 = Sunday); when
/// omitted the routine is scheduled daily.
#[tauri::command]
fn create_routine(
    state: State<'_, AppState>,
    title: String,
    start_date: String,
    weekdays: Option<Vec<u8>>,
) -> Result<Routine, CommandError> {
    let start_date = parse_date(&start_date)?;
    let mut db = state.lock()?;
    Ok(match weekdays {
        Some(weekdays) => db.create_routine_with_weekdays(&title, start_date, &weekdays)?,
        None => db.create_routine(&title, start_date)?,
    })
}

/// Rename a routine and every non-deleted occurrence of it.
#[tauri::command]
fn rename_routine(
    state: State<'_, AppState>,
    id: String,
    title: String,
) -> Result<Routine, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That routine id is not valid."))?;
    let mut db = state.lock()?;
    Ok(db.rename_routine(id, &title)?)
}

/// Permanently stop a routine from `on_date` onward; history is kept.
#[tauri::command]
fn archive_routine(
    state: State<'_, AppState>,
    id: String,
    on_date: String,
) -> Result<Routine, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That routine id is not valid."))?;
    let on_date = parse_date(&on_date)?;
    let mut db = state.lock()?;
    Ok(db.archive_routine(id, on_date)?)
}

/// Read-only snapshot of one year's active tasks and daily notes for exports
/// (M3.8). Thin wrapper over core; no new permissions/plugins.
#[tauri::command]
fn get_year_export(state: State<'_, AppState>, year: i32) -> Result<YearExport, CommandError> {
    let db = state.lock()?;
    Ok(db.get_year_export(year)?)
}

/// Resize the main window to fit the approved Today panel layout (ADR 0002).
///
/// Called by the header toggle. Window sizing is cosmetic: if it fails, the
/// panel still opens/closes inside whatever size the window currently has.
#[tauri::command]
fn set_task_panel_open(window: tauri::WebviewWindow, open: bool) -> Result<(), CommandError> {
    let (width, height) = if open {
        WINDOW_WITH_PANEL
    } else {
        WINDOW_COMPACT
    };

    window
        .set_size(tauri::LogicalSize::new(width, height))
        .map_err(|error| {
            eprintln!("[tabular] failed to resize the main window: {error}");
            CommandError::new("window", "Tabular could not resize its window.")
        })
}

/// Build and run the desktop application.
///
/// Tauri calls this from `main.rs`. `#[cfg_attr(mobile, tauri::mobile_entry_point)]`
/// keeps the door open for native mobile targets later; it does nothing on
/// desktop builds.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Store data in the OS-specific per-app data folder, e.g.
            //   Windows: %APPDATA%\com.tabular.desktop\
            //   Linux:   ~/.local/share/com.tabular.desktop/
            // The identifier comes from `tauri.conf.json`.
            let data_dir = app.path().app_data_dir()?;
            fs::create_dir_all(&data_dir)?;

            // Opening the database migrates it. A failure here stops startup
            // with a clear error instead of leaving a half-working window.
            let db_path = data_dir.join("tabular.db");
            let database = Database::open(&db_path)?;

            // Keep the connection alive for the whole app lifetime; commands
            // reach it through `State<'_, AppState>`.
            app.manage(AppState {
                db: Mutex::new(database),
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_tasks,
            create_task,
            update_task,
            toggle_task,
            delete_task,
            restore_task,
            list_day_summaries,
            get_day_note,
            save_day_note,
            list_routine_heatmaps,
            create_routine,
            rename_routine,
            archive_routine,
            get_year_export,
            set_task_panel_open
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tabular");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_date_accepts_iso_dates_and_rejects_junk() {
        let parsed = parse_date("2026-12-18").expect("valid date");
        assert_eq!(parsed.to_string(), "2026-12-18");

        let error = parse_date("18/12/2026").expect_err("non-ISO date must fail");
        assert_eq!(error.code, "validation");
    }

    #[test]
    fn parse_task_id_rejects_non_uuids_without_panicking() {
        let error = parse_task_id("not-a-uuid").expect_err("junk id must fail");
        assert_eq!(error.code, "validation");
        assert!(parse_task_id("0193a5b0-0000-7000-8000-000000000001").is_ok());
    }

    #[test]
    fn validation_errors_keep_their_user_facing_message() {
        let error = CommandError::from(CoreError::Validation("Task title cannot be empty.".into()));
        assert_eq!(error.code, "validation");
        assert_eq!(error.message, "Task title cannot be empty.");
    }

    #[test]
    fn internal_errors_are_sanitised_for_the_ui() {
        let error = CommandError::from(CoreError::CorruptData(
            "C:\\secret\\path\\tabular.db".into(),
        ));
        assert_eq!(error.code, "storage");
        assert!(!error.message.contains("secret"));
        assert!(error.message.contains("not saved"));
    }

    #[test]
    fn missing_tasks_get_a_friendly_not_found_message() {
        let error = CommandError::from(CoreError::NotFound {
            entity: "task",
            id: "0193a5b0-0000-7000-8000-000000000001".into(),
        });
        assert_eq!(error.code, "notFound");
        assert_eq!(error.message, "That task no longer exists.");
    }
}
