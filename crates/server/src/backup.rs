//! Opt-in scheduled JSON backups for the self-hosted server.
//!
//! When `ULARIS_BACKUP_DIR` is set, the server writes a complete schema-v4
//! snapshot (`Database::export_sync_snapshot`) shortly after startup and then
//! every `ULARIS_BACKUP_INTERVAL_HOURS` hours (default 24, max 168). Only the
//! newest `ULARIS_BACKUP_KEEP` canonical files (default 7, max 365) are kept;
//! manual backups and unrelated files in the same folder are never touched.
//!
//! Backups reuse the same JSON snapshot format as `GET /api/v1/backup` and
//! `Settings -> Backup`, so they can be restored through the existing API or
//! desktop dialog. File names are UTC timestamps such as
//! `ularis-server-2026-12-23T01-02-03-123Z.json`; writes go through a private
//! temp file + rename so a failed/interrupted write never leaves a half file.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::{DateTime, NaiveDateTime, Utc};
use tokio::task::JoinHandle;
use ularis_core::Database;

use crate::AppState;

/// Folder for automatic server backups. Unset or blank disables the feature.
pub const BACKUP_DIR_ENV: &str = "ULARIS_BACKUP_DIR";
/// Hours between automatic server backups (whole number, 1..=168).
pub const BACKUP_INTERVAL_HOURS_ENV: &str = "ULARIS_BACKUP_INTERVAL_HOURS";
/// Number of newest automatic server backups to keep (whole number, 1..=365).
pub const BACKUP_KEEP_ENV: &str = "ULARIS_BACKUP_KEEP";
/// Default backup interval: once per day.
pub const DEFAULT_BACKUP_INTERVAL_HOURS: u64 = 24;
/// Default number of scheduled server backups kept.
pub const DEFAULT_BACKUP_KEEP: usize = 7;
/// Upper bound for the interval to catch config typos early.
pub const MAX_BACKUP_INTERVAL_HOURS: u64 = 168;
/// Upper bound for retention to avoid unbounded backup folders.
pub const MAX_BACKUP_KEEP: usize = 365;

const BACKUP_PREFIX: &str = "ularis-server-";
const BACKUP_SUFFIX: &str = ".json";
const BACKUP_TIMESTAMP_FORMAT: &str = "%Y-%m-%dT%H-%M-%S-%3fZ";

/// Validated server backup settings from the environment.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BackupConfig {
    /// Dedicated folder for automatic JSON backups (created if missing).
    pub directory: PathBuf,
    /// Delay between automatic backups (at least one hour in production).
    pub interval: Duration,
    /// Maximum number of canonical automatic backups retained.
    pub retention: usize,
}

/// Parse backup environment variables. Returns `Ok(None)` when
/// `ULARIS_BACKUP_DIR` is unset/blank so the scheduler stays disabled.
pub fn backup_config_from_env<F>(lookup: &F) -> Result<Option<BackupConfig>, String>
where
    F: Fn(&str) -> Option<String>,
{
    let Some(directory) = lookup(BACKUP_DIR_ENV) else {
        return Ok(None);
    };
    let directory = directory.trim();
    if directory.is_empty() {
        return Ok(None);
    }
    let interval_hours = parse_bounded_env(
        lookup(BACKUP_INTERVAL_HOURS_ENV),
        DEFAULT_BACKUP_INTERVAL_HOURS,
        1,
        MAX_BACKUP_INTERVAL_HOURS,
        BACKUP_INTERVAL_HOURS_ENV,
    )?;
    let retention = parse_bounded_env(
        lookup(BACKUP_KEEP_ENV),
        DEFAULT_BACKUP_KEEP as u64,
        1,
        MAX_BACKUP_KEEP as u64,
        BACKUP_KEEP_ENV,
    )? as usize;
    Ok(Some(BackupConfig {
        directory: PathBuf::from(directory),
        interval: Duration::from_secs(interval_hours * 60 * 60),
        retention,
    }))
}

fn parse_bounded_env(
    raw: Option<String>,
    default: u64,
    min: u64,
    max: u64,
    name: &str,
) -> Result<u64, String> {
    let Some(raw) = raw else {
        return Ok(default);
    };
    let trimmed = raw.trim();
    let value: u64 = trimmed.parse().map_err(|_| {
        format!("{name} must be a whole number between {min} and {max} (got {raw:?}).")
    })?;
    if !(min..=max).contains(&value) {
        return Err(format!(
            "{name} must be between {min} and {max} (got {value})."
        ));
    }
    Ok(value)
}

/// Canonical backup filename for a UTC timestamp (sortable, Windows-safe).
pub fn backup_file_name(timestamp: DateTime<Utc>) -> String {
    format!(
        "{BACKUP_PREFIX}{}{BACKUP_SUFFIX}",
        timestamp.format(BACKUP_TIMESTAMP_FORMAT)
    )
}

/// Parse a canonical automatic-backup file name; any other file is ignored.
fn backup_timestamp_from_name(name: &str) -> Option<DateTime<Utc>> {
    let stem = name
        .strip_prefix(BACKUP_PREFIX)?
        .strip_suffix(BACKUP_SUFFIX)?;
    let parsed = NaiveDateTime::parse_from_str(stem, BACKUP_TIMESTAMP_FORMAT).ok()?;
    let timestamp = parsed.and_utc();
    // Reject non-canonical names so pruning can never touch odd lookalikes.
    (backup_file_name(timestamp) == name).then_some(timestamp)
}

/// List canonical automatic backups oldest-first. Missing/unreadable folders
/// behave like an empty list.
fn server_backup_files(directory: &Path) -> Vec<(DateTime<Utc>, PathBuf)> {
    let mut files = Vec::new();
    let Ok(entries) = fs::read_dir(directory) else {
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
        if let Some(timestamp) = backup_timestamp_from_name(name) {
            files.push((timestamp, entry.path()));
        }
    }
    files.sort_by_key(|(timestamp, _)| *timestamp);
    files
}

/// Keep only the newest `retention` canonical backups. Manual/unrelated/
/// malformed files are never deleted.
fn prune_server_backups(directory: &Path, retention: usize) -> std::io::Result<()> {
    let files = server_backup_files(directory);
    let remove_count = files.len().saturating_sub(retention);
    for (_, path) in files.into_iter().take(remove_count) {
        fs::remove_file(path)?;
    }
    Ok(())
}

/// Create private files on Unix from the start (task/note data is sensitive).
fn write_private_file(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = {
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .mode(0o600)
                .open(path)?
        }
        #[cfg(not(unix))]
        {
            OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .open(path)?
        }
    };
    file.write_all(bytes)?;
    file.flush()?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

/// Write one complete schema-v4 JSON backup for `timestamp` into the configured
/// folder, then prune older canonical backups beyond `retention`.
///
/// A write to the same timestamp refreshes that day/second's file (useful for
/// tests and repeated startup backups); unrelated files are left untouched.
pub fn write_server_backup(
    database: &Database,
    config: &BackupConfig,
    timestamp: DateTime<Utc>,
) -> Result<PathBuf, String> {
    if config.retention == 0 {
        return Err("server backup retention must be at least 1".into());
    }
    let snapshot = database
        .export_sync_snapshot()
        .map_err(|error| format!("could not export server backup snapshot: {error}"))?;
    let json = serde_json::to_vec_pretty(&snapshot)
        .map_err(|error| format!("could not encode server backup: {error}"))?;

    let directory = &config.directory;
    if !directory.exists() {
        fs::create_dir_all(directory)
            .map_err(|error| format!("could not create backup folder: {error}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(directory, fs::Permissions::from_mode(0o700));
        }
    }

    let file_name = backup_file_name(timestamp);
    let destination = directory.join(&file_name);
    let temp_path = directory.join(format!(".{file_name}.{}.tmp", uuid::Uuid::now_v7()));
    if let Err(error) = write_private_file(&temp_path, &json) {
        let _ = fs::remove_file(&temp_path);
        return Err(format!("could not write server backup: {error}"));
    }
    // Windows rename does not replace an existing file; same-timestamp
    // refreshes remove the old copy first. On Unix rename is atomic.
    #[cfg(windows)]
    if destination.exists() {
        if let Err(error) = fs::remove_file(&destination) {
            let _ = fs::remove_file(&temp_path);
            return Err(format!("could not replace server backup: {error}"));
        }
    }
    if let Err(error) = fs::rename(&temp_path, &destination) {
        let _ = fs::remove_file(&temp_path);
        return Err(format!("could not finalize server backup: {error}"));
    }
    prune_server_backups(directory, config.retention)
        .map_err(|error| format!("could not prune old server backups: {error}"))?;
    Ok(destination)
}

/// Spawn the background backup loop. The first backup happens immediately
/// (Tokio's interval fires its first tick at once); later backups follow every
/// `config.interval`. Errors are logged and never stop the server.
pub fn start_backup_scheduler(state: AppState, config: BackupConfig) -> JoinHandle<()> {
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(config.interval);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            ticker.tick().await;
            let database = state.db_handle();
            let task_config = config.clone();
            let result = tokio::task::spawn_blocking(move || {
                let db = database
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                write_server_backup(&db, &task_config, Utc::now())
            })
            .await;
            match result {
                Ok(Ok(path)) => {
                    tracing::info!(backup = %path.display(), "server backup written");
                }
                Ok(Err(error)) => {
                    tracing::warn!(%error, "server backup failed; will retry");
                }
                Err(error) => {
                    tracing::warn!(%error, "server backup task failed; will retry");
                }
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    use ularis_core::Database;
    use uuid::Uuid;

    fn timestamp(hour: u32, minute: u32, second: u32, millis: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 23, hour, minute, second)
            .single()
            .expect("valid timestamp")
            + chrono::Duration::milliseconds(i64::from(millis))
    }

    fn temp_dir(label: &str) -> PathBuf {
        std::env::temp_dir().join(format!("ularis-server-backup-{label}-{}", Uuid::new_v4()))
    }

    fn config(directory: &Path, retention: usize) -> BackupConfig {
        BackupConfig {
            directory: directory.to_path_buf(),
            interval: Duration::from_secs(24 * 60 * 60),
            retention,
        }
    }

    fn canonical_names(directory: &Path) -> Vec<String> {
        let Ok(entries) = fs::read_dir(directory) else {
            return Vec::new();
        };
        let mut names: Vec<String> = entries
            .flatten()
            .filter_map(|entry| entry.file_name().into_string().ok())
            .filter(|name| backup_timestamp_from_name(name).is_some())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn backup_config_uses_defaults_overrides_and_rejects_invalid_values() {
        let none = |_name: &str| None;
        assert_eq!(
            backup_config_from_env(&none).expect("disabled config"),
            None
        );
        let blank = |name: &str| (name == BACKUP_DIR_ENV).then(|| "   ".to_owned());
        assert_eq!(
            backup_config_from_env(&blank).expect("blank dir disables"),
            None
        );

        let dir_only =
            |name: &str| (name == BACKUP_DIR_ENV).then(|| " /tmp/ularis-backups ".to_owned());
        let parsed = backup_config_from_env(&dir_only)
            .expect("valid default config")
            .expect("enabled");
        assert_eq!(parsed.directory, PathBuf::from("/tmp/ularis-backups"));
        assert_eq!(
            parsed.interval,
            Duration::from_secs(DEFAULT_BACKUP_INTERVAL_HOURS * 3600)
        );
        assert_eq!(parsed.retention, DEFAULT_BACKUP_KEEP);

        let overrides = |name: &str| match name {
            BACKUP_DIR_ENV => Some("C:\\UlarisBackups".to_owned()),
            BACKUP_INTERVAL_HOURS_ENV => Some(" 6 ".to_owned()),
            BACKUP_KEEP_ENV => Some("3".to_owned()),
            _ => None,
        };
        let parsed = backup_config_from_env(&overrides)
            .expect("valid override config")
            .expect("enabled");
        assert_eq!(parsed.directory, PathBuf::from("C:\\UlarisBackups"));
        assert_eq!(parsed.interval, Duration::from_secs(6 * 3600));
        assert_eq!(parsed.retention, 3);

        for raw in ["0", "169", "abc", "-1"] {
            let bad_hours = |name: &str| match name {
                BACKUP_DIR_ENV => Some("/tmp/backups".to_owned()),
                BACKUP_INTERVAL_HOURS_ENV => Some(raw.to_owned()),
                _ => None,
            };
            let error = backup_config_from_env(&bad_hours).expect_err("invalid hours");
            assert!(error.contains(BACKUP_INTERVAL_HOURS_ENV), "error: {error}");
        }
        for raw in ["0", "366", "abc"] {
            let bad_keep = |name: &str| match name {
                BACKUP_DIR_ENV => Some("/tmp/backups".to_owned()),
                BACKUP_KEEP_ENV => Some(raw.to_owned()),
                _ => None,
            };
            let error = backup_config_from_env(&bad_keep).expect_err("invalid keep");
            assert!(error.contains(BACKUP_KEEP_ENV), "error: {error}");
        }
    }

    #[test]
    fn backup_file_name_and_parser_are_canonical() {
        let when = timestamp(1, 2, 3, 456);
        let name = backup_file_name(when);
        assert_eq!(name, "ularis-server-2026-12-23T01-02-03-456Z.json");
        assert_eq!(backup_timestamp_from_name(&name), Some(when));
        assert_eq!(
            backup_timestamp_from_name("ularis-server-2026-12-23.json"),
            None
        );
        assert_eq!(backup_timestamp_from_name("ularis-server-bad.json"), None);
        assert_eq!(backup_timestamp_from_name("notes.txt"), None);
    }

    #[test]
    fn server_backup_writes_schema_v4_json_private_and_prunes_old_files() {
        let root = temp_dir("write");
        let backups = root.join("backups");
        fs::create_dir_all(&backups).expect("create backups folder");
        for (index, stamp) in [
            timestamp(0, 0, 0, 0),
            timestamp(0, 0, 1, 0),
            timestamp(0, 0, 2, 0),
        ]
        .into_iter()
        .enumerate()
        {
            fs::write(
                backups.join(backup_file_name(stamp)),
                format!("{{\"old\":{index}}}"),
            )
            .expect("seed old backup");
        }
        fs::write(backups.join("notes.txt"), b"keep").expect("unrelated file");
        fs::write(backups.join("ularis-server-manual.json"), b"keep manual")
            .expect("manual backup");

        let mut db = Database::open_in_memory().expect("open in-memory db");
        let day = chrono::NaiveDate::from_ymd_opt(2026, 12, 23).expect("date");
        db.create_task("Server backup task", "Backup notes", day)
            .expect("create task");
        let settings = config(&backups, 3);
        let when = timestamp(0, 0, 3, 0);

        let path = write_server_backup(&db, &settings, when).expect("write backup");
        assert_eq!(
            path.file_name().and_then(|name| name.to_str()),
            Some("ularis-server-2026-12-23T00-00-03-000Z.json")
        );
        let backup: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&path).expect("read backup"))
                .expect("backup JSON");
        assert_eq!(
            backup["schemaVersion"],
            ularis_core::SYNC_SCHEMA_VERSION,
            "server backups use the portable schema-v4 snapshot"
        );
        assert_eq!(backup["tasks"][0]["title"], "Server backup task");
        assert_eq!(backup["tasks"][0]["notes"], "Backup notes");

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&path)
                .expect("backup metadata")
                .permissions()
                .mode()
                & 0o777;
            assert_eq!(mode, 0o600, "server backups must be private");
        }

        // Newest three canonical backups remain; manual/unrelated files stay.
        assert_eq!(
            canonical_names(&backups),
            vec![
                "ularis-server-2026-12-23T00-00-01-000Z.json",
                "ularis-server-2026-12-23T00-00-02-000Z.json",
                "ularis-server-2026-12-23T00-00-03-000Z.json",
            ]
        );
        assert!(backups.join("notes.txt").exists());
        assert!(backups.join("ularis-server-manual.json").exists());

        // Same-timestamp rewrite refreshes the snapshot in place.
        db.create_task("Second task", "", day).expect("second task");
        let refreshed = write_server_backup(&db, &settings, when).expect("refresh backup");
        assert_eq!(refreshed, path);
        let refreshed_json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&refreshed).expect("read refreshed"))
                .expect("refreshed JSON");
        assert_eq!(refreshed_json["tasks"].as_array().map(Vec::len), Some(2));
        assert_eq!(canonical_names(&backups).len(), 3);

        // Retention zero is rejected before touching files.
        let bad = config(&backups, 0);
        assert!(write_server_backup(&db, &bad, when).is_err());
        let _ = fs::remove_dir_all(&root);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn scheduler_writes_an_initial_backup_and_keeps_running() {
        let root = temp_dir("loop");
        let backups = root.join("backups");
        let mut db = Database::open_in_memory().expect("open in-memory db");
        let day = chrono::NaiveDate::from_ymd_opt(2026, 12, 23).expect("date");
        db.create_task("Loop task", "", day).expect("create task");
        let state = AppState::new(db, None).expect("valid state");
        let settings = BackupConfig {
            directory: backups.clone(),
            interval: Duration::from_millis(35),
            retention: 10,
        };
        let handle = start_backup_scheduler(state, settings);
        let start = tokio::time::Instant::now();
        loop {
            if canonical_names(&backups).len() >= 2 {
                break;
            }
            assert!(
                start.elapsed() < Duration::from_secs(3),
                "scheduler did not write periodic backups in time"
            );
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        handle.abort();
        let _ = handle.await;

        let names = canonical_names(&backups);
        assert!(names.len() >= 2, "expected initial + periodic backups");
        let backup: serde_json::Value = serde_json::from_str(
            &fs::read_to_string(backups.join(&names[0])).expect("read scheduled backup"),
        )
        .expect("scheduled backup JSON");
        assert_eq!(backup["tasks"][0]["title"], "Loop task");
        let _ = fs::remove_dir_all(&root);
    }
}
