/**
 * Data contracts shared by the UI and its backend adapters.
 *
 * These mirror the camelCase JSON produced by `ularis-core`:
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
  /** Optional "waiting on / delegated to" text; empty string when unused. */
  waitingOn: string;
  taskDate: string;
  completedAt: string | null;
  /** Set when this task is a scheduled occurrence of a daily routine. */
  routineId: string | null;
  /** Optional project ownership + timeline fields (v0.42.0, ADR 0027). */
  projectId?: string | null;
  parentTaskId?: string | null;
  endDate?: string | null;
  isMilestone?: boolean;
  /** Project-only optional assignee label (empty when unused, v1.0.0). */
  assignee: string;
  /** Project-only optional flat cost in minor units (cents). */
  costCents: number | null;
  baselineStartDate: string | null;
  baselineEndDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A project grouping larger tasks/subtasks on a focused timeline. */
export interface Project {
  id: string;
  title: string;
  /** Working ISO weekdays 1 = Monday … 7 = Sunday (sorted, unique). */
  workWeekdays: number[];
  /** Explicit non-working dates (`YYYY-MM-DD`, sorted, unique). */
  nonWorkingDates: string[];
  /** Optional plain currency label such as `$` or `USD`. */
  currency: string;
  baselineSavedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Project card roll-up data computed in core. */
export interface ProjectSummary {
  project: Project;
  /** Active top-level tasks (subtasks are counted through their parent). */
  taskCount: number;
  completedCount: number;
  startDate: string | null;
  endDate: string | null;
}

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

/** One typed project dependency with non-negative working-day lag. */
export interface ProjectDependency {
  id: string;
  projectId: string;
  predecessorTaskId: string;
  successorTaskId: string;
  dependencyType: DependencyType;
  lagDays: number;
  createdAt: string;
  updatedAt: string;
}

/** One project with its active tasks, dependencies, and derived critical path. */
export interface ProjectDetail {
  project: Project;
  tasks: Task[];
  dependencies: ProjectDependency[];
  criticalTaskIds: string[];
  criticalDependencyIds: string[];
}

export interface UpdateProjectSettingsInput {
  id: string;
  title?: string;
  workWeekdays?: number[];
  nonWorkingDates?: string[];
  currency?: string;
}

export interface CreateProjectTaskInput {
  projectId: string;
  title: string;
  taskDate: string;
  endDate?: string | null;
  isMilestone?: boolean;
  parentTaskId?: string | null;
  assignee?: string;
  costCents?: number | null;
}

export interface UpdateProjectTaskInput {
  id: string;
  projectId: string;
  title: string;
  taskDate: string;
  endDate?: string | null;
  isMilestone?: boolean;
  assignee?: string;
  costCents?: number | null;
}

export interface AddProjectDependencyInput {
  projectId: string;
  predecessorTaskId: string;
  successorTaskId: string;
  dependencyType?: DependencyType;
  lagDays?: number;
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

/** Maximum task-note length, mirroring `NOTES_MAX_CHARS` in core. */
export const TASK_NOTES_MAX_CHARS = 4_000;

/** Maximum task-title length, mirroring `TITLE_MAX_CHARS` in core. */
export const TASK_TITLE_MAX_CHARS = 200;

/** Maximum "waiting on" length, mirroring `WAITING_ON_MAX_CHARS` in core. */
export const TASK_WAITING_ON_MAX_CHARS = 120;

/** Maximum day-tag label length, mirroring `DAY_TAG_LABEL_MAX_CHARS` in core. */
export const DAY_TAG_LABEL_MAX_CHARS = 80;

/** A recurring task definition. Mirrors `Routine` in core. */
export interface Routine {
  id: string;
  title: string;
  /** First local day scheduled (inclusive), `YYYY-MM-DD`. */
  startDate: string;
  /** First local day no longer scheduled (exclusive); `null` while active. */
  archivedOn: string | null;
  /** Optional inclusive last scheduled local day; `null` means ongoing. */
  endDate: string | null;
  /** Selected ISO weekdays (1 = Monday … 7 = Sunday); all 7 = daily. */
  weekdays: number[];
  createdAt: string;
  updatedAt: string;
}

/** Consistency aggregates for one routine, computed in core. */
export interface RoutineStats {
  scheduledDays: number;
  completedDays: number;
  consistencyPercent: number;
  currentStreak: number;
  bestStreak: number;
  last30ScheduledDays: number;
  last30CompletedDays: number;
}

/** One calendar day in a routine's consistency grid. */
export interface RoutineDay {
  date: string;
  scheduled: boolean;
  completed: boolean;
}

/** A routine with its consistency grid for one year and all-time stats. */
export interface RoutineHeatmap {
  routine: Routine;
  year: number;
  days: RoutineDay[];
  stats: RoutineStats;
}

/** Read-only snapshot of one calendar year's active tasks + daily notes (M3.8). */
export interface YearExport {
  year: number;
  tasks: Task[];
  notes: DayNote[];
}

/** A physical day tag: opaque unique ID linked to an optional calendar day (M4.5). */
export interface DayTag {
  id: string;
  label: string;
  assignedDate: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** Arguments for creating a recurring routine (the UI passes today as startDate). */
export interface CreateRoutineInput {
  title: string;
  startDate: string;
  /** ISO weekdays 1 = Monday … 7 = Sunday; omitted means daily. */
  weekdays?: number[];
  /** Optional inclusive last scheduled day (YYYY-MM-DD); omitted means ongoing. */
  endDate?: string;
}

/** Arguments for renaming a routine (updates its occurrences' titles too). */
export interface RenameRoutineInput {
  id: string;
  title: string;
}

/** Arguments for replacing a routine's scheduled weekdays. */
export interface UpdateRoutineScheduleInput {
  id: string;
  /** Selected ISO weekdays (1 = Monday … 7 = Sunday); must not be empty. */
  weekdays: number[];
  /** Caller's local today (`YYYY-MM-DD`), used to sync today's occurrence. */
  today: string;
}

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
  waitingOn?: string;
}

/**
 * `local` = real desktop SQLite storage (Tauri IPC);
 * `http` = hosted server `/api/v1` (web/PWA);
 * `demo` = in-memory browser preview for dev/tests (not saved);
 * `browser` = durable browser-local IndexedDB storage (static PWA mode).
 */
export type BackendMode = 'local' | 'http' | 'demo' | 'browser';

/** Status of the hosted browser offline cache + server sync (v0.37.0). */
export type HostedSyncState = 'synced' | 'syncing' | 'offline' | 'error';

/** Snapshot of the hosted offline sync state shown in the header badge. */
export interface HostedSyncInfo {
  state: HostedSyncState;
  /** True while local changes have not yet been confirmed by the server. */
  pending: boolean;
  /** ISO timestamp of the last successful merge, or null before the first. */
  lastSyncedAt: string | null;
}

/** Desktop-only automatic rolling backup state (v0.25.0). */
export interface BackupStatus {
  /** Folder holding daily automatic JSON snapshots on this PC. */
  backupDirectory: string;
  /** Latest `YYYY-MM-DD` automatic snapshot, or null when none exists yet. */
  lastAutoBackupDate: string | null;
  /** Number of automatic backups currently retained. */
  autoBackupCount: number;
  /** Maximum daily automatic snapshots kept (oldest pruned). */
  autoBackupRetention: number;
}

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
  /** Move a one-off task to another local day (M4.5 transfer); routines reject. */
  transferTask(input: { id: string; taskDate: string }): Promise<Task>;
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
  /** Consistency grids + all-time stats for every non-deleted routine. */
  listRoutineHeatmaps(input: { year: number; today: string }): Promise<RoutineHeatmap[]>;
  /** Create a daily routine (and its first day's occurrence). */
  createRoutine(input: CreateRoutineInput): Promise<Routine>;
  /** Rename a routine and every non-deleted occurrence of it. */
  renameRoutine(input: RenameRoutineInput): Promise<Routine>;
  /** Permanently stop a routine from `onDate` onward; history is kept. */
  archiveRoutine(input: { id: string; onDate: string }): Promise<Routine>;
  /** Replace a routine's weekday schedule, syncing today's occurrence. */
  updateRoutineSchedule(input: UpdateRoutineScheduleInput): Promise<Routine>;
  /** Project cards with roll-up counts and date spans (v0.42.0). */
  listProjects(): Promise<ProjectSummary[]>;
  createProject(input: { title: string }): Promise<Project>;
  renameProject(input: { id: string; title: string }): Promise<Project>;
  updateProjectSettings(input: UpdateProjectSettingsInput): Promise<Project>;
  saveProjectBaseline(id: string): Promise<ProjectDetail>;
  clearProjectBaseline(id: string): Promise<ProjectDetail>;
  deleteProject(id: string): Promise<void>;
  getProjectDetail(id: string): Promise<ProjectDetail>;
  createProjectTask(input: CreateProjectTaskInput): Promise<Task>;
  updateProjectTask(input: UpdateProjectTaskInput): Promise<Task>;
  addProjectDependency(input: AddProjectDependencyInput): Promise<ProjectDependency>;
  removeProjectDependency(input: { id: string; projectId: string }): Promise<void>;
  /** Active tasks + daily notes for a calendar year, for export (M3.8). */
  getYearExport(year: number): Promise<YearExport>;
  /** Complete portable JSON backup snapshot (all rows incl. tombstones). */
  exportBackup(): Promise<unknown>;
  /** Replace all data with a validated backup snapshot (exact restore). */
  importBackup(snapshot: unknown): Promise<unknown>;
  /** Automatic desktop backup status; `null` for HTTP/demo transports. */
  getBackupStatus(): Promise<BackupStatus | null>;
  /** Resolve a scanned physical day tag ID to its linked tag/day (M4.5). */
  resolveDayTag(id: string): Promise<DayTag | null>;
  /**
   * Tell the desktop shell to widen/narrow its window for the day panel.
   * A no-op in the browser demo and harmless in the HTTP adapter.
   */
  setTaskPanelOpen(open: boolean): Promise<void>;
  /** Optional hosted offline-cache status (v0.37.0; absent on other modes). */
  getHostedSyncInfo?(): HostedSyncInfo;
  /** Optional hosted offline-cache status subscription; returns unsubscribe. */
  subscribeHostedSync?(listener: (info: HostedSyncInfo) => void): () => void;
  /** Attempt a hosted snapshot sync now (initial/mutations/online trigger it). */
  syncHostedNow?(): Promise<void>;
}
