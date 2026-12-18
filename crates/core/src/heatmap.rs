//! Heatmap scoring: how many completed tasks paint a day's square.
//!
//! The thresholds are intentionally **fixed**, not relative to the busiest day.
//! If levels were relative, adding a productive day later would make older days
//! look lighter, which feels like losing progress. Fixed levels keep the reward
//! for finishing a task immediate and predictable.
//!
//! # Level table
//!
//! | Completed tasks | Level | Meaning |
//! | --- | --- | --- |
//! | 0 | 0 | No green, no judgement |
//! | 1 | 1 | A start |
//! | 2–3 | 2 | Building momentum |
//! | 4–5 | 3 | Strong day |
//! | 6+ | 4 | Fullest green |
//!
//! Keep these thresholds in sync with `apps/ui/src/features/heatmap/heatmap.ts`.
//! The Rust function is authoritative; the TypeScript copy is used only for
//! optimistic recolouring of today's square and for the browser demo/test
//! backend (Milestone 1). Loaded heatmap data always uses the `heatLevel`
//! computed here.

/// Highest heat level (darkest green square).
pub const MAX_HEAT_LEVEL: u8 = 4;

/// Turn a day's count of completed tasks into a heat level from 0 to 4.
///
/// ```
/// use tabular_core::heatmap::heat_level_for;
///
/// assert_eq!(heat_level_for(0), 0);
/// assert_eq!(heat_level_for(1), 1);
/// assert_eq!(heat_level_for(3), 2);
/// assert_eq!(heat_level_for(6), 4);
/// ```
pub const fn heat_level_for(completed_tasks: u32) -> u8 {
    match completed_tasks {
        0 => 0,
        1 => 1,
        2..=3 => 2,
        4..=5 => 3,
        _ => MAX_HEAT_LEVEL,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_completed_tasks_is_level_zero() {
        assert_eq!(heat_level_for(0), 0);
    }

    #[test]
    fn each_threshold_maps_to_the_documented_level() {
        // One task is visible progress; more tasks step through the palette.
        assert_eq!(heat_level_for(1), 1);
        assert_eq!(heat_level_for(2), 2);
        assert_eq!(heat_level_for(3), 2);
        assert_eq!(heat_level_for(4), 3);
        assert_eq!(heat_level_for(5), 3);
        assert_eq!(heat_level_for(6), 4);
    }

    #[test]
    fn very_large_counts_stay_at_the_maximum_level() {
        assert_eq!(heat_level_for(100), MAX_HEAT_LEVEL);
        assert_eq!(heat_level_for(u32::MAX), MAX_HEAT_LEVEL);
    }
}
