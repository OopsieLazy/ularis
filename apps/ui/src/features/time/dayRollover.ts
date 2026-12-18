/**
 * Pure helpers for local-midnight rollover.
 *
 * A desktop tracker is meant to stay open all day. At local midnight the app
 * must notice that "today" became a new calendar day, even though the window
 * stayed open. These helpers compute that next boundary without any React
 * state so the tricky date math can be unit-tested.
 */
import { toLocalIsoDate } from '../heatmap/heatmap';

/**
 * Milliseconds from `now` until the next local midnight (00:00:00.000 of the
 * following calendar day).
 *
 * Built with local `Date` parts (`day + 1` at hour 0) rather than adding 24 h,
 * so daylight-saving days of 23 or 25 hours still land exactly on midnight.
 * Always at least 1 ms, even if `now` is exactly on midnight (then it returns
 * a full day).
 */
export function millisecondsUntilNextLocalMidnight(now: Date): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(1, nextMidnight.getTime() - now.getTime());
}

/**
 * Local calendar date (`YYYY-MM-DD`) of the day after `now`.
 * Example: 2026-12-31 23:59 local → `2027-01-01`.
 */
export function nextLocalDayIso(now: Date): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return toLocalIsoDate(tomorrow);
}
