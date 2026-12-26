/**
 * Pure helpers shared by the in-memory demo and browser-local backends.
 *
 * Both adapters mirror the Rust core's validation, weekday scheduling, and
 * routine consistency rules. Keeping the formulas and limits here prevents the
 * two offline transports from drifting apart (and trims duplicate code from
 * the lazy browser-local chunk and the initial demo bundle).
 */
import { addDaysIso, yearDates } from '../features/heatmap/heatmap';
import { BackendError } from './errors';
import {
  DAY_NOTE_MAX_CHARS,
  TASK_NOTES_MAX_CHARS,
  TASK_TITLE_MAX_CHARS,
  TASK_WAITING_ON_MAX_CHARS,
  type DayNote,
  type Routine,
  type RoutineDay,
  type RoutineStats,
} from './types';

export const ALL_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

/** Project a stored note row onto the public daily-note shape. */
export function toDayNote(row: {
  date: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}): DayNote {
  return {
    date: row.date,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Project a stored routine row onto the public routine shape. */
export function toRoutine(row: {
  id: string;
  title: string;
  startDate: string;
  archivedOn: string | null;
  endDate: string | null;
  weekdays: readonly number[];
  createdAt: string;
  updatedAt: string;
}): Routine {
  return {
    id: row.id,
    title: row.title,
    startDate: row.startDate,
    archivedOn: row.archivedOn,
    endDate: row.endDate,
    weekdays: [...row.weekdays],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function validationError(message: string): BackendError {
  return new BackendError('validation', message);
}

export function validateTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw validationError('Task title cannot be empty.');
  }
  if ([...trimmed].length > TASK_TITLE_MAX_CHARS) {
    throw validationError(
      `Task title must be ${TASK_TITLE_MAX_CHARS} characters or fewer.`,
    );
  }
  return trimmed;
}

export function validateNotes(raw: string): string {
  if ([...raw].length > TASK_NOTES_MAX_CHARS) {
    throw validationError(
      `Task notes must be ${TASK_NOTES_MAX_CHARS} characters or fewer.`,
    );
  }
  return raw;
}

export function validateWaitingOn(raw: string): string {
  const trimmed = raw.trim();
  if ([...trimmed].length > TASK_WAITING_ON_MAX_CHARS) {
    throw validationError(
      `Waiting on must be ${TASK_WAITING_ON_MAX_CHARS} characters or fewer.`,
    );
  }
  return trimmed;
}

export function validateDayNoteBody(raw: string): string {
  if ([...raw].length > DAY_NOTE_MAX_CHARS) {
    throw validationError(
      `Daily note must be ${DAY_NOTE_MAX_CHARS} characters or fewer.`,
    );
  }
  return raw;
}

/**
 * Produce a timestamp strictly later than the previous one when called within
 * the same millisecond, so rapid edits still have an observable order in tests.
 */
export function nextTimestamp(previous?: string): string {
  let millis = Date.now();
  if (previous !== undefined) {
    const previousMillis = Date.parse(previous);
    if (Number.isFinite(previousMillis) && millis <= previousMillis) {
      millis = previousMillis + 1;
    }
  }
  return new Date(millis).toISOString();
}

/** ISO weekday (1 = Monday … 7 = Sunday) for a `YYYY-MM-DD` date. */
function isoWeekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const jsDay = new Date(
    Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1),
  ).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

/** Fields needed to evaluate a routine's weekday schedule. */
export interface RoutineScheduleFields {
  startDate: string;
  archivedOn: string | null;
  endDate: string | null;
  weekdays: number[];
}

function isScheduledOnWeekday(row: RoutineScheduleFields, date: string): boolean {
  return row.weekdays.includes(isoWeekdayOf(date));
}

/** Validate an optional routine end date (inclusive) against its start/weekdays. */
export function validateRoutineEndDate(
  startDate: string,
  weekdays: readonly number[],
  endDate: string | null | undefined,
): string | null {
  if (endDate === null || endDate === undefined) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || addDaysIso(endDate, 0) === null) {
    throw validationError('End date must be a YYYY-MM-DD date.');
  }
  const [year, month, day] = endDate.split('-').map(Number);
  const parsed = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== (month ?? 1) - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw validationError('End date must be a YYYY-MM-DD date.');
  }
  if (endDate < startDate) {
    throw validationError('End date cannot be before the start date.');
  }
  let occurs = false;
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDaysIso(startDate, offset);
    if (candidate === null || candidate > endDate) {
      break;
    }
    if (weekdays.includes(isoWeekdayOf(candidate))) {
      occurs = true;
      break;
    }
  }
  if (!occurs) {
    throw validationError(
      'Choose at least one weekday that falls between the start and end dates.',
    );
  }
  return endDate;
}

/** True when `date` is inside the routine's span and selected weekday. */
export function isRoutineScheduled(
  row: RoutineScheduleFields,
  date: string,
): boolean {
  return (
    date >= row.startDate &&
    (row.endDate === null || date <= row.endDate) &&
    (row.archivedOn === null || date < row.archivedOn) &&
    isScheduledOnWeekday(row, date)
  );
}

function previousScheduledDate(
  row: RoutineScheduleFields,
  date: string,
): string | null {
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = addDaysIso(date, -offset);
    if (candidate !== null && isScheduledOnWeekday(row, candidate)) {
      return candidate;
    }
  }
  return null;
}

function lastScheduledOnOrBefore(
  row: RoutineScheduleFields,
  date: string,
): string | null {
  if (isScheduledOnWeekday(row, date)) {
    return date;
  }
  return previousScheduledDate(row, date);
}

function scheduledDaysBetween(
  row: RoutineScheduleFields,
  start: string,
  end: string,
): number {
  if (end < start) {
    return 0;
  }
  let count = 0;
  let cursor: string | null = start;
  while (cursor !== null && cursor <= end) {
    if (isScheduledOnWeekday(row, cursor)) {
      count += 1;
    }
    cursor = addDaysIso(cursor, 1);
  }
  return count;
}

/**
 * Mirror of core's routine consistency formulas (same results as
 * `Database::get_routine_heatmap` for the in-memory/browser data sets).
 */
export function routineHeatmapData(
  row: RoutineScheduleFields,
  completedDates: ReadonlySet<string>,
  year: number,
  today: string,
): { days: RoutineDay[]; stats: RoutineStats } {
  const start = row.startDate;
  const archivedOn = row.archivedOn;
  const endDate = row.endDate;
  // Last scheduled day: yesterday if archived, otherwise today, clipped to an
  // optional inclusive end date for finite routines.
  const archivedCutoff = archivedOn
    ? (() => {
        const dayBefore = addDaysIso(archivedOn, -1) ?? archivedOn;
        return today < dayBefore ? today : dayBefore;
      })()
    : today;
  const cutoff =
    endDate !== null && endDate < archivedCutoff ? endDate : archivedCutoff;
  const scheduledDays =
    cutoff >= start ? scheduledDaysBetween(row, start, cutoff) : 0;

  const completedInRange = [...completedDates].filter(
    (date) =>
      scheduledDays > 0 &&
      date >= start &&
      date <= cutoff &&
      isScheduledOnWeekday(row, date),
  );
  const completedDays = completedInRange.length;
  const consistencyPercent =
    scheduledDays === 0
      ? 0
      : Math.min(100, Math.round((completedDays * 100) / scheduledDays));

  // Current streak: archived/ended routines have none; today gets grace if
  // pending and is scheduled. Unscheduled days are skipped.
  let currentStreak = 0;
  const routineActive =
    archivedOn === null && (endDate === null || today <= endDate);
  if (routineActive && scheduledDays > 0) {
    const lastScheduled = lastScheduledOnOrBefore(row, cutoff);
    if (lastScheduled !== null) {
      let cursor: string | null =
        lastScheduled === cutoff && !completedDates.has(lastScheduled)
          ? previousScheduledDate(row, lastScheduled)
          : lastScheduled;
      while (cursor !== null && cursor >= start && completedDates.has(cursor)) {
        currentStreak += 1;
        cursor = previousScheduledDate(row, cursor);
      }
    }
  }

  // Best streak: longest run of consecutive scheduled occurrences.
  let bestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  const sortedCompleted = [...completedInRange].sort();
  for (const date of sortedCompleted) {
    const consecutive =
      previous !== null && previousScheduledDate(row, date) === previous;
    run = consecutive ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previous = date;
  }

  // Rolling 30-day window ending today, clipped to the scheduled span.
  const windowStart = addDaysIso(today, -29) ?? today;
  const effectiveStart = windowStart > start ? windowStart : start;
  let last30ScheduledDays = 0;
  let last30CompletedDays = 0;
  if (scheduledDays > 0 && cutoff >= effectiveStart) {
    last30ScheduledDays = scheduledDaysBetween(row, effectiveStart, cutoff);
    last30CompletedDays = sortedCompleted.filter(
      (date) => date >= effectiveStart && date <= cutoff,
    ).length;
  }

  const days: RoutineDay[] = yearDates(year).map((date) => ({
    date,
    scheduled: isRoutineScheduled(row, date),
    completed: completedDates.has(date) && isScheduledOnWeekday(row, date),
  }));
  const stats: RoutineStats = {
    scheduledDays,
    completedDays,
    consistencyPercent,
    currentStreak,
    bestStreak,
    last30ScheduledDays,
    last30CompletedDays,
  };
  return { days, stats };
}
