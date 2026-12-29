//! # ularis-desktop
//!
//! Tauri 2 desktop shell. It embeds the shared React UI and a local SQLite
//! database inside `ularis-core`, so the app works fully offline and does not
//! need a browser tab or a running server.
//!
//! Milestone 1 connects the UI to the core through the thin commands below:
//! task CRUD, heatmap summaries, and window sizing for the hideable Today
//! panel. Commands only parse transport values and delegate to
//! `ularis_core::Database`; all rules and SQL live in the core crate.

use std::fs;
use std::net::{IpAddr, Ipv4Addr, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use chrono::NaiveDate;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::UpdaterExt;
use tokio::sync::oneshot;
use ularis_core::{
    CoreError, Database, DayNote, DaySummary, DayTag, DependencyType, Project, ProjectDependency,
    ProjectDetail, ProjectSummary, Routine, RoutineHeatmap, SyncSnapshot, Task, YearExport,
};
use ularis_server::{app as server_app, AppState as ServerState};
use uuid::Uuid;

mod passphrase;
mod sync;
mod tags;
use sync::{SyncInfo, SyncOutcome};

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

/// Legacy identifier/data-folder names from the pre-v0.19 "Tabular" working
/// name. Kept only for the one-time data-folder copy in `migrate_legacy_app_data`.
const LEGACY_APP_IDENTIFIER: &str = "com.tabular.desktop";
const LEGACY_DB_FILE_NAME: &str = "tabular.db";
/// Current app-data database filename (also used when copying legacy data).
const DB_FILE_NAME: &str = "ularis.db";
/// Automatic desktop backups live in a dedicated folder beside the database.
const AUTO_BACKUP_DIR_NAME: &str = "backups";
/// File prefix makes pruning safe: only files written by this feature are
/// touched, never manual backups or unrelated user files.
const AUTO_BACKUP_PREFIX: &str = "ularis-auto-";
/// Keep one rolling daily JSON snapshot for the last seven days.
const AUTO_BACKUP_RETENTION: usize = 7;

/// Shared application state managed by Tauri.
///
/// SQLite's `Connection` is `Send` but not `Sync`, so a `Mutex` lets Tauri
/// share it safely between command invocations. Every command takes the lock
/// only for the short, synchronous database call it needs.
struct AppState {
    db: Mutex<Database>,
    phone_host: Mutex<Option<PhoneHostHandle>>,
    data_dir: PathBuf,
    db_path: PathBuf,
    web_dir: Option<PathBuf>,
}

impl AppState {
    /// Lock the database, converting a poisoned mutex into a user-safe error.
    /// Poisoning only happens if another command panicked while holding the
    /// lock; asking the user to restart is safer than panicking again.
    fn lock(&self) -> Result<MutexGuard<'_, Database>, CommandError> {
        self.db.lock().map_err(|_| {
            eprintln!("[ularis] database mutex was poisoned by an earlier panic");
            CommandError::storage()
        })
    }

    fn lock_phone_host(&self) -> Result<MutexGuard<'_, Option<PhoneHostHandle>>, CommandError> {
        self.phone_host.lock().map_err(|_| {
            eprintln!("[ularis] phone host mutex was poisoned by an earlier panic");
            CommandError::storage()
        })
    }
}

/// Active embedded PWA host started by the desktop window's Phone button.
struct PhoneHostHandle {
    info: PhoneHostInfo,
    shutdown: Option<oneshot::Sender<()>>,
}

/// Details shown in the desktop app while the embedded server is running.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PhoneHostInfo {
    running: bool,
    port: u16,
    urls: Vec<String>,
    token: String,
}

/// Automatic local backup status shown in Settings -> Backup.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BackupStatus {
    backup_directory: String,
    last_auto_backup_date: Option<String>,
    auto_backup_count: usize,
    auto_backup_retention: usize,
}

/// Resolve the built PWA folder served by the embedded Phone server.
fn resolve_web_dir() -> Option<PathBuf> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            let beside_exe = parent.join("web");
            if beside_exe.join("index.html").is_file() {
                return Some(beside_exe);
            }
        }
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../ui/dist");
    if dev.join("index.html").is_file() {
        return Some(dev);
    }
    None
}

/// Sibling folder under the same OS app-data parent that held the pre-rename
/// working-name database/settings/token.
fn legacy_data_dir(data_dir: &Path) -> PathBuf {
    data_dir.with_file_name(LEGACY_APP_IDENTIFIER)
}

/// One-time safe migration from the working-name app-data folder to Ularis.
///
/// Only copies when the new database is absent and a legacy `tabular.db`
/// exists. The legacy folder is left untouched so the old build/data remain a
/// fallback; sync settings and the phone-host token are copied alongside the
/// DB only when missing in the new folder. Returns `true` when a copy happened.
fn migrate_legacy_app_data(data_dir: &Path) -> std::io::Result<bool> {
    let legacy_dir = legacy_data_dir(data_dir);
    if legacy_dir == data_dir {
        return Ok(false);
    }
    let new_db = data_dir.join(DB_FILE_NAME);
    if new_db.exists() {
        return Ok(false);
    }
    let legacy_db = legacy_dir.join(LEGACY_DB_FILE_NAME);
    if !legacy_db.is_file() {
        return Ok(false);
    }

    fs::create_dir_all(data_dir)?;
    fs::copy(&legacy_db, &new_db)?;
    for file_name in ["sync-settings.json", "phone-host-token.txt"] {
        let source = legacy_dir.join(file_name);
        let destination = data_dir.join(file_name);
        if source.is_file() && !destination.exists() {
            fs::copy(&source, &destination)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&destination, fs::Permissions::from_mode(0o600));
            }
        }
    }
    Ok(true)
}

/// Write a fresh human-friendly passphrase to the phone-host token file.
/// Existing paired phones keep working until the owner rotates the token;
/// after rotation they enter the new passphrase once.
fn write_new_host_token(data_dir: &Path) -> Result<String, CommandError> {
    let token = passphrase::generate_passphrase();
    let token_path = data_dir.join("phone-host-token.txt");
    write_private_file(&token_path, token.as_bytes()).map_err(|error| {
        eprintln!("[ularis] failed to write phone host token: {error}");
        CommandError::storage()
    })?;
    Ok(token)
}

/// Read the persistent phone-host token from app data or generate a new one.
/// Existing tokens (including older 64-hex codes) are kept so paired phones are
/// not locked out; the Phone dialog offers an explicit New passphrase action.
fn load_or_create_host_token(data_dir: &Path) -> Result<String, CommandError> {
    let token_path = data_dir.join("phone-host-token.txt");
    if let Ok(existing) = fs::read_to_string(&token_path) {
        let trimmed = existing.trim();
        if trimmed.chars().count() >= 16 {
            return Ok(trimmed.to_owned());
        }
    }
    write_new_host_token(data_dir)
}

/// Write a local secret/settings file with 0600 permissions on Unix from
/// creation (avoiding a brief world-readable window) and 0600 reasserted.
fn write_private_file(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = {
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            fs::OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .mode(0o600)
                .open(path)?
        }
        #[cfg(not(unix))]
        {
            fs::OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .open(path)?
        }
    };
    use std::io::Write;
    file.write_all(bytes)?;
    file.flush()?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

/// Parse a canonical automatic-backup file name, ignoring every other file in
/// the backup folder (manual backups, notes, temporary files, malformed names).
fn auto_backup_date_from_name(name: &str) -> Option<NaiveDate> {
    let stem = name
        .strip_prefix(AUTO_BACKUP_PREFIX)?
        .strip_suffix(".json")?;
    let date = NaiveDate::parse_from_str(stem, "%Y-%m-%d").ok()?;
    // Require zero-padded YYYY-MM-DD so pruning can never touch odd names.
    (date.format("%Y-%m-%d").to_string() == stem).then_some(date)
}

/// List valid automatic backups oldest-first. Missing/unreadable folders act
/// like an empty list so startup and the status dialog remain safe.
fn automatic_backup_files(backups_dir: &Path) -> Vec<(NaiveDate, PathBuf)> {
    let mut files = Vec::new();
    let Ok(entries) = fs::read_dir(backups_dir) else {
        return files;
    };
    for entry in entries.flatten() {
        if !entry
            .file_type()
            .map(|kind| kind.is_file())
            .unwrap_or(false)
        {
            continue;
        }
        let name = entry.file_name();
        let Some(name) = name.to_str() else {
            continue;
        };
        if let Some(date) = auto_backup_date_from_name(name) {
            files.push((date, entry.path()));
        }
    }
    files.sort_by_key(|left| left.0);
    files
}

/// Keep only the newest `retention` automatic backups; never delete anything
/// that does not match the automatic-backup naming pattern.
fn prune_auto_backups(backups_dir: &Path, retention: usize) -> std::io::Result<()> {
    let files = automatic_backup_files(backups_dir);
    let remove_count = files.len().saturating_sub(retention);
    for (_, path) in files.into_iter().take(remove_count) {
        fs::remove_file(path)?;
    }
    Ok(())
}

/// Write today's complete JSON backup snapshot and prune older daily copies.
///
/// Uses the same validated sync snapshot exported by manual backups so automatic
/// and manual restores share one compatible format. Private permissions match
/// other local settings files because task titles/notes are sensitive data.
fn create_rolling_backup(
    database: &Database,
    data_dir: &Path,
    today: &str,
) -> Result<PathBuf, String> {
    let date = NaiveDate::parse_from_str(today, "%Y-%m-%d")
        .map_err(|error| format!("invalid backup date: {error}"))?;
    let canonical = date.format("%Y-%m-%d").to_string();
    if canonical != today {
        return Err("backup date must use YYYY-MM-DD".into());
    }
    let snapshot = database
        .export_sync_snapshot()
        .map_err(|error| format!("could not export backup snapshot: {error}"))?;
    let backups_dir = data_dir.join(AUTO_BACKUP_DIR_NAME);
    fs::create_dir_all(&backups_dir)
        .map_err(|error| format!("could not create automatic backup folder: {error}"))?;
    let destination = backups_dir.join(format!("{AUTO_BACKUP_PREFIX}{canonical}.json"));
    let json = serde_json::to_vec_pretty(&snapshot)
        .map_err(|error| format!("could not encode automatic backup: {error}"))?;
    write_private_file(&destination, &json)
        .map_err(|error| format!("could not write automatic backup: {error}"))?;
    prune_auto_backups(&backups_dir, AUTO_BACKUP_RETENTION)
        .map_err(|error| format!("could not prune old automatic backups: {error}"))?;
    Ok(destination)
}

/// Report the latest automatic backup metadata without exposing file contents.
fn backup_status(data_dir: &Path) -> BackupStatus {
    let backups_dir = data_dir.join(AUTO_BACKUP_DIR_NAME);
    let files = automatic_backup_files(&backups_dir);
    BackupStatus {
        backup_directory: backups_dir.display().to_string(),
        last_auto_backup_date: files
            .last()
            .map(|(date, _)| date.format("%Y-%m-%d").to_string()),
        auto_backup_count: files.len(),
        auto_backup_retention: AUTO_BACKUP_RETENTION,
    }
}

/// Best-effort local IPv4 used to reach this PC through a target route.
fn detected_local_ip(target: &str) -> Option<Ipv4Addr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect(target).ok()?;
    match socket.local_addr().ok()?.ip() {
        IpAddr::V4(ip) if !ip.is_loopback() && !ip.is_unspecified() => Some(ip),
        _ => None,
    }
}

/// URLs shown to the owner: Tailscale (if routed), LAN, then loopback.
fn phone_host_urls(port: u16) -> Vec<String> {
    let mut ips: Vec<Ipv4Addr> = Vec::new();
    for target in ["100.100.100.100:53", "1.1.1.1:80"] {
        if let Some(ip) = detected_local_ip(target) {
            if !ips.contains(&ip) {
                ips.push(ip);
            }
        }
    }
    let mut urls: Vec<String> = ips
        .into_iter()
        .map(|ip| format!("http://{ip}:{port}/"))
        .collect();
    urls.push(format!("http://127.0.0.1:{port}/"));
    urls
}

async fn bind_phone_listener() -> Result<tokio::net::TcpListener, CommandError> {
    let mut last_error = None;
    for port in 4173..=4182u16 {
        match tokio::net::TcpListener::bind(("0.0.0.0", port)).await {
            Ok(listener) => return Ok(listener),
            Err(error) => last_error = Some(error),
        }
    }
    eprintln!("[ularis] phone host could not bind ports 4173-4182: {last_error:?}");
    Err(CommandError::new(
        "phoneHost",
        "Could not start the phone server. Ports 4173–4182 are already in use on this PC.",
    ))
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
            "Ularis could not access local storage. Your change was not saved.",
        )
    }

    fn update(message: impl Into<String>) -> Self {
        Self::new("update", message)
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
                } else if entity == "day tag" {
                    "That day tag no longer exists."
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
                eprintln!("[ularis] storage error: {error}");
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

/// Parse a physical day tag identifier into its opaque UUID.
fn parse_tag_id(value: &str) -> Result<Uuid, CommandError> {
    Uuid::parse_str(value).map_err(|_| CommandError::validation("That day tag id is not valid."))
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

/// Edit a task's title and optionally its notes or waiting-on text (leaving
/// omitted fields untouched).
#[tauri::command]
fn update_task(
    state: State<'_, AppState>,
    id: String,
    title: String,
    notes: Option<String>,
    waiting_on: Option<String>,
) -> Result<Task, CommandError> {
    let id = parse_task_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.update_task(id, &title, notes.as_deref(), waiting_on.as_deref())?)
}

/// Move a one-off task to another local calendar day (M4.5 phase 2).
#[tauri::command]
fn transfer_task(
    state: State<'_, AppState>,
    id: String,
    task_date: String,
) -> Result<Task, CommandError> {
    let id = parse_task_id(&id)?;
    let task_date = parse_date(&task_date)?;
    let mut db = state.lock()?;
    Ok(db.transfer_task(id, task_date)?)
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
/// omitted the routine is scheduled daily. `end_date` is an optional inclusive
/// last scheduled day for finite routines (for example a 7-day plan).
#[tauri::command]
fn create_routine(
    state: State<'_, AppState>,
    title: String,
    start_date: String,
    weekdays: Option<Vec<u8>>,
    end_date: Option<String>,
) -> Result<Routine, CommandError> {
    let start_date = parse_date(&start_date)?;
    let end_date = end_date.as_deref().map(parse_date).transpose()?;
    let selected = weekdays.unwrap_or_else(|| ularis_core::ALL_WEEKDAYS.to_vec());
    let mut db = state.lock()?;
    Ok(db.create_routine_with_schedule(&title, start_date, &selected, end_date)?)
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

/// Replace a routine's weekday schedule, adding/removing today's open
/// occurrence to match. Archived routines reject the change.
#[tauri::command]
fn update_routine_schedule(
    state: State<'_, AppState>,
    id: String,
    weekdays: Vec<u8>,
    today: String,
) -> Result<Routine, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That routine id is not valid."))?;
    let today = parse_date(&today)?;
    let mut db = state.lock()?;
    Ok(db.set_routine_weekdays(id, &weekdays, today)?)
}

/// Project cards with roll-up counts and date spans.
#[tauri::command]
fn list_projects(state: State<'_, AppState>) -> Result<Vec<ProjectSummary>, CommandError> {
    let db = state.lock()?;
    Ok(db.list_projects()?)
}

#[tauri::command]
fn create_project(state: State<'_, AppState>, title: String) -> Result<Project, CommandError> {
    let mut db = state.lock()?;
    Ok(db.create_project(&title)?)
}

#[tauri::command]
fn rename_project(
    state: State<'_, AppState>,
    id: String,
    title: String,
) -> Result<Project, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let mut db = state.lock()?;
    Ok(db.rename_project(id, &title)?)
}

#[tauri::command]
fn update_project_settings(
    state: State<'_, AppState>,
    id: String,
    title: Option<String>,
    work_weekdays: Option<Vec<u8>>,
    non_working_dates: Option<Vec<String>>,
    currency: Option<String>,
) -> Result<Project, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let dates = non_working_dates
        .as_ref()
        .map(|values| {
            values
                .iter()
                .map(|raw| parse_date(raw))
                .collect::<Result<Vec<_>, _>>()
        })
        .transpose()?;
    let mut db = state.lock()?;
    Ok(db.update_project_settings(
        id,
        title.as_deref(),
        work_weekdays.as_deref(),
        dates.as_deref(),
        currency.as_deref(),
    )?)
}

#[tauri::command]
fn save_project_baseline(
    state: State<'_, AppState>,
    id: String,
) -> Result<ProjectDetail, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let mut db = state.lock()?;
    Ok(db.save_project_baseline(id)?)
}

#[tauri::command]
fn clear_project_baseline(
    state: State<'_, AppState>,
    id: String,
) -> Result<ProjectDetail, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let mut db = state.lock()?;
    Ok(db.clear_project_baseline(id)?)
}

#[tauri::command]
fn delete_project(state: State<'_, AppState>, id: String) -> Result<(), CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let mut db = state.lock()?;
    Ok(db.delete_project(id)?)
}

#[tauri::command]
fn get_project_detail(
    state: State<'_, AppState>,
    id: String,
) -> Result<ProjectDetail, CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let db = state.lock()?;
    Ok(db.get_project_detail(id)?)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn create_project_task(
    state: State<'_, AppState>,
    project_id: String,
    title: String,
    task_date: String,
    end_date: Option<String>,
    is_milestone: bool,
    parent_task_id: Option<String>,
    assignee: Option<String>,
    cost_cents: Option<i64>,
) -> Result<Task, CommandError> {
    let project_id = parse_task_id(&project_id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let task_date = parse_date(&task_date)?;
    let end_date = end_date.as_deref().map(parse_date).transpose()?;
    let parent_task_id = parent_task_id
        .as_deref()
        .map(|raw| {
            parse_task_id(raw)
                .map_err(|_| CommandError::validation("That parent task id is not valid."))
        })
        .transpose()?;
    let mut db = state.lock()?;
    Ok(db.create_project_task_with_details(
        project_id,
        &title,
        task_date,
        end_date,
        is_milestone,
        parent_task_id,
        assignee.as_deref().unwrap_or(""),
        cost_cents,
    )?)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn update_project_task(
    state: State<'_, AppState>,
    id: String,
    title: String,
    task_date: String,
    end_date: Option<String>,
    is_milestone: bool,
    assignee: Option<String>,
    cost_cents: Option<i64>,
) -> Result<Task, CommandError> {
    let id =
        parse_task_id(&id).map_err(|_| CommandError::validation("That task id is not valid."))?;
    let task_date = parse_date(&task_date)?;
    let end_date = end_date.as_deref().map(parse_date).transpose()?;
    let mut db = state.lock()?;
    Ok(db.update_project_task_with_details(
        id,
        &title,
        task_date,
        end_date,
        is_milestone,
        assignee.as_deref().unwrap_or(""),
        cost_cents,
    )?)
}

#[tauri::command]
fn add_project_dependency(
    state: State<'_, AppState>,
    project_id: String,
    predecessor_task_id: String,
    successor_task_id: String,
    dependency_type: Option<String>,
    lag_days: Option<i32>,
) -> Result<ProjectDependency, CommandError> {
    let project_id = parse_task_id(&project_id)
        .map_err(|_| CommandError::validation("That project id is not valid."))?;
    let predecessor_task_id = parse_task_id(&predecessor_task_id)
        .map_err(|_| CommandError::validation("That predecessor task id is not valid."))?;
    let successor_task_id = parse_task_id(&successor_task_id)
        .map_err(|_| CommandError::validation("That successor task id is not valid."))?;
    let dependency_type = DependencyType::parse(dependency_type.as_deref().unwrap_or("FS"))?;
    let lag_days = lag_days.unwrap_or(0);
    let mut db = state.lock()?;
    Ok(db.add_project_dependency_typed(
        project_id,
        predecessor_task_id,
        successor_task_id,
        dependency_type,
        lag_days,
    )?)
}

#[tauri::command]
fn remove_project_dependency(state: State<'_, AppState>, id: String) -> Result<(), CommandError> {
    let id = parse_task_id(&id)
        .map_err(|_| CommandError::validation("That dependency id is not valid."))?;
    let mut db = state.lock()?;
    Ok(db.remove_project_dependency(id)?)
}

/// Read-only snapshot of one year's active tasks and daily notes for exports
/// (M3.8). Thin wrapper over core; no new permissions/plugins.
#[tauri::command]
fn get_year_export(state: State<'_, AppState>, year: i32) -> Result<YearExport, CommandError> {
    let db = state.lock()?;
    Ok(db.get_year_export(year)?)
}

/// Export a complete portable JSON backup snapshot (all rows incl. tombstones).
#[tauri::command]
fn export_backup(state: State<'_, AppState>) -> Result<SyncSnapshot, CommandError> {
    let db = state.lock()?;
    Ok(db.export_sync_snapshot()?)
}

/// Replace all local rows with a validated portable backup snapshot.
#[tauri::command]
fn import_backup(
    state: State<'_, AppState>,
    backup: serde_json::Value,
) -> Result<SyncSnapshot, CommandError> {
    let snapshot: SyncSnapshot = serde_json::from_value(backup).map_err(|error| {
        eprintln!("[ularis] rejected invalid backup JSON: {error}");
        CommandError::validation("That file is not a valid Ularis backup.")
    })?;
    let mut db = state.lock()?;
    Ok(db.restore_sync_snapshot(&snapshot)?)
}

/// Report automatic backup folder/count/latest date for Settings -> Backup.
#[tauri::command]
fn get_backup_status(state: State<'_, AppState>) -> BackupStatus {
    backup_status(&state.data_dir)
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
            eprintln!("[ularis] failed to resize the main window: {error}");
            CommandError::new("window", "Ularis could not resize its window.")
        })
}

/// Return the embedded phone-host status, or `null` when stopped.
#[tauri::command]
fn get_phone_host_status(
    state: State<'_, AppState>,
) -> Result<Option<PhoneHostInfo>, CommandError> {
    let guard = state.lock_phone_host()?;
    Ok(guard.as_ref().map(|handle| handle.info.clone()))
}

/// Start the embedded Axum PWA/API server (token-protected, all interfaces)
/// on the first free port in 4173-4182. The phone connects through Tailscale
/// or LAN and enters the token shown in the desktop dialog.
#[tauri::command]
async fn start_phone_host(state: State<'_, AppState>) -> Result<PhoneHostInfo, CommandError> {
    {
        let guard = state.lock_phone_host()?;
        if let Some(handle) = guard.as_ref() {
            return Ok(handle.info.clone());
        }
    }

    let web_dir = state.web_dir.clone().ok_or_else(|| {
        CommandError::validation(
            "Phone hosting needs the PWA web files. Use the packaged Ularis folder or rebuild the UI first.",
        )
    })?;
    let token = load_or_create_host_token(&state.data_dir)?;
    let database = Database::open(&state.db_path).map_err(CommandError::from)?;
    let server_state =
        ServerState::new(database, Some(token.clone())).map_err(CommandError::validation)?;
    let listener = bind_phone_listener().await?;
    let port = listener
        .local_addr()
        .map_err(|error| {
            eprintln!("[ularis] failed to read phone host address: {error}");
            CommandError::new("phoneHost", "Could not start the phone server.")
        })?
        .port();
    let router = server_app(server_state, web_dir);
    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
    let info = PhoneHostInfo {
        running: true,
        port,
        urls: phone_host_urls(port),
        token,
    };

    let mut guard = state.lock_phone_host()?;
    if let Some(handle) = guard.as_ref() {
        // Another invocation won the race; reuse its running server.
        return Ok(handle.info.clone());
    }
    *guard = Some(PhoneHostHandle {
        info: info.clone(),
        shutdown: Some(shutdown_tx),
    });
    drop(guard);

    tauri::async_runtime::spawn(async move {
        let server = axum::serve(listener, router).with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        });
        if let Err(error) = server.await {
            eprintln!("[ularis] phone host stopped with an error: {error}");
        }
    });

    Ok(info)
}

/// Stop the embedded phone server (the UI closes the port and clears status).
#[tauri::command]
fn stop_phone_host(state: State<'_, AppState>) -> Result<(), CommandError> {
    let mut guard = state.lock_phone_host()?;
    if let Some(mut handle) = guard.take() {
        if let Some(shutdown) = handle.shutdown.take() {
            let _ = shutdown.send(());
        }
    }
    Ok(())
}

/// Replace the stored Phone access token with a fresh word passphrase. Stops
/// any running embedded host so the UI can restart it with the new passphrase.
#[tauri::command]
fn rotate_phone_host_token(state: State<'_, AppState>) -> Result<String, CommandError> {
    {
        let mut guard = state.lock_phone_host()?;
        if let Some(mut handle) = guard.take() {
            if let Some(shutdown) = handle.shutdown.take() {
                let _ = shutdown.send(());
            }
        }
    }
    write_new_host_token(&state.data_dir)
}

/// Read local desktop sync settings and pending state (ADR 0014 phase 2).
#[tauri::command]
fn get_sync_info(state: State<'_, AppState>) -> Result<SyncInfo, CommandError> {
    sync::get_sync_info(state.inner())
}

/// Validate and save server URL, access token, and device name locally.
#[tauri::command]
fn save_sync_settings(
    state: State<'_, AppState>,
    server_url: String,
    token: String,
    device_name: String,
) -> Result<SyncInfo, CommandError> {
    sync::save_sync_settings(state.inner(), &server_url, &token, &device_name)
}

/// Manual full-snapshot sync with the configured server.
#[tauri::command]
async fn sync_now(state: State<'_, AppState>) -> Result<SyncOutcome, CommandError> {
    sync::run_sync(state.inner()).await
}

/// Automatic sync attempt. Always contacts the server so additions made on a
/// phone (which only change server state) are pulled even when local data has
/// not changed since the last sync.
#[tauri::command]
async fn auto_sync(state: State<'_, AppState>) -> Result<SyncOutcome, CommandError> {
    sync::run_sync(state.inner()).await
}

/// List active physical day tags (ADR 0015).
#[tauri::command]
fn list_day_tags(state: State<'_, AppState>) -> Result<Vec<DayTag>, CommandError> {
    let db = state.lock()?;
    Ok(db.list_day_tags()?)
}

/// Resolve one physical tag ID to its current label/assigned day, or null.
#[tauri::command]
fn get_day_tag(state: State<'_, AppState>, id: String) -> Result<Option<DayTag>, CommandError> {
    let id = parse_tag_id(&id)?;
    let db = state.lock()?;
    Ok(db.get_day_tag(id)?)
}

#[tauri::command]
fn create_day_tag(
    state: State<'_, AppState>,
    label: String,
    assigned_date: Option<String>,
) -> Result<DayTag, CommandError> {
    let assigned_date = assigned_date.as_deref().map(parse_date).transpose()?;
    let mut db = state.lock()?;
    Ok(db.create_day_tag(&label, assigned_date)?)
}

#[tauri::command]
fn rename_day_tag(
    state: State<'_, AppState>,
    id: String,
    label: String,
) -> Result<DayTag, CommandError> {
    let id = parse_tag_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.update_day_tag(id, Some(&label), None)?)
}

#[tauri::command]
fn assign_day_tag(
    state: State<'_, AppState>,
    id: String,
    assigned_date: Option<String>,
) -> Result<DayTag, CommandError> {
    let id = parse_tag_id(&id)?;
    let date = assigned_date.as_deref().map(parse_date).transpose()?;
    let mut db = state.lock()?;
    Ok(db.update_day_tag(id, None, Some(date))?)
}

#[tauri::command]
fn delete_day_tag(state: State<'_, AppState>, id: String) -> Result<(), CommandError> {
    let id = parse_tag_id(&id)?;
    let mut db = state.lock()?;
    Ok(db.delete_day_tag(id)?)
}

#[tauri::command]
fn render_day_tag_qr(tag_id: String, base_url: String) -> Result<String, CommandError> {
    tags::render_qr_svg(&tag_id, &base_url)
}

/// Render a local QR code for one reachable Phone access URL (address only,
/// never the access token; see `docs/decisions/0013-desktop-phone-host-toggle.md`).
#[tauri::command]
fn render_phone_url_qr(url: String) -> Result<String, CommandError> {
    tags::render_phone_url_qr(&url)
}

/// Update details shown in the desktop update dialog (ADR 0029).
///
/// Only metadata from the signed GitHub Releases manifest reaches the window;
/// download URLs/signatures stay inside the updater plugin.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateInfo {
    version: String,
    notes: Option<String>,
    date: Option<String>,
}

/// Result of one update check. `portable` tells the UI whether this process is
/// the drag-and-drop `Ularis.exe` copy (automatic installs use the NSIS
/// installer and therefore need the installed desktop app).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateCheck {
    current_version: String,
    portable: bool,
    available: Option<UpdateInfo>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgress {
    downloaded: u64,
    total: Option<u64>,
}

/// True when the running executable is the standalone portable copy created by
/// `scripts/package-windows-portable.mjs` (it renames `ularis-desktop(.exe)` to
/// `Ularis(.exe)`), rather than the NSIS-installed app.
fn is_portable_build() -> bool {
    std::env::current_exe()
        .ok()
        .and_then(|path| {
            path.file_stem()
                .and_then(|stem| stem.to_str())
                .map(str::to_owned)
        })
        .is_some_and(|stem| stem.eq_ignore_ascii_case("Ularis"))
}

/// Check GitHub Releases (through the configured signed `latest.json`) for a
/// newer desktop version. Network/updater errors are logged and returned as a
/// calm message without exposing URLs or implementation details.
#[tauri::command]
async fn check_for_updates(app: AppHandle) -> Result<UpdateCheck, CommandError> {
    let current_version = app.package_info().version.to_string();
    let updater = app.updater().map_err(|error| {
        eprintln!("[ularis] updater setup failed: {error}");
        CommandError::update("Could not set up automatic updates.")
    })?;
    let update = updater.check().await.map_err(|error| {
        eprintln!("[ularis] update check failed: {error}");
        CommandError::update(
            "Could not check for updates. Check your internet connection and try again.",
        )
    })?;
    Ok(UpdateCheck {
        current_version,
        portable: is_portable_build(),
        available: update.map(|update| UpdateInfo {
            version: update.version,
            notes: update.body,
            date: update.date.map(|date| date.to_string()),
        }),
    })
}

/// Download, verify the Tauri updater signature, and install the available
/// update. On Windows the installer exits Ularis after launching; on Linux the
/// user reopens the app after the command completes.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), CommandError> {
    if is_portable_build() {
        return Err(CommandError::update(
            "Automatic updates apply to the installed Ularis app. Download the latest portable build from GitHub Releases.",
        ));
    }
    let updater = app.updater().map_err(|error| {
        eprintln!("[ularis] updater setup failed: {error}");
        CommandError::update("Could not set up automatic updates.")
    })?;
    let update = updater
        .check()
        .await
        .map_err(|error| {
            eprintln!("[ularis] update check before install failed: {error}");
            CommandError::update(
                "Could not check for updates. Check your internet connection and try again.",
            )
        })?
        .ok_or_else(|| CommandError::update("Ularis is already up to date."))?;
    let mut downloaded: u64 = 0;
    let progress_app = app.clone();
    let finish_app = app;
    update
        .download_and_install(
            |chunk_length, content_length| {
                downloaded = downloaded.saturating_add(chunk_length as u64);
                let _ = progress_app.emit(
                    "updater-progress",
                    UpdateProgress {
                        downloaded,
                        total: content_length,
                    },
                );
            },
            || {
                let _ = finish_app.emit("updater-installing", ());
            },
        )
        .await
        .map_err(|error| {
            eprintln!("[ularis] update download/install failed: {error}");
            CommandError::update(
                "Could not download or install the update. Your current Ularis data is unchanged.",
            )
        })?;
    Ok(())
}

/// Build and run the desktop application.
///
/// Tauri calls this from `main.rs`. `#[cfg_attr(mobile, tauri::mobile_entry_point)]`
/// keeps the door open for native mobile targets later; it does nothing on
/// desktop builds.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            // Store data in the OS-specific per-app data folder, e.g.
            //   Windows: %APPDATA%\com.ularis.desktop\
            //   Linux:   ~/.local/share/com.ularis.desktop/
            // The identifier comes from `tauri.conf.json`. If an older
            // working-name folder (com.tabular.desktop) exists and this one has
            // no DB yet, copy the legacy DB/settings/token once without
            // deleting or modifying the legacy folder.
            let data_dir = app.path().app_data_dir()?;
            if migrate_legacy_app_data(&data_dir)? {
                eprintln!(
                    "[ularis] copied legacy data from {}",
                    legacy_data_dir(&data_dir).display()
                );
            }
            fs::create_dir_all(&data_dir)?;

            // Opening the database migrates it. A failure here stops startup
            // with a clear error instead of leaving a half-working window.
            let db_path = data_dir.join(DB_FILE_NAME);
            let database = Database::open(&db_path)?;
            // Save a latest rolling JSON backup on every launch. Failures are
            // logged but never block the app; the manual Backup dialog remains
            // available if the disk is full/read-only.
            let today = chrono::Local::now()
                .date_naive()
                .format("%Y-%m-%d")
                .to_string();
            if let Err(error) = create_rolling_backup(&database, &data_dir, &today) {
                eprintln!("[ularis] automatic local backup failed: {error}");
            }
            let web_dir = resolve_web_dir();

            // Keep the connection alive for the whole app lifetime; commands
            // reach it through `State<'_, AppState>`.
            app.manage(AppState {
                db: Mutex::new(database),
                phone_host: Mutex::new(None),
                data_dir,
                db_path,
                web_dir,
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_tasks,
            create_task,
            update_task,
            transfer_task,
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
            update_routine_schedule,
            list_projects,
            create_project,
            rename_project,
            update_project_settings,
            save_project_baseline,
            clear_project_baseline,
            delete_project,
            get_project_detail,
            create_project_task,
            update_project_task,
            add_project_dependency,
            remove_project_dependency,
            get_year_export,
            export_backup,
            import_backup,
            get_backup_status,
            set_task_panel_open,
            get_phone_host_status,
            start_phone_host,
            stop_phone_host,
            rotate_phone_host_token,
            get_sync_info,
            save_sync_settings,
            sync_now,
            auto_sync,
            list_day_tags,
            get_day_tag,
            create_day_tag,
            rename_day_tag,
            assign_day_tag,
            delete_day_tag,
            render_day_tag_qr,
            render_phone_url_qr,
            check_for_updates,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Ularis");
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
        let error =
            CommandError::from(CoreError::CorruptData("C:\\secret\\path\\ularis.db".into()));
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

    #[test]
    fn phone_host_token_is_persisted_and_urls_include_loopback() {
        let dir = std::env::temp_dir().join(format!("ularis-phone-host-{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("create temp dir");
        let first = load_or_create_host_token(&dir).expect("first token");
        assert_eq!(first.split('-').count(), 7);
        assert!(first.len() >= 16);
        let second = load_or_create_host_token(&dir).expect("reloaded token");
        assert_eq!(first, second);

        // Existing legacy 64-hex tokens stay readable so paired phones are kept.
        let legacy = "a".repeat(64);
        fs::write(dir.join("phone-host-token.txt"), &legacy).expect("write legacy token");
        assert_eq!(load_or_create_host_token(&dir).expect("legacy"), legacy);

        // Rotation replaces the file with a fresh word passphrase.
        let rotated = write_new_host_token(&dir).expect("rotated token");
        assert_ne!(rotated, legacy);
        assert_eq!(rotated.split('-').count(), 7);
        assert_eq!(
            load_or_create_host_token(&dir).expect("reload rotated"),
            rotated
        );

        let urls = phone_host_urls(4173);
        assert!(urls.iter().any(|url| url == "http://127.0.0.1:4173/"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_working_name_data_is_copied_once_without_touching_source() {
        let root = std::env::temp_dir().join(format!("ularis-legacy-data-{}", Uuid::new_v4()));
        let legacy = root.join("com.tabular.desktop");
        let data = root.join("com.ularis.desktop");
        fs::create_dir_all(&legacy).expect("legacy dir");
        fs::write(legacy.join("tabular.db"), b"legacy-db").expect("legacy db");
        fs::write(legacy.join("sync-settings.json"), b"{}").expect("legacy sync");
        fs::write(legacy.join("phone-host-token.txt"), b"token").expect("legacy token");

        assert!(migrate_legacy_app_data(&data).expect("migration"));
        assert_eq!(
            fs::read(data.join("ularis.db")).expect("new db"),
            b"legacy-db"
        );
        assert_eq!(
            fs::read(data.join("sync-settings.json")).expect("new sync"),
            b"{}"
        );
        assert_eq!(
            fs::read(data.join("phone-host-token.txt")).expect("new token"),
            b"token"
        );
        // Legacy files remain untouched as a fallback.
        assert_eq!(
            fs::read(legacy.join("tabular.db")).expect("legacy stays"),
            b"legacy-db"
        );

        // Once a new DB exists, migration does not overwrite it.
        fs::write(data.join("ularis.db"), b"new-db").expect("newer db");
        assert!(!migrate_legacy_app_data(&data).expect("second migration"));
        assert_eq!(
            fs::read(data.join("ularis.db")).expect("kept db"),
            b"new-db"
        );

        // A folder without a legacy DB is left alone.
        let empty = root.join("empty").join("com.ularis.desktop");
        assert!(!migrate_legacy_app_data(&empty).expect("empty migration"));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn automatic_backups_snapshot_today_prune_to_seven_and_ignore_other_files() {
        let root = std::env::temp_dir().join(format!("ularis-auto-backups-{}", Uuid::new_v4()));
        let backups = root.join(AUTO_BACKUP_DIR_NAME);
        fs::create_dir_all(&backups).expect("create backups dir");
        for day in 10..=18 {
            fs::write(
                backups.join(format!("{AUTO_BACKUP_PREFIX}2026-12-{day:02}.json")),
                b"{}",
            )
            .expect("seed old backup");
        }
        fs::write(backups.join("ularis-backup-2026-12-10.json"), b"{}")
            .expect("manual backup stays");
        fs::write(backups.join("notes.txt"), b"keep").expect("unrelated file stays");
        fs::write(backups.join(format!("{AUTO_BACKUP_PREFIX}bad.json")), b"{}")
            .expect("malformed auto-looking file stays");

        let date = NaiveDate::from_ymd_opt(2026, 12, 22).expect("valid date");
        let mut db = Database::open_in_memory().expect("open in-memory db");
        db.create_task("Backup task", "Backup notes", date)
            .expect("create task");

        let path = create_rolling_backup(&db, &root, "2026-12-22").expect("rolling backup");
        assert_eq!(
            path.file_name().and_then(|name| name.to_str()),
            Some("ularis-auto-2026-12-22.json")
        );
        let backup: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).expect("read backup"))
                .expect("backup JSON");
        assert_eq!(backup["schemaVersion"], ularis_core::SYNC_SCHEMA_VERSION);
        assert_eq!(backup["tasks"][0]["title"], "Backup task");
        assert_eq!(backup["tasks"][0]["notes"], "Backup notes");

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&path)
                .expect("backup metadata")
                .permissions()
                .mode()
                & 0o777;
            assert_eq!(mode, 0o600, "automatic backups must be private");
        }

        // Newest seven automatic files remain (13-18 plus today); older
        // automatic copies and malformed names are left untouched.
        let mut remaining: Vec<String> = fs::read_dir(&backups)
            .expect("list backups")
            .flatten()
            .filter_map(|entry| entry.file_name().into_string().ok())
            .collect();
        remaining.sort();
        assert_eq!(
            remaining,
            vec![
                "notes.txt",
                "ularis-auto-2026-12-13.json",
                "ularis-auto-2026-12-14.json",
                "ularis-auto-2026-12-15.json",
                "ularis-auto-2026-12-16.json",
                "ularis-auto-2026-12-17.json",
                "ularis-auto-2026-12-18.json",
                "ularis-auto-2026-12-22.json",
                "ularis-auto-bad.json",
                "ularis-backup-2026-12-10.json",
            ]
        );
        let status = backup_status(&root);
        assert_eq!(status.auto_backup_count, 7);
        assert_eq!(status.last_auto_backup_date.as_deref(), Some("2026-12-22"));
        assert_eq!(status.auto_backup_retention, AUTO_BACKUP_RETENTION);
        assert!(status.backup_directory.ends_with(AUTO_BACKUP_DIR_NAME));

        // Starting again on the same day refreshes today's snapshot.
        db.create_task("Second task", "", date)
            .expect("second task");
        create_rolling_backup(&db, &root, "2026-12-22").expect("refresh backup");
        let updated: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).expect("read updated backup"))
                .expect("updated backup JSON");
        assert_eq!(updated["tasks"].as_array().map(Vec::len), Some(2));
        assert_eq!(backup_status(&root).auto_backup_count, 7);

        // Non-canonical dates cannot escape the backup folder or become names.
        assert!(create_rolling_backup(&db, &root, "../2026-12-23").is_err());
        assert!(create_rolling_backup(&db, &root, "2026-12-3").is_err());
        let _ = fs::remove_dir_all(&root);
    }
}
