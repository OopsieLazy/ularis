/**
 * Backend selection and shared error helpers.
 *
 * Runtime choice:
 * - Inside the Tauri desktop window → real local SQLite through IPC.
 * - Vite dev server or `?demo=1` → in-memory demo backend (clearly badged).
 * - Production browser/PWA → same-origin HTTP backend talking to the hosted
 *   server (with the token gate in `Root.tsx` when the server requires auth).
 */
import { createDemoBackend } from './demoBackend';
import { createHttpBackend } from './httpBackend';
import { createTauriBackend, isTauriRuntime } from './tauriBackend';
import type { TaskBackend } from './types';

export { BackendError, toBackendError, toUserMessage } from './errors';
export { DAY_NOTE_MAX_CHARS } from './types';
export type {
  BackendMode,
  BackupStatus,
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
  UpdateRoutineScheduleInput,
  UpdateTaskInput,
  YearExport,
} from './types';

/**
 * Pick the transport that matches the current runtime.
 *
 * - Tauri window → real local SQLite via IPC.
 * - Vite dev browser or `?demo=1` → in-memory demo, clearly badged.
 * - Production browser/PWA → hosted HTTP API (see `httpBackend.ts` and
 *   `Root.tsx`).
 */
export function createBackend(): TaskBackend {
  if (isTauriRuntime()) {
    return createTauriBackend();
  }
  if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('demo')) {
    return createDemoBackend();
  }
  return createHttpBackend();
}
