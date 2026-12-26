//! Sync wire types (ADR 0014): full-row snapshots including tombstones.
//!
//! Derived `Ord` places `updated_at` first, then the remaining fields, giving a
//! deterministic last-write-wins merge order across desktop and server. The
//! merge engine lives in `storage/sync_repo.rs` and is shared by both shells.

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// One task row including soft-delete metadata used by sync.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncTask {
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub task_date: NaiveDate,
    pub completed_at: Option<DateTime<Utc>>,
    pub id: Uuid,
    pub routine_id: Option<Uuid>,
    pub title: String,
    pub notes: String,
    /// Optional "waiting on / delegated to" note (empty when unused).
    #[serde(default)]
    pub waiting_on: String,
}

/// One daily-note row including its tombstone.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncNote {
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub date: NaiveDate,
    pub body: String,
}

/// One recurring-routine row including weekday schedule, optional inclusive
/// end date for finite plans, and tombstone.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncRoutine {
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub id: Uuid,
    pub title: String,
    pub start_date: NaiveDate,
    pub archived_on: Option<NaiveDate>,
    #[serde(default)]
    pub end_date: Option<NaiveDate>,
    pub weekdays: Vec<u8>,
}

/// One physical day tag mapping row including its tombstone (ADR 0015).
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncDayTag {
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub id: Uuid,
    pub label: String,
    pub assigned_date: Option<NaiveDate>,
}

/// Wire schema version for `SyncSnapshot` (matches SQLite schema v6:
/// `routines.end_date`, `tasks.waiting_on`, `day_tags`). The restore/merge
/// paths explicitly accept and upgrade v4 and v5 snapshots per the backup
/// policy.
pub const SYNC_SCHEMA_VERSION: u32 = 6;

fn default_sync_schema_version() -> u32 {
    SYNC_SCHEMA_VERSION
}

/// Complete sync snapshot of all rows (active + tombstones) on a device/server.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSnapshot {
    /// Non-zero mismatch is rejected by merge so old/new clients fail clearly.
    #[serde(default = "default_sync_schema_version")]
    pub schema_version: u32,
    pub tasks: Vec<SyncTask>,
    pub notes: Vec<SyncNote>,
    pub routines: Vec<SyncRoutine>,
    #[serde(default)]
    pub day_tags: Vec<SyncDayTag>,
}

impl SyncSnapshot {
    /// Build a snapshot for the current wire/schema version.
    pub fn current(
        tasks: Vec<SyncTask>,
        notes: Vec<SyncNote>,
        routines: Vec<SyncRoutine>,
        day_tags: Vec<SyncDayTag>,
    ) -> Self {
        Self {
            schema_version: SYNC_SCHEMA_VERSION,
            tasks,
            notes,
            routines,
            day_tags,
        }
    }

    /// Canonical ordering so converged snapshots compare equal across sides.
    pub fn sorted(mut self) -> Self {
        self.tasks.sort_by_key(|row| row.id);
        self.notes.sort_by_key(|row| row.date);
        self.routines.sort_by_key(|row| row.id);
        self.day_tags.sort_by_key(|row| row.id);
        self
    }
}
