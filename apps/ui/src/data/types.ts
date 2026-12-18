/**
 * Data contracts shared by the UI and its backend adapters.
 *
 * These mirror the camelCase JSON produced by `tabular-core`:
 * - `Task` matches `crates/core/src/domain/task.rs`
 * - `DaySummary` matches `crates/core/src/domain/day_summary.rs`
 *
 * Keeping one interface for both transports means components never know
 * whether data came from Tauri IPC (desktop) or, later, HTTP (M3) or the
 * in-memory browser demo.
 */
import type { HeatLevel } from '../features/heatmap/heatmap';

/** A task as returned by the core. Dates are local `YYYY-MM-DD`; timestamps UTC. */
export interface Task {
  id: string;
  title: string;
  notes: string;
  taskDate: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One day of heatmap data. `heatLevel` is the authoritative 0–4 score. */
export interface DaySummary {
  date: string;
  completed: number;
  heatLevel: HeatLevel;
}

/** A daily note as returned by the core (`DayNote` in Rust). */
export interface DayNote {
  /** Local calendar day the note belongs to (`YYYY-MM-DD`). */
  date: string;
  /** Note text exactly as written; active notes are never whitespace-only. */
  body: string;
  /** When this date's note row was first created (UTC ISO-8601). */
  createdAt: string;
  /** Last save/clear time (UTC ISO-8601). */
  updatedAt: string;
}

/** Maximum daily-note length, mirroring `DAY_NOTE_MAX_CHARS` in core. */
export const DAY_NOTE_MAX_CHARS = 10_000;

/** Arguments for creating a task. `notes` is optional. */
export interface CreateTaskInput {
  title: string;
  notes?: string;
  taskDate: string;
}

/** Arguments for editing a task's title and optionally its notes. */
export interface UpdateTaskInput {
  id: string;
  title: string;
  notes?: string;
}

/** `local` = real desktop storage; `demo` = in-memory browser preview (not saved). */
export type BackendMode = 'local' | 'demo';

/**
 * The single boundary between React and the Rust core.
 *
 * Every method returns a Promise, even when the desktop implementation is a
 * quick IPC call, so an HTTP transport can replace it in Milestone 3 without
 * changing callers.
 */
export interface TaskBackend {
  readonly mode: BackendMode;
  listTasks(date: string): Promise<Task[]>;
  listDaySummaries(year: number): Promise<DaySummary[]>;
  createTask(input: CreateTaskInput): Promise<Task>;
  updateTask(input: UpdateTaskInput): Promise<Task>;
  toggleTask(id: string): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  restoreTask(id: string): Promise<Task>;
  /**
   * Read the active daily note for a local date, or `null` when the day has no
   * note (never written or previously cleared).
   */
  getDayNote(date: string): Promise<DayNote | null>;
  /**
   * Save a daily note for a local date. An empty or whitespace-only body
   * clears that day's note, wiping its text and returning `null`; otherwise the
   * stored note is returned. Bodies over `DAY_NOTE_MAX_CHARS` are rejected.
   */
  saveDayNote(date: string, body: string): Promise<DayNote | null>;
  /**
   * Tell the desktop shell to widen/narrow its window for the day panel.
   * A no-op in the browser demo.
   */
  setTaskPanelOpen(open: boolean): Promise<void>;
}
