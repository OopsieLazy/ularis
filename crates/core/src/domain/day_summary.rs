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
    /// Build a summary from a date and its completed-task count.
    pub const fn from_completed(date: NaiveDate, completed: u32) -> Self {
        Self {
            date,
            completed,
            heat_level: heat_level_for(completed),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summary_derives_its_heat_level_from_the_count() {
        let date = NaiveDate::from_ymd_opt(2026, 12, 18).expect("valid test date");
        let summary = DaySummary::from_completed(date, 3);

        assert_eq!(summary.completed, 3);
        assert_eq!(summary.heat_level, 2);
    }
}
