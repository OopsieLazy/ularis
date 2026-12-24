//! The `Task` domain model.
//!
//! `Task` is what both shells send to the UI. Soft-delete metadata
//! (`deleted_at`) stays inside storage so normal API payloads cannot
//! accidentally resurrect or expose deleted rows.

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A single thing the user wants to finish on a specific local calendar day.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    /// Client-generated UUIDv7. Generating IDs on the device lets offline
    /// tasks keep a stable identity when they are synced later.
    pub id: Uuid,
    /// Short task title, 1–200 characters after trimming.
    pub title: String,
    /// Optional longer notes attached to this task. Empty string when unused.
    #[serde(default)]
    pub notes: String,
    /// Optional "waiting on / delegated to" text (empty when unused). Trimmed
    /// and capped at 120 characters; shown as a chip and included in exports.
    #[serde(default)]
    pub waiting_on: String,
    /// The local day this task belongs to (`YYYY-MM-DD`).
    pub task_date: NaiveDate,
    /// When the task was completed, stored in UTC. `None` means still open.
    pub completed_at: Option<DateTime<Utc>>,
    /// Set when this row is today's occurrence of a daily recurring task
    /// ("routine"); `None` for ordinary one-off tasks. Routine occurrences are
    /// generated automatically and should be managed through their routine.
    pub routine_id: Option<Uuid>,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC; used by future sync to detect changes.
    pub updated_at: DateTime<Utc>,
}

impl Task {
    /// Returns `true` when the task has been marked complete.
    pub fn is_completed(&self) -> bool {
        self.completed_at.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_task() -> Task {
        let id = Uuid::parse_str("0193a5b0-0000-7000-8000-000000000001").expect("valid uuid");
        let task_date = NaiveDate::from_ymd_opt(2026, 12, 18).expect("valid date");
        let created_at = DateTime::parse_from_rfc3339("2026-12-18T08:00:00Z")
            .expect("valid timestamp")
            .with_timezone(&Utc);

        Task {
            id,
            title: "Write project rules".to_owned(),
            notes: String::new(),
            waiting_on: String::new(),
            task_date,
            completed_at: None,
            routine_id: None,
            created_at,
            updated_at: created_at,
        }
    }

    #[test]
    fn open_task_is_not_completed() {
        assert!(!sample_task().is_completed());
    }

    #[test]
    fn completed_task_is_completed() {
        let mut task = sample_task();
        task.completed_at = Some(task.created_at);
        assert!(task.is_completed());
    }

    #[test]
    fn json_uses_camel_case_and_iso_dates() {
        let task = sample_task();
        let json = serde_json::to_value(&task).expect("serialise task");

        assert_eq!(json["taskDate"], "2026-12-18");
        assert_eq!(json["createdAt"], "2026-12-18T08:00:00Z");
        assert!(json["completedAt"].is_null());
        assert_eq!(json["waitingOn"], "");
    }
}
