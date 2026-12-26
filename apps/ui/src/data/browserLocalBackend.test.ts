import { describe, expect, it } from 'vitest';
import fixtureText from '../../../../crates/core/tests/fixtures/backup-v4.json?raw';
import fixtureV5Text from '../../../../crates/core/tests/fixtures/backup-v5.json?raw';
import fixtureV6Text from '../../../../crates/core/tests/fixtures/backup-v6.json?raw';
import fixtureV7Text from '../../../../crates/core/tests/fixtures/backup-v7.json?raw';
import fixtureV8Text from '../../../../crates/core/tests/fixtures/backup-v8.json?raw';
import {
  createBrowserLocalBackendWithPersistence,
  type BrowserLocalPersistence,
} from './browserLocalBackend';

function memoryPersistence(initial: string | null = null) {
  let stored = initial;
  let failWrites = false;
  let writes = 0;
  return {
    load: async (): Promise<string | null> => stored,
    save: async (serializedSnapshot: string): Promise<void> => {
      if (failWrites) {
        throw new Error('quota');
      }
      writes += 1;
      stored = serializedSnapshot;
    },
    failWrites: (value: boolean) => {
      failWrites = value;
    },
    peek: () => stored,
    writes: () => writes,
  } satisfies BrowserLocalPersistence & {
    failWrites(value: boolean): void;
    peek(): string | null;
    writes(): number;
  };
}

function fixtureSnapshot(text = fixtureText): unknown {
  return JSON.parse(text) as unknown;
}

describe('browser-local IndexedDB backend', () => {
  it('persists tasks, notes, routines and summaries across reloads', async () => {
    const persistence = memoryPersistence();
    const backend = await createBrowserLocalBackendWithPersistence(persistence);
    expect(backend.mode).toBe('browser');

    const task = await backend.createTask({
      title: '  Browser task  ',
      notes: 'Saved in IndexedDB',
      taskDate: '2026-12-18',
    });
    expect(task.title).toBe('Browser task');
    await backend.toggleTask(task.id);
    const savedNote = await backend.saveDayNote('2026-12-18', 'Browser note');
    expect(savedNote?.body).toBe('Browser note');
    const routine = await backend.createRoutine({
      title: 'Stretch',
      startDate: '2026-12-14',
      weekdays: [1, 3, 5],
    });

    // Simulate closing/reopening the tab: a fresh backend reads the same store.
    const reopened = await createBrowserLocalBackendWithPersistence(persistence);
    const tasks = await reopened.listTasks('2026-12-18');
    expect(tasks.map((row) => row.title).sort()).toEqual([
      'Browser task',
      'Stretch',
    ]);
    expect((await reopened.getDayNote('2026-12-18'))?.body).toBe('Browser note');
    const board = await reopened.listRoutineHeatmaps({
      year: 2026,
      today: '2026-12-18',
    });
    expect(board[0]?.routine.id).toBe(routine.id);
    expect(board[0]?.routine.weekdays).toEqual([1, 3, 5]);
    const summaries = await reopened.listDaySummaries(2026);
    expect(summaries).toEqual([
      { date: '2026-12-18', completed: 1, heatLevel: 1 },
    ]);
  });

  it('upgrades the shared v4 backup fixture and exports canonical v8 tombstones', async () => {
    const persistence = memoryPersistence();
    const backend = await createBrowserLocalBackendWithPersistence(persistence);
    await backend.importBackup(fixtureSnapshot());

    const exported = (await backend.exportBackup()) as {
      schemaVersion: number;
      tasks: Array<{ id: string; deletedAt: string | null; waitingOn: string }>;
      notes: Array<{ date: string; body: string; deletedAt: string | null }>;
      routines: Array<{ id: string; weekdays: number[] }>;
      dayTags: Array<{ id: string; label: string }>;
    };
    expect(exported.schemaVersion).toBe(8);
    expect(exported.tasks).toHaveLength(3);
    expect(exported.tasks.every((row) => row.waitingOn === '')).toBe(true);
    expect(exported.tasks.map((row) => row.id)).toEqual([
      '0193a5b0-0000-7000-8000-000000000201',
      '0193a5b0-0000-7000-8000-000000000202',
      '0193a5b0-0000-7000-8000-000000000203',
    ]);
    expect(exported.tasks[2]?.deletedAt).not.toBeNull();
    expect(exported.notes.map((row) => row.date)).toEqual([
      '2026-12-18',
      '2026-12-20',
    ]);
    expect(exported.notes[0]).toMatchObject({ body: '', deletedAt: expect.any(String) });
    expect(exported.routines[0]?.weekdays).toEqual([1, 3, 5]);
    expect(exported.dayTags).toHaveLength(2);

    const activeTag = await backend.resolveDayTag(
      '0193a5b0-0000-7000-8000-000000000301',
    );
    expect(activeTag).toMatchObject({
      label: 'Week 51',
      assignedDate: '2026-12-20',
    });
    expect(
      await backend.resolveDayTag('0193a5b0-0000-7000-8000-000000000302'),
    ).toBeNull();

    // Restoring the exported snapshot into a fresh store is an exact round-trip.
    const other = await createBrowserLocalBackendWithPersistence(memoryPersistence());
    expect(await other.importBackup(exported)).toEqual(exported);
    expect(await other.exportBackup()).toEqual(exported);
  });

  it('imports the v5 fixture with waitingOn and validates waitingOn edits', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    await backend.importBackup(fixtureSnapshot(fixtureV5Text));
    const exported = (await backend.exportBackup()) as {
      schemaVersion: number;
      tasks: Array<{ id: string; deletedAt: string | null; waitingOn: string }>;
    };
    expect(exported.schemaVersion).toBe(8);
    const active = exported.tasks.find(
      (row) => row.id === '0193a5b0-0000-7000-8000-000000000201',
    );
    expect(active?.waitingOn).toBe('Alex');
    const deleted = exported.tasks.find(
      (row) => row.id === '0193a5b0-0000-7000-8000-000000000203',
    );
    expect(deleted?.waitingOn).toBe('Old contact');

    const created = await backend.createTask({
      title: 'Waiting task',
      taskDate: '2026-12-22',
    });
    expect(created.waitingOn).toBe('');
    const updated = await backend.updateTask({
      id: created.id,
      title: 'Waiting task',
      waitingOn: '  Sam  ',
    });
    expect(updated.waitingOn).toBe('Sam');
    await expect(
      backend.updateTask({
        id: created.id,
        title: 'Waiting task',
        waitingOn: 'x'.repeat(121),
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    const untouched = await backend.updateTask({
      id: created.id,
      title: 'Renamed only',
    });
    expect(untouched.waitingOn).toBe('Sam');

    const reopened = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(JSON.stringify(await backend.exportBackup())),
    );
    const [persisted] = await reopened.listTasks('2026-12-22');
    expect(persisted?.waitingOn).toBe('Sam');
  });

  it('loads a saved v4 store, defaults waitingOn, and upgrades on write', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(fixtureText),
    );
    const before = await backend.listTasks('2026-12-20');
    expect(before).toHaveLength(1);
    expect(before[0]?.waitingOn).toBe('');

    const updated = await backend.updateTask({
      id: before[0]!.id,
      title: before[0]!.title,
      waitingOn: 'Alex',
    });
    expect(updated.waitingOn).toBe('Alex');
    const exported = (await backend.exportBackup()) as { schemaVersion: number };
    expect(exported.schemaVersion).toBe(8);
  });

  it('imports the v6 fixture with finite routine end dates and exports v8', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    await backend.importBackup(fixtureSnapshot(fixtureV6Text));
    const exported = (await backend.exportBackup()) as {
      schemaVersion: number;
      routines: Array<{ id: string; endDate: string | null }>;
    };
    expect(exported.schemaVersion).toBe(8);
    const active = exported.routines.find(
      (row) => row.id === '0193a5b0-0000-7000-8000-000000000101',
    );
    expect(active?.endDate).toBe('2026-12-21');
    const deleted = exported.routines.find(
      (row) => row.id === '0193a5b0-0000-7000-8000-000000000102',
    );
    expect(deleted?.endDate).toBeNull();

    const board = await backend.listRoutineHeatmaps({
      year: 2026,
      today: '2026-12-22',
    });
    const activeCard = board.find(
      (card) => card.routine.id === '0193a5b0-0000-7000-8000-000000000101',
    );
    expect(activeCard?.routine.endDate).toBe('2026-12-21');
    // Dec 16 Wed, Dec 18 Fri, Dec 21 Mon = 3 scheduled days.
    expect(activeCard?.stats.scheduledDays).toBe(3);
    expect(activeCard?.stats.currentStreak).toBe(0);
    expect(await backend.listTasks('2026-12-22')).toEqual([]);
  });

  it('imports the v7 project/subtask/dependency fixture and upgrades it to v8', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    await backend.importBackup(fixtureSnapshot(fixtureV7Text));
    const exported = (await backend.exportBackup()) as {
      schemaVersion: number;
      projects: Array<{ id: string; title: string; deletedAt: string | null }>;
      projectDependencies: Array<{ id: string; deletedAt: string | null }>;
    };
    expect(exported.schemaVersion).toBe(8);
    expect(exported.projects).toHaveLength(2);
    expect(exported.projectDependencies).toHaveLength(2);
    const projects = await backend.listProjects();
    const summary = projects.find(
      (item) => item.project.id === '0193a5b0-0000-7000-8000-000000000501',
    );
    expect(summary?.project.title).toBe('Fixture project');
    expect(summary?.taskCount).toBe(2);
    expect(summary?.startDate).toBe('2026-12-15');
    expect(summary?.endDate).toBe('2026-12-20');
    const detail = await backend.getProjectDetail(
      '0193a5b0-0000-7000-8000-000000000501',
    );
    expect(detail.tasks).toHaveLength(3);
    expect(detail.dependencies).toHaveLength(1);
    const milestone = detail.tasks.find((task) => task.isMilestone);
    expect(milestone?.title).toBe('Fixture milestone');
  });

  it('imports the v8 fixture with scheduling metadata and exports it exactly', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    await backend.importBackup(fixtureSnapshot(fixtureV8Text));
    const exported = (await backend.exportBackup()) as {
      schemaVersion: number;
      projects: Array<{
        title: string;
        workWeekdays: number[];
        nonWorkingDates: string[];
        currency: string;
        baselineSavedAt: string | null;
      }>;
      projectDependencies: Array<{
        dependencyType: string;
        lagDays: number;
      }>;
      tasks: Array<{
        title: string;
        assignee: string;
        costCents: number | null;
        baselineStartDate: string | null;
        baselineEndDate: string | null;
      }>;
    };
    expect(exported.schemaVersion).toBe(8);
    const project = exported.projects.find((row) => row.title === 'Fixture project')!;
    expect(project.workWeekdays).toEqual([1, 2, 3, 4, 5]);
    expect(project.nonWorkingDates).toEqual(['2026-12-25']);
    expect(project.currency).toBe('USD');
    expect(project.baselineSavedAt).not.toBeNull();
    expect(
      exported.projectDependencies.some(
        (dep) => dep.dependencyType === 'SS' && dep.lagDays === 1,
      ),
    ).toBe(true);
    const task = exported.tasks.find((row) => row.title === 'Fixture project task')!;
    expect(task.assignee).toBe('Me');
    expect(task.costCents).toBe(12500);
    expect(task.baselineStartDate).toBe('2026-12-15');
    expect(task.baselineEndDate).toBe('2026-12-18');
    const detail = await backend.getProjectDetail(
      '0193a5b0-0000-7000-8000-000000000501',
    );
    expect(detail.dependencies[0]?.dependencyType).toBe('FS');
    expect(detail.criticalTaskIds.length).toBeGreaterThan(0);
  });

  it('persists project calendar, typed dependencies, metadata, and baseline edits', async () => {
    const persistence = memoryPersistence();
    const backend = await createBrowserLocalBackendWithPersistence(persistence);
    const project = await backend.createProject({ title: 'Plan' });
    const updated = await backend.updateProjectSettings({
      id: project.id,
      workWeekdays: [1, 2, 3, 4, 5],
      nonWorkingDates: ['2026-12-25'],
      currency: 'EUR',
    });
    expect(updated.workWeekdays).toEqual([1, 2, 3, 4, 5]);
    expect(updated.currency).toBe('EUR');
    const parent = await backend.createProjectTask({
      projectId: project.id,
      title: 'Build',
      taskDate: '2026-12-21',
      endDate: '2026-12-22',
      assignee: 'Me',
      costCents: 1000,
    });
    const child = await backend.createProjectTask({
      projectId: project.id,
      title: 'Draft',
      taskDate: '2026-12-21',
      parentTaskId: parent.id,
      assignee: 'Alex',
      costCents: 250,
    });
    const milestone = await backend.createProjectTask({
      projectId: project.id,
      title: 'Ship',
      taskDate: '2026-12-21',
      isMilestone: true,
    });
    await backend.addProjectDependency({
      projectId: project.id,
      predecessorTaskId: child.id,
      successorTaskId: milestone.id,
      dependencyType: 'FS',
      lagDays: 1,
    });
    let detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === milestone.id)?.taskDate).toBe(
      '2026-12-23',
    );
    expect(detail.tasks.find((task) => task.id === parent.id)?.endDate).toBeNull();
    const baseline = await backend.saveProjectBaseline(project.id);
    expect(baseline.project.baselineSavedAt).not.toBeNull();
    expect(
      baseline.tasks.find((task) => task.id === child.id)?.baselineStartDate,
    ).toBe('2026-12-21');

    // Reopen from stored snapshot and verify everything round-trips.
    const reopened = await createBrowserLocalBackendWithPersistence(persistence);
    const reopenedDetail = await reopened.getProjectDetail(project.id);
    expect(reopenedDetail.project.workWeekdays).toEqual([1, 2, 3, 4, 5]);
    expect(reopenedDetail.project.nonWorkingDates).toEqual(['2026-12-25']);
    expect(reopenedDetail.project.currency).toBe('EUR');
    expect(
      reopenedDetail.tasks.find((task) => task.id === child.id)?.assignee,
    ).toBe('Alex');
    expect(
      reopenedDetail.tasks.find((task) => task.id === child.id)?.baselineEndDate,
    ).toBe('2026-12-21');
    expect(reopenedDetail.dependencies[0]).toMatchObject({
      dependencyType: 'FS',
      lagDays: 1,
    });
    const cleared = await reopened.clearProjectBaseline(project.id);
    expect(cleared.project.baselineSavedAt).toBeNull();
    expect(
      cleared.tasks.every((task) => task.baselineStartDate === null),
    ).toBe(true);
    detail = await reopened.getProjectDetail(project.id);
    expect(detail.dependencies).toHaveLength(1);
  });

  it('runs project task/subtask rollup, dependencies, cycle rejection, and delete cleanup', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    const project = await backend.createProject({ title: 'Launch' });
    const parent = await backend.createProjectTask({
      projectId: project.id,
      title: 'Build',
      taskDate: '2026-12-20',
      endDate: '2026-12-22',
    });
    const childA = await backend.createProjectTask({
      projectId: project.id,
      title: 'Draft',
      taskDate: '2026-12-20',
      parentTaskId: parent.id,
    });
    const childB = await backend.createProjectTask({
      projectId: project.id,
      title: 'Review',
      taskDate: '2026-12-21',
      parentTaskId: parent.id,
    });
    const milestone = await backend.createProjectTask({
      projectId: project.id,
      title: 'Ship',
      taskDate: '2026-12-21',
      isMilestone: true,
    });
    expect(milestone.isMilestone).toBe(true);
    expect(milestone.endDate).toBeNull();
    await expect(
      backend.createProjectTask({
        projectId: project.id,
        title: 'Too deep',
        taskDate: '2026-12-21',
        parentTaskId: childA.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    await backend.toggleTask(childA.id);
    await backend.toggleTask(childB.id);
    let detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === parent.id)?.completedAt).not.toBeNull();
    expect(detail.tasks.find((task) => task.id === childA.id)?.completedAt).not.toBeNull();
    let summaries = await backend.listProjects();
    expect(summaries[0]?.completedCount).toBe(1);

    // Parent endpoints are rejected; leaf tasks can link.
    await expect(
      backend.addProjectDependency({
        projectId: project.id,
        predecessorTaskId: parent.id,
        successorTaskId: milestone.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await backend.addProjectDependency({
      projectId: project.id,
      predecessorTaskId: childA.id,
      successorTaskId: milestone.id,
    });
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === milestone.id)?.taskDate).toBe(
      '2026-12-21',
    );
    await expect(
      backend.addProjectDependency({
        projectId: project.id,
        predecessorTaskId: milestone.id,
        successorTaskId: childA.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(
      backend.addProjectDependency({
        projectId: project.id,
        predecessorTaskId: childA.id,
        successorTaskId: milestone.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    const updated = await backend.updateProjectTask({
      id: childA.id,
      projectId: project.id,
      title: 'Draft v2',
      taskDate: '2026-12-22',
      endDate: null,
      isMilestone: false,
    });
    expect(updated.title).toBe('Draft v2');
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === milestone.id)?.taskDate).toBe(
      '2026-12-23',
    );
    // Parent dates auto-span the moved child/both subtasks (childB Dec 21).
    expect(detail.tasks.find((task) => task.id === parent.id)?.taskDate).toBe(
      '2026-12-21',
    );
    expect(detail.tasks.find((task) => task.id === parent.id)?.endDate).toBe(
      '2026-12-22',
    );

    const dependencyId = detail.dependencies[0]!.id;
    await backend.removeProjectDependency({
      id: dependencyId,
      projectId: project.id,
    });
    expect((await backend.getProjectDetail(project.id)).dependencies).toEqual([]);

    // Deleting a parent keeps active children as top-level project tasks.
    await backend.deleteTask(parent.id);
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.some((task) => task.id === parent.id)).toBe(false);
    expect(detail.tasks.find((task) => task.id === childA.id)?.parentTaskId).toBeNull();

    await backend.deleteProject(project.id);
    expect(await backend.listProjects()).toEqual([]);
    const remaining = await backend.listTasks('2026-12-20');
    expect(remaining.every((task) => (task.projectId ?? null) === null)).toBe(true);
    summaries = await backend.listProjects();
    expect(summaries).toEqual([]);
  });

  it('creates finite routines, stops after the end date, and validates the window', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    const routine = await backend.createRoutine({
      title: 'Record a video',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
    });
    expect(routine.endDate).toBe('2026-12-20');
    expect(await backend.listTasks('2026-12-14')).toHaveLength(1);
    expect(await backend.listTasks('2026-12-20')).toHaveLength(1);
    expect(await backend.listTasks('2026-12-21')).toEqual([]);
    const board = await backend.listRoutineHeatmaps({
      year: 2026,
      today: '2026-12-21',
    });
    expect(board[0]?.stats.scheduledDays).toBe(7);
    expect(board[0]?.stats.currentStreak).toBe(0);
    await expect(
      backend.createRoutine({
        title: 'Bad',
        startDate: '2026-12-14',
        endDate: '2026-12-13',
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(
      backend.createRoutine({
        title: 'Bad weekdays',
        startDate: '2026-12-14',
        endDate: '2026-12-15',
        weekdays: [3],
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });

  it('rejects invalid backups without changing current data', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    const created = await backend.createTask({
      title: 'Keep me',
      taskDate: '2026-12-18',
    });
    const before = await backend.exportBackup();

    await expect(backend.importBackup({ schemaVersion: 999 })).rejects.toMatchObject({
      code: 'validation',
    });
    await expect(
      backend.importBackup({
        schemaVersion: 4,
        tasks: [],
        notes: [{ date: '2026-12-18', body: '   ' }],
        routines: [],
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(
      backend.importBackup({
        schemaVersion: 4,
        tasks: [],
        notes: [],
        routines: [
          {
            id: '0193a5b0-0000-7000-8000-000000000101',
            title: 'Bad weekdays',
            startDate: '2026-12-18',
            archivedOn: null,
            weekdays: [],
            createdAt: '2026-12-18T00:00:00Z',
            updatedAt: '2026-12-18T00:00:00Z',
            deletedAt: null,
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(
      backend.importBackup({
        schemaVersion: 4,
        tasks: [
          {
            id: 'not-a-uuid',
            title: 'Bad',
            notes: '',
            taskDate: '2026-12-18',
            completedAt: null,
            routineId: null,
            createdAt: '2026-12-18T00:00:00Z',
            updatedAt: '2026-12-18T00:00:00Z',
            deletedAt: null,
          },
        ],
        notes: [],
        routines: [],
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    expect(await backend.exportBackup()).toEqual(before);
    expect((await backend.listTasks('2026-12-18')).map((row) => row.id)).toEqual([
      created.id,
    ]);
  });

  it('keeps in-memory state unchanged when a storage write fails', async () => {
    const persistence = memoryPersistence();
    const backend = await createBrowserLocalBackendWithPersistence(persistence);
    const created = await backend.createTask({
      title: 'Survive failure',
      taskDate: '2026-12-18',
    });
    const writesBefore = persistence.writes();
    persistence.failWrites(true);

    await expect(backend.toggleTask(created.id)).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await backend.listTasks('2026-12-18')).toMatchObject([
      { id: created.id, completedAt: null },
    ]);
    expect(persistence.writes()).toBe(writesBefore);

    persistence.failWrites(false);
    const completed = await backend.toggleTask(created.id);
    expect(completed.completedAt).not.toBeNull();
  });

  it('serializes concurrent mutations without losing writes', async () => {
    const persistence = memoryPersistence();
    const backend = await createBrowserLocalBackendWithPersistence(persistence);
    const created = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        backend.createTask({
          title: `Concurrent ${index}`,
          taskDate: '2026-12-18',
        }),
      ),
    );
    expect(new Set(created.map((row) => row.id)).size).toBe(8);
    const reopened = await createBrowserLocalBackendWithPersistence(persistence);
    expect(await reopened.listTasks('2026-12-18')).toHaveLength(8);
  });

  it('supports routine schedule editing and archive semantics', async () => {
    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    const monday = '2026-12-14';
    const tuesday = '2026-12-15';
    const routine = await backend.createRoutine({
      title: 'Gym',
      startDate: monday,
      weekdays: [1],
    });
    const mondayTask = (await backend.listTasks(monday))[0]!;
    await backend.toggleTask(mondayTask.id);
    expect(await backend.listTasks(tuesday)).toEqual([]);

    const moved = await backend.updateRoutineSchedule({
      id: routine.id,
      weekdays: [3, 2],
      today: tuesday,
    });
    expect(moved.weekdays).toEqual([2, 3]);
    expect(await backend.listTasks(tuesday)).toHaveLength(1);
    const board = await backend.listRoutineHeatmaps({
      year: 2026,
      today: tuesday,
    });
    expect(board[0]?.stats).toMatchObject({
      scheduledDays: 1,
      completedDays: 0,
      consistencyPercent: 0,
    });

    await backend.updateRoutineSchedule({
      id: routine.id,
      weekdays: [1, 3],
      today: tuesday,
    });
    expect(await backend.listTasks(tuesday)).toEqual([]);

    await backend.archiveRoutine({ id: routine.id, onDate: tuesday });
    await expect(
      backend.updateRoutineSchedule({
        id: routine.id,
        weekdays: [1],
        today: tuesday,
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });

  it('rejects corrupt saved JSON on startup and cleans up daily notes', async () => {
    await expect(
      createBrowserLocalBackendWithPersistence(memoryPersistence('{not json')),
    ).rejects.toMatchObject({ code: 'validation' });

    const backend = await createBrowserLocalBackendWithPersistence(
      memoryPersistence(),
    );
    const saved = await backend.saveDayNote('2026-12-18', 'First');
    expect(saved?.body).toBe('First');
    expect(await backend.saveDayNote('2026-12-18', '   ')).toBeNull();
    expect(await backend.getDayNote('2026-12-18')).toBeNull();
    const revived = await backend.saveDayNote('2026-12-18', 'Revived');
    expect(revived?.createdAt).toBe(saved?.createdAt);
  });
});
