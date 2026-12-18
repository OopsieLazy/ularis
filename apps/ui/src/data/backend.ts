/**
 * Backend selection and shared error helpers.
 *
 * Runtime choice:
 * - Inside the Tauri desktop window → real local SQLite through IPC.
 * - In a plain browser tab → in-memory demo backend (clearly labelled in the
 *   UI). The HTTP transport that will power the hosted web/PWA arrives in
 *   Milestone 3 and plugs into the same `TaskBackend` interface.
 */
import { createDemoBackend } from './demoBackend';
import { createTauriBackend, isTauriRuntime } from './tauriBackend';
import type { TaskBackend } from './types';

export { BackendError, toBackendError, toUserMessage } from './errors';
export { DAY_NOTE_MAX_CHARS } from './types';
export type {
  BackendMode,
  CreateTaskInput,
  DayNote,
  DaySummary,
  Task,
  TaskBackend,
  UpdateTaskInput,
} from './types';

/** Pick the transport that matches the current runtime. */
export function createBackend(): TaskBackend {
  return isTauriRuntime() ? createTauriBackend() : createDemoBackend();
}
