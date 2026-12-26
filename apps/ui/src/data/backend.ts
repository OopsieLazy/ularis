/**
 * Backend selection and shared error helpers.
 *
 * Runtime choice:
 * - Inside the Tauri desktop window → real local SQLite through IPC.
 * - Vite dev server or `?demo=1` → lazy in-memory demo backend (clearly
 *   badged; never part of the initial production bundle).
 * - Production browser/PWA → same-origin HTTP backend talking to the hosted
 *   server (with the token gate in `Root.tsx` when the server requires auth).
 */
import { hasDemoRequest } from './browserMode';
import { createHttpBackend } from './httpBackend';
import { createTauriBackend, isTauriRuntime } from './tauriBackend';
import type { TaskBackend } from './types';

export { BackendError, toBackendError, toUserMessage } from './errors';
export { DAY_NOTE_MAX_CHARS } from './types';
export type {
  AddProjectDependencyInput,
  BackendMode,
  BackupStatus,
  CreateProjectTaskInput,
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DaySummary,
  Project,
  ProjectDependency,
  ProjectDetail,
  ProjectSummary,
  RenameRoutineInput,
  Routine,
  RoutineDay,
  RoutineHeatmap,
  RoutineStats,
  Task,
  TaskBackend,
  UpdateProjectTaskInput,
  UpdateRoutineScheduleInput,
  UpdateTaskInput,
  YearExport,
} from './types';

/** True when this page should open the lazy in-memory demo backend. */
export function shouldUseDemoBackend(search: string): boolean {
  return (
    !isTauriRuntime() && (import.meta.env.DEV || hasDemoRequest(search))
  );
}

/**
 * Pick the synchronous transport that matches the current runtime.
 *
 * - Tauri window → real local SQLite via IPC.
 * - Production browser/PWA → hosted HTTP API (see `httpBackend.ts` and
 *   `Root.tsx`).
 *
 * The in-memory demo is lazy-loaded by `Root.tsx` (see
 * `shouldUseDemoBackend`) so it never enters the initial production bundle.
 */
export function createBackend(): TaskBackend {
  if (isTauriRuntime()) {
    return createTauriBackend();
  }
  return createHttpBackend();
}
