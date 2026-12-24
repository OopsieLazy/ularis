/**
 * Browser-local backend: durable IndexedDB storage for the static PWA/browser.
 *
 * This module is lazy-loaded only when the app runs in browser-local mode, so
 * the IndexedDB + snapshot code never counts against the initial JS budget.
 * It stores one canonical schema-v5 snapshot (the same shape as the desktop
 * and server JSON backup) in IndexedDB and validates imports before replacing
 * any saved data. Schema-v4 backups are upgraded on import by defaulting
 * `waitingOn` to an empty string, matching the core compatibility policy.
 *
 * The behaviour mirrors the Rust core / demo backend: trimmed task titles,
 * soft deletes and tombstones, daily-note clear/revive, routine occurrence
 * materialization, weekday schedule edits, and consistency stats. Nothing is
 * sent over the network; data stays in this browser profile until the user
 * clears site data. Download JSON backups from Settings -> Backup.
 */
import { addDaysIso, levelForCompleted, yearDates } from '../features/heatmap/heatmap';
import { BackendError } from './errors';
import {
  DAY_NOTE_MAX_CHARS,
  TASK_NOTES_MAX_CHARS,
  TASK_WAITING_ON_MAX_CHARS,
} from './types';
import type {
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DaySummary,
  DayTag,
  RenameRoutineInput,
  Routine,
  RoutineDay,
  RoutineHeatmap,
  RoutineStats,
  Task,
  TaskBackend,
  UpdateRoutineScheduleInput,
  UpdateTaskInput,
  YearExport,
} from './types';

const TITLE_MAX_CHARS = 200;
const DAY_TAG_LABEL_MAX_CHARS = 80;
const SYNC_SCHEMA_VERSION = 5;
const PREVIOUS_BACKUP_SCHEMA_VERSION = 4;
const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
const NOTE_CLEAR_MESSAGE =
  'An active daily note cannot be empty; clear it with an empty body.';

interface SnapshotTask {
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
  taskDate: string;
  completedAt: string | null;
  id: string;
  routineId: string | null;
  title: string;
  notes: string;
  waitingOn: string;
}

interface SnapshotNote {
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
  date: string;
  body: string;
}

interface SnapshotRoutine {
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
  id: string;
  title: string;
  startDate: string;
  archivedOn: string | null;
  weekdays: number[];
}

interface SnapshotDayTag {
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
  id: string;
  label: string;
  assignedDate: string | null;
}

interface Snapshot {
  schemaVersion: 5;
  tasks: SnapshotTask[];
  notes: SnapshotNote[];
  routines: SnapshotRoutine[];
  dayTags: SnapshotDayTag[];
}

/** Storage boundary used by the engine; tests substitute an in-memory store. */
export interface BrowserLocalPersistence {
  load(): Promise<string | null>;
  save(serializedSnapshot: string): Promise<void>;
}

function emptySnapshot(): Snapshot {
  return {
    schemaVersion: SYNC_SCHEMA_VERSION,
    tasks: [],
    notes: [],
    routines: [],
    dayTags: [],
  };
}

function validationError(message: string): BackendError {
  return new BackendError('validation', message);
}

function invalidBackup(detail: string): BackendError {
  return new BackendError(
    'validation',
    `That file is not a valid Ularis backup: ${detail}`,
  );
}

function storageReadError(): BackendError {
  return new BackendError(
    'storage',
    'Could not read this browser\'s local storage. Allow site data for this page, then try again.',
  );
}

function storageWriteError(): BackendError {
  return new BackendError(
    'storage',
    'Could not save to this browser\'s local storage. Allow site data for this page; your last change was not saved.',
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): unknown {
  if (!(key in object)) {
    throw invalidBackup(`${detail} is missing ${key}.`);
  }
  return object[key];
}

function requireStringField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string {
  const value = requireField(object, key, detail);
  if (typeof value !== 'string') {
    throw invalidBackup(`${detail}.${key} must be text.`);
  }
  return value;
}

function nullableStringField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string | null {
  const value = requireField(object, key, detail);
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw invalidBackup(`${detail}.${key} must be text or null.`);
  }
  return value;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(0);
  check.setUTCHours(0, 0, 0, 0);
  check.setUTCFullYear(year, month - 1, day);
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

const TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    TIMESTAMP_RE.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function requireDateField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string {
  const value = requireField(object, key, detail);
  if (!isIsoDate(value)) {
    throw invalidBackup(`${detail}.${key} must be a YYYY-MM-DD date.`);
  }
  return value;
}

function nullableDateField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string | null {
  const value = requireField(object, key, detail);
  if (value === null) {
    return null;
  }
  if (!isIsoDate(value)) {
    throw invalidBackup(`${detail}.${key} must be a YYYY-MM-DD date or null.`);
  }
  return value;
}

function requireTimestampField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string {
  const value = requireField(object, key, detail);
  if (!isTimestamp(value)) {
    throw invalidBackup(`${detail}.${key} must be an ISO-8601 timestamp.`);
  }
  return value;
}

function nullableTimestampField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string | null {
  const value = requireField(object, key, detail);
  if (value === null) {
    return null;
  }
  if (!isTimestamp(value)) {
    throw invalidBackup(
      `${detail}.${key} must be an ISO-8601 timestamp or null.`,
    );
  }
  return value;
}

function requireUuidField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string {
  const value = requireStringField(object, key, detail);
  if (!isUuid(value)) {
    throw invalidBackup(`${detail}.${key} must be a UUID.`);
  }
  return value;
}

function nullableUuidField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string | null {
  const value = nullableStringField(object, key, detail);
  if (value === null) {
    return null;
  }
  if (!isUuid(value)) {
    throw invalidBackup(`${detail}.${key} must be a UUID or null.`);
  }
  return value;
}

function validateTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw validationError('Task title cannot be empty.');
  }
  if ([...trimmed].length > TITLE_MAX_CHARS) {
    throw validationError(
      `Task title must be ${TITLE_MAX_CHARS} characters or fewer.`,
    );
  }
  return trimmed;
}

function validateNotes(raw: string): string {
  if ([...raw].length > TASK_NOTES_MAX_CHARS) {
    throw validationError(
      `Task notes must be ${TASK_NOTES_MAX_CHARS} characters or fewer.`,
    );
  }
  return raw;
}

function validateWaitingOn(raw: string): string {
  const trimmed = raw.trim();
  if ([...trimmed].length > TASK_WAITING_ON_MAX_CHARS) {
    throw validationError(
      `Waiting on must be ${TASK_WAITING_ON_MAX_CHARS} characters or fewer.`,
    );
  }
  return trimmed;
}

function validateDayNoteBody(raw: string): string {
  if ([...raw].length > DAY_NOTE_MAX_CHARS) {
    throw validationError(
      `Daily note must be ${DAY_NOTE_MAX_CHARS} characters or fewer.`,
    );
  }
  return raw;
}

function validateDayTagLabel(raw: string): string {
  const trimmed = raw.trim();
  if ([...trimmed].length > DAY_TAG_LABEL_MAX_CHARS) {
    throw validationError(
      `Tag label must be ${DAY_TAG_LABEL_MAX_CHARS} characters or fewer.`,
    );
  }
  // Mirrors core validation: reject control characters so labels stay printable.
  for (const character of trimmed) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) {
      throw validationError('Tag label cannot contain control characters.');
    }
  }
  return trimmed;
}

function normalizeWeekdays(raw: unknown): number[] {
  if (!Array.isArray(raw)) {
    throw invalidBackup('weekdays must be a list of numbers.');
  }
  if (raw.length === 0) {
    throw validationError('Choose at least one weekday for the recurring task.');
  }
  for (const day of raw) {
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) {
      throw validationError(
        'Weekdays must be between 1 (Monday) and 7 (Sunday).',
      );
    }
  }
  return [...new Set(raw as number[])].sort((left, right) => left - right);
}

function requireWeekdaysField(
  object: Record<string, unknown>,
  detail: string,
): number[] {
  return normalizeWeekdays(requireField(object, 'weekdays', detail));
}

function parseSnapshot(raw: unknown): Snapshot {
  if (!isRecord(raw)) {
    throw invalidBackup('the file must contain a JSON object.');
  }
  const incomingVersion = raw.schemaVersion;
  if (
    incomingVersion !== SYNC_SCHEMA_VERSION &&
    incomingVersion !== PREVIOUS_BACKUP_SCHEMA_VERSION
  ) {
    if (incomingVersion === undefined) {
      throw invalidBackup('schemaVersion is missing.');
    }
    throw validationError(
      `Unsupported backup schema version ${String(incomingVersion)} (this app supports ${SYNC_SCHEMA_VERSION} and can upgrade ${PREVIOUS_BACKUP_SCHEMA_VERSION}). Update Ularis before restoring this backup.`,
    );
  }

  const tasksRaw = requireField(raw, 'tasks', 'backup');
  const notesRaw = requireField(raw, 'notes', 'backup');
  const routinesRaw = requireField(raw, 'routines', 'backup');
  const dayTagsRaw = raw.dayTags === undefined ? [] : raw.dayTags;
  if (!Array.isArray(tasksRaw)) {
    throw invalidBackup('tasks must be a list.');
  }
  if (!Array.isArray(notesRaw)) {
    throw invalidBackup('notes must be a list.');
  }
  if (!Array.isArray(routinesRaw)) {
    throw invalidBackup('routines must be a list.');
  }
  if (!Array.isArray(dayTagsRaw)) {
    throw invalidBackup('dayTags must be a list.');
  }

  const taskIds = new Set<string>();
  const tasks: SnapshotTask[] = tasksRaw.map((entry, index) => {
    const detail = `tasks[${index}]`;
    if (!isRecord(entry)) {
      throw invalidBackup(`${detail} must be an object.`);
    }
    const id = requireUuidField(entry, 'id', detail);
    if (taskIds.has(id)) {
      throw invalidBackup(`duplicate task id ${id}.`);
    }
    taskIds.add(id);
    return {
      updatedAt: requireTimestampField(entry, 'updatedAt', detail),
      createdAt: requireTimestampField(entry, 'createdAt', detail),
      deletedAt: nullableTimestampField(entry, 'deletedAt', detail),
      taskDate: requireDateField(entry, 'taskDate', detail),
      completedAt: nullableTimestampField(entry, 'completedAt', detail),
      id,
      routineId: nullableUuidField(entry, 'routineId', detail),
      title: validateTitle(requireStringField(entry, 'title', detail)),
      notes: validateNotes(requireStringField(entry, 'notes', detail)),
      waitingOn:
        incomingVersion === PREVIOUS_BACKUP_SCHEMA_VERSION
          ? ''
          : validateWaitingOn(requireStringField(entry, 'waitingOn', detail)),
    };
  });

  const noteDates = new Set<string>();
  const notes: SnapshotNote[] = notesRaw.map((entry, index) => {
    const detail = `notes[${index}]`;
    if (!isRecord(entry)) {
      throw invalidBackup(`${detail} must be an object.`);
    }
    const date = requireDateField(entry, 'date', detail);
    if (noteDates.has(date)) {
      throw invalidBackup(`duplicate note date ${date}.`);
    }
    noteDates.add(date);
    const deletedAt = nullableTimestampField(entry, 'deletedAt', detail);
    const validatedBody = validateDayNoteBody(
      requireStringField(entry, 'body', detail),
    );
    if (deletedAt === null && validatedBody.trim() === '') {
      throw validationError(NOTE_CLEAR_MESSAGE);
    }
    return {
      updatedAt: requireTimestampField(entry, 'updatedAt', detail),
      createdAt: requireTimestampField(entry, 'createdAt', detail),
      deletedAt,
      date,
      body: deletedAt === null ? validatedBody : '',
    };
  });

  const routineIds = new Set<string>();
  const routines: SnapshotRoutine[] = routinesRaw.map((entry, index) => {
    const detail = `routines[${index}]`;
    if (!isRecord(entry)) {
      throw invalidBackup(`${detail} must be an object.`);
    }
    const id = requireUuidField(entry, 'id', detail);
    if (routineIds.has(id)) {
      throw invalidBackup(`duplicate routine id ${id}.`);
    }
    routineIds.add(id);
    return {
      updatedAt: requireTimestampField(entry, 'updatedAt', detail),
      createdAt: requireTimestampField(entry, 'createdAt', detail),
      deletedAt: nullableTimestampField(entry, 'deletedAt', detail),
      id,
      title: validateTitle(requireStringField(entry, 'title', detail)),
      startDate: requireDateField(entry, 'startDate', detail),
      archivedOn: nullableDateField(entry, 'archivedOn', detail),
      weekdays: requireWeekdaysField(entry, detail),
    };
  });

  const dayTagIds = new Set<string>();
  const dayTags: SnapshotDayTag[] = dayTagsRaw.map((entry, index) => {
    const detail = `dayTags[${index}]`;
    if (!isRecord(entry)) {
      throw invalidBackup(`${detail} must be an object.`);
    }
    const id = requireUuidField(entry, 'id', detail);
    if (dayTagIds.has(id)) {
      throw invalidBackup(`duplicate day tag id ${id}.`);
    }
    dayTagIds.add(id);
    return {
      updatedAt: requireTimestampField(entry, 'updatedAt', detail),
      createdAt: requireTimestampField(entry, 'createdAt', detail),
      deletedAt: nullableTimestampField(entry, 'deletedAt', detail),
      id,
      label: validateDayTagLabel(requireStringField(entry, 'label', detail)),
      assignedDate: nullableDateField(entry, 'assignedDate', detail),
    };
  });

  return canonicalSnapshot({ schemaVersion: SYNC_SCHEMA_VERSION, tasks, notes, routines, dayTags });
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function cloneSnapshot(snapshot: Snapshot): Snapshot {
  return {
    schemaVersion: snapshot.schemaVersion,
    tasks: snapshot.tasks.map((row) => ({ ...row })),
    notes: snapshot.notes.map((row) => ({ ...row })),
    routines: snapshot.routines.map((row) => ({
      ...row,
      weekdays: [...row.weekdays],
    })),
    dayTags: snapshot.dayTags.map((row) => ({ ...row })),
  };
}

/** Canonical ordering matches core `SyncSnapshot::sorted` (id/date keys). */
function canonicalSnapshot(snapshot: Snapshot): Snapshot {
  return {
    schemaVersion: snapshot.schemaVersion,
    tasks: snapshot.tasks
      .map((row) => ({ ...row }))
      .sort((left, right) => compareText(left.id, right.id)),
    notes: snapshot.notes
      .map((row) => ({ ...row }))
      .sort((left, right) => compareText(left.date, right.date)),
    routines: snapshot.routines
      .map((row) => ({ ...row, weekdays: [...row.weekdays] }))
      .sort((left, right) => compareText(left.id, right.id)),
    dayTags: snapshot.dayTags
      .map((row) => ({ ...row }))
      .sort((left, right) => compareText(left.id, right.id)),
  };
}

function timestampMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function nextTimestamp(previous?: string): string {
  let millis = Date.now();
  if (previous !== undefined) {
    const previousMillis = Date.parse(previous);
    if (Number.isFinite(previousMillis) && millis <= previousMillis) {
      millis = previousMillis + 1;
    }
  }
  return new Date(millis).toISOString();
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isoWeekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const jsDay = new Date(
    Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1),
  ).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

function isRoutineScheduled(row: SnapshotRoutine, date: string): boolean {
  return (
    date >= row.startDate &&
    (row.archivedOn === null || date < row.archivedOn) &&
    row.weekdays.includes(isoWeekdayOf(date))
  );
}

function previousScheduledDate(row: SnapshotRoutine, date: string): string | null {
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = addDaysIso(date, -offset);
    if (candidate !== null && row.weekdays.includes(isoWeekdayOf(candidate))) {
      return candidate;
    }
  }
  return null;
}

function lastScheduledOnOrBefore(row: SnapshotRoutine, date: string): string | null {
  if (row.weekdays.includes(isoWeekdayOf(date))) {
    return date;
  }
  return previousScheduledDate(row, date);
}

function scheduledDaysBetween(
  row: SnapshotRoutine,
  start: string,
  end: string,
): number {
  if (end < start) {
    return 0;
  }
  let count = 0;
  let cursor: string | null = start;
  while (cursor !== null && cursor <= end) {
    if (row.weekdays.includes(isoWeekdayOf(cursor))) {
      count += 1;
    }
    cursor = addDaysIso(cursor, 1);
  }
  return count;
}

function toTask(row: SnapshotTask): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    waitingOn: row.waitingOn,
    taskDate: row.taskDate,
    completedAt: row.completedAt,
    routineId: row.routineId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toDayNote(row: SnapshotNote): DayNote {
  return {
    date: row.date,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toRoutine(row: SnapshotRoutine): Routine {
  return {
    id: row.id,
    title: row.title,
    startDate: row.startDate,
    archivedOn: row.archivedOn,
    weekdays: [...row.weekdays],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toDayTag(row: SnapshotDayTag): DayTag {
  return {
    id: row.id,
    label: row.label,
    assignedDate: row.assignedDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  };
}

function findActiveTask(state: Snapshot, id: string): SnapshotTask {
  const row = state.tasks.find((task) => task.id === id && task.deletedAt === null);
  if (!row) {
    throw new BackendError('notFound', 'That task no longer exists.');
  }
  return row;
}

function findTask(state: Snapshot, id: string): SnapshotTask {
  const row = state.tasks.find((task) => task.id === id);
  if (!row) {
    throw new BackendError('notFound', 'That task no longer exists.');
  }
  return row;
}

function findActiveRoutine(state: Snapshot, id: string): SnapshotRoutine {
  const row = state.routines.find(
    (routine) => routine.id === id && routine.deletedAt === null,
  );
  if (!row) {
    throw new BackendError('notFound', 'That routine no longer exists.');
  }
  return row;
}

function materializeRoutinesFor(state: Snapshot, date: string): number {
  const existingRoutineIds = new Set<string>();
  for (const task of state.tasks) {
    if (
      task.deletedAt === null &&
      task.routineId !== null &&
      task.taskDate === date
    ) {
      existingRoutineIds.add(task.routineId);
    }
  }
  const now = new Date().toISOString();
  let created = 0;
  for (const routine of state.routines) {
    if (routine.deletedAt !== null || !isRoutineScheduled(routine, date)) {
      continue;
    }
    if (existingRoutineIds.has(routine.id)) {
      continue;
    }
    state.tasks.push({
      updatedAt: now,
      createdAt: now,
      deletedAt: null,
      taskDate: date,
      completedAt: null,
      id: makeUuid(),
      routineId: routine.id,
      title: routine.title,
      notes: '',
      waitingOn: '',
    });
    created += 1;
  }
  return created;
}

function summariesFor(state: Snapshot, year: number): DaySummary[] {
  const prefix = `${String(year).padStart(4, '0')}-`;
  const completedByDay = new Map<string, number>();
  for (const task of state.tasks) {
    if (task.deletedAt !== null || task.completedAt === null) {
      continue;
    }
    if (!task.taskDate.startsWith(prefix)) {
      continue;
    }
    completedByDay.set(task.taskDate, (completedByDay.get(task.taskDate) ?? 0) + 1);
  }
  const peak = Math.max(0, ...completedByDay.values());
  return [...completedByDay.entries()]
    .sort(([left], [right]) => compareText(left, right))
    .map(([date, completed]) => ({
      date,
      completed,
      heatLevel: levelForCompleted(completed, peak),
    }));
}

function computeRoutineHeatmap(
  state: Snapshot,
  row: SnapshotRoutine,
  year: number,
  today: string,
): RoutineHeatmap {
  const completedDates = new Set<string>();
  for (const task of state.tasks) {
    if (
      task.routineId === row.id &&
      task.deletedAt === null &&
      task.completedAt !== null
    ) {
      completedDates.add(task.taskDate);
    }
  }

  const start = row.startDate;
  const archivedOn = row.archivedOn;
  const cutoff = archivedOn
    ? (() => {
        const dayBefore = addDaysIso(archivedOn, -1) ?? archivedOn;
        return today < dayBefore ? today : dayBefore;
      })()
    : today;
  const scheduledDays = cutoff >= start ? scheduledDaysBetween(row, start, cutoff) : 0;
  const completedInRange = [...completedDates].filter(
    (date) =>
      scheduledDays > 0 &&
      date >= start &&
      date <= cutoff &&
      row.weekdays.includes(isoWeekdayOf(date)),
  );
  const completedDays = completedInRange.length;
  const consistencyPercent =
    scheduledDays === 0
      ? 0
      : Math.min(100, Math.round((completedDays * 100) / scheduledDays));

  let currentStreak = 0;
  if (archivedOn === null && scheduledDays > 0) {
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

  let bestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  const sortedCompleted = [...completedInRange].sort(compareText);
  for (const date of sortedCompleted) {
    const consecutive =
      previous !== null && previousScheduledDate(row, date) === previous;
    run = consecutive ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previous = date;
  }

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
    completed:
      completedDates.has(date) && row.weekdays.includes(isoWeekdayOf(date)),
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
  return {
    routine: toRoutine(row),
    year,
    days,
    stats,
  };
}

/**
 * Create a browser-local backend around a persistence adapter (exported for
 * tests). Production callers use `createBrowserLocalBackend` below.
 */
export async function createBrowserLocalBackendWithPersistence(
  persistence: BrowserLocalPersistence,
): Promise<TaskBackend> {
  let serialized: string | null;
  try {
    serialized = await persistence.load();
  } catch (error) {
    if (error instanceof BackendError) {
      throw error;
    }
    throw storageReadError();
  }

  let state: Snapshot;
  if (serialized === null || serialized === '') {
    state = emptySnapshot();
  } else {
    let raw: unknown;
    try {
      raw = JSON.parse(serialized);
      state = parseSnapshot(raw);
    } catch {
      throw new BackendError(
        'validation',
        'Saved browser data could not be read. Restore a JSON backup or clear site data for this page to start fresh.',
      );
    }
  }

  let tail: Promise<void> = Promise.resolve();
  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = tail.then(operation, operation);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async function commit(draft: Snapshot): Promise<Snapshot> {
    const canonical = canonicalSnapshot(draft);
    try {
      await persistence.save(JSON.stringify(canonical));
    } catch (error) {
      if (error instanceof BackendError && error.code === 'storage') {
        throw error;
      }
      throw storageWriteError();
    }
    state = canonical;
    return canonical;
  }

  return {
    mode: 'browser',

    listTasks: (date: string): Promise<Task[]> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const created = materializeRoutinesFor(draft, date);
        const tasks = draft.tasks
          .filter((task) => task.deletedAt === null && task.taskDate === date)
          .sort(
            (left, right) =>
              timestampMs(left.createdAt) - timestampMs(right.createdAt) ||
              compareText(left.id, right.id),
          )
          .map(toTask);
        if (created > 0) {
          await commit(draft);
        }
        return tasks;
      }),

    listDaySummaries: (year: number): Promise<DaySummary[]> =>
      enqueue(async () => summariesFor(state, year)),

    createTask: (input: CreateTaskInput): Promise<Task> =>
      enqueue(async () => {
        const title = validateTitle(input.title);
        const notes = validateNotes(input.notes ?? '');
        if (!isIsoDate(input.taskDate)) {
          throw validationError('Task date must be a YYYY-MM-DD date.');
        }
        const now = new Date().toISOString();
        const row: SnapshotTask = {
          updatedAt: now,
          createdAt: now,
          deletedAt: null,
          taskDate: input.taskDate,
          completedAt: null,
          id: makeUuid(),
          routineId: null,
          title,
          notes,
          waitingOn: '',
        };
        const draft = cloneSnapshot(state);
        draft.tasks.push(row);
        await commit(draft);
        return toTask(row);
      }),

    updateTask: (input: UpdateTaskInput): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const existing = findActiveTask(draft, input.id);
        const updated: SnapshotTask = {
          ...existing,
          title: validateTitle(input.title),
          notes:
            input.notes === undefined
              ? existing.notes
              : validateNotes(input.notes),
          waitingOn:
            input.waitingOn === undefined
              ? existing.waitingOn
              : validateWaitingOn(input.waitingOn),
          updatedAt: nextTimestamp(existing.updatedAt),
        };
        draft.tasks = draft.tasks.map((row) =>
          row.id === existing.id ? updated : row,
        );
        await commit(draft);
        return toTask(updated);
      }),

    toggleTask: (id: string): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const existing = findActiveTask(draft, id);
        const updatedAt = nextTimestamp(existing.updatedAt);
        const updated: SnapshotTask = {
          ...existing,
          completedAt: existing.completedAt === null ? updatedAt : null,
          updatedAt,
        };
        draft.tasks = draft.tasks.map((row) =>
          row.id === existing.id ? updated : row,
        );
        await commit(draft);
        return toTask(updated);
      }),

    transferTask: (input: { id: string; taskDate: string }): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const existing = findActiveTask(draft, input.id);
        if (existing.routineId !== null) {
          throw validationError(
            "Recurring task occurrences can't be moved to another day.",
          );
        }
        if (!isIsoDate(input.taskDate)) {
          throw validationError('Task date must be a YYYY-MM-DD date.');
        }
        if (existing.taskDate === input.taskDate) {
          return toTask(existing);
        }
        const updated: SnapshotTask = {
          ...existing,
          taskDate: input.taskDate,
          updatedAt: nextTimestamp(existing.updatedAt),
        };
        draft.tasks = draft.tasks.map((row) =>
          row.id === existing.id ? updated : row,
        );
        await commit(draft);
        return toTask(updated);
      }),

    deleteTask: (id: string): Promise<void> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const existing = findActiveTask(draft, id);
        const now = nextTimestamp(existing.updatedAt);
        existing.deletedAt = now;
        existing.updatedAt = now;
        await commit(draft);
      }),

    restoreTask: (id: string): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const existing = findTask(draft, id);
        const updated: SnapshotTask = {
          ...existing,
          deletedAt: null,
          updatedAt: nextTimestamp(existing.updatedAt),
        };
        draft.tasks = draft.tasks.map((row) =>
          row.id === existing.id ? updated : row,
        );
        await commit(draft);
        return toTask(updated);
      }),

    getDayNote: (date: string): Promise<DayNote | null> =>
      enqueue(async () => {
        const row = state.notes.find((note) => note.date === date);
        return !row || row.deletedAt !== null ? null : toDayNote(row);
      }),

    saveDayNote: (date: string, body: string): Promise<DayNote | null> =>
      enqueue(async () => {
        if (!isIsoDate(date)) {
          throw validationError('Daily note date must be a YYYY-MM-DD date.');
        }
        const validated = validateDayNoteBody(body);
        const draft = cloneSnapshot(state);
        const existingIndex = draft.notes.findIndex((note) => note.date === date);
        const existing = existingIndex >= 0 ? draft.notes[existingIndex] : undefined;
        const now = nextTimestamp(existing?.updatedAt);

        if (validated.trim() === '') {
          if (existing && existing.deletedAt === null) {
            draft.notes[existingIndex] = {
              ...existing,
              body: '',
              deletedAt: now,
              updatedAt: now,
            };
            await commit(draft);
          }
          return null;
        }

        const row: SnapshotNote = {
          updatedAt: now,
          createdAt: existing?.createdAt ?? now,
          deletedAt: null,
          date,
          body: validated,
        };
        if (existingIndex >= 0) {
          draft.notes[existingIndex] = row;
        } else {
          draft.notes.push(row);
        }
        await commit(draft);
        return toDayNote(row);
      }),

    listRoutineHeatmaps: (input: {
      year: number;
      today: string;
    }): Promise<RoutineHeatmap[]> =>
      enqueue(async () => {
        const rows = state.routines
          .filter((routine) => routine.deletedAt === null)
          .sort((left, right) => {
            const leftArchived = left.archivedOn === null ? 0 : 1;
            const rightArchived = right.archivedOn === null ? 0 : 1;
            return (
              leftArchived - rightArchived ||
              timestampMs(left.createdAt) - timestampMs(right.createdAt) ||
              compareText(left.id, right.id)
            );
          });
        return rows.map((row) =>
          computeRoutineHeatmap(state, row, input.year, input.today),
        );
      }),

    createRoutine: (input: CreateRoutineInput): Promise<Routine> =>
      enqueue(async () => {
        const title = validateTitle(input.title);
        const weekdays = normalizeWeekdays(input.weekdays ?? ALL_WEEKDAYS);
        if (!isIsoDate(input.startDate)) {
          throw validationError('Routine start date must be a YYYY-MM-DD date.');
        }
        const now = new Date().toISOString();
        const row: SnapshotRoutine = {
          updatedAt: now,
          createdAt: now,
          deletedAt: null,
          id: makeUuid(),
          title,
          startDate: input.startDate,
          archivedOn: null,
          weekdays,
        };
        const draft = cloneSnapshot(state);
        draft.routines.push(row);
        materializeRoutinesFor(draft, row.startDate);
        await commit(draft);
        return toRoutine(row);
      }),

    renameRoutine: (input: RenameRoutineInput): Promise<Routine> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = findActiveRoutine(draft, input.id);
        const title = validateTitle(input.title);
        const now = nextTimestamp(row.updatedAt);
        row.title = title;
        row.updatedAt = now;
        for (const task of draft.tasks) {
          if (task.routineId === row.id && task.deletedAt === null) {
            task.title = title;
            task.updatedAt = now;
          }
        }
        await commit(draft);
        return toRoutine(row);
      }),

    archiveRoutine: (input: { id: string; onDate: string }): Promise<Routine> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = findActiveRoutine(draft, input.id);
        if (row.archivedOn !== null) {
          return toRoutine(row);
        }
        if (!isIsoDate(input.onDate)) {
          throw validationError('Archive date must be a YYYY-MM-DD date.');
        }
        if (input.onDate < row.startDate) {
          throw validationError(
            "Archive date cannot be before the routine's start date.",
          );
        }
        const now = nextTimestamp(row.updatedAt);
        row.archivedOn = input.onDate;
        row.updatedAt = now;
        for (const task of draft.tasks) {
          if (
            task.routineId === row.id &&
            task.deletedAt === null &&
            task.taskDate >= input.onDate &&
            task.completedAt === null
          ) {
            task.deletedAt = now;
            task.updatedAt = now;
          }
        }
        await commit(draft);
        return toRoutine(row);
      }),

    updateRoutineSchedule: (
      input: UpdateRoutineScheduleInput,
    ): Promise<Routine> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = findActiveRoutine(draft, input.id);
        if (row.archivedOn !== null) {
          throw validationError('Archived recurring tasks cannot be rescheduled.');
        }
        const weekdays = normalizeWeekdays(input.weekdays);
        if (!isIsoDate(input.today)) {
          throw validationError('Today must be a YYYY-MM-DD date.');
        }
        const now = nextTimestamp(row.updatedAt);
        row.weekdays = weekdays;
        row.updatedAt = now;
        for (const task of draft.tasks) {
          if (
            task.routineId === row.id &&
            task.deletedAt === null &&
            task.completedAt === null &&
            !isRoutineScheduled(row, task.taskDate)
          ) {
            task.deletedAt = now;
            task.updatedAt = now;
          }
        }
        materializeRoutinesFor(draft, input.today);
        await commit(draft);
        return toRoutine(row);
      }),

    getYearExport: (year: number): Promise<YearExport> =>
      enqueue(async () => {
        if (!Number.isInteger(year) || year < 1 || year > 9999) {
          throw validationError(
            `Year ${String(year)} is outside the supported range 1-9999.`,
          );
        }
        const prefix = `${String(year).padStart(4, '0')}-`;
        const yearTasks = state.tasks
          .filter(
            (task) => task.deletedAt === null && task.taskDate.startsWith(prefix),
          )
          .sort(
            (left, right) =>
              compareText(left.taskDate, right.taskDate) ||
              timestampMs(left.createdAt) - timestampMs(right.createdAt) ||
              compareText(left.id, right.id),
          )
          .map(toTask);
        const yearNotes = state.notes
          .filter(
            (note) => note.deletedAt === null && note.date.startsWith(prefix),
          )
          .sort((left, right) => compareText(left.date, right.date))
          .map(toDayNote);
        return { year, tasks: yearTasks, notes: yearNotes };
      }),

    exportBackup: (): Promise<unknown> =>
      enqueue(async () => canonicalSnapshot(state)),

    importBackup: (snapshot: unknown): Promise<unknown> =>
      enqueue(async () => {
        const restored = parseSnapshot(snapshot);
        await commit(restored);
        return canonicalSnapshot(state);
      }),

    async getBackupStatus(): Promise<null> {
      return null;
    },

    resolveDayTag: (id: string): Promise<DayTag | null> =>
      enqueue(async () => {
        const row = state.dayTags.find(
          (tag) => tag.id === id && tag.deletedAt === null,
        );
        return row ? toDayTag(row) : null;
      }),

    async setTaskPanelOpen(): Promise<void> {
      // Window sizing is a desktop-shell concern; browser layout is fluid.
    },
  };
}

// --- IndexedDB persistence (one canonical snapshot record) ------------------

const DB_NAME = 'ularis-browser';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const SNAPSHOT_KEY = 'snapshot';

function openStorageError(): BackendError {
  return new BackendError(
    'storage',
    'Could not open this browser\'s local storage. Allow site data for this page, then try again.',
  );
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new BackendError(
          'storage',
          'This browser does not support local browser storage (IndexedDB). Use a modern browser or the desktop app.',
        ),
      );
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      reject(openStorageError());
      return;
    }
    let settled = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => {
      if (!settled) {
        settled = true;
        reject(openStorageError());
      }
    };
    request.onblocked = () => {
      if (!settled) {
        settled = true;
        reject(
          new BackendError(
            'storage',
            'Browser storage is blocked by another Ularis tab. Close other Ularis tabs and try again.',
          ),
        );
      }
    };
  });
}

function loadSnapshotString(db: IDBDatabase): Promise<string | null> {
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(STORE_NAME, 'readonly');
    } catch {
      reject(storageReadError());
      return;
    }
    let value: string | null = null;
    const request = transaction.objectStore(STORE_NAME).get(SNAPSHOT_KEY);
    request.onsuccess = () => {
      value = typeof request.result === 'string' ? request.result : null;
    };
    transaction.oncomplete = () => resolve(value);
    transaction.onerror = () => reject(storageReadError());
    transaction.onabort = () => reject(storageReadError());
  });
}

function saveSnapshotString(
  db: IDBDatabase,
  serializedSnapshot: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(STORE_NAME, 'readwrite');
    } catch {
      reject(storageWriteError());
      return;
    }
    transaction.objectStore(STORE_NAME).put(serializedSnapshot, SNAPSHOT_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(storageWriteError());
    transaction.onabort = () => reject(storageWriteError());
  });
}

async function createIndexedDbPersistence(): Promise<BrowserLocalPersistence> {
  const db = await openDatabase();
  return {
    load: () => loadSnapshotString(db),
    save: (serializedSnapshot) => saveSnapshotString(db, serializedSnapshot),
  };
}

/** Open the durable browser-local backend (lazy-loaded from Root). */
export async function createBrowserLocalBackend(): Promise<TaskBackend> {
  const persistence = await createIndexedDbPersistence();
  return createBrowserLocalBackendWithPersistence(persistence);
}
