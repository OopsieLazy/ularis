//! Recurring task ("routine") types, weekday scheduling rules, and per-task
//! consistency heatmaps.
//!
//! A routine is something the user wants to do on a repeating schedule, such as
//! "Exercise" every day or "Read 10 pages" on Mondays/Wednesdays/Fridays. For
//! each scheduled day the core lazily creates one ordinary
//! [`crate::domain::Task`] occurrence linked by `routine_id`; checking that task
//! off is what paints the routine's consistency square green.

use chrono::{DateTime, Datelike, Days, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::CoreError;

/// ISO weekday numbers: 1 = Monday … 7 = Sunday.
pub const ALL_WEEKDAYS: [u8; 7] = [1, 2, 3, 4, 5, 6, 7];

/// A recurring task definition (daily by default, or selected weekdays), with
/// an optional inclusive end date for finite plans such as "every day for a
/// week". `None` keeps the routine ongoing until archived.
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
    /// Optional last local calendar day the routine is scheduled (inclusive).
    /// `None` means ongoing; finite routines simply stop being scheduled after
    /// this day while keeping all history/stats.
    #[serde(default)]
    pub end_date: Option<NaiveDate>,
    /// Selected ISO weekdays (1 = Monday … 7 = Sunday), sorted and unique.
    /// All seven values mean "daily"; existing routines migrate to that.
    #[serde(default = "all_weekdays")]
    pub weekdays: Vec<u8>,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC.
    pub updated_at: DateTime<Utc>,
}

fn all_weekdays() -> Vec<u8> {
    ALL_WEEKDAYS.to_vec()
}

impl Routine {
    /// True when `date` falls in this routine's active span and matches one of
    /// its selected weekdays.
    pub fn is_scheduled_on(&self, date: NaiveDate) -> bool {
        date >= self.start_date
            && self.end_date.is_none_or(|end| date <= end)
            && self.archived_on.is_none_or(|archived| date < archived)
            && self
                .weekdays
                .contains(&(date.weekday().number_from_monday() as u8))
    }
}

/// Validate UI/API weekdays and convert them to a 7-bit mask
/// (bit 0 = Monday … bit 6 = Sunday). Duplicate days are harmless.
pub fn weekdays_to_mask(weekdays: &[u8]) -> Result<u8, CoreError> {
    if weekdays.is_empty() {
        return Err(CoreError::Validation(
            "Choose at least one weekday for the recurring task.".to_owned(),
        ));
    }
    let mut mask = 0u8;
    for &day in weekdays {
        if !(1..=7).contains(&day) {
            return Err(CoreError::Validation(
                "Weekdays must be between 1 (Monday) and 7 (Sunday).".to_owned(),
            ));
        }
        mask |= 1 << (day - 1);
    }
    Ok(mask)
}

/// Convert a stored 7-bit weekday mask back into sorted ISO weekday numbers.
pub fn weekdays_from_mask(mask: u8) -> Result<Vec<u8>, CoreError> {
    if !(1..=127).contains(&mask) {
        return Err(CoreError::CorruptData(format!(
            "invalid routine weekdays mask {mask}"
        )));
    }
    Ok((1..=7).filter(|day| mask & (1 << (day - 1)) != 0).collect())
}

/// True when a stored weekday mask includes the weekday of `date`.
pub fn mask_contains_date(mask: u8, date: NaiveDate) -> bool {
    let day = date.weekday().number_from_monday() as u8;
    mask & (1 << (day - 1)) != 0
}

/// Validate a routine schedule and return its weekday mask.
///
/// Shared by create and sync import so both reject an end date before the
/// start date and a finite window with no selected weekday (which would create
/// an unusable routine that never appears in Today).
pub fn validate_routine_schedule(
    start_date: NaiveDate,
    weekdays: &[u8],
    end_date: Option<NaiveDate>,
) -> Result<u8, CoreError> {
    let mask = weekdays_to_mask(weekdays)?;
    if let Some(end) = end_date {
        if end < start_date {
            return Err(CoreError::Validation(
                "End date cannot be before the start date.".to_owned(),
            ));
        }
        let mut occurs = false;
        for offset in 0..7u64 {
            let Some(candidate) = start_date.checked_add_days(Days::new(offset)) else {
                break;
            };
            if candidate > end {
                break;
            }
            if mask_contains_date(mask, candidate) {
                occurs = true;
                break;
            }
        }
        if !occurs {
            return Err(CoreError::Validation(
                "Choose at least one weekday that falls between the start and end dates."
                    .to_owned(),
            ));
        }
    }
    Ok(mask)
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
            end_date: None,
            weekdays: ALL_WEEKDAYS.to_vec(),
            created_at,
            updated_at: created_at,
        };
        let json = serde_json::to_value(&routine).expect("serialise routine");
        assert_eq!(json["startDate"], "2026-12-18");
        assert_eq!(json["archivedOn"], serde_json::Value::Null);
        assert_eq!(json["endDate"], serde_json::Value::Null);
        assert_eq!(json["weekdays"], serde_json::json!([1, 2, 3, 4, 5, 6, 7]));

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
