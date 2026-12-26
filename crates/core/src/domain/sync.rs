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
    /// Optional project ownership and timeline fields (ADR 0027 / schema v7).
    #[serde(default)]
    pub project_id: Option<Uuid>,
    #[serde(default)]
    pub parent_task_id: Option<Uuid>,
    #[serde(default)]
    pub end_date: Option<NaiveDate>,
    #[serde(default)]
    pub is_milestone: bool,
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

/// One project row including its tombstone (schema v7).
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncProject {
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub id: Uuid,
    pub title: String,
}

/// One finish-to-start project dependency row including its tombstone.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncProjectDependency {
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub id: Uuid,
    pub project_id: Uuid,
    pub predecessor_task_id: Uuid,
    pub successor_task_id: Uuid,
}

/// Wire schema version for `SyncSnapshot` (matches SQLite schema v7:
/// projects, project_dependencies, task project/parent/date-range/milestone
/// fields, routine `end_date`). The restore/merge paths explicitly accept and
/// upgrade v4, v5, and v6 snapshots per the backup policy.
pub const SYNC_SCHEMA_VERSION: u32 = 7;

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
    #[serde(default)]
    pub projects: Vec<SyncProject>,
    #[serde(default)]
    pub project_dependencies: Vec<SyncProjectDependency>,
}

impl SyncSnapshot {
    /// Build a snapshot for the current wire/schema version.
    pub fn current(
        tasks: Vec<SyncTask>,
        notes: Vec<SyncNote>,
        routines: Vec<SyncRoutine>,
        day_tags: Vec<SyncDayTag>,
        projects: Vec<SyncProject>,
        project_dependencies: Vec<SyncProjectDependency>,
    ) -> Self {
        Self {
            schema_version: SYNC_SCHEMA_VERSION,
            tasks,
            notes,
            routines,
            day_tags,
            projects,
            project_dependencies,
        }
    }

    /// Canonical ordering so converged snapshots compare equal across sides.
    pub fn sorted(mut self) -> Self {
        self.tasks.sort_by_key(|row| row.id);
        self.notes.sort_by_key(|row| row.date);
        self.routines.sort_by_key(|row| row.id);
        self.day_tags.sort_by_key(|row| row.id);
        self.projects.sort_by_key(|row| row.id);
        self.project_dependencies.sort_by_key(|row| row.id);
        self
    }
}
