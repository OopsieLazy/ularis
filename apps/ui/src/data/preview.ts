/**
 * SCAFFOLD-ONLY preview data for the Milestone 0 UI shell.
 *
 * This lets the heatmap be designed, tested, and reviewed before the real
 * SQLite-backed data flow exists. It is deterministic (the same date always
 * gets the same result), so screenshots and tests stay stable.
 *
 * TODO(Milestone 1, docs/roadmap.md): delete this file and load real
 * `DaySummary` values from the desktop core or the server API instead.
 */
import {
  levelForCompleted,
  yearDates,
  type HeatmapDay,
} from '../features/heatmap/heatmap';

/**
 * How many completions each pseudo-random bucket represents. Repeating low
 * values gives a realistic mix of quiet, steady, and strong days while every
 * heat level still appears across a year.
 */
const COMPLETION_BUCKETS = [0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6] as const;

/**
 * FNV-1a: a tiny, fast, well-distributed string hash. We only need
 * repeatable variety for a preview, not cryptographic randomness.
 */
function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    // Math.imul keeps 32-bit multiplication identical across engines.
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Build one preview year of heatmap days.
 *
 * @param year Four-digit calendar year, e.g. `2026`.
 * @param highlightDate Optional ISO date (normally today) pinned to three
 *   completed tasks. The default preview screen should show a positive,
 *   mid-green "today" instead of a random empty square, so the first
 *   impression matches the product's encouraging tone.
 */
export function createPreviewDays(
  year: number,
  highlightDate?: string,
): HeatmapDay[] {
  return yearDates(year).map((date) => {
    const bucket =
      date === highlightDate
        ? 3
        : (COMPLETION_BUCKETS[hashString(date) % COMPLETION_BUCKETS.length] ??
          0);
    return {
      date,
      completed: bucket,
      level: levelForCompleted(bucket),
    };
  });
}
