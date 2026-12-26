/**
 * Browser-local backend: durable IndexedDB storage for the static PWA/browser.
 *
 * This module is lazy-loaded only when the app runs in browser-local mode, so
 * the IndexedDB + snapshot code never counts against the initial JS budget.
 * It stores one canonical schema-v8 snapshot (the same shape as the desktop
 * and server JSON backup) in IndexedDB and validates imports before replacing
 * any saved data. Schema-v4–v7 backups are upgraded on import with defaults
 * matching the core compatibility policy (project fields, routine end dates,
 * waiting-on, and v1 scheduling metadata).
 *
 * The behaviour mirrors the Rust core / demo backend: trimmed task titles,
 * soft deletes and tombstones, daily-note clear/revive, routine occurrence
 * materialization, weekday schedule edits, and consistency stats. Nothing is
 * sent over the network; data stays in this browser profile until the user
 * clears site data. Download JSON backups from Settings -> Backup.
 */
import { levelForCompleted } from '../features/heatmap/heatmap';
import {
  ALL_WEEKDAYS,
  isRoutineScheduled,
  nextTimestamp,
  routineHeatmapData,
  toDayNote,
  toRoutine,
  validateDayNoteBody,
  validateNotes,
  validateRoutineEndDate,
  validateTitle,
  validateWaitingOn,
} from './backendHelpers';
import { BackendError } from './errors';
import {
  buildProjectDetail,
  buildProjectSummary,
  enforceProjectSchedule,
  normalizeNonWorkingDates,
  normalizeProjectTaskDates,
  normalizeWorkWeekdays,
  parseDependencyType,
  projectCalendar,
  refreshParentCompletion,
  refreshProjectParentDates,
  toggleProjectAware,
  validateAssignee,
  validateCostCents,
  validateCurrency,
  validateLagDays,
  validateProjectTitle,
  wouldCreateCycle,
} from './projectHelpers';
import { DAY_TAG_LABEL_MAX_CHARS } from './types';
import type {
  AddProjectDependencyInput,
  CreateProjectTaskInput,
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DaySummary,
  DayTag,
  DependencyType,
  Project,
  ProjectDependency,
  ProjectDetail,
  ProjectSummary,
  RenameRoutineInput,
  Routine,
  RoutineHeatmap,
  Task,
  TaskBackend,
  UpdateProjectSettingsInput,
  UpdateProjectTaskInput,
  UpdateRoutineScheduleInput,
  UpdateTaskInput,
  YearExport,
} from './types';

const SYNC_SCHEMA_VERSION = 8;
const OLDEST_BACKUP_SCHEMA_VERSION = 4;
const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [4, 5, 6, 7, 8];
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
  projectId: string | null;
  parentTaskId: string | null;
  endDate: string | null;
  isMilestone: boolean;
  assignee: string;
  costCents: number | null;
  baselineStartDate: string | null;
  baselineEndDate: string | null;
}

interface SnapshotProject {
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
  id: string;
  title: string;
  workWeekdays: number[];
  nonWorkingDates: string[];
  currency: string;
  baselineSavedAt: string | null;
}

interface SnapshotDependency {
  updatedAt: string;
  createdAt: string;
  deletedAt: string | null;
  id: string;
  projectId: string;
  predecessorTaskId: string;
  successorTaskId: string;
  dependencyType: DependencyType;
  lagDays: number;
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
  endDate: string | null;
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
  schemaVersion: 8;
  tasks: SnapshotTask[];
  notes: SnapshotNote[];
  routines: SnapshotRoutine[];
  dayTags: SnapshotDayTag[];
  projects: SnapshotProject[];
  projectDependencies: SnapshotDependency[];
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
    projects: [],
    projectDependencies: [],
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

function requireBooleanField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): boolean {
  const value = requireField(object, key, detail);
  if (typeof value !== 'boolean') {
    throw invalidBackup(`${detail}.${key} must be true or false.`);
  }
  return value;
}

function requireNullableIntegerField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): number | null {
  const value = requireField(object, key, detail);
  if (value === null) {
    return null;
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw invalidBackup(`${detail}.${key} must be an integer or null.`);
  }
  return value;
}

function requireIntegerField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): number {
  const value = requireField(object, key, detail);
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw invalidBackup(`${detail}.${key} must be an integer.`);
  }
  return value;
}

function requireStringArrayField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string[] {
  const value = requireField(object, key, detail);
  if (!Array.isArray(value)) {
    throw invalidBackup(`${detail}.${key} must be a list of strings.`);
  }
  return value.map((entry, index) => {
    if (typeof entry !== 'string') {
      throw invalidBackup(`${detail}.${key}[${index}] must be text.`);
    }
    return entry;
  });
}

function requireProjectWeekdaysField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): number[] {
  const value = requireField(object, key, detail);
  if (!Array.isArray(value)) {
    throw invalidBackup(`${detail}.${key} must be a list of weekdays.`);
  }
  return normalizeWorkWeekdays(value as number[]);
}

function parseNonWorkingDatesField(
  object: Record<string, unknown>,
  key: string,
  detail: string,
): string[] {
  const values = requireStringArrayField(object, key, detail);
  for (const value of values) {
    if (!isIsoDate(value)) {
      throw invalidBackup(`${detail}.${key} entries must be YYYY-MM-DD dates.`);
    }
  }
  return normalizeNonWorkingDates(values);
}

function validateParsedProjectTask(task: SnapshotTask, detail: string): void {
  if (task.parentTaskId !== null && task.projectId === null) {
    throw validationError(`${detail}: subtasks must belong to a project.`);
  }
  if (task.parentTaskId === task.id) {
    throw validationError(`${detail}: a task cannot be its own parent.`);
  }
  if (
    task.projectId === null &&
    (task.endDate !== null ||
      task.isMilestone ||
      task.parentTaskId !== null ||
      task.assignee !== '' ||
      task.costCents !== null ||
      task.baselineStartDate !== null ||
      task.baselineEndDate !== null)
  ) {
    throw validationError(
      `${detail}: only project tasks can have a parent, date range, milestone, assignee, cost, or baseline metadata.`,
    );
  }
  if (task.isMilestone && task.endDate !== null) {
    throw validationError(
      `${detail}: milestones use a single date; endDate must be null.`,
    );
  }
  if (task.endDate !== null && task.endDate < task.taskDate) {
    throw validationError(`${detail}: end date cannot be before the start date.`);
  }
  if (
    (task.baselineStartDate === null) !== (task.baselineEndDate === null)
  ) {
    throw validationError(
      `${detail}: baselineStartDate and baselineEndDate must both be set or both be null.`,
    );
  }
  if (
    task.baselineStartDate !== null &&
    task.baselineEndDate !== null &&
    task.baselineEndDate < task.baselineStartDate
  ) {
    throw validationError(
      `${detail}: baseline end date cannot be before the baseline start date.`,
    );
  }
  if (task.projectId !== null && task.routineId !== null) {
    throw validationError(`${detail}: project tasks cannot be routine occurrences.`);
  }
}

function parseSnapshot(raw: unknown): Snapshot {
  if (!isRecord(raw)) {
    throw invalidBackup('the file must contain a JSON object.');
  }
  const incomingVersion = raw.schemaVersion;
  if (
    typeof incomingVersion !== 'number' ||
    !SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(incomingVersion)
  ) {
    if (incomingVersion === undefined) {
      throw invalidBackup('schemaVersion is missing.');
    }
    throw validationError(
      `Unsupported backup schema version ${String(incomingVersion)} (this app supports ${SYNC_SCHEMA_VERSION} and can upgrade 4, 5, 6, and 7). Update Ularis before restoring this backup.`,
    );
  }
  const version: number = incomingVersion;
  const hasProjectFields = version >= 7;
  const hasV8Fields = version >= 8;

  const tasksRaw = requireField(raw, 'tasks', 'backup');
  const notesRaw = requireField(raw, 'notes', 'backup');
  const routinesRaw = requireField(raw, 'routines', 'backup');
  const dayTagsRaw = raw.dayTags === undefined ? [] : raw.dayTags;
  const projectsRaw = hasProjectFields ? requireField(raw, 'projects', 'backup') : [];
  const dependenciesRaw = hasProjectFields
    ? requireField(raw, 'projectDependencies', 'backup')
    : [];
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
  if (!Array.isArray(projectsRaw)) {
    throw invalidBackup('projects must be a list.');
  }
  if (!Array.isArray(dependenciesRaw)) {
    throw invalidBackup('projectDependencies must be a list.');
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
    const task: SnapshotTask = {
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
        version === OLDEST_BACKUP_SCHEMA_VERSION
          ? ''
          : validateWaitingOn(requireStringField(entry, 'waitingOn', detail)),
      projectId: hasProjectFields ? nullableUuidField(entry, 'projectId', detail) : null,
      parentTaskId: hasProjectFields
        ? nullableUuidField(entry, 'parentTaskId', detail)
        : null,
      endDate: hasProjectFields ? nullableDateField(entry, 'endDate', detail) : null,
      isMilestone: hasProjectFields
        ? requireBooleanField(entry, 'isMilestone', detail)
        : false,
      assignee: hasV8Fields
        ? validateAssignee(requireStringField(entry, 'assignee', detail))
        : '',
      costCents: hasV8Fields
        ? validateCostCents(requireNullableIntegerField(entry, 'costCents', detail))
        : null,
      baselineStartDate: hasV8Fields
        ? nullableDateField(entry, 'baselineStartDate', detail)
        : null,
      baselineEndDate: hasV8Fields
        ? nullableDateField(entry, 'baselineEndDate', detail)
        : null,
    };
    validateParsedProjectTask(task, detail);
    return task;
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
    const title = validateTitle(requireStringField(entry, 'title', detail));
    const startDate = requireDateField(entry, 'startDate', detail);
    const archivedOn = nullableDateField(entry, 'archivedOn', detail);
    const weekdays = requireWeekdaysField(entry, detail);
    const endDate =
      version >= 6 ? nullableDateField(entry, 'endDate', detail) : null;
    validateRoutineEndDate(startDate, weekdays, endDate);
    return {
      updatedAt: requireTimestampField(entry, 'updatedAt', detail),
      createdAt: requireTimestampField(entry, 'createdAt', detail),
      deletedAt: nullableTimestampField(entry, 'deletedAt', detail),
      id,
      title,
      startDate,
      archivedOn,
      endDate,
      weekdays,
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

  const projectIds = new Set<string>();
  const projects: SnapshotProject[] = (projectsRaw as unknown[]).map((entry, index) => {
    const detail = `projects[${index}]`;
    if (!isRecord(entry)) {
      throw invalidBackup(`${detail} must be an object.`);
    }
    const id = requireUuidField(entry, 'id', detail);
    if (projectIds.has(id)) {
      throw invalidBackup(`duplicate project id ${id}.`);
    }
    projectIds.add(id);
    return {
      updatedAt: requireTimestampField(entry, 'updatedAt', detail),
      createdAt: requireTimestampField(entry, 'createdAt', detail),
      deletedAt: nullableTimestampField(entry, 'deletedAt', detail),
      id,
      title: validateProjectTitle(requireStringField(entry, 'title', detail)),
      workWeekdays: hasV8Fields
        ? requireProjectWeekdaysField(entry, 'workWeekdays', detail)
        : [...ALL_WEEKDAYS],
      nonWorkingDates: hasV8Fields
        ? parseNonWorkingDatesField(entry, 'nonWorkingDates', detail)
        : [],
      currency: hasV8Fields
        ? validateCurrency(requireStringField(entry, 'currency', detail))
        : '',
      baselineSavedAt: hasV8Fields
        ? nullableTimestampField(entry, 'baselineSavedAt', detail)
        : null,
    };
  });

  const dependencyIds = new Set<string>();
  const projectDependencies: SnapshotDependency[] = (dependenciesRaw as unknown[]).map(
    (entry, index) => {
      const detail = `projectDependencies[${index}]`;
      if (!isRecord(entry)) {
        throw invalidBackup(`${detail} must be an object.`);
      }
      const id = requireUuidField(entry, 'id', detail);
      if (dependencyIds.has(id)) {
        throw invalidBackup(`duplicate dependency id ${id}.`);
      }
      dependencyIds.add(id);
      const predecessorTaskId = requireUuidField(entry, 'predecessorTaskId', detail);
      const successorTaskId = requireUuidField(entry, 'successorTaskId', detail);
      if (predecessorTaskId === successorTaskId) {
        throw validationError(`${detail}: a task cannot depend on itself.`);
      }
      return {
        updatedAt: requireTimestampField(entry, 'updatedAt', detail),
        createdAt: requireTimestampField(entry, 'createdAt', detail),
        deletedAt: nullableTimestampField(entry, 'deletedAt', detail),
        id,
        projectId: requireUuidField(entry, 'projectId', detail),
        predecessorTaskId,
        successorTaskId,
        dependencyType: hasV8Fields
          ? parseDependencyType(requireStringField(entry, 'dependencyType', detail))
          : 'FS',
        lagDays: hasV8Fields
          ? validateLagDays(requireIntegerField(entry, 'lagDays', detail))
          : 0,
      };
    },
  );

  return canonicalSnapshot({
    schemaVersion: SYNC_SCHEMA_VERSION,
    tasks,
    notes,
    routines,
    dayTags,
    projects,
    projectDependencies,
  });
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
    projects: snapshot.projects.map((row) => ({
      ...row,
      workWeekdays: [...row.workWeekdays],
      nonWorkingDates: [...row.nonWorkingDates],
    })),
    projectDependencies: snapshot.projectDependencies.map((row) => ({ ...row })),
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
    projects: snapshot.projects
      .map((row) => ({
        ...row,
        workWeekdays: [...row.workWeekdays],
        nonWorkingDates: [...row.nonWorkingDates],
      }))
      .sort((left, right) => compareText(left.id, right.id)),
    projectDependencies: snapshot.projectDependencies
      .map((row) => ({ ...row }))
      .sort((left, right) => compareText(left.id, right.id)),
  };
}

function timestampMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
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

function toTask(row: SnapshotTask): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    waitingOn: row.waitingOn,
    taskDate: row.taskDate,
    completedAt: row.completedAt,
    routineId: row.routineId,
    projectId: row.projectId,
    parentTaskId: row.parentTaskId,
    endDate: row.endDate,
    isMilestone: row.isMilestone,
    assignee: row.assignee,
    costCents: row.costCents,
    baselineStartDate: row.baselineStartDate,
    baselineEndDate: row.baselineEndDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toProject(row: SnapshotProject): Project {
  return {
    id: row.id,
    title: row.title,
    workWeekdays: [...row.workWeekdays],
    nonWorkingDates: [...row.nonWorkingDates],
    currency: row.currency,
    baselineSavedAt: row.baselineSavedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toDependency(row: SnapshotDependency): ProjectDependency {
  return {
    id: row.id,
    projectId: row.projectId,
    predecessorTaskId: row.predecessorTaskId,
    successorTaskId: row.successorTaskId,
    dependencyType: row.dependencyType,
    lagDays: row.lagDays,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function findActiveProject(state: Snapshot, id: string): SnapshotProject {
  const row = state.projects.find(
    (project) => project.id === id && project.deletedAt === null,
  );
  if (!row) {
    throw new BackendError('notFound', 'That project no longer exists.');
  }
  return row;
}

function activeProjectTasks(state: Snapshot, projectId: string): SnapshotTask[] {
  return state.tasks.filter(
    (task) =>
      task.deletedAt === null && task.projectId === projectId,
  );
}

function activeProjectDependencies(
  state: Snapshot,
  projectId: string,
): SnapshotDependency[] {
  return state.projectDependencies.filter(
    (dep) => dep.deletedAt === null && dep.projectId === projectId,
  );
}

function applySnapshotSchedule(
  draft: Snapshot,
  projectId: string,
  now: string,
): void {
  const project = findActiveProject(draft, projectId);
  const tasks = activeProjectTasks(draft, projectId).map(toTask);
  const dependencies = activeProjectDependencies(draft, projectId).map(toDependency);
  enforceProjectSchedule(
    tasks,
    dependencies,
    now,
    projectCalendar(toProject(project)),
  );
  const byId = new Map(tasks.map((task) => [task.id, task]));
  for (const row of activeProjectTasks(draft, projectId)) {
    const task = byId.get(row.id);
    if (!task) continue;
    row.taskDate = task.taskDate;
    row.endDate = task.endDate ?? null;
    row.updatedAt = task.updatedAt;
  }
}

function syncSnapshotParentDates(
  draft: Snapshot,
  projectId: string,
  now: string,
): void {
  const tasks = activeProjectTasks(draft, projectId).map(toTask);
  const changed = refreshProjectParentDates(tasks, now);
  const changedById = new Map(changed.map((task) => [task.id, task]));
  for (const row of draft.tasks) {
    const updated = changedById.get(row.id);
    if (updated) {
      row.taskDate = updated.taskDate;
      row.endDate = updated.endDate ?? null;
      row.updatedAt = updated.updatedAt;
    }
  }
}

function detailForSnapshot(state: Snapshot, id: string): ProjectDetail {
  const project = findActiveProject(state, id);
  const tasks = activeProjectTasks(state, id)
    .map(toTask)
    .sort(
      (left, right) =>
        compareText(left.taskDate, right.taskDate) ||
        timestampMs(left.createdAt) - timestampMs(right.createdAt) ||
        compareText(left.id, right.id),
    );
  const dependencies = activeProjectDependencies(state, id)
    .map(toDependency)
    .sort(
      (left, right) =>
        timestampMs(left.createdAt) - timestampMs(right.createdAt) ||
        compareText(left.id, right.id),
    );
  return buildProjectDetail(toProject(project), tasks, dependencies);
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
      projectId: null,
      parentTaskId: null,
      endDate: null,
      isMilestone: false,
      assignee: '',
      costCents: null,
      baselineStartDate: null,
      baselineEndDate: null,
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
  const { days, stats } = routineHeatmapData(row, completedDates, year, today);
  return { routine: toRoutine(row), year, days, stats };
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
          projectId: null,
          parentTaskId: null,
          endDate: null,
          isMilestone: false,
          assignee: '',
          costCents: null,
          baselineStartDate: null,
          baselineEndDate: null,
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
        const now = nextTimestamp(existing.updatedAt);
        const active = draft.tasks.filter((row) => row.deletedAt === null);
        toggleProjectAware(active, id, now);
        await commit(draft);
        return toTask(existing);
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
        if (existing.projectId !== null) {
          throw validationError('Project tasks are rescheduled in the Projects tab.');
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
        for (const child of draft.tasks) {
          if (child.deletedAt === null && child.parentTaskId === id) {
            child.parentTaskId = null;
            child.updatedAt = now;
          }
        }
        for (const dep of draft.projectDependencies) {
          if (
            dep.deletedAt === null &&
            (dep.predecessorTaskId === id || dep.successorTaskId === id)
          ) {
            dep.deletedAt = now;
            dep.updatedAt = now;
          }
        }
        if (existing.parentTaskId !== null) {
          refreshParentCompletion(
            draft.tasks.filter((row) => row.deletedAt === null),
            existing.parentTaskId,
            now,
          );
        }
        if (existing.projectId !== null) {
          syncSnapshotParentDates(draft, existing.projectId, now);
        }
        await commit(draft);
      }),

    restoreTask: (id: string): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const existing = findTask(draft, id);
        const now = nextTimestamp(existing.updatedAt);
        existing.deletedAt = null;
        existing.updatedAt = now;
        if (existing.parentTaskId !== null) {
          refreshParentCompletion(
            draft.tasks.filter((row) => row.deletedAt === null),
            existing.parentTaskId,
            now,
          );
        }
        if (existing.projectId !== null) {
          syncSnapshotParentDates(draft, existing.projectId, now);
        }
        await commit(draft);
        return toTask(existing);
      }),

    listProjects: (): Promise<ProjectSummary[]> =>
      enqueue(async () => {
        const activeTasks = state.tasks
          .filter((row) => row.deletedAt === null)
          .map(toTask);
        return state.projects
          .filter((row) => row.deletedAt === null)
          .slice()
          .sort(
            (left, right) =>
              timestampMs(left.createdAt) - timestampMs(right.createdAt) ||
              compareText(left.id, right.id),
          )
          .map((row) => buildProjectSummary(toProject(row), activeTasks));
      }),

    createProject: (input: { title: string }): Promise<Project> =>
      enqueue(async () => {
        const title = validateProjectTitle(input.title);
        const now = new Date().toISOString();
        const row: SnapshotProject = {
          updatedAt: now,
          createdAt: now,
          deletedAt: null,
          id: makeUuid(),
          title,
          workWeekdays: [...ALL_WEEKDAYS],
          nonWorkingDates: [],
          currency: '',
          baselineSavedAt: null,
        };
        const draft = cloneSnapshot(state);
        draft.projects.push(row);
        await commit(draft);
        return toProject(row);
      }),

    renameProject: (input: { id: string; title: string }): Promise<Project> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = findActiveProject(draft, input.id);
        row.title = validateProjectTitle(input.title);
        row.updatedAt = nextTimestamp(row.updatedAt);
        await commit(draft);
        return toProject(row);
      }),

    updateProjectSettings: (input: UpdateProjectSettingsInput): Promise<Project> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = findActiveProject(draft, input.id);
        const title =
          input.title === undefined ? row.title : validateProjectTitle(input.title);
        const workWeekdays =
          input.workWeekdays === undefined
            ? [...row.workWeekdays]
            : normalizeWorkWeekdays(input.workWeekdays);
        const nonWorkingDates =
          input.nonWorkingDates === undefined
            ? [...row.nonWorkingDates]
            : normalizeNonWorkingDates(input.nonWorkingDates);
        const currency =
          input.currency === undefined ? row.currency : validateCurrency(input.currency);
        const now = nextTimestamp(row.updatedAt);
        row.title = title;
        row.workWeekdays = workWeekdays;
        row.nonWorkingDates = nonWorkingDates;
        row.currency = currency;
        row.updatedAt = now;
        applySnapshotSchedule(draft, row.id, now);
        await commit(draft);
        return toProject(row);
      }),

    saveProjectBaseline: (id: string): Promise<ProjectDetail> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const project = findActiveProject(draft, id);
        const now = nextTimestamp(project.updatedAt);
        for (const task of draft.tasks) {
          if (task.projectId === id) {
            task.baselineStartDate = null;
            task.baselineEndDate = null;
            task.updatedAt = now;
          }
        }
        for (const task of draft.tasks) {
          if (task.deletedAt === null && task.projectId === id) {
            task.baselineStartDate = task.taskDate;
            task.baselineEndDate = task.isMilestone
              ? task.taskDate
              : (task.endDate ?? task.taskDate);
            task.updatedAt = now;
          }
        }
        project.baselineSavedAt = now;
        project.updatedAt = now;
        await commit(draft);
        return detailForSnapshot(state, id);
      }),

    clearProjectBaseline: (id: string): Promise<ProjectDetail> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const project = findActiveProject(draft, id);
        const now = nextTimestamp(project.updatedAt);
        for (const task of draft.tasks) {
          if (task.projectId === id) {
            task.baselineStartDate = null;
            task.baselineEndDate = null;
            task.updatedAt = now;
          }
        }
        project.baselineSavedAt = null;
        project.updatedAt = now;
        await commit(draft);
        return detailForSnapshot(state, id);
      }),

    deleteProject: (id: string): Promise<void> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = findActiveProject(draft, id);
        const now = nextTimestamp(row.updatedAt);
        row.deletedAt = now;
        row.updatedAt = now;
        for (const task of draft.tasks) {
          if (task.deletedAt === null && task.projectId === id) {
            task.projectId = null;
            task.parentTaskId = null;
            task.endDate = null;
            task.isMilestone = false;
            task.assignee = '';
            task.costCents = null;
            task.baselineStartDate = null;
            task.baselineEndDate = null;
            task.updatedAt = now;
          }
        }
        for (const dep of draft.projectDependencies) {
          if (dep.deletedAt === null && dep.projectId === id) {
            dep.deletedAt = now;
            dep.updatedAt = now;
          }
        }
        await commit(draft);
      }),

    getProjectDetail: (id: string): Promise<ProjectDetail> =>
      enqueue(async () => detailForSnapshot(state, id)),

    createProjectTask: (input: CreateProjectTaskInput): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        findActiveProject(draft, input.projectId);
        const title = validateTitle(input.title);
        const endDate = normalizeProjectTaskDates(
          input.taskDate,
          input.endDate,
          input.isMilestone,
        );
        const assignee = validateAssignee(input.assignee ?? '');
        const costCents = validateCostCents(input.costCents ?? null);
        const isMilestone = Boolean(input.isMilestone);
        const parentTaskId = input.parentTaskId ?? null;
        if (parentTaskId !== null) {
          const parent = findActiveTask(draft, parentTaskId);
          if (parent.projectId !== input.projectId) {
            throw validationError('Parent task must belong to this project.');
          }
          if (parent.parentTaskId !== null) {
            throw validationError('Subtasks can only be one level deep.');
          }
          if (parent.isMilestone) {
            throw validationError("Milestones can't have subtasks.");
          }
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
          notes: '',
          waitingOn: '',
          projectId: input.projectId,
          parentTaskId,
          endDate,
          isMilestone,
          assignee,
          costCents,
          baselineStartDate: null,
          baselineEndDate: null,
        };
        draft.tasks.push(row);
        if (parentTaskId !== null) {
          refreshParentCompletion(
            draft.tasks.filter((task) => task.deletedAt === null),
            parentTaskId,
            now,
          );
        }
        if (parentTaskId !== null) {
          applySnapshotSchedule(draft, input.projectId, now);
        }
        await commit(draft);
        return toTask(row);
      }),

    updateProjectTask: (input: UpdateProjectTaskInput): Promise<Task> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        findActiveProject(draft, input.projectId);
        const task = findActiveTask(draft, input.id);
        if (task.projectId !== input.projectId) {
          throw new BackendError('notFound', 'That task no longer exists.');
        }
        if (task.routineId !== null) {
          throw validationError(
            "Recurring task occurrences can't be edited as project tasks.",
          );
        }
        const hasChildren = draft.tasks.some(
          (row) => row.deletedAt === null && row.parentTaskId === task.id,
        );
        if (Boolean(input.isMilestone) && hasChildren) {
          throw validationError("Milestones can't have subtasks.");
        }
        const title = validateTitle(input.title);
        const endDate = normalizeProjectTaskDates(
          input.taskDate,
          input.endDate,
          input.isMilestone,
        );
        const assignee = validateAssignee(input.assignee ?? '');
        const costCents = validateCostCents(input.costCents ?? null);
        const now = nextTimestamp(task.updatedAt);
        task.title = title;
        task.taskDate = hasChildren ? task.taskDate : input.taskDate;
        task.endDate = hasChildren ? task.endDate : endDate;
        task.isMilestone = Boolean(input.isMilestone);
        task.assignee = assignee;
        task.costCents = costCents;
        task.updatedAt = now;
        applySnapshotSchedule(draft, input.projectId, now);
        await commit(draft);
        return toTask(findActiveTask(state, input.id));
      }),

    addProjectDependency: (
      input: AddProjectDependencyInput,
    ): Promise<ProjectDependency> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        findActiveProject(draft, input.projectId);
        if (input.predecessorTaskId === input.successorTaskId) {
          throw validationError("A task can't depend on itself.");
        }
        const predecessor = findActiveTask(draft, input.predecessorTaskId);
        const successor = findActiveTask(draft, input.successorTaskId);
        if (
          predecessor.projectId !== input.projectId ||
          successor.projectId !== input.projectId
        ) {
          throw validationError('Both tasks must belong to this project.');
        }
        if (
          draft.tasks.some(
            (row) =>
              row.deletedAt === null &&
              (row.parentTaskId === predecessor.id || row.parentTaskId === successor.id),
          )
        ) {
          throw validationError(
            'Dependencies can only connect leaf tasks; edit subtasks instead.',
          );
        }
        const dependencyType = parseDependencyType(input.dependencyType);
        const lagDays = validateLagDays(input.lagDays);
        const existing = activeProjectDependencies(draft, input.projectId);
        if (
          existing.some(
            (dep) =>
              dep.predecessorTaskId === input.predecessorTaskId &&
              dep.successorTaskId === input.successorTaskId,
          )
        ) {
          throw validationError('That dependency already exists.');
        }
        const edges = existing.map((dep) => ({
          predecessorTaskId: dep.predecessorTaskId,
          successorTaskId: dep.successorTaskId,
          dependencyType: dep.dependencyType,
          lagDays: dep.lagDays,
        }));
        if (
          wouldCreateCycle(edges, input.predecessorTaskId, input.successorTaskId)
        ) {
          throw validationError('That dependency would create a cycle.');
        }
        const now = new Date().toISOString();
        const row: SnapshotDependency = {
          updatedAt: now,
          createdAt: now,
          deletedAt: null,
          id: makeUuid(),
          projectId: input.projectId,
          predecessorTaskId: input.predecessorTaskId,
          successorTaskId: input.successorTaskId,
          dependencyType,
          lagDays,
        };
        draft.projectDependencies.push(row);
        applySnapshotSchedule(draft, input.projectId, now);
        await commit(draft);
        return toDependency(row);
      }),

    removeProjectDependency: (input: {
      id: string;
      projectId: string;
    }): Promise<void> =>
      enqueue(async () => {
        const draft = cloneSnapshot(state);
        const row = draft.projectDependencies.find(
          (dep) =>
            dep.id === input.id &&
            dep.projectId === input.projectId &&
            dep.deletedAt === null,
        );
        if (!row) {
          throw new BackendError('notFound', 'That dependency no longer exists.');
        }
        const now = new Date().toISOString();
        row.deletedAt = now;
        row.updatedAt = now;
        await commit(draft);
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
        const endDate = validateRoutineEndDate(
          input.startDate,
          weekdays,
          input.endDate,
        );
        const now = new Date().toISOString();
        const row: SnapshotRoutine = {
          updatedAt: now,
          createdAt: now,
          deletedAt: null,
          id: makeUuid(),
          title,
          startDate: input.startDate,
          archivedOn: null,
          endDate,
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
        if (row.endDate !== null && input.today > row.endDate) {
          throw validationError('Ended recurring tasks cannot be rescheduled.');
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

/** Default database for standalone browser-local mode (static PWA). */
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

function openDatabase(databaseName: string): Promise<IDBDatabase> {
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
      request = indexedDB.open(databaseName, DB_VERSION);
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

async function createIndexedDbPersistence(
  databaseName: string,
): Promise<BrowserLocalPersistence> {
  const db = await openDatabase(databaseName);
  return {
    load: () => loadSnapshotString(db),
    save: (serializedSnapshot) => saveSnapshotString(db, serializedSnapshot),
  };
}

/**
 * Open the durable browser-local backend (lazy-loaded from Root).
 *
 * `databaseName` defaults to the standalone `ularis-browser` store; the hosted
 * offline cache uses a separate `ularis-hosted-cache` database so server data
 * and a static browser-only store can never mix.
 */
export async function createBrowserLocalBackend(
  databaseName = DB_NAME,
): Promise<TaskBackend> {
  const persistence = await createIndexedDbPersistence(databaseName);
  return createBrowserLocalBackendWithPersistence(persistence);
}
