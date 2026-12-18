/**
 * In-memory backend used ONLY when the UI runs in a plain browser tab
 * (`npm run dev:ui`) before/without the hosted API, and in UI tests.
 *
 * It mirrors the core's observable behaviour (trimming, validation, soft
 * delete + restore, fixed heat levels) so the interface can be exercised
 * end-to-end, but nothing is written to disk. The header shows a
 * "Demo · not saved" badge whenever this backend is active. The desktop app
 * never uses this adapter for real data.
 */
import { levelForCompleted } from '../features/heatmap/heatmap';
import { BackendError } from './errors';
import { DAY_NOTE_MAX_CHARS } from './types';
import type {
  CreateTaskInput,
  DayNote,
  DaySummary,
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

function toDayNote(row: DemoNoteRow): DayNote {
  return {
    date: row.date,
    body: row.body,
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

function cloneTask(task: Task): Task {
  return { ...task };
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

/** Create an empty, in-memory Tabular backend. */
export function createDemoBackend(): TaskBackend {
  const tasks = new Map<string, Task>();
  const deletedIds = new Set<string>();
  /** One row per date, mirroring the primary-key + soft-delete design of core. */
  const notes = new Map<string, DemoNoteRow>();

  function findActive(id: string): Task {
    const task = tasks.get(id);
    if (!task || deletedIds.has(id)) {
      throw new BackendError('notFound', 'That task no longer exists.');
    }
    return task;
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

    return [...completedByDay.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, completed]) => ({
        date,
        completed,
        heatLevel: levelForCompleted(completed),
      }));
  }

  return {
    mode: 'demo',

    async listTasks(date: string): Promise<Task[]> {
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
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(task.id, task);
      return cloneTask(task);
    },

    async updateTask(input: UpdateTaskInput): Promise<Task> {
      const existing = findActive(input.id);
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
      const existing = findActive(id);
      const updated: Task = {
        ...existing,
        completedAt: existing.completedAt === null ? new Date().toISOString() : null,
        updatedAt: nextTimestamp(existing.updatedAt),
      };
      tasks.set(id, updated);
      return cloneTask(updated);
    },

    async deleteTask(id: string): Promise<void> {
      findActive(id);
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

    // A browser tab cannot resize itself; the panel simply opens in place.
    // The parameter is omitted because TypeScript allows a function with
    // fewer parameters to satisfy the interface.
    async setTaskPanelOpen(): Promise<void> {},
  };
}
