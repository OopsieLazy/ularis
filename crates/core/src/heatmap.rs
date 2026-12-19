//! Heatmap scoring: how many completed tasks paint a day's square.
//!
//! # Adaptive scale with a low-volume floor
//!
//! The colour gradient is relative to the **busiest day in the displayed year**
//! (the "peak"), much like a GitHub contribution graph: when your daily average
//! rises, the next peak pushes yesterday's smaller days into lighter levels.
//! To keep a brand-new or low-volume year encouraging, the denominator never
//! drops below [`HEAT_BASELINE_PEAK`] (8 tasks). That reproduces the original
//! fixed experience for counts up to 6–8 and only turns adaptive once a day
//! exceeds the floor.
//!
//! ```text
//! scale = max(year_peak, 8)
//!
//! completed / scale     level
//! ------------------    -----
//! 0                     0
//! > 0 and < 25%         1
//! >= 25% and < 50%      2
//! >= 50% and < 75%      3
//! >= 75%                4  (includes the peak day itself)
//! ```
//!
//! Worked examples:
//! - No day above 8 → scale is 8, so 1→1, 2–3→2, 4–5→3, 6+→4 (unchanged).
//! - Peak around 10 → 5 tasks is 3, 10 is 4.
//! - Later peak 20 → those same 5 tasks become 2 and 10 becomes 3 (lighter).
//!
//! The ratios use integer cross-multiplication so there are no floating-point
//! rounding surprises. Keep this rule in sync with
//! `apps/ui/src/features/heatmap/heatmap.ts`; Rust is authoritative, and the
//! TypeScript copy exists for optimistic live recolouring + the browser demo.
//!
//! Individual recurring tasks use a separate binary consistency heatmap (green
//! when done, pale when missed, transparent when not scheduled); this module
//! governs the overall daily completion heatmap.

/// Highest heat level (darkest green square).
pub const MAX_HEAT_LEVEL: u8 = 4;

/// Lowest denominator used for the relative scale. With a floor of 8, the
/// thresholds land on 6 / 4 / 2 completions — exactly the original fixed 0–4
/// table for low-volume users.
pub const HEAT_BASELINE_PEAK: u32 = 8;

/// Effective denominator for a year: the busiest day's count, but never below
/// [`HEAT_BASELINE_PEAK`].
///
/// ```
/// use tabular_core::heatmap::heat_scale;
///
/// assert_eq!(heat_scale(0), 8);
/// assert_eq!(heat_scale(6), 8);
/// assert_eq!(heat_scale(20), 20);
/// ```
pub const fn heat_scale(year_peak: u32) -> u32 {
    if year_peak > HEAT_BASELINE_PEAK {
        year_peak
    } else {
        HEAT_BASELINE_PEAK
    }
}

/// Turn a day's completed-task count into a heat level (0–4) relative to the
/// busiest day in the same displayed year.
///
/// Days with no completions are always level 0 (soft neutral, never shamed).
/// The peak day itself is always level 4 once `completed >= year_peak > 0`.
///
/// ```
/// use tabular_core::heatmap::heat_level_for;
///
/// // Low-volume floor behaves like the original fixed thresholds.
/// assert_eq!(heat_level_for(0, 0), 0);
/// assert_eq!(heat_level_for(1, 6), 1);
/// assert_eq!(heat_level_for(3, 6), 2);
/// assert_eq!(heat_level_for(5, 6), 3);
/// assert_eq!(heat_level_for(6, 6), 4);
///
/// // As the year's peak grows, earlier days lighten.
/// assert_eq!(heat_level_for(5, 10), 3);
/// assert_eq!(heat_level_for(5, 20), 2);
/// assert_eq!(heat_level_for(10, 10), 4);
/// assert_eq!(heat_level_for(10, 20), 3);
/// ```
pub const fn heat_level_for(completed: u32, year_peak: u32) -> u8 {
    if completed == 0 {
        return 0;
    }

    let scale = heat_scale(year_peak) as u64;
    let count = completed as u64;

    // 75% or more of the scale → darkest.
    if count * 4 >= scale * 3 {
        return MAX_HEAT_LEVEL;
    }
    // 50% or more → level 3.
    if count * 2 >= scale {
        return 3;
    }
    // 25% or more → level 2.
    if count * 4 >= scale {
        return 2;
    }
    // Any remaining completed task is still visible progress.
    1
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_completed_tasks_is_always_level_zero() {
        assert_eq!(heat_level_for(0, 0), 0);
        assert_eq!(heat_level_for(0, 5), 0);
        assert_eq!(heat_level_for(0, 100), 0);
    }

    #[test]
    fn low_volume_floor_matches_the_original_fixed_thresholds() {
        // With peak <= 8, scale = 8 → 1→1, 2–3→2, 4–5→3, 6+→4.
        for peak in [0, 1, 4, 6, 8] {
            assert_eq!(heat_scale(peak), HEAT_BASELINE_PEAK);
            assert_eq!(heat_level_for(1, peak), 1);
            assert_eq!(heat_level_for(2, peak), 2);
            assert_eq!(heat_level_for(3, peak), 2);
            assert_eq!(heat_level_for(4, peak), 3);
            assert_eq!(heat_level_for(5, peak), 3);
            assert_eq!(heat_level_for(6, peak), 4);
            assert_eq!(heat_level_for(8, peak), 4);
        }
    }

    #[test]
    fn the_peak_day_is_always_the_darkest_level_once_above_the_floor() {
        for peak in [9, 10, 12, 20, 50, 500] {
            assert_eq!(heat_level_for(peak, peak), MAX_HEAT_LEVEL);
            assert_eq!(heat_level_for(peak + 3, peak), MAX_HEAT_LEVEL);
        }
    }

    #[test]
    fn raising_the_yearly_peak_lightens_earlier_days() {
        // At peak 10: 5 tasks is 50% (level 3) and 10 is the peak (level 4).
        assert_eq!(heat_level_for(5, 10), 3);
        assert_eq!(heat_level_for(10, 10), 4);
        // At peak 12: 5 tasks drops below 50% (level 2); 6+ stays level 3.
        assert_eq!(heat_level_for(5, 12), 2);
        assert_eq!(heat_level_for(6, 12), 3);
        assert_eq!(heat_level_for(9, 12), 4);
        // Later, peak 20: the same 5 tasks is 25% (level 2) and 10 is 50% (3).
        assert_eq!(heat_level_for(5, 20), 2);
        assert_eq!(heat_level_for(10, 20), 3);
        assert_eq!(heat_level_for(15, 20), 4);
    }

    #[test]
    fn band_edges_use_integer_ratios_without_rounding_drift() {
        // Peak 100 makes percentages obvious.
        assert_eq!(heat_level_for(24, 100), 1);
        assert_eq!(heat_level_for(25, 100), 2);
        assert_eq!(heat_level_for(49, 100), 2);
        assert_eq!(heat_level_for(50, 100), 3);
        assert_eq!(heat_level_for(74, 100), 3);
        assert_eq!(heat_level_for(75, 100), 4);
    }

    #[test]
    fn very_large_counts_never_exceed_the_maximum_level() {
        assert_eq!(heat_level_for(100, 10), MAX_HEAT_LEVEL);
        assert_eq!(heat_level_for(u32::MAX, 1), MAX_HEAT_LEVEL);
    }
}
