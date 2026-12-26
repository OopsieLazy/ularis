//! Projects, one-level subtasks, milestones, and finish-to-start dependencies.
//!
//! A project groups ordinary task rows (`tasks.project_id`) so a larger goal
//! can be split into tasks and subtasks (`parent_task_id`, one level only) and
//! shown on a focused timeline. Project tasks remain normal tasks for Today,
//! day details, exports, and the heatmap. Dependencies are stored separately as
//! directed finish-to-start edges; scheduling is handled by `project_repo`.

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::validation::validate_project_title;

/// A named container for a larger task split into one subtask level.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    /// Client-generated UUIDv7, stable across offline use and sync.
    pub id: Uuid,
    /// Trimmed project name, 1–200 characters.
    pub title: String,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC.
    pub updated_at: DateTime<Utc>,
}

/// Compact project card data computed from active project tasks.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    /// The project definition itself.
    pub project: Project,
    /// Active top-level tasks (subtasks are counted via their parent).
    pub task_count: u32,
    /// Completed top-level tasks (parent completion rolls up from children).
    pub completed_count: u32,
    /// Earliest start date across all active project tasks, if any.
    pub start_date: Option<NaiveDate>,
    /// Latest inclusive end date across all active project tasks, if any.
    pub end_date: Option<NaiveDate>,
}

/// One simple finish-to-start dependency (predecessor must finish first).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDependency {
    /// Client-generated UUIDv7.
    pub id: Uuid,
    /// Owning project.
    pub project_id: Uuid,
    /// Task that must finish before the successor starts.
    pub predecessor_task_id: Uuid,
    /// Task constrained to start after the predecessor ends.
    pub successor_task_id: Uuid,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC.
    pub updated_at: DateTime<Utc>,
}

/// Everything needed to render one project workspace/timeline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDetail {
    /// The project definition.
    pub project: Project,
    /// Active tasks and subtasks in the project.
    pub tasks: Vec<crate::domain::Task>,
    /// Active finish-to-start dependencies in the project.
    pub dependencies: Vec<ProjectDependency>,
}

/// Validate and normalize a project name (same 1–200 char rule as tasks).
pub fn normalize_project_title(raw: &str) -> Result<String, crate::error::CoreError> {
    validate_project_title(raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_json_uses_camel_case_and_optional_dates() {
        let created_at = DateTime::parse_from_rfc3339("2026-12-25T08:00:00Z")
            .expect("timestamp")
            .with_timezone(&Utc);
        let summary = ProjectSummary {
            project: Project {
                id: Uuid::parse_str("0193a5b0-0000-7000-8000-000000000001").expect("uuid"),
                title: "Launch".to_owned(),
                created_at,
                updated_at: created_at,
            },
            task_count: 2,
            completed_count: 1,
            start_date: Some(NaiveDate::from_ymd_opt(2026, 12, 20).expect("date")),
            end_date: None,
        };
        let json = serde_json::to_value(&summary).expect("serialise summary");
        assert_eq!(json["project"]["title"], "Launch");
        assert_eq!(json["taskCount"], 2);
        assert_eq!(json["completedCount"], 1);
        assert_eq!(json["startDate"], "2026-12-20");
        assert_eq!(json["endDate"], serde_json::Value::Null);
    }
}
