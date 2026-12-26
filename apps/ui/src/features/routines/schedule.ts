/**
 * Pure weekday-schedule helpers for recurring tasks.
 *
 * ISO weekday numbers are used everywhere: 1 = Monday … 7 = Sunday. Keeping
 * this mapping in one place avoids mixing JavaScript's Sunday-first `getDay()`
 * with the core's Monday-first schedule mask.
 */
import { addDaysIso } from '../heatmap/heatmap';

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

/** Quick duration choices for finite recurring tasks (e.g. 1 week). */
export type RepeatPreset = 'ongoing' | 'week1' | 'week2' | 'month1' | 'custom';

export interface RepeatOption {
  value: RepeatPreset;
  label: string;
}

export const REPEAT_OPTIONS: readonly RepeatOption[] = [
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'week1', label: '1 week' },
  { value: 'week2', label: '2 weeks' },
  { value: 'month1', label: '1 month' },
  { value: 'custom', label: 'Custom end date…' },
];

const SHORT_MONTHS = [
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
];

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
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
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Add calendar months using UTC math, clamping to the target month's last day. */
export function addMonthsClampedIso(iso: string, months: number): string | null {
  const parts = parseIsoDate(iso);
  if (!parts) {
    return null;
  }
  const targetMonthIndex = parts.month - 1 + months;
  const targetYear = parts.year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0),
  ).getUTCDate();
  const day = Math.min(parts.day, lastDay);
  return `${String(targetYear).padStart(4, '0')}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Inclusive end date for a preset starting on `startIso`, or null for ongoing.
 * "1 week" = 7 consecutive calendar days (start + 6 days). "1 month" covers
 * one calendar month's worth of days (start inclusive through the day before
 * the same date next month), clamped at month ends.
 */
export function endDateForRepeatPreset(
  preset: Exclude<RepeatPreset, 'custom'>,
  startIso: string,
): string | null {
  switch (preset) {
    case 'ongoing':
      return null;
    case 'week1':
      return addDaysIso(startIso, 6);
    case 'week2':
      return addDaysIso(startIso, 13);
    case 'month1': {
      const nextMonth = addMonthsClampedIso(startIso, 1);
      return nextMonth ? addDaysIso(nextMonth, -1) : null;
    }
  }
}

function isoWeekdayOf(iso: string): number | null {
  const parts = parseIsoDate(iso);
  if (!parts) {
    return null;
  }
  const jsDay = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day),
  ).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

/** True when at least one selected weekday occurs in the inclusive window. */
export function hasScheduledOccurrence(
  weekdays: readonly number[],
  startIso: string,
  endIso: string,
): boolean {
  if (parseIsoDate(startIso) === null || parseIsoDate(endIso) === null) {
    return false;
  }
  if (endIso < startIso) {
    return false;
  }
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDaysIso(startIso, offset);
    if (candidate === null || candidate > endIso) {
      break;
    }
    const weekday = isoWeekdayOf(candidate);
    if (weekday !== null && weekdays.includes(weekday)) {
      return true;
    }
  }
  return false;
}

/** Compact readable date for card meta lines, e.g. "Dec 31, 2026". */
export function formatShortDate(iso: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) {
    return iso;
  }
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}
