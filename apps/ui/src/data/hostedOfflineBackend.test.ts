import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserLocalBackendWithPersistence } from './browserLocalBackend';
import { BackendError } from './errors';
import {
  HOSTED_SYNC_EVENT,
  createHostedOfflineBackendWith,
} from './hostedOfflineBackend';

function memoryPersistence(initial: string | null = null) {
  let stored = initial;
  return {
    load: async (): Promise<string | null> => stored,
    save: async (serializedSnapshot: string): Promise<void> => {
      stored = serializedSnapshot;
    },
    peek: () => stored,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function serverTask(id: string, title: string, updatedAt = '2026-12-24T10:00:00.000Z') {
  return {
    id,
    title,
    notes: '',
    waitingOn: '',
    taskDate: '2026-12-24',
    completedAt: null,
    routineId: null,
    projectId: null,
    parentTaskId: null,
    endDate: null,
    isMilestone: false,
    assignee: '',
    costCents: null,
    baselineStartDate: null,
    baselineEndDate: null,
    createdAt: updatedAt,
    updatedAt,
    deletedAt: null,
  };
}

function snapshotWith(tasks: Array<Record<string, unknown>>) {
  return {
    schemaVersion: 8,
    tasks,
    notes: [],
    routines: [],
    dayTags: [],
    projects: [],
    projectDependencies: [],
  };
}

/** Minimal LWW-by-id merge used only by these wrapper tests. */
function mergeServerRows(
  incoming: unknown,
  rows: Array<Record<string, unknown>>,
): unknown {
  const snapshot = incoming as {
    schemaVersion: number;
    tasks: Array<Record<string, unknown>>;
    notes: unknown[];
    routines: unknown[];
    dayTags: unknown[];
  };
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    byId.set(String(row.id), row);
  }
  for (const row of snapshot.tasks) {
    const id = String(row.id);
    const existing = byId.get(id);
    if (!existing || String(row.updatedAt ?? '') >= String(existing.updatedAt ?? '')) {
      byId.set(id, row);
    }
  }
  return { ...snapshot, tasks: [...byId.values()] };
}

const TASK_A = '00000000-0000-4000-8000-000000000001';
const TASK_B = '00000000-0000-4000-8000-000000000002';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('hosted offline cache backend', () => {
  it('pulls and persists server rows during initial sync and reports synced', async () => {
    const persistence = memoryPersistence();
    const local = await createBrowserLocalBackendWithPersistence(persistence);
    const serverSnapshot = snapshotWith([serverTask(TASK_A, 'Server task')]);
    const syncSnapshot = vi.fn(async () => serverSnapshot);
    const backend = createHostedOfflineBackendWith({
      local,
      syncSnapshot,
      importServerBackup: vi.fn(),
      attachListeners: false,
    });
    expect(backend.mode).toBe('http');
    expect(backend.getHostedSyncInfo?.().state).toBe('syncing');

    const listener = vi.fn();
    const unsubscribe = backend.subscribeHostedSync?.(listener);
    await backend.syncHostedNow?.();

    expect(syncSnapshot).toHaveBeenCalledTimes(1);
    expect(backend.getHostedSyncInfo?.()).toMatchObject({
      state: 'synced',
      pending: false,
    });
    expect((await backend.listTasks('2026-12-24')).map((task) => task.title)).toEqual([
      'Server task',
    ]);
    expect(persistence.peek()).toContain('Server task');
    expect(window.localStorage.getItem('ularis.hostedCache')).toBe('ready');
    expect(listener).toHaveBeenCalled();
    unsubscribe?.();
  });

  it('saves mutations locally while offline and pushes them when online again', async () => {
    let online = true;
    const persistence = memoryPersistence();
    const local = await createBrowserLocalBackendWithPersistence(persistence);
    const syncSnapshot = vi.fn(async (snapshot: unknown) => snapshot);
    const backend = createHostedOfflineBackendWith({
      local,
      syncSnapshot,
      importServerBackup: vi.fn(),
      isOnline: () => online,
      syncDebounceMs: 60_000,
      attachListeners: false,
    });
    await backend.syncHostedNow?.();
    expect(syncSnapshot).toHaveBeenCalledTimes(1);

    online = false;
    const created = await backend.createTask({
      title: 'Offline task',
      taskDate: '2026-12-24',
    });
    expect(created.title).toBe('Offline task');
    expect(backend.getHostedSyncInfo?.()).toMatchObject({
      state: 'offline',
      pending: true,
    });
    expect(persistence.peek()).toContain('Offline task');
    expect(syncSnapshot).toHaveBeenCalledTimes(1);

    online = true;
    await backend.syncHostedNow?.();
    expect(syncSnapshot).toHaveBeenCalledTimes(2);
    const pushed = syncSnapshot.mock.calls[1]?.[0] as {
      tasks: Array<{ title: string }>;
    };
    expect(pushed.tasks.map((task) => task.title)).toContain('Offline task');
    expect(backend.getHostedSyncInfo?.()).toMatchObject({
      state: 'synced',
      pending: false,
    });
  });

  it('keeps local writes when sync fails and recovers on the next merge', async () => {
    let failNetwork = true;
    const persistence = memoryPersistence();
    const local = await createBrowserLocalBackendWithPersistence(persistence);
    const syncSnapshot = vi.fn(async (snapshot: unknown) => {
      if (failNetwork) {
        throw new BackendError('network', 'Offline');
      }
      return snapshot;
    });
    const backend = createHostedOfflineBackendWith({
      local,
      syncSnapshot,
      importServerBackup: vi.fn(),
      syncDebounceMs: 60_000,
      attachListeners: false,
    });

    await expect(backend.syncHostedNow?.()).rejects.toMatchObject({ code: 'network' });
    expect(backend.getHostedSyncInfo?.().state).toBe('offline');

    const created = await backend.createTask({
      title: 'Retry task',
      taskDate: '2026-12-24',
    });
    expect(created.title).toBe('Retry task');
    expect(backend.getHostedSyncInfo?.()).toMatchObject({ pending: true });
    expect(
      (await backend.listTasks('2026-12-24')).some((task) => task.title === 'Retry task'),
    ).toBe(true);

    failNetwork = false;
    await backend.syncHostedNow?.();
    expect(backend.getHostedSyncInfo?.()).toMatchObject({
      state: 'synced',
      pending: false,
    });
  });

  it('does not overwrite a local edit that lands while a sync is in flight', async () => {
    const firstSync = deferred<unknown>();
    let calls = 0;
    const persistence = memoryPersistence();
    const local = await createBrowserLocalBackendWithPersistence(persistence);
    const serverTaskRow = serverTask(TASK_B, 'Server task');
    const syncSnapshot = vi.fn((snapshot: unknown) => {
      calls += 1;
      if (calls === 1) {
        return firstSync.promise;
      }
      return Promise.resolve(mergeServerRows(snapshot, [serverTaskRow]));
    });
    const backend = createHostedOfflineBackendWith({
      local,
      syncSnapshot,
      importServerBackup: vi.fn(),
      syncDebounceMs: 60_000,
      attachListeners: false,
    });
    const synced = vi.fn();
    window.addEventListener(HOSTED_SYNC_EVENT, synced);

    const initialSync = backend.syncHostedNow?.();
    while (syncSnapshot.mock.calls.length === 0) {
      await Promise.resolve();
    }
    const localTask = await backend.createTask({
      title: 'During sync',
      taskDate: '2026-12-24',
    });
    expect(localTask.title).toBe('During sync');

    firstSync.resolve(snapshotWith([]));
    await initialSync;
    expect(calls).toBeGreaterThanOrEqual(2);
    const titles = (await backend.listTasks('2026-12-24')).map((task) => task.title);
    expect(titles).toContain('During sync');
    expect(titles).toContain('Server task');
    expect(backend.getHostedSyncInfo?.()).toMatchObject({
      state: 'synced',
      pending: false,
    });
    expect(synced).toHaveBeenCalled();
    window.removeEventListener(HOSTED_SYNC_EVENT, synced);
  });

  it('requires a connection for backup restore and replaces the local cache on success', async () => {
    let online = false;
    const persistence = memoryPersistence();
    const local = await createBrowserLocalBackendWithPersistence(persistence);
    const importServerBackup = vi.fn(async (snapshot: unknown) => snapshot);
    const backend = createHostedOfflineBackendWith({
      local,
      syncSnapshot: vi.fn(async (snapshot: unknown) => snapshot),
      importServerBackup,
      isOnline: () => online,
      attachListeners: false,
    });
    const restored = snapshotWith([serverTask(TASK_A, 'Restored task')]);

    await expect(backend.importBackup?.(restored)).rejects.toMatchObject({
      code: 'network',
    });
    expect(importServerBackup).not.toHaveBeenCalled();

    online = true;
    await backend.importBackup?.(restored);
    expect(importServerBackup).toHaveBeenCalledWith(restored);
    expect((await backend.listTasks('2026-12-24')).map((task) => task.title)).toEqual([
      'Restored task',
    ]);
    expect(backend.getHostedSyncInfo?.()).toMatchObject({
      state: 'synced',
      pending: false,
    });
  });
});
