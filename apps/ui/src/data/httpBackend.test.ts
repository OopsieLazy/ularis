import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendError } from './errors';
import {
  apiBaseForBaseUri,
  checkToken,
  clearStoredToken,
  createHttpBackend,
  fetchServerAuthInfo,
  getStoredToken,
  normalizeAccessTokenInput,
  storeToken,
} from './httpBackend';
import type { DayNote, Routine, RoutineHeatmap, Task } from './types';

const DATE = '2026-12-18';

const sampleTask: Task = {
  id: '0193a5b0-0000-7000-8000-000000000001',
  title: 'HTTP task',
  notes: '',
  waitingOn: '',
  taskDate: DATE,
  completedAt: null,
  routineId: null,
  assignee: '',
  costCents: null,
  baselineStartDate: null,
  baselineEndDate: null,
  createdAt: '2026-12-18T08:00:00.000Z',
  updatedAt: '2026-12-18T08:00:00.000Z',
};

const sampleNote: DayNote = {
  date: DATE,
  body: 'A note',
  createdAt: '2026-12-18T08:00:00.000Z',
  updatedAt: '2026-12-18T08:00:00.000Z',
};

const sampleRoutine: Routine = {
  id: '0193a5b0-0000-7000-8000-000000000002',
  title: 'Exercise',
  startDate: DATE,
  archivedOn: null,
  endDate: null,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  createdAt: '2026-12-18T08:00:00.000Z',
  updatedAt: '2026-12-18T08:00:00.000Z',
};

const sampleHeatmap: RoutineHeatmap = {
  routine: sampleRoutine,
  year: 2026,
  days: [{ date: DATE, scheduled: true, completed: false }],
  stats: {
    scheduledDays: 1,
    completedDays: 0,
    consistencyPercent: 0,
    currentStreak: 0,
    bestStreak: 0,
    last30ScheduledDays: 1,
    last30CompletedDays: 0,
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function emptyResponse(status = 204): Response {
  return new Response(null, { status });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  clearStoredToken();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  clearStoredToken();
  vi.unstubAllGlobals();
});

function lastCall(): { url: string; init: RequestInit; headers: Headers } {
  const calls = fetchMock.mock.calls;
  const [url, init] = calls[calls.length - 1] as [string, RequestInit];
  return { url, init, headers: new Headers(init.headers) };
}

describe('httpBackend task, note, and routine mapping', () => {
  it('sends same-origin requests with a bearer token only when one is stored', async () => {
    const backend = createHttpBackend();
    expect(backend.mode).toBe('http');

    fetchMock.mockResolvedValueOnce(jsonResponse([sampleTask]));
    const withoutToken = await backend.listTasks(DATE);
    expect(withoutToken).toEqual([sampleTask]);
    expect(lastCall().url).toBe('/api/v1/tasks?date=2026-12-18');
    expect(lastCall().init.method).toBeUndefined();
    expect(lastCall().headers.get('Accept')).toBe('application/json');
    expect(lastCall().headers.has('Authorization')).toBe(false);

    storeToken('  super-secret-token  ');
    expect(getStoredToken()).toBe('super-secret-token');

    fetchMock.mockResolvedValueOnce(jsonResponse([sampleTask]));
    await backend.listTasks(DATE);
    expect(lastCall().headers.get('Authorization')).toBe(
      'Bearer super-secret-token',
    );
    expect(lastCall().headers.get('Content-Type')).toBeNull();

    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });

  it('reads and migrates a legacy working-name saved token', () => {
    window.localStorage.setItem('tabular.authToken', 'legacy-token');
    expect(getStoredToken()).toBe('legacy-token');
    expect(window.localStorage.getItem('ularis.authToken')).toBe('legacy-token');
    expect(window.localStorage.getItem('tabular.authToken')).toBeNull();
    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });

  it('maps task mutations to REST methods, paths, and JSON bodies', async () => {
    const backend = createHttpBackend();
    storeToken('valid-token');

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleTask, 201));
    expect(
      await backend.createTask({ title: 'HTTP task', notes: 'detail', taskDate: DATE }),
    ).toEqual(sampleTask);
    expect(lastCall().url).toBe('/api/v1/tasks');
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'HTTP task',
      notes: 'detail',
      taskDate: DATE,
    });

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleTask));
    await backend.updateTask({ id: sampleTask.id, title: 'Renamed' });
    expect(lastCall().url).toBe(`/api/v1/tasks/${sampleTask.id}`);
    expect(lastCall().init.method).toBe('PATCH');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'Renamed',
      notes: null,
    });

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleTask));
    await backend.updateTask({
      id: sampleTask.id,
      title: 'Renamed',
      notes: 'Keep',
      waitingOn: 'Alex',
    });
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'Renamed',
      notes: 'Keep',
      waiting_on: 'Alex',
    });

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleTask));
    await backend.toggleTask(sampleTask.id);
    expect(lastCall().url).toBe(`/api/v1/tasks/${sampleTask.id}/toggle`);
    expect(lastCall().init.method).toBe('POST');

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleTask));
    await backend.restoreTask(sampleTask.id);
    expect(lastCall().url).toBe(`/api/v1/tasks/${sampleTask.id}/restore`);
    expect(lastCall().init.method).toBe('POST');

    fetchMock.mockResolvedValueOnce(emptyResponse());
    await expect(backend.deleteTask(sampleTask.id)).resolves.toBeUndefined();
    expect(lastCall().url).toBe(`/api/v1/tasks/${sampleTask.id}`);
    expect(lastCall().init.method).toBe('DELETE');

    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    expect(await backend.listDaySummaries(2026)).toEqual([]);
    expect(lastCall().url).toBe('/api/v1/days?year=2026');
  });

  it('maps daily-note requests including null (cleared) responses', async () => {
    const backend = createHttpBackend();

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleNote));
    expect(await backend.getDayNote(DATE)).toEqual(sampleNote);
    expect(lastCall().url).toBe('/api/v1/notes/2026-12-18');

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleNote));
    expect(await backend.saveDayNote(DATE, 'A note')).toEqual(sampleNote);
    expect(lastCall().url).toBe('/api/v1/notes/2026-12-18');
    expect(lastCall().init.method).toBe('PUT');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ body: 'A note' });

    fetchMock.mockResolvedValueOnce(jsonResponse(null));
    expect(await backend.saveDayNote(DATE, '   ')).toBeNull();
  });

  it('maps routine requests and keeps the desktop-only panel toggle a no-op', async () => {
    const backend = createHttpBackend();

    fetchMock.mockResolvedValueOnce(jsonResponse([sampleHeatmap]));
    expect(
      await backend.listRoutineHeatmaps({ year: 2026, today: DATE }),
    ).toEqual([sampleHeatmap]);
    expect(lastCall().url).toBe('/api/v1/routines?year=2026&today=2026-12-18');

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleRoutine, 201));
    await backend.createRoutine({ title: 'Exercise', startDate: DATE });
    expect(lastCall().url).toBe('/api/v1/routines');
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'Exercise',
      startDate: DATE,
    });

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleRoutine));
    await backend.renameRoutine({ id: sampleRoutine.id, title: 'Movement' });
    expect(lastCall().url).toBe(`/api/v1/routines/${sampleRoutine.id}`);
    expect(lastCall().init.method).toBe('PATCH');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ title: 'Movement' });

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleRoutine));
    await backend.archiveRoutine({ id: sampleRoutine.id, onDate: DATE });
    expect(lastCall().url).toBe(`/api/v1/routines/${sampleRoutine.id}/archive`);
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({ onDate: DATE });

    fetchMock.mockResolvedValueOnce(jsonResponse(sampleRoutine));
    await backend.updateRoutineSchedule({
      id: sampleRoutine.id,
      weekdays: [2, 4],
      today: DATE,
    });
    expect(lastCall().url).toBe(
      `/api/v1/routines/${sampleRoutine.id}/schedule`,
    );
    expect(lastCall().init.method).toBe('PATCH');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      weekdays: [2, 4],
      today: DATE,
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ year: 2026, tasks: [], notes: [] }),
    );
    expect(await backend.getYearExport(2026)).toEqual({
      year: 2026,
      tasks: [],
      notes: [],
    });
    expect(lastCall().url).toBe('/api/v1/export?year=2026');

    await expect(backend.setTaskPanelOpen(true)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('maps project routes and project task/dependency requests', async () => {
    const backend = createHttpBackend();
    const project = {
      id: '0193a5b0-0000-7000-8000-000000000777',
      title: 'Launch',
      createdAt: DATE,
      updatedAt: DATE,
    };
    const summary = {
      project,
      taskCount: 1,
      completedCount: 0,
      startDate: DATE,
      endDate: DATE,
    };
    const detail = { project, tasks: [], dependencies: [] };
    const task = { ...sampleTask, projectId: project.id };

    fetchMock.mockResolvedValueOnce(jsonResponse([summary]));
    expect(await backend.listProjects()).toEqual([summary]);
    expect(lastCall().url).toBe('/api/v1/projects');

    fetchMock.mockResolvedValueOnce(jsonResponse(project, 201));
    await backend.createProject({ title: 'Launch' });
    expect(lastCall().url).toBe('/api/v1/projects');
    expect(lastCall().init.method).toBe('POST');

    fetchMock.mockResolvedValueOnce(jsonResponse(project));
    await backend.renameProject({ id: project.id, title: 'Launch v2' });
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}`);
    expect(lastCall().init.method).toBe('PATCH');

    const settingsProject = {
      ...project,
      workWeekdays: [1, 2, 3, 4, 5],
      nonWorkingDates: ['2026-12-25'],
      currency: 'USD',
      baselineSavedAt: null,
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(settingsProject));
    await backend.updateProjectSettings({
      id: project.id,
      workWeekdays: [1, 2, 3, 4, 5],
      nonWorkingDates: ['2026-12-25'],
      currency: 'USD',
    });
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}/settings`);
    expect(lastCall().init.method).toBe('PATCH');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      workWeekdays: [1, 2, 3, 4, 5],
      nonWorkingDates: ['2026-12-25'],
      currency: 'USD',
    });

    const baselineDetail = {
      ...detail,
      project: { ...project, baselineSavedAt: DATE },
      criticalTaskIds: [],
      criticalDependencyIds: [],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(baselineDetail));
    expect(await backend.saveProjectBaseline(project.id)).toEqual(baselineDetail);
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}/baseline`);
    expect(lastCall().init.method).toBe('POST');
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...baselineDetail, project }));
    await backend.clearProjectBaseline(project.id);
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}/baseline`);
    expect(lastCall().init.method).toBe('DELETE');

    fetchMock.mockResolvedValueOnce(emptyResponse());
    await backend.deleteProject(project.id);
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}`);
    expect(lastCall().init.method).toBe('DELETE');

    fetchMock.mockResolvedValueOnce(jsonResponse(detail));
    expect(await backend.getProjectDetail(project.id)).toEqual(detail);
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}`);

    fetchMock.mockResolvedValueOnce(jsonResponse(task, 201));
    await backend.createProjectTask({
      projectId: project.id,
      title: 'Draft',
      taskDate: DATE,
      endDate: '2026-12-20',
      parentTaskId: '0193a5b0-0000-7000-8000-000000000778',
    });
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}/tasks`);
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'Draft',
      taskDate: DATE,
      endDate: '2026-12-20',
      parentTaskId: '0193a5b0-0000-7000-8000-000000000778',
      assignee: '',
      costCents: null,
    });

    fetchMock.mockResolvedValueOnce(jsonResponse(task));
    await backend.updateProjectTask({
      id: task.id,
      projectId: project.id,
      title: 'Draft v2',
      taskDate: DATE,
      endDate: null,
      isMilestone: true,
    });
    expect(lastCall().url).toBe(
      `/api/v1/projects/${project.id}/tasks/${task.id}`,
    );
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'Draft v2',
      taskDate: DATE,
      isMilestone: true,
      assignee: '',
      costCents: null,
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: '0193a5b0-0000-7000-8000-000000000779',
        projectId: project.id,
        predecessorTaskId: task.id,
        successorTaskId: sampleTask.id,
        createdAt: DATE,
        updatedAt: DATE,
      }, 201),
    );
    await backend.addProjectDependency({
      projectId: project.id,
      predecessorTaskId: task.id,
      successorTaskId: sampleTask.id,
      dependencyType: 'SS',
      lagDays: 2,
    });
    expect(lastCall().url).toBe(`/api/v1/projects/${project.id}/dependencies`);
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      predecessorTaskId: task.id,
      successorTaskId: sampleTask.id,
      dependencyType: 'SS',
      lagDays: 2,
    });

    fetchMock.mockResolvedValueOnce(emptyResponse());
    await backend.removeProjectDependency({
      id: '0193a5b0-0000-7000-8000-000000000779',
      projectId: project.id,
    });
    expect(lastCall().url).toBe(
      `/api/v1/projects/${project.id}/dependencies/0193a5b0-0000-7000-8000-000000000779`,
    );
    expect(lastCall().init.method).toBe('DELETE');
  });

  it('sends selected weekdays and end date when creating a scheduled routine', async () => {
    const backend = createHttpBackend();
    fetchMock.mockResolvedValueOnce(jsonResponse(sampleRoutine, 201));
    await backend.createRoutine({
      title: 'Gym',
      startDate: DATE,
      weekdays: [1, 3, 5],
      endDate: '2026-12-24',
    });
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      title: 'Gym',
      startDate: DATE,
      weekdays: [1, 3, 5],
      endDate: '2026-12-24',
    });
  });
});

describe('httpBackend backup mapping', () => {
  it('exports and restores whole-data JSON backups with bearer auth', async () => {
    const backend = createHttpBackend();
    storeToken('valid-token');
    const backup = {
      schemaVersion: 6,
      tasks: [sampleTask],
      notes: [],
      routines: [],
      dayTags: [],
    };

    fetchMock.mockResolvedValueOnce(jsonResponse(backup));
    expect(await backend.exportBackup()).toEqual(backup);
    expect(lastCall().url).toBe('/api/v1/backup');
    expect(lastCall().init.method).toBeUndefined();
    expect(lastCall().headers.get('Authorization')).toBe('Bearer valid-token');

    fetchMock.mockResolvedValueOnce(jsonResponse(backup));
    expect(await backend.importBackup(backup)).toEqual(backup);
    expect(lastCall().url).toBe('/api/v1/backup');
    expect(lastCall().init.method).toBe('PUT');
    expect(lastCall().headers.get('Authorization')).toBe('Bearer valid-token');
    expect(JSON.parse(String(lastCall().init.body))).toEqual(backup);
  });
});

describe('httpBackend base path resolution', () => {
  it('keeps /api/v1 at the origin root and supports a unique subpath deployment', () => {
    expect(apiBaseForBaseUri('http://localhost:3000/')).toBe('/api/v1');
    expect(apiBaseForBaseUri('https://apps.example.com/ularis/')).toBe(
      '/ularis/api/v1',
    );
    expect(apiBaseForBaseUri('https://host:8443/apps/ularis/index.html')).toBe(
      '/apps/ularis/api/v1',
    );
  });
});

describe('httpBackend auth helpers', () => {
  it('normalizes phone passphrase spacing/case while leaving other tokens intact', () => {
    expect(
      normalizeAccessTokenInput('  Amber Cabin drift-ember FROST grove honey  '),
    ).toBe('amber-cabin-drift-ember-frost-grove-honey');
    expect(normalizeAccessTokenInput('  correct-token-123  ')).toBe(
      'correct-token-123',
    );
    expect(normalizeAccessTokenInput('AbCdEf0123456789')).toBe('AbCdEf0123456789');
  });

  it('reads authRequired from the public health probe', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: true }));
    expect(await fetchServerAuthInfo()).toEqual({ authRequired: true });
    expect(lastCall().url).toBe('/api/v1/health');
    expect(lastCall().headers.has('Authorization')).toBe(false);

    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' }));
    expect(await fetchServerAuthInfo()).toEqual({ authRequired: false });
  });

  it('checks a candidate token against the protected auth-check route', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));
    expect(await checkToken('  candidate-token  ')).toBe(true);
    expect(lastCall().url).toBe('/api/v1/auth/check');
    expect(lastCall().headers.get('Authorization')).toBe('Bearer candidate-token');

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'unauthorized', message: 'No' }, 401),
    );
    expect(await checkToken('wrong-token')).toBe(false);
  });
});

describe('httpBackend error normalisation', () => {
  it('turns validation, auth, and rate-limit payloads into BackendErrors', async () => {
    const backend = createHttpBackend();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'validation', message: 'Task title cannot be empty.' }, 400),
    );
    await expect(backend.createTask({ title: '', taskDate: DATE })).rejects.toMatchObject({
      name: 'BackendError',
      code: 'validation',
      message: 'Task title cannot be empty.',
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'unauthorized', message: 'Access denied. Check your access token.' }, 401),
    );
    const unauthorized = await backend.listTasks(DATE).catch((error: unknown) => error);
    expect(unauthorized).toBeInstanceOf(BackendError);
    expect((unauthorized as BackendError).code).toBe('unauthorized');

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'rateLimited', message: 'Too many access attempts. Wait a minute and try again.' }, 429),
    );
    await expect(backend.listDaySummaries(2026)).rejects.toMatchObject({
      code: 'rateLimited',
    });

    // Non-JSON 500 body falls back to a safe generic message with the status.
    fetchMock.mockResolvedValueOnce(new Response('<html>proxy error</html>', { status: 500 }));
    const serverError = await backend.listTasks(DATE).catch((error: unknown) => error);
    expect((serverError as BackendError).message).toContain('HTTP 500');
  });

  it('reports network failures with a retryable message and no raw exception', async () => {
    const backend = createHttpBackend();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const error = await backend.listTasks(DATE).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BackendError);
    expect((error as BackendError).code).toBe('network');
    expect((error as BackendError).message).toContain('Could not reach the Ularis server');

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const gateError = await fetchServerAuthInfo().catch((caught: unknown) => caught);
    expect(gateError).toBeInstanceOf(BackendError);
    expect((gateError as BackendError).message).toContain('Could not reach the Ularis server');
  });
});
