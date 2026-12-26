/**
 * Hosted offline cache wrapper — local-first writes for the hosted web/PWA
 * transport (v0.37.0, ADR 0023).
 *
 * The hosted browser/PWA normally calls `/api/v1` for every read and mutation,
 * so a phone without a connection cannot log tasks. This lazy-loaded wrapper
 * keeps a complete schema-v8 sync snapshot in a separate IndexedDB database
 * (`ularis-hosted-cache`), delegates every TaskBackend operation to that
 * durable local store, and reconciles with the server through the existing
 * authenticated `POST /api/v1/sync` full-snapshot merge (ADR 0014).
 *
 * Local mutations are always saved locally first and never wait for the
 * network. A short debounce pushes snapshots and pulls other-device changes
 * when reachable; failures leave local data intact and retry on online/focus
 * or the next local edit. The standalone "Browser only" mode keeps its own
 * `ularis-browser` database so server data and a static local store can never
 * mix.
 */
import {
  canOpenHostedOfflineCache,
  rememberHostedCache,
} from './browserMode';
import { createBrowserLocalBackend } from './browserLocalBackend';
import { BackendError } from './errors';
import { importServerBackup, syncServerSnapshot } from './httpBackend';
import type {
  AddProjectDependencyInput,
  BackupStatus,
  CreateProjectTaskInput,
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DaySummary,
  DayTag,
  HostedSyncInfo,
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

/** IndexedDB database dedicated to hosted-mode offline cache data. */
export const HOSTED_CACHE_DB_NAME = 'ularis-hosted-cache';

/** Window event fired after a merge brings in changes from the server. */
export const HOSTED_SYNC_EVENT = 'ularis-hosted-synced';

const SYNC_DEBOUNCE_MS = 350;
const EMPTY_SNAPSHOT = {
  schemaVersion: 8,
  tasks: [],
  notes: [],
  routines: [],
  dayTags: [],
  projects: [],
  projectDependencies: [],
};

export interface HostedOfflineOptions {
  local: TaskBackend;
  syncSnapshot: (snapshot: unknown) => Promise<unknown>;
  importServerBackup: (snapshot: unknown) => Promise<unknown>;
  /** Online check (defaults to `navigator.onLine`); injectable for tests. */
  isOnline?: () => boolean;
  /** Debounce before pushing local edits (defaults to 350 ms). */
  syncDebounceMs?: number;
  /** Start in offline state when reopening a cached copy without a server. */
  initialOffline?: boolean;
  /** Attach window online/focus/document listeners (defaults to true). */
  attachListeners?: boolean;
  /** Optional abort signal to remove event listeners on failed initialization. */
  signal?: AbortSignal;
}

function browserIsOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/**
 * Build the hosted offline wrapper around an existing local TaskBackend and
 * sync functions. Exported for unit tests; production uses the concrete
 * IndexedDB + same-origin HTTP bindings below.
 */
export function createHostedOfflineBackendWith(
  options: HostedOfflineOptions,
): TaskBackend {
  const { local, syncSnapshot, importServerBackup: importServer } = options;
  const isOnline = options.isOnline ?? browserIsOnline;
  const debounceMs = options.syncDebounceMs ?? SYNC_DEBOUNCE_MS;

  let info: HostedSyncInfo = {
    state: options.initialOffline || !isOnline() ? 'offline' : 'syncing',
    pending: false,
    lastSyncedAt: null,
  };
  let dirty = false;
  let localVersion = 0;
  let exclusiveTail: Promise<void> = Promise.resolve();
  let syncLoop: Promise<void> | null = null;
  let resyncRequested = false;
  let debounceTimer: number | null = null;
  const listeners = new Set<(info: HostedSyncInfo) => void>();

  function snapshotInfo(): HostedSyncInfo {
    return { ...info };
  }

  function setInfo(patch: Partial<HostedSyncInfo>): void {
    const next = { ...info, ...patch };
    if (
      next.state === info.state &&
      next.pending === info.pending &&
      next.lastSyncedAt === info.lastSyncedAt
    ) {
      return;
    }
    info = next;
    const copy = snapshotInfo();
    for (const listener of listeners) {
      listener(copy);
    }
  }

  /** Serialize local mutations and cache imports without blocking reads. */
  function exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const run = exclusiveTail.then(operation, operation);
    exclusiveTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function clearDebounce(): void {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  function dispatchSyncedEvent(): void {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(HOSTED_SYNC_EVENT));
    }
  }

  function isNetworkError(error: unknown): boolean {
    if (!isOnline()) {
      return true;
    }
    return error instanceof BackendError && error.code === 'network';
  }

  async function runOneSync(): Promise<void> {
    if (!isOnline()) {
      setInfo({ state: 'offline', pending: dirty });
      return;
    }
    setInfo({ state: 'syncing' });

    let beforeSerialized: string;
    let capturedVersion: number;
    try {
      beforeSerialized = JSON.stringify(await local.exportBackup());
      capturedVersion = localVersion;
    } catch (exportError: unknown) {
      setInfo({ state: 'error', pending: dirty });
      throw exportError;
    }

    let merged: unknown;
    try {
      merged = await syncSnapshot(JSON.parse(beforeSerialized));
    } catch (syncError: unknown) {
      setInfo({
        state: isNetworkError(syncError) ? 'offline' : 'error',
        pending: dirty,
      });
      throw syncError;
    }

    await exclusive(async () => {
      // A local edit landed while the network request was in flight. Skip this
      // response and run another merge so the edit is never overwritten.
      if (localVersion !== capturedVersion) {
        resyncRequested = true;
        return;
      }
      await local.importBackup(merged);
      const afterSerialized = JSON.stringify(await local.exportBackup());
      dirty = false;
      rememberHostedCache();
      setInfo({
        state: 'synced',
        pending: false,
        lastSyncedAt: new Date().toISOString(),
      });
      if (afterSerialized !== beforeSerialized) {
        dispatchSyncedEvent();
      }
    });
  }

  function syncHostedNow(): Promise<void> {
    if (syncLoop) {
      resyncRequested = true;
      return syncLoop;
    }
    clearDebounce();
    syncLoop = (async () => {
      try {
        do {
          resyncRequested = false;
          await runOneSync();
        } while (resyncRequested);
      } finally {
        syncLoop = null;
      }
    })();
    return syncLoop;
  }

  function requestSyncSoon(): void {
    if (!isOnline()) {
      setInfo({ state: 'offline', pending: true });
      return;
    }
    if (debounceMs <= 0) {
      void syncHostedNow().catch(() => undefined);
      return;
    }
    clearDebounce();
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      void syncHostedNow().catch(() => undefined);
    }, debounceMs);
  }

  async function mutate<T>(operation: () => Promise<T>): Promise<T> {
    const result = await exclusive(async () => {
      const value = await operation();
      dirty = true;
      localVersion += 1;
      return value;
    });
    setInfo({
      state: isOnline() ? 'syncing' : 'offline',
      pending: true,
    });
    requestSyncSoon();
    return result;
  }

  function handleOnline(): void {
    void syncHostedNow().catch(() => undefined);
  }

  function handleFocus(): void {
    if (dirty || info.state !== 'synced') {
      void syncHostedNow().catch(() => undefined);
    }
  }

  function handleVisibility(): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      handleFocus();
    }
  }

  if (
    options.attachListeners !== false &&
    !options.signal?.aborted &&
    typeof window !== 'undefined'
  ) {
    const listenerOptions = options.signal ? { signal: options.signal } : undefined;
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('online', handleOnline, listenerOptions);
      window.addEventListener('focus', handleFocus, listenerOptions);
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', handleVisibility, listenerOptions);
    }
  }

  function importBackup(snapshot: unknown): Promise<unknown> {
    if (!isOnline()) {
      return Promise.reject(
        new BackendError(
          'network',
          'Connect to the Ularis server to restore a backup. Your offline changes are still saved in this browser.',
        ),
      );
    }
    return exclusive(async () => {
      const previous = await local.exportBackup();
      // Validate the backup locally before touching the server.
      await local.importBackup(snapshot);
      try {
        const restored = await importServer(snapshot);
        await local.importBackup(restored);
        dirty = false;
        localVersion += 1;
        rememberHostedCache();
        setInfo({
          state: 'synced',
          pending: false,
          lastSyncedAt: new Date().toISOString(),
        });
        return restored;
      } catch (restoreError: unknown) {
        if (isNetworkError(restoreError)) {
          // The server may or may not have applied the replace; empty the
          // local cache so a later sync pulls authoritative server rows instead
          // of re-uploading the old snapshot.
          try {
            await local.importBackup(EMPTY_SNAPSHOT);
          } catch {
            // Keep the original error; the old cache is still preferred over
            // losing the restore failure report.
          }
          dirty = false;
          localVersion += 1;
          setInfo({
            state: isOnline() ? 'error' : 'offline',
            pending: false,
          });
        } else {
          await local.importBackup(previous);
        }
        throw restoreError;
      }
    });
  }

  return {
    mode: 'http',

    listTasks: (date: string): Promise<Task[]> => local.listTasks(date),
    listDaySummaries: (year: number): Promise<DaySummary[]> =>
      local.listDaySummaries(year),
    createTask: (input: CreateTaskInput): Promise<Task> =>
      mutate(() => local.createTask(input)),
    updateTask: (input: UpdateTaskInput): Promise<Task> =>
      mutate(() => local.updateTask(input)),
    toggleTask: (id: string): Promise<Task> => mutate(() => local.toggleTask(id)),
    transferTask: (input: { id: string; taskDate: string }): Promise<Task> =>
      mutate(() => local.transferTask(input)),
    deleteTask: (id: string): Promise<void> => mutate(() => local.deleteTask(id)),
    restoreTask: (id: string): Promise<Task> => mutate(() => local.restoreTask(id)),
    getDayNote: (date: string): Promise<DayNote | null> => local.getDayNote(date),
    saveDayNote: (date: string, body: string): Promise<DayNote | null> =>
      mutate(() => local.saveDayNote(date, body)),
    listRoutineHeatmaps: (input: {
      year: number;
      today: string;
    }): Promise<RoutineHeatmap[]> => local.listRoutineHeatmaps(input),
    createRoutine: (input: CreateRoutineInput): Promise<Routine> =>
      mutate(() => local.createRoutine(input)),
    renameRoutine: (input: RenameRoutineInput): Promise<Routine> =>
      mutate(() => local.renameRoutine(input)),
    archiveRoutine: (input: { id: string; onDate: string }): Promise<Routine> =>
      mutate(() => local.archiveRoutine(input)),
    updateRoutineSchedule: (input: UpdateRoutineScheduleInput): Promise<Routine> =>
      mutate(() => local.updateRoutineSchedule(input)),
    listProjects: (): Promise<ProjectSummary[]> => local.listProjects(),
    createProject: (input: { title: string }): Promise<Project> =>
      mutate(() => local.createProject(input)),
    renameProject: (input: { id: string; title: string }): Promise<Project> =>
      mutate(() => local.renameProject(input)),
    updateProjectSettings: (input: UpdateProjectSettingsInput): Promise<Project> =>
      mutate(() => local.updateProjectSettings(input)),
    saveProjectBaseline: (id: string): Promise<ProjectDetail> =>
      mutate(() => local.saveProjectBaseline(id)),
    clearProjectBaseline: (id: string): Promise<ProjectDetail> =>
      mutate(() => local.clearProjectBaseline(id)),
    deleteProject: (id: string): Promise<void> =>
      mutate(() => local.deleteProject(id)),
    getProjectDetail: (id: string): Promise<ProjectDetail> =>
      local.getProjectDetail(id),
    createProjectTask: (input: CreateProjectTaskInput): Promise<Task> =>
      mutate(() => local.createProjectTask(input)),
    updateProjectTask: (input: UpdateProjectTaskInput): Promise<Task> =>
      mutate(() => local.updateProjectTask(input)),
    addProjectDependency: (
      input: AddProjectDependencyInput,
    ): Promise<ProjectDependency> =>
      mutate(() => local.addProjectDependency(input)),
    removeProjectDependency: (input: { id: string; projectId: string }): Promise<void> =>
      mutate(() => local.removeProjectDependency(input)),
    getYearExport: (year: number): Promise<YearExport> => local.getYearExport(year),
    exportBackup: (): Promise<unknown> => local.exportBackup(),
    importBackup,
    async getBackupStatus(): Promise<BackupStatus | null> {
      // Rolling local backups remain desktop-only; the server backs up itself.
      return null;
    },
    resolveDayTag: (id: string): Promise<DayTag | null> => local.resolveDayTag(id),
    async setTaskPanelOpen(): Promise<void> {
      // Window sizing is a desktop-shell concern; the browser layout is fluid.
    },
    getHostedSyncInfo: snapshotInfo,
    subscribeHostedSync(listener: (info: HostedSyncInfo) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    syncHostedNow,
  };
}

export interface CreateHostedOfflineBackendOptions {
  /**
   * Wait for the first merge before returning. When it fails and no prior
   * offline cache exists, the error is thrown so Root can fall back to the
   * direct online HTTP transport.
   */
  requireInitialSync?: boolean;
  /** Start in offline state when reopening a saved copy with no server. */
  initialOffline?: boolean;
}

/**
 * Open the durable hosted offline cache (lazy-loaded by Root) and optionally
 * perform the first snapshot merge with the same-origin server.
 */
export async function createHostedOfflineBackend(
  options: CreateHostedOfflineBackendOptions = {},
): Promise<TaskBackend> {
  const local = await createBrowserLocalBackend(HOSTED_CACHE_DB_NAME);
  const listenerController = new AbortController();
  const backend = createHostedOfflineBackendWith({
    local,
    syncSnapshot: syncServerSnapshot,
    importServerBackup,
    initialOffline: options.initialOffline,
    signal: listenerController.signal,
  });
  if (options.requireInitialSync !== false) {
    try {
      await backend.syncHostedNow?.();
    } catch (error) {
      // Existing cached data is still useful offline; only fail when there is
      // no prior successful sync to fall back to.
      if (!canOpenHostedOfflineCache()) {
        listenerController.abort();
        throw error;
      }
    }
  }
  return backend;
}
