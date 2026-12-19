//! Daily recurring task ("routine") types and per-task consistency heatmaps.
//!
//! A routine is something the user wants to do **every day**, such as "Exercise"
//! or "Read 10 pages". For each scheduled day the core lazily creates one
//! ordinary [`crate::domain::Task`] occurrence linked by `routine_id`; checking
//! that task off is what paints the routine's consistency square green.

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A daily recurring task definition.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Routine {
    /// Client-generated UUIDv7, stable across offline use and future sync.
    pub id: Uuid,
    /// Human-readable name, 1–200 trimmed characters.
    pub title: String,
    /// First local calendar day the routine is scheduled (inclusive).
    pub start_date: NaiveDate,
    /// First local day it is **no longer** scheduled (exclusive). `None` while
    /// active. Archiving is permanent in this version so past gaps never
    /// silently turn into "missed" days.
    pub archived_on: Option<NaiveDate>,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC.
    pub updated_at: DateTime<Utc>,
}

/// Aggregate consistency numbers for one routine, computed in core so every
/// shell and the future HTTP API agree on the definitions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineStats {
    /// All scheduled days from `start_date` up to today (or archive day - 1),
    /// inclusive.
    pub scheduled_days: u32,
    /// Scheduled days that have a completed occurrence (never exceeds
    /// `scheduled_days`).
    pub completed_days: u32,
    /// `completed_days / scheduled_days` rounded to a whole percentage (0–100).
    pub consistency_percent: u8,
    /// Consecutive completed scheduled days ending today. If today is scheduled
    /// but not yet completed, the streak ending yesterday still counts (today
    /// is not "missed" until it is over). Always 0 for archived routines.
    pub current_streak: u32,
    /// Longest run of consecutive completed scheduled days ever recorded.
    pub best_streak: u32,
    /// Scheduled days inside the rolling 30-day window ending today.
    pub last30_scheduled_days: u32,
    /// Completed scheduled days inside that rolling 30-day window.
    pub last30_completed_days: u32,
}

/// One calendar day in a routine's consistency grid.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineDay {
    /// Local calendar date.
    pub date: NaiveDate,
    /// True when the routine is scheduled on this date (from `start_date` until
    /// the archive cut-off). Future active days are scheduled; the UI styles
    /// them as "future" rather than "missed".
    pub scheduled: bool,
    /// True when a non-deleted completed occurrence exists for this date.
    pub completed: bool,
}

/// A routine plus its consistency grid for one displayed year and its stats.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineHeatmap {
    /// The routine definition (title, dates, archive state).
    pub routine: Routine,
    /// Calendar year represented by `days`.
    pub year: i32,
    /// Every calendar day of `year`, Jan 1 → Dec 31, with scheduled/completed
    /// flags. The UI never has to infer routine schedules.
    pub days: Vec<RoutineDay>,
    /// All-time consistency statistics as of the `today` passed by the shell.
    pub stats: RoutineStats,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routine_json_uses_camel_case() {
        let created_at = DateTime::parse_from_rfc3339("2026-12-18T08:00:00Z")
            .expect("timestamp")
            .with_timezone(&Utc);
        let routine = Routine {
            id: Uuid::parse_str("0193a5b0-0000-7000-8000-000000000001").expect("uuid"),
            title: "Exercise".to_owned(),
            start_date: NaiveDate::from_ymd_opt(2026, 12, 18).expect("date"),
            archived_on: None,
            created_at,
            updated_at: created_at,
        };
        let json = serde_json::to_value(&routine).expect("serialise routine");
        assert_eq!(json["startDate"], "2026-12-18");
        assert_eq!(json["archivedOn"], serde_json::Value::Null);

        let stats = RoutineStats {
            scheduled_days: 10,
            completed_days: 8,
            consistency_percent: 80,
            current_streak: 3,
            best_streak: 5,
            last30_scheduled_days: 10,
            last30_completed_days: 8,
        };
        let stats_json = serde_json::to_value(stats).expect("serialise stats");
        assert_eq!(stats_json["consistencyPercent"], 80);
        assert_eq!(stats_json["last30CompletedDays"], 8);
    }
}
