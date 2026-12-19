/**
 * Pure weekday-schedule helpers for recurring tasks.
 *
 * ISO weekday numbers are used everywhere: 1 = Monday … 7 = Sunday. Keeping
 * this mapping in one place avoids mixing JavaScript's Sunday-first `getDay()`
 * with the core's Monday-first schedule mask.
 */

export interface WeekdayOption {
  /** ISO weekday number (1 = Monday … 7 = Sunday). */
  value: number;
  /** Single-letter label for the compact weekday picker. */
  short: string;
  /** Short three-letter label used in card meta text. */
  abbr: string;
  /** Full weekday name for accessibility labels. */
  label: string;
}

export const WEEKDAY_OPTIONS: readonly WeekdayOption[] = [
  { value: 1, short: 'M', abbr: 'Mon', label: 'Monday' },
  { value: 2, short: 'T', abbr: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'W', abbr: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'T', abbr: 'Thu', label: 'Thursday' },
  { value: 5, short: 'F', abbr: 'Fri', label: 'Friday' },
  { value: 6, short: 'S', abbr: 'Sat', label: 'Saturday' },
  { value: 7, short: 'S', abbr: 'Sun', label: 'Sunday' },
];

export const ALL_WEEKDAYS: readonly number[] = WEEKDAY_OPTIONS.map(
  (option) => option.value,
);

/** Toggle one weekday in a sorted, duplicate-free selection. */
export function toggleWeekday(selected: readonly number[], day: number): number[] {
  if (selected.includes(day)) {
    return selected.filter((value) => value !== day);
  }
  return [...selected, day].sort((left, right) => left - right);
}

/** Human label such as "Daily", "Weekdays", "Weekends", or "Mon, Wed, Fri". */
export function formatWeekdaySchedule(weekdays: readonly number[]): string {
  const sorted = [...new Set(weekdays)]
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7)
    .sort((left, right) => left - right);
  if (sorted.length === 7) {
    return 'Daily';
  }
  if (
    sorted.length === 5 &&
    sorted.every((day, index) => day === index + 1)
  ) {
    return 'Weekdays';
  }
  if (sorted.length === 2 && sorted[0] === 6 && sorted[1] === 7) {
    return 'Weekends';
  }
  const abbrs = WEEKDAY_OPTIONS.filter((option) =>
    sorted.includes(option.value),
  ).map((option) => option.abbr);
  return abbrs.length > 0 ? abbrs.join(', ') : 'Not scheduled';
}

/** Accessible weekday list, e.g. "Monday, Wednesday, Friday". */
export function formatWeekdayNames(weekdays: readonly number[]): string {
  const names = WEEKDAY_OPTIONS.filter((option) =>
    weekdays.includes(option.value),
  ).map((option) => option.label);
  return names.length > 0 ? names.join(', ') : 'No weekdays selected';
}
