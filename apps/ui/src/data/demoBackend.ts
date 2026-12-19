/**
 * In-memory backend used ONLY when the UI runs in a plain browser tab
 * (`npm run dev:ui` / `?demo=1`) before/without a hosted server, and in UI
 * tests. Production browser builds talk to the self-hosted server through
 * `httpBackend.ts`; the Tauri window always uses real SQLite through IPC.
 *
 * It mirrors the core's observable behaviour (title validation, task soft
 * delete + restore, daily note clear/revive, routine occurrence generation,
 * archiving, and consistency stats) so the interface can be exercised end to
 * end, but nothing is written to disk. The header shows a "Demo · not saved"
 * badge whenever this backend is active.
 */
import { addDaysIso, levelForCompleted, yearDates } from '../features/heatmap/heatmap';
import { BackendError } from './errors';
import { DAY_NOTE_MAX_CHARS } from './types';
import type {
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DaySummary,
  RenameRoutineInput,
  Routine,
  RoutineDay,
  RoutineHeatmap,
  RoutineStats,
  Task,
  TaskBackend,
  UpdateTaskInput,
} from './types';

/** Mirrors `TITLE_MAX_CHARS` in `crates/core/src/validation.rs`. */
const TITLE_MAX_CHARS = 200;

/** Internal demo note row; mirrors the `day_notes` table shape. */
interface DemoNoteRow {
  date: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

/** Internal demo routine row; mirrors the `routines` table shape. */
interface DemoRoutineRow {
  id: string;
  title: string;
  startDate: string;
  archivedOn: string | null;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

function toDayNote(row: DemoNoteRow): DayNote {
  return {
    date: row.date,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function cloneTask(task: Task): Task {
  return { ...task };
}

function cloneRoutine(row: DemoRoutineRow): Routine {
  return {
    id: row.id,
    title: row.title,
    startDate: row.startDate,
    archivedOn: row.archivedOn,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Oldest first, then by id — identical to the core's ORDER BY. */
function sortTasks(input: Iterable<Task>): Task[] {
  return [...input].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

/**
 * Produce a timestamp strictly later than the previous one when called within
 * the same millisecond, so rapid edits still have an observable order in tests.
 */
function nextTimestamp(previous?: string): string {
  let millis = Date.now();
  if (previous) {
    const previousMillis = Date.parse(previous);
    if (Number.isFinite(previousMillis) && millis <= previousMillis) {
      millis = previousMillis + 1;
    }
  }
  return new Date(millis).toISOString();
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function validateTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new BackendError('validation', 'Task title cannot be empty.');
  }
  if ([...trimmed].length > TITLE_MAX_CHARS) {
    throw new BackendError(
      'validation',
      `Task title must be ${TITLE_MAX_CHARS} characters or fewer.`,
    );
  }
  return trimmed;
}

/** Whole days from `fromIso` to `toIso` (both `YYYY-MM-DD`), using UTC math. */
function daysBetween(fromIso: string, toIso: string): number {
  const [fromYear, fromMonth, fromDay] = fromIso.split('-').map(Number);
  const [toYear, toMonth, toDay] = toIso.split('-').map(Number);
  const from = Date.UTC(fromYear ?? 0, (fromMonth ?? 1) - 1, fromDay ?? 1);
  const to = Date.UTC(toYear ?? 0, (toMonth ?? 1) - 1, toDay ?? 1);
  return Math.round((to - from) / 86_400_000);
}

/** True when `date` is inside the routine's scheduled span. */
function isRoutineScheduled(row: DemoRoutineRow, date: string): boolean {
  return date >= row.startDate && (row.archivedOn === null || date < row.archivedOn);
}

/** Create an empty, in-memory Tabular backend. */
export function createDemoBackend(): TaskBackend {
  const tasks = new Map<string, Task>();
  const deletedIds = new Set<string>();
  /** One note row per date, primary-key + soft-delete style. */
  const notes = new Map<string, DemoNoteRow>();
  /** Routine definitions by id. */
  const routines = new Map<string, DemoRoutineRow>();

  /**
   * Insert today's open occurrence for every routine scheduled on `date`.
   * A partial unique index enforces this in SQLite; here we check ids directly.
   */
  function materializeRoutinesFor(date: string): void {
    const existingRoutineDays = new Set<string>();
    for (const task of tasks.values()) {
      if (task.routineId !== null && task.taskDate === date && !deletedIds.has(task.id)) {
        existingRoutineDays.add(task.routineId);
      }
    }

    for (const routine of routines.values()) {
      if (routine.deleted || !isRoutineScheduled(routine, date)) {
        continue;
      }
      if (existingRoutineDays.has(routine.id)) {
        continue;
      }
      const now = new Date().toISOString();
      const occurrence: Task = {
        id: makeId(),
        title: routine.title,
        notes: '',
        taskDate: date,
        completedAt: null,
        routineId: routine.id,
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(occurrence.id, occurrence);
    }
  }

  function findActiveTask(id: string): Task {
    const task = tasks.get(id);
    if (!task || deletedIds.has(id)) {
      throw new BackendError('notFound', 'That task no longer exists.');
    }
    return task;
  }

  function findRoutineRow(id: string): DemoRoutineRow {
    const routine = routines.get(id);
    if (!routine || routine.deleted) {
      throw new BackendError('notFound', 'That routine no longer exists.');
    }
    return routine;
  }

  function summariesFor(year: number): DaySummary[] {
    const prefix = `${String(year).padStart(4, '0')}-`;
    const completedByDay = new Map<string, number>();

    for (const task of tasks.values()) {
      if (deletedIds.has(task.id) || task.completedAt === null) {
        continue;
      }
      if (!task.taskDate.startsWith(prefix)) {
        continue;
      }
      completedByDay.set(task.taskDate, (completedByDay.get(task.taskDate) ?? 0) + 1);
    }

    // Adaptive scale: every day's level is relative to this year's peak day
    // (with the same low-volume floor as the core).
    const peak = Math.max(0, ...completedByDay.values());
    return [...completedByDay.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, completed]) => ({
        date,
        completed,
        heatLevel: levelForCompleted(completed, peak),
      }));
  }

  /** Mirror of core's `get_routine_heatmap` (same formulas, in-memory source). */
  function computeRoutineHeatmap(
    row: DemoRoutineRow,
    year: number,
    today: string,
  ): RoutineHeatmap {
    const completedDates = new Set<string>();
    for (const task of tasks.values()) {
      if (
        task.routineId === row.id &&
        !deletedIds.has(task.id) &&
        task.completedAt !== null
      ) {
        completedDates.add(task.taskDate);
      }
    }

    const start = row.startDate;
    const archivedOn = row.archivedOn;
    // Last scheduled day: yesterday if archived, otherwise today.
    const cutoff = archivedOn
      ? (() => {
          const dayBefore = addDaysIso(archivedOn, -1) ?? archivedOn;
          return today < dayBefore ? today : dayBefore;
        })()
      : today;
    const scheduledDays = cutoff >= start ? daysBetween(start, cutoff) + 1 : 0;

    const completedInRange = [...completedDates].filter(
      (date) => scheduledDays > 0 && date >= start && date <= cutoff,
    );
    const completedDays = completedInRange.length;
    const consistencyPercent =
      scheduledDays === 0
        ? 0
        : Math.min(100, Math.round((completedDays * 100) / scheduledDays));

    // Current streak: archived routines have none; today gets grace if pending.
    let currentStreak = 0;
    if (archivedOn === null && scheduledDays > 0) {
      let cursor: string | null = completedDates.has(cutoff)
        ? cutoff
        : addDaysIso(cutoff, -1);
      while (cursor !== null && cursor >= start && completedDates.has(cursor)) {
        currentStreak += 1;
        cursor = addDaysIso(cursor, -1);
      }
    }

    // Best streak: longest run of consecutive completed scheduled dates.
    let bestStreak = 0;
    let run = 0;
    let previous: string | null = null;
    const sortedCompleted = [...completedInRange].sort();
    for (const date of sortedCompleted) {
      const consecutive = previous !== null && addDaysIso(previous, 1) === date;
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
      last30ScheduledDays = daysBetween(effectiveStart, cutoff) + 1;
      last30CompletedDays = sortedCompleted.filter(
        (date) => date >= effectiveStart && date <= cutoff,
      ).length;
    }

    const days: RoutineDay[] = yearDates(year).map((date) => ({
      date,
      scheduled: isRoutineScheduled(row, date),
      completed: completedDates.has(date),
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
      routine: cloneRoutine(row),
      year,
      days,
      stats,
    };
  }

  return {
    mode: 'demo',

    async listTasks(date: string): Promise<Task[]> {
      materializeRoutinesFor(date);
      const matching = [...tasks.values()].filter(
        (task) => task.taskDate === date && !deletedIds.has(task.id),
      );
      return sortTasks(matching).map(cloneTask);
    },

    async listDaySummaries(year: number): Promise<DaySummary[]> {
      return summariesFor(year);
    },

    async createTask(input: CreateTaskInput): Promise<Task> {
      const title = validateTitle(input.title);
      const now = new Date().toISOString();
      const task: Task = {
        id: makeId(),
        title,
        notes: input.notes ?? '',
        taskDate: input.taskDate,
        completedAt: null,
        routineId: null,
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(task.id, task);
      return cloneTask(task);
    },

    async updateTask(input: UpdateTaskInput): Promise<Task> {
      const existing = findActiveTask(input.id);
      const updated: Task = {
        ...existing,
        title: validateTitle(input.title),
        notes: input.notes ?? existing.notes,
        updatedAt: nextTimestamp(existing.updatedAt),
      };
      tasks.set(existing.id, updated);
      return cloneTask(updated);
    },

    async toggleTask(id: string): Promise<Task> {
      const existing = findActiveTask(id);
      const updated: Task = {
        ...existing,
        completedAt: existing.completedAt === null ? new Date().toISOString() : null,
        updatedAt: nextTimestamp(existing.updatedAt),
      };
      tasks.set(id, updated);
      return cloneTask(updated);
    },

    async deleteTask(id: string): Promise<void> {
      findActiveTask(id);
      deletedIds.add(id);
    },

    async restoreTask(id: string): Promise<Task> {
      const existing = tasks.get(id);
      if (!existing) {
        throw new BackendError('notFound', 'That task no longer exists.');
      }
      deletedIds.delete(id);
      const updated: Task = {
        ...existing,
        updatedAt: nextTimestamp(existing.updatedAt),
      };
      tasks.set(id, updated);
      return cloneTask(updated);
    },

    async getDayNote(date: string): Promise<DayNote | null> {
      const row = notes.get(date);
      if (!row || row.deleted) {
        return null;
      }
      return toDayNote(row);
    },

    async saveDayNote(date: string, body: string): Promise<DayNote | null> {
      if ([...body].length > DAY_NOTE_MAX_CHARS) {
        throw new BackendError(
          'validation',
          `Daily note must be ${DAY_NOTE_MAX_CHARS} characters or fewer.`,
        );
      }

      const existing = notes.get(date);
      const now = nextTimestamp(existing?.updatedAt);

      // Empty/whitespace-only body = clear: wipe text, keep tombstone row.
      if (body.trim() === '') {
        if (existing && !existing.deleted) {
          notes.set(date, {
            ...existing,
            body: '',
            updatedAt: now,
            deleted: true,
          });
        }
        return null;
      }

      // Upsert: keep created_at on edit/revive, matching core's ON CONFLICT.
      const row: DemoNoteRow = {
        date,
        body,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deleted: false,
      };
      notes.set(date, row);
      return toDayNote(row);
    },

    async listRoutineHeatmaps(input: {
      year: number;
      today: string;
    }): Promise<RoutineHeatmap[]> {
      const rows = [...routines.values()]
        .filter((routine) => !routine.deleted)
        .sort((left, right) => {
          const leftArchived = left.archivedOn === null ? 0 : 1;
          const rightArchived = right.archivedOn === null ? 0 : 1;
          return (
            leftArchived - rightArchived ||
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id)
          );
        });
      return rows.map((row) => computeRoutineHeatmap(row, input.year, input.today));
    },

    async createRoutine(input: CreateRoutineInput): Promise<Routine> {
      const title = validateTitle(input.title);
      const now = new Date().toISOString();
      const row: DemoRoutineRow = {
        id: makeId(),
        title,
        startDate: input.startDate,
        archivedOn: null,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      };
      routines.set(row.id, row);
      materializeRoutinesFor(row.startDate);
      return cloneRoutine(row);
    },

    async renameRoutine(input: RenameRoutineInput): Promise<Routine> {
      const row = findRoutineRow(input.id);
      const title = validateTitle(input.title);
      const now = nextTimestamp(row.updatedAt);
      row.title = title;
      row.updatedAt = now;
      for (const [taskId, task] of tasks.entries()) {
        if (task.routineId === row.id && !deletedIds.has(taskId)) {
          tasks.set(taskId, { ...task, title, updatedAt: now });
        }
      }
      return cloneRoutine(row);
    },

    async archiveRoutine(input: { id: string; onDate: string }): Promise<Routine> {
      const row = findRoutineRow(input.id);
      if (row.archivedOn !== null) {
        return cloneRoutine(row);
      }
      if (input.onDate < row.startDate) {
        throw new BackendError(
          'validation',
          "Archive date cannot be before the routine's start date.",
        );
      }
      const now = nextTimestamp(row.updatedAt);
      row.archivedOn = input.onDate;
      row.updatedAt = now;
      // Stop today's/future open occurrences; completed history stays.
      for (const [taskId, task] of tasks.entries()) {
        if (
          task.routineId === row.id &&
          task.taskDate >= input.onDate &&
          task.completedAt === null &&
          !deletedIds.has(taskId)
        ) {
          deletedIds.add(taskId);
        }
      }
      return cloneRoutine(row);
    },

    // A browser tab cannot resize itself; the panel simply opens in place.
    async setTaskPanelOpen(): Promise<void> {},
  };
}
