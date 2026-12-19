//! A single square of the heatmap: one calendar day and its completion count.

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::heatmap::heat_level_for;

/// One calendar day as shown in the contribution grid.
///
/// `date` is a local calendar date (`YYYY-MM-DD`) rather than an instant in
/// time. A day belongs to the user's local calendar, so "today's square" never
/// shifts because a UTC timestamp crossed midnight.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DaySummary {
    /// Local calendar date in ISO-8601 form, e.g. `2026-12-18`.
    pub date: NaiveDate,
    /// How many active tasks for that day are marked complete.
    pub completed: u32,
    /// Heat level 0–4 derived from `completed` with fixed thresholds.
    pub heat_level: u8,
}

impl DaySummary {
    /// Build a summary from a date, its completed-task count, and the busiest
    /// day's count in the same displayed year (`year_peak`).
    ///
    /// The level is relative to `year_peak` with the low-volume floor described
    /// in `crate::heatmap`.
    pub const fn from_completed(date: NaiveDate, completed: u32, year_peak: u32) -> Self {
        Self {
            date,
            completed,
            heat_level: heat_level_for(completed, year_peak),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summary_derives_its_heat_level_from_the_count_and_yearly_peak() {
        let date = NaiveDate::from_ymd_opt(2026, 12, 18).expect("valid test date");

        let low_volume = DaySummary::from_completed(date, 3, 3);
        assert_eq!(low_volume.completed, 3);
        assert_eq!(
            low_volume.heat_level, 2,
            "floor of 8 keeps 3 tasks at level 2"
        );

        let busy_year = DaySummary::from_completed(date, 3, 20);
        assert_eq!(busy_year.completed, 3);
        assert_eq!(busy_year.heat_level, 1, "3 of 20 is below the 25% band");

        let lighter_after_peak = DaySummary::from_completed(date, 5, 20);
        assert_eq!(lighter_after_peak.heat_level, 2);
        assert_eq!(DaySummary::from_completed(date, 5, 10).heat_level, 3);
    }
}
