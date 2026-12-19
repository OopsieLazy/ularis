/**
 * Pure heatmap helpers: scoring, calendar layout, and date formatting.
 *
 * Nothing here touches React or the DOM, which keeps the tricky calendar math
 * easy to test. The grid is always Sunday-first, mirroring GitHub's
 * contribution graph, with columns as weeks and rows as weekdays.
 *
 * IMPORTANT: `levelForCompleted` mirrors `heat_level_for` in
 * `crates/core/src/heatmap.rs`. The Rust function is authoritative and its
 * `heatLevel` is what the heatmap shows after loading. This TypeScript copy is
 * used only for (a) optimistic recolouring of today's square while toggling
 * and (b) the browser demo/test backend. Both copies must stay identical.
 */

/** Green intensity: 0 = empty, 4 = darkest. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;

/** One calendar day and how much green it deserves. */
export interface HeatmapDay {
  /** Local calendar date in `YYYY-MM-DD` form. */
  date: string;
  /** Number of tasks completed that day. */
  completed: number;
  /** Green intensity, always derived from `completed`. */
  level: HeatLevel;
}

/** How many recurring-task occurrences are scheduled/completed on a day. */
export interface ScheduleDayInfo {
  scheduled: number;
  completed: number;
}

/** Accessible secondary marker state for a scheduled recurring-task day. */
export type ScheduleCellState = 'done' | 'partial' | 'missed' | 'open' | 'upcoming';

/**
 * Decide the secondary schedule marker for one day. The main green heat level
 * still encodes completed task count; this marker only adds non-colour-only
 * schedule context (filled dot = all scheduled routines done, half dot = some,
 * hollow/missed = none, dashed = upcoming).
 */
export function scheduleCellStateFor(
  date: string,
  info: ScheduleDayInfo | undefined,
  highlightDate: string | undefined,
): ScheduleCellState | undefined {
  if (!info || info.scheduled <= 0) {
    return undefined;
  }
  if (info.completed >= info.scheduled) {
    return 'done';
  }
  if (info.completed > 0) {
    return 'partial';
  }
  if (highlightDate && date > highlightDate) {
    return 'upcoming';
  }
  if (highlightDate && date === highlightDate) {
    return 'open';
  }
  return 'missed';
}

/** Every possible heat level in display order (used by the legend). */
export const HEAT_LEVELS: readonly HeatLevel[] = [0, 1, 2, 3, 4];

/** Days per week; each column in the grid contains this many cells. */
export const DAYS_PER_WEEK = 7;

/**
 * Weekday labels shown to the left of the grid. Index 0 is Sunday to match
 * `Date#getUTCDay()`. Empty strings are days whose label GitHub also hides to
 * keep the row uncluttered.
 */
export const WEEKDAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''] as const;

/** Short month names for the label row above the grid. */
const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Full month names used for screen-reader and tooltip dates. */
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Full weekday names, indexed like `getUTCDay()` (0 = Sunday). */
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** A month label positioned at a zero-based week column. */
export interface MonthLabel {
  label: string;
  column: number;
}

/** A column of the heatmap (Sunday through Saturday), padded with `null`. */
export type HeatmapWeek = ReadonlyArray<HeatmapDay | null>;

/**
 * Lowest denominator for the adaptive colour scale. With a floor of 8, the
 * 25/50/75% bands land on 2 / 4 / 6 completed tasks — the original fixed
 * thresholds for low-volume years.
 */
export const HEAT_BASELINE_PEAK = 8;

/** Effective scale denominator for a year: its peak day, but never below 8. */
export function heatScale(yearPeak: number): number {
  return Math.max(yearPeak, HEAT_BASELINE_PEAK);
}

/** Header choice for the overall heatmap: auto-fit large or small + compact window. */
export type HeatmapSize = 'large' | 'compact';

/**
 * Layout constants for the auto-fit "Large" heatmap grid.
 *
 * The weekday label column (24 px) plus the 8 px gap before the week columns
 * gives 32 px of horizontal space that cannot hold cells; `fitHeatmapMetrics`
 * reserves it while solving for the largest square cell that still fits the
 * white heatmap card. Keep these in sync with `--weekday-width`, the 8 px
 * `.heatmap-inner` / `.heatmap-body` gap, and the compact defaults in
 * `styles.css` (10 px cell / 3 px gap).
 */
export const HEATMAP_WEEKDAY_RESERVE = 32;
export const HEATMAP_MIN_CELL = 10;
export const HEATMAP_MAX_CELL = 24;
const HEATMAP_DEFAULT_GAP = 3;
const HEATMAP_FIT_GAP_RATIO = 0.22;
const HEATMAP_MIN_GAP = 2;
const HEATMAP_MAX_GAP = 6;

/** Square cell size and gap chosen for one rendered heatmap card. */
export interface HeatmapFitMetrics {
  cell: number;
  gap: number;
}

/**
 * Pick square cell + gap sizes that fill (but never overflow) the card width
 * for the visible year's week count.
 *
 * Algorithm (plain language): try the small range of gaps 2–6 px. For each
 * gap, solve how wide a square cell would have to be to use all remaining
 * width. Keep the candidate whose gap is closest to 22% of its cell size
 * (a balanced GitHub-like rhythm, preferring larger cells when close). If the
 * card is narrower than the minimum fitted grid, fall back to the original
 * 10 px cell / 3 px gap; the existing horizontal scroller then handles phones
 * without shrinking touch targets or shrinking the cells to unreadable dots.
 *
 * Pure and DOM-free so it is cheap to unit test (including leap-year 54-week
 * layouts). The component applies the returned numbers as the `--cell` /
 * `--gap` CSS custom properties.
 */
export function fitHeatmapMetrics(
  availableWidth: number,
  weekCount: number,
): HeatmapFitMetrics {
  const fallback: HeatmapFitMetrics = {
    cell: HEATMAP_MIN_CELL,
    gap: HEATMAP_DEFAULT_GAP,
  };
  if (
    !Number.isFinite(availableWidth) ||
    availableWidth <= 0 ||
    !Number.isFinite(weekCount) ||
    weekCount < 1
  ) {
    return fallback;
  }

  let best: { metrics: HeatmapFitMetrics; score: number } | null = null;
  for (let gap = HEATMAP_MIN_GAP; gap <= HEATMAP_MAX_GAP; gap += 1) {
    const rawCell =
      (availableWidth -
        HEATMAP_WEEKDAY_RESERVE -
        (weekCount - 1) * gap) /
      weekCount;
    if (!Number.isFinite(rawCell) || rawCell < HEATMAP_MIN_CELL) {
      continue;
    }
    const cappedCell = Math.min(HEATMAP_MAX_CELL, rawCell);
    // Round down to hundredths so the rendered grid can never overflow the
    // measured card by a rounding pixel and trigger a surprise scrollbar.
    const cell = Math.floor(cappedCell * 100) / 100;
    const score = Math.abs(gap / cell - HEATMAP_FIT_GAP_RATIO);
    if (!best || score < best.score - 1e-9) {
      best = { metrics: { cell, gap }, score };
    }
  }

  return best ? best.metrics : fallback;
}

/**
 * Convert a day's completed-task count into a heat level (0–4) relative to the
 * busiest day in the same displayed year.
 *
 * `scale = max(yearPeak, 8)`, then bands: ≥75% → 4, ≥50% → 3, ≥25% → 2, any
 * other completed task → 1. With the default `yearPeak = 0` this reproduces the
 * original fixed thresholds (1→1, 2–3→2, 4–5→3, 6+→4). As the year's peak
 * grows past 8, earlier smaller days move to lighter levels (for example 5
 * tasks is level 3 at peak 10 and level 2 at peak 20).
 *
 * Mirrors `heat_level_for` / `heat_scale` in `crates/core/src/heatmap.rs`,
 * which is authoritative. Used for optimistic live recolouring of today's
 * square and by the browser demo/test backend.
 */
export function levelForCompleted(completed: number, yearPeak = 0): HeatLevel {
  if (completed <= 0) {
    return 0;
  }

  const scale = heatScale(yearPeak);
  if (completed * 4 >= scale * 3) {
    return 4;
  }
  if (completed * 2 >= scale) {
    return 3;
  }
  if (completed * 4 >= scale) {
    return 2;
  }
  return 1;
}

/**
 * Build a UTC Date for pure calendar math. Using UTC (not local time) avoids
 * daylight-saving transitions adding or removing an hour and shifting a day.
 * `setUTCFullYear` is used instead of `Date.UTC` so years below 100 still work.
 */
function utcDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, day);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

/** Weekday of a calendar date: 0 = Sunday … 6 = Saturday. */
export function weekdayOf(year: number, monthIndex: number, day: number): number {
  return utcDate(year, monthIndex, day).getUTCDay();
}

/** Number of days in a month, accounting for leap years. */
function daysInMonth(year: number, monthIndex: number): number {
  // Day 0 of the next month is the last day of this month.
  return utcDate(year, monthIndex + 1, 0).getUTCDate();
}

/** True for Gregorian leap years (2024 and 2028 yes; 2100 no). */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Format a local calendar date as `YYYY-MM-DD`. */
export function isoDate(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

/**
 * Every calendar date in a year, in order. Example for 2026:
 * `['2026-01-01', '2026-01-02', …, '2026-12-31']`.
 */
export function yearDates(year: number): string[] {
  const dates: string[] = [];
  for (let month = 0; month < 12; month += 1) {
    const count = daysInMonth(year, month);
    for (let day = 1; day <= count; day += 1) {
      dates.push(isoDate(year, month, day));
    }
  }
  return dates;
}

/** Format a `Date` using the viewer's local calendar day as `YYYY-MM-DD`. */
export function toLocalIsoDate(date: Date): string {
  return isoDate(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Split and sanity-check a `YYYY-MM-DD` string; returns `null` if malformed. */
function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
}

/** Turn `YYYY-MM-DD` into a readable label like `December 18, 2026`. */
export function formatReadableDate(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) {
    // Defensive fallback: never crash the grid over one malformed label.
    return iso;
  }

  const monthName = MONTH_NAMES[parts.month - 1] ?? '';
  return `${monthName} ${parts.day}, ${parts.year}`;
}

/** Weekday name for `YYYY-MM-DD`, e.g. `Friday`. Empty string if malformed. */
export function weekdayNameOf(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) {
    return '';
  }
  return WEEKDAY_NAMES[weekdayOf(parts.year, parts.month - 1, parts.day)] ?? '';
}

/**
 * Add (or subtract) whole calendar days to a `YYYY-MM-DD` string using UTC
 * date math, so daylight-saving changes never shift the result by an hour.
 * Returns `null` when the input is malformed. Used by heatmap keyboard
 * navigation (Left/Right = ±7 days, Up/Down = ±1 day).
 */
export function addDaysIso(iso: string, deltaDays: number): string | null {
  const parts = parseIsoParts(iso);
  if (!parts) {
    return null;
  }

  const shifted = utcDate(parts.year, parts.month - 1, parts.day + deltaDays);
  return isoDate(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
}

/**
 * Lay out a full year as Sunday-first week columns.
 *
 * - Every day from January 1 to December 31 gets exactly one cell, even when
 *   the caller only supplies days that have activity. Missing days become
 *   zero-completion cells, which is what the grid must show for quiet days.
 * - `null` entries pad the days before January 1 and after December 31 so
 *   every column has seven cells.
 * - Levels are always recomputed from `completed` and `yearPeak`, so
 *   inconsistent input can never paint a day with the wrong shade. Pass the
 *   displayed year's busiest-day count as `yearPeak` for the adaptive scale;
 *   leaving it at the default `0` preserves the old fixed thresholds (callers
 *   such as `App` that show a real year's data must pass its peak).
 *
 * A year spans 53 or 54 columns; the grid uses the actual length.
 */
export function buildHeatmapWeeks(
  year: number,
  days: readonly HeatmapDay[] = [],
  yearPeak = 0,
): HeatmapWeek[] {
  const byDate = new Map(days.map((day) => [day.date, day.completed]));
  const firstWeekday = weekdayOf(year, 0, 1);

  const cells: Array<HeatmapDay | null> = Array.from(
    { length: firstWeekday },
    () => null,
  );

  for (const date of yearDates(year)) {
    const completed = byDate.get(date) ?? 0;
    cells.push({
      date,
      completed,
      level: levelForCompleted(completed, yearPeak),
    });
  }

  // Pad the final week so it also has seven slots.
  while (cells.length % DAYS_PER_WEEK !== 0) {
    cells.push(null);
  }

  const weeks: HeatmapWeek[] = [];
  for (let index = 0; index < cells.length; index += DAYS_PER_WEEK) {
    weeks.push(cells.slice(index, index + DAYS_PER_WEEK));
  }
  return weeks;
}

/**
 * Place short month labels above the week where each month begins.
 * Example: 2026 starts on a Thursday, so January appears over column 0 and
 * February (which starts on a Sunday) appears over column 5.
 */
export function monthLabels(year: number, weekCount: number): MonthLabel[] {
  if (weekCount <= 0) {
    return [];
  }

  const labels: MonthLabel[] = [];
  let dayOffset = weekdayOf(year, 0, 1); // leading null cells before Jan 1

  for (let month = 0; month < 12; month += 1) {
    const column = Math.min(Math.floor(dayOffset / DAYS_PER_WEEK), weekCount - 1);
    labels.push({ label: MONTH_LABELS[month] ?? '', column });
    dayOffset += daysInMonth(year, month);
  }

  return labels;
}

/** Sum of completed tasks across every real cell (ignores padding). */
export function countCompleted(weeks: readonly HeatmapWeek[]): number {
  let total = 0;
  for (const week of weeks) {
    for (const day of week) {
      total += day?.completed ?? 0;
    }
  }
  return total;
}

/** Number of days with at least one completed task. */
export function countActiveDays(weeks: readonly HeatmapWeek[]): number {
  let total = 0;
  for (const week of weeks) {
    for (const day of week) {
      if (day && day.completed > 0) {
        total += 1;
      }
    }
  }
  return total;
}
