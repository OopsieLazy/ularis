/**
 * Hosted backend adapter: implements `TaskBackend` over the self-hosted
 * server's `/api/v1` JSON API (Axum + shared `ularis-core`).
 *
 * Transport details:
 * - All requests are same-origin `fetch` calls; no third-party origins.
 * - When the server requires authentication, the access token is stored in
 *   this browser's `localStorage` (`ularis.authToken`) and sent as
 *   `Authorization: Bearer <token>` on every API request. A legacy
 *   `tabular.authToken` value is read/migrated once. It never leaves this
 *   browser except to the Ularis server you entered it for.
 * - Server errors use the same `{ code, message }` shape as the desktop's
 *   `CommandError`, so `toBackendError` produces identical user-facing messages.
 * - `fetchServerAuthInfo` and `checkToken` are used by `Root.tsx`'s token gate
 *   before the main app mounts.
 */
import { BackendError, toBackendError } from './errors';
import type {
  AddProjectDependencyInput,
  BackupStatus,
  CreateProjectTaskInput,
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DaySummary,
  DayTag,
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

/**
 * Resolve the same-origin API prefix relative to the document base so the app
 * works at `/` or at a unique reverse-proxy path such as `/ularis/`.
 */
export function apiBaseForBaseUri(baseUri: string): string {
  const path = new URL('api/v1/', baseUri).pathname.replace(/\/+$/, '');
  return path || '/api/v1';
}

const API_BASE = apiBaseForBaseUri(
  typeof document === 'undefined' ? 'http://localhost/' : document.baseURI,
);
const TOKEN_STORAGE_KEY = 'ularis.authToken';
/** Pre-v0.19 working-name key read/migrated once to `ularis.authToken`. */
const LEGACY_TOKEN_STORAGE_KEY = 'tabular.authToken';

/**
 * Normalize a typed access token/passphrase. Phone passphrases are lowercase
 * words joined by hyphens; accepting spaces and optional capitalization on the
 * phone makes them much easier to type. Hex/opaque tokens stay unchanged.
 */
export function normalizeAccessTokenInput(raw: string): string {
  const trimmed = raw.trim();
  if (/^[A-Za-z]+(?:[\s-]+[A-Za-z]+)+$/.test(trimmed)) {
    return trimmed.toLowerCase().split(/[\s-]+/).join('-');
  }
  return trimmed;
}

/** Read the saved access token from this browser, or `null` when absent. */
export function getStoredToken(): string | null {
  try {
    const current = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (current && current.trim()) {
      return current;
    }
    const legacy = window.localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY);
    if (!legacy || !legacy.trim()) {
      return null;
    }
    // Best-effort migration of the saved token from the former working-name key.
    try {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, legacy.trim());
      window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
    } catch {
      // Still return the legacy token for this call.
    }
    return legacy.trim();
  } catch {
    // Storage can be disabled (private mode, hardened browser); treat as none.
    return null;
  }
}

/** Persist an access token in this browser only. */
export function storeToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, normalizeAccessTokenInput(token));
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    throw new BackendError(
      'storage',
      'This browser blocked local storage, so the access token could not be remembered. Allow site data for this page, then try again.',
    );
  }
}

/** Remove the saved access token (for example if it was rotated). */
export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable/disabled.
  }
}

/** Public server info used before authentication to decide about the token gate. */
export interface ServerAuthInfo {
  authRequired: boolean;
}

/** Read `/api/v1/health` (unauthenticated) to learn whether a token is needed. */
export async function fetchServerAuthInfo(): Promise<ServerAuthInfo> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/health`, {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new BackendError(
      'network',
      'Could not reach the Ularis server. Check that it is running, then try again.',
    );
  }
  if (!response.ok) {
    throw new BackendError(
      'network',
      'The Ularis server answered unexpectedly. Check that it is running and up to date.',
    );
  }
  let payload: { authRequired?: unknown };
  try {
    payload = (await response.json()) as { authRequired?: unknown };
  } catch {
    throw new BackendError(
      'network',
      'The Ularis server answered unexpectedly. Check that it is running and up to date.',
    );
  }
  return { authRequired: payload.authRequired === true };
}

/**
 * Validate a candidate token against the protected `/auth/check` endpoint.
 * Returns `true` only for a 2xx response; wrong tokens resolve to `false`.
 * Network failures throw a BackendError so the gate can show a retry message.
 */
export async function checkToken(token: string): Promise<boolean> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/auth/check`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${normalizeAccessTokenInput(token)}`,
      },
    });
  } catch {
    throw new BackendError(
      'network',
      'Could not reach the Ularis server. Check that it is running, then try again.',
    );
  }
  return response.ok;
}

/** Strip `undefined` so callers can omit optional fields cleanly. */
function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getStoredToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new BackendError(
      'network',
      'Could not reach the Ularis server. Your change was not saved. Check the connection and try again.',
    );
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      // Non-JSON error body (proxy error page, etc.); fall back to a safe text.
    }
    if (response.status === 401) {
      // The token was rotated/removed on the server: forget it so the next
      // reload shows the token gate instead of repeating 401 errors.
      clearStoredToken();
      throw new BackendError(
        'unauthorized',
        'Access denied. Reload the page and enter your access token again.',
      );
    }
    if (response.status === 429) {
      throw toBackendError(
        payload,
        'Too many attempts. Wait a minute and try again.',
      );
    }
    throw toBackendError(
      payload,
      `The Ularis server could not complete that request (HTTP ${response.status}).`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Merge a full sync snapshot with the server (ADR 0014). Used by the hosted
 * offline cache wrapper to push local edits and pull other-device changes in
 * one authenticated request; returns the winning merged snapshot.
 */
export function syncServerSnapshot(snapshot: unknown): Promise<unknown> {
  return request('/sync', { method: 'POST', body: jsonBody(snapshot) });
}

/**
 * Replace all server rows with a validated snapshot (exact backup restore).
 * The hosted offline wrapper keeps this online-only because an offline exact
 * replace cannot be reconciled safely with a later LWW merge.
 */
export function importServerBackup(snapshot: unknown): Promise<unknown> {
  return request('/backup', { method: 'PUT', body: jsonBody(snapshot) });
}

/** Create the hosted HTTP transport (web/PWA production builds). */
export function createHttpBackend(): TaskBackend {
  return {
    mode: 'http',

    listTasks: (date: string): Promise<Task[]> =>
      request(`/tasks?date=${encodeURIComponent(date)}`),

    listDaySummaries: (year: number): Promise<DaySummary[]> =>
      request(`/days?year=${encodeURIComponent(String(year))}`),

    createTask: (input: CreateTaskInput): Promise<Task> =>
      request('/tasks', {
        method: 'POST',
        body: jsonBody({
          title: input.title,
          notes: input.notes ?? '',
          taskDate: input.taskDate,
        }),
      }),

    updateTask: (input: UpdateTaskInput): Promise<Task> =>
      request(`/tasks/${encodeURIComponent(input.id)}`, {
        method: 'PATCH',
        body: jsonBody({
          title: input.title,
          notes: input.notes ?? null,
          ...(input.waitingOn !== undefined ? { waiting_on: input.waitingOn } : {}),
        }),
      }),

    toggleTask: (id: string): Promise<Task> =>
      request(`/tasks/${encodeURIComponent(id)}/toggle`, { method: 'POST' }),

    transferTask: (input: { id: string; taskDate: string }): Promise<Task> =>
      request(`/tasks/${encodeURIComponent(input.id)}/transfer`, {
        method: 'POST',
        body: jsonBody({ taskDate: input.taskDate }),
      }),

    deleteTask: (id: string): Promise<void> =>
      request(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    restoreTask: (id: string): Promise<Task> =>
      request(`/tasks/${encodeURIComponent(id)}/restore`, { method: 'POST' }),

    getDayNote: (date: string): Promise<DayNote | null> =>
      request(`/notes/${encodeURIComponent(date)}`),

    saveDayNote: (date: string, body: string): Promise<DayNote | null> =>
      request(`/notes/${encodeURIComponent(date)}`, {
        method: 'PUT',
        body: jsonBody({ body }),
      }),

    listRoutineHeatmaps: (input: {
      year: number;
      today: string;
    }): Promise<RoutineHeatmap[]> =>
      request(
        `/routines?year=${encodeURIComponent(String(input.year))}&today=${encodeURIComponent(input.today)}`,
      ),

    createRoutine: (input: CreateRoutineInput): Promise<Routine> =>
      request('/routines', {
        method: 'POST',
        body: jsonBody({
          title: input.title,
          startDate: input.startDate,
          ...(input.weekdays ? { weekdays: input.weekdays } : {}),
          ...(input.endDate ? { endDate: input.endDate } : {}),
        }),
      }),

    renameRoutine: (input: RenameRoutineInput): Promise<Routine> =>
      request(`/routines/${encodeURIComponent(input.id)}`, {
        method: 'PATCH',
        body: jsonBody({ title: input.title }),
      }),

    archiveRoutine: (input: { id: string; onDate: string }): Promise<Routine> =>
      request(`/routines/${encodeURIComponent(input.id)}/archive`, {
        method: 'POST',
        body: jsonBody({ onDate: input.onDate }),
      }),

    updateRoutineSchedule: (
      input: UpdateRoutineScheduleInput,
    ): Promise<Routine> =>
      request(`/routines/${encodeURIComponent(input.id)}/schedule`, {
        method: 'PATCH',
        body: jsonBody({ weekdays: input.weekdays, today: input.today }),
      }),

    listProjects: (): Promise<ProjectSummary[]> => request('/projects'),

    createProject: (input: { title: string }): Promise<Project> =>
      request('/projects', { method: 'POST', body: jsonBody({ title: input.title }) }),

    renameProject: (input: { id: string; title: string }): Promise<Project> =>
      request(`/projects/${encodeURIComponent(input.id)}`, {
        method: 'PATCH',
        body: jsonBody({ title: input.title }),
      }),

    updateProjectSettings: (input: UpdateProjectSettingsInput): Promise<Project> =>
      request(`/projects/${encodeURIComponent(input.id)}/settings`, {
        method: 'PATCH',
        body: jsonBody({
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.workWeekdays !== undefined
            ? { workWeekdays: input.workWeekdays }
            : {}),
          ...(input.nonWorkingDates !== undefined
            ? { nonWorkingDates: input.nonWorkingDates }
            : {}),
          ...(input.currency !== undefined ? { currency: input.currency } : {}),
        }),
      }),

    saveProjectBaseline: (id: string): Promise<ProjectDetail> =>
      request(`/projects/${encodeURIComponent(id)}/baseline`, {
        method: 'POST',
      }),

    clearProjectBaseline: (id: string): Promise<ProjectDetail> =>
      request(`/projects/${encodeURIComponent(id)}/baseline`, {
        method: 'DELETE',
      }),

    deleteProject: (id: string): Promise<void> =>
      request(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    getProjectDetail: (id: string): Promise<ProjectDetail> =>
      request(`/projects/${encodeURIComponent(id)}`),

    createProjectTask: (input: CreateProjectTaskInput): Promise<Task> =>
      request(`/projects/${encodeURIComponent(input.projectId)}/tasks`, {
        method: 'POST',
        body: jsonBody({
          title: input.title,
          taskDate: input.taskDate,
          ...(input.endDate ? { endDate: input.endDate } : {}),
          ...(input.isMilestone ? { isMilestone: true } : {}),
          ...(input.parentTaskId ? { parentTaskId: input.parentTaskId } : {}),
          assignee: input.assignee ?? '',
          costCents: input.costCents ?? null,
        }),
      }),

    updateProjectTask: (input: UpdateProjectTaskInput): Promise<Task> =>
      request(
        `/projects/${encodeURIComponent(input.projectId)}/tasks/${encodeURIComponent(input.id)}`,
        {
          method: 'PATCH',
          body: jsonBody({
            title: input.title,
            taskDate: input.taskDate,
            ...(input.endDate ? { endDate: input.endDate } : {}),
            ...(input.isMilestone ? { isMilestone: true } : {}),
            assignee: input.assignee ?? '',
            costCents: input.costCents ?? null,
          }),
        },
      ),

    addProjectDependency: (
      input: AddProjectDependencyInput,
    ): Promise<ProjectDependency> =>
      request(`/projects/${encodeURIComponent(input.projectId)}/dependencies`, {
        method: 'POST',
        body: jsonBody({
          predecessorTaskId: input.predecessorTaskId,
          successorTaskId: input.successorTaskId,
          dependencyType: input.dependencyType ?? 'FS',
          lagDays: input.lagDays ?? 0,
        }),
      }),

    removeProjectDependency: (input: { id: string; projectId: string }): Promise<void> =>
      request(
        `/projects/${encodeURIComponent(input.projectId)}/dependencies/${encodeURIComponent(input.id)}`,
        { method: 'DELETE' },
      ),

    getYearExport: (year: number): Promise<YearExport> =>
      request(`/export?year=${encodeURIComponent(String(year))}`),

    exportBackup: (): Promise<unknown> => request('/backup'),

    importBackup: (snapshot: unknown): Promise<unknown> =>
      request('/backup', {
        method: 'PUT',
        body: jsonBody(snapshot),
      }),

    async getBackupStatus(): Promise<BackupStatus | null> {
      // Rolling local backups are a desktop-only feature; the hosted server
      // owner backs up its database outside the browser.
      return null;
    },

    resolveDayTag: (id: string): Promise<DayTag | null> =>
      request(`/day-tags/${encodeURIComponent(id)}`),

    async setTaskPanelOpen(): Promise<void> {
      // Window sizing is a desktop-shell concern; the browser layout is fluid.
    },
  };
}
