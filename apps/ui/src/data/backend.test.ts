import { describe, expect, it } from 'vitest';
import { DAY_NOTE_MAX_CHARS } from './types';
import { BackendError, toUserMessage } from './errors';
import { createDemoBackend } from './demoBackend';

describe('error helpers', () => {
  it('keeps the message from Tauri-style { code, message } objects', () => {
    expect(
      toUserMessage({ code: 'validation', message: 'Task title cannot be empty.' }),
    ).toBe('Task title cannot be empty.');
  });

  it('reads plain Error instances and BackendError codes', () => {
    expect(toUserMessage(new BackendError('notFound', 'That task no longer exists.'))).toBe(
      'That task no longer exists.',
    );
    expect(toUserMessage(new Error('Network unavailable'))).toBe('Network unavailable');
  });

  it('never exposes empty or unknown values to the user', () => {
    expect(toUserMessage(null)).toBe('Something went wrong. Please try again.');
    expect(toUserMessage({ code: 'storage' })).toBe(
      'Something went wrong. Please try again.',
    );
    expect(toUserMessage('', 'Custom fallback')).toBe('Custom fallback');
  });
});

describe('demo backend (browser-only preview transport)', () => {
  const today = '2026-12-18';

  it('trims titles, rejects blank ones, and computes heat summaries', async () => {
    const backend = createDemoBackend();
    expect(backend.mode).toBe('demo');

    const created = await backend.createTask({ title: '  Demo task  ', taskDate: today });
    expect(created.title).toBe('Demo task');
    expect(created.completedAt).toBeNull();

    await expect(backend.createTask({ title: '   ', taskDate: today })).rejects.toMatchObject({
      code: 'validation',
    });

    const completed = await backend.toggleTask(created.id);
    expect(completed.completedAt).not.toBeNull();

    expect(await backend.listDaySummaries(2026)).toEqual([
      { date: today, completed: 1, heatLevel: 1 },
    ]);
    expect(await backend.listDaySummaries(2027)).toEqual([]);
  });

  it('soft-deletes (hidden from lists and summaries) and restores tasks', async () => {
    const backend = createDemoBackend();
    const task = await backend.createTask({ title: 'Recover me', taskDate: today });
    await backend.toggleTask(task.id);

    await backend.deleteTask(task.id);
    expect(await backend.listTasks(today)).toEqual([]);
    expect(await backend.listDaySummaries(2026)).toEqual([]);

    const restored = await backend.restoreTask(task.id);
    expect(restored.id).toBe(task.id);
    expect(restored.completedAt).not.toBeNull();
    expect(await backend.listTasks(today)).toHaveLength(1);
    expect((await backend.listDaySummaries(2026))[0]?.completed).toBe(1);
  });

  it('updates a title while preserving notes when notes are omitted', async () => {
    const backend = createDemoBackend();
    const task = await backend.createTask({
      title: 'Old',
      notes: 'Keep me',
      taskDate: today,
    });

    const updated = await backend.updateTask({ id: task.id, title: 'New' });
    expect(updated.title).toBe('New');
    expect(updated.notes).toBe('Keep me');
    expect(updated.waitingOn).toBe('');
    expect(updated.updatedAt >= task.updatedAt).toBe(true);

    const waiting = await backend.updateTask({
      id: task.id,
      title: 'New',
      waitingOn: '  Sam  ',
    });
    expect(waiting.waitingOn).toBe('Sam');
    const titleOnly = await backend.updateTask({ id: task.id, title: 'Newer' });
    expect(titleOnly.waitingOn).toBe('Sam');
    await expect(
      backend.updateTask({
        id: task.id,
        title: 'Newer',
        waitingOn: 'x'.repeat(121),
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });

  it('saves, edits, clears, and revives a daily note like the core', async () => {
    const backend = createDemoBackend();
    expect(await backend.getDayNote(today)).toBeNull();

    const saved = await backend.saveDayNote(today, 'First thought');
    expect(saved).toMatchObject({ date: today, body: 'First thought' });
    expect(await backend.getDayNote(today)).toEqual(saved);

    const edited = await backend.saveDayNote(today, 'Second  thought\nwith a line break');
    expect(edited?.body).toBe('Second  thought\nwith a line break');
    expect(edited?.createdAt).toBe(saved?.createdAt);
    expect(await backend.getDayNote('2026-12-17')).toBeNull();

    // Whitespace-only body clears the note; saving again revives the row.
    expect(await backend.saveDayNote(today, '   \n ')).toBeNull();
    expect(await backend.getDayNote(today)).toBeNull();

    const revived = await backend.saveDayNote(today, 'Back again');
    expect(revived?.body).toBe('Back again');
    expect(revived?.createdAt).toBe(saved?.createdAt);
  });

  it('rejects overlong daily notes without overwriting the saved text', async () => {
    const backend = createDemoBackend();
    await backend.saveDayNote(today, 'Keep me');

    const atLimit = 'n'.repeat(DAY_NOTE_MAX_CHARS);
    expect((await backend.saveDayNote(today, atLimit))?.body).toHaveLength(
      DAY_NOTE_MAX_CHARS,
    );

    await expect(
      backend.saveDayNote(today, 'n'.repeat(DAY_NOTE_MAX_CHARS + 1)),
    ).rejects.toMatchObject({ code: 'validation' });
    expect((await backend.getDayNote(today))?.body).toHaveLength(DAY_NOTE_MAX_CHARS);
  });

  it('creates daily routines, materializes occurrences, and computes consistency', async () => {
    const backend = createDemoBackend();
    const start = '2026-12-14';
    const todayDate = '2026-12-18';
    const routine = await backend.createRoutine({ title: 'Exercise', startDate: start });
    expect(routine.title).toBe('Exercise');
    expect(routine.archivedOn).toBeNull();

    // Complete Dec 14, 15, and 17; skip 16; leave today (18) open.
    for (const date of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']) {
      const tasks = await backend.listTasks(date);
      const occurrence = tasks.find((task) => task.routineId === routine.id);
      expect(occurrence, `occurrence for ${date}`).toBeTruthy();
      if (date !== '2026-12-16') {
        await backend.toggleTask(occurrence!.id);
      }
    }
    // Re-listing never duplicates the day's occurrence.
    const todayTasks = await backend.listTasks(todayDate);
    expect(todayTasks.filter((task) => task.routineId === routine.id)).toHaveLength(1);

    const board = await backend.listRoutineHeatmaps({ year: 2026, today: todayDate });
    expect(board).toHaveLength(1);
    expect(board[0]?.routine.id).toBe(routine.id);
    expect(board[0]?.days).toHaveLength(365);
    expect(board[0]?.stats).toEqual({
      scheduledDays: 5,
      completedDays: 3,
      consistencyPercent: 60,
      currentStreak: 1, // today gets grace; yesterday (17) was the last completed day
      bestStreak: 2, // 14–15
      last30ScheduledDays: 5,
      last30CompletedDays: 3,
    });

    // Rename flows through to every non-deleted occurrence.
    await backend.renameRoutine({ id: routine.id, title: 'Morning exercise' });
    const renamedTasks = await backend.listTasks('2026-12-17');
    expect(renamedTasks.find((task) => task.routineId === routine.id)?.title).toBe(
      'Morning exercise',
    );

    // Archive today: today's open occurrence disappears, future days stop, the
    // scheduled span is Dec 14–17 → 3/4 = 75%, archived routines have no streak.
    await backend.archiveRoutine({ id: routine.id, onDate: todayDate });
    expect(await backend.listTasks(todayDate)).toEqual([]);
    expect(await backend.listTasks('2026-12-19')).toEqual([]);
    const archivedBoard = await backend.listRoutineHeatmaps({
      year: 2026,
      today: '2026-12-25',
    });
    expect(archivedBoard[0]?.routine.archivedOn).toBe(todayDate);
    expect(archivedBoard[0]?.stats).toMatchObject({
      scheduledDays: 4,
      completedDays: 3,
      consistencyPercent: 75,
      currentStreak: 0,
      bestStreak: 2,
    });
  });

  it('schedules weekday routines only on selected days and mirrors core stats', async () => {
    const backend = createDemoBackend();
    // 2026-12-14 is a Monday; select Mon/Wed/Fri.
    const routine = await backend.createRoutine({
      title: 'Gym',
      startDate: '2026-12-14',
      weekdays: [5, 1, 3],
    });
    expect(routine.weekdays).toEqual([1, 3, 5]);

    expect(await backend.listTasks('2026-12-15')).toEqual([]);
    for (const date of ['2026-12-14', '2026-12-16']) {
      const tasks = await backend.listTasks(date);
      expect(tasks).toHaveLength(1);
      await backend.toggleTask(tasks[0]!.id);
    }
    expect(await backend.listTasks('2026-12-18')).toHaveLength(1);

    const board = await backend.listRoutineHeatmaps({
      year: 2026,
      today: '2026-12-18',
    });
    expect(board[0]?.stats).toEqual({
      scheduledDays: 3,
      completedDays: 2,
      consistencyPercent: 67,
      currentStreak: 2,
      bestStreak: 2,
      last30ScheduledDays: 3,
      last30CompletedDays: 2,
    });
    expect(
      board[0]?.days.find((day) => day.date === '2026-12-15')?.scheduled,
    ).toBe(false);

    await expect(
      backend.createRoutine({
        title: 'Bad',
        startDate: '2026-12-14',
        weekdays: [],
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });

  it('creates finite routines that end after the inclusive end date', async () => {
    const backend = createDemoBackend();
    const start = '2026-12-14';
    const end = '2026-12-20';
    const routine = await backend.createRoutine({
      title: 'Record a video',
      startDate: start,
      endDate: end,
    });
    expect(routine.endDate).toBe(end);
    expect(routine.archivedOn).toBeNull();
    expect(await backend.listTasks(start)).toHaveLength(1);
    expect(await backend.listTasks(end)).toHaveLength(1);
    expect(await backend.listTasks('2026-12-21')).toEqual([]);
    const board = await backend.listRoutineHeatmaps({
      year: 2026,
      today: '2026-12-21',
    });
    expect(board[0]?.stats.scheduledDays).toBe(7);
    expect(board[0]?.stats.currentStreak).toBe(0);
    expect(board[0]?.days.find((day) => day.date === end)?.scheduled).toBe(true);
    expect(
      board[0]?.days.find((day) => day.date === '2026-12-21')?.scheduled,
    ).toBe(false);
    await expect(
      backend.createRoutine({
        title: 'Bad',
        startDate: start,
        endDate: '2026-12-13',
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(
      backend.createRoutine({
        title: 'Bad weekdays',
        startDate: start,
        endDate: '2026-12-15',
        weekdays: [3],
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });

  it('creates projects, subtasks, milestones, and moving dependencies', async () => {
    const backend = createDemoBackend();
    const project = await backend.createProject({ title: '  Launch  ' });
    expect(project.title).toBe('Launch');
    const renamed = await backend.renameProject({
      id: project.id,
      title: 'Launch v2',
    });
    expect(renamed.title).toBe('Launch v2');

    const parent = await backend.createProjectTask({
      projectId: project.id,
      title: 'Build',
      taskDate: '2026-12-20',
      endDate: '2026-12-22',
    });
    const child = await backend.createProjectTask({
      projectId: project.id,
      title: 'Draft',
      taskDate: '2026-12-20',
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
    expect(await backend.listTasks('2026-12-20')).toHaveLength(2);
    await expect(
      backend.createProjectTask({
        projectId: project.id,
        title: 'Too deep',
        taskDate: '2026-12-21',
        parentTaskId: child.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    // Parent completion rolls up from direct children and toggles together.
    await backend.toggleTask(child.id);
    let detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === parent.id)?.completedAt).not.toBeNull();
    await backend.toggleTask(parent.id);
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === parent.id)?.completedAt).toBeNull();
    expect(detail.tasks.find((task) => task.id === child.id)?.completedAt).toBeNull();
    await backend.toggleTask(parent.id);
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === child.id)?.completedAt).not.toBeNull();
    const summaries = await backend.listProjects();
    expect(summaries[0]?.taskCount).toBe(2);
    expect(summaries[0]?.completedCount).toBe(1);

    // Dependencies connect leaf tasks only; parent endpoints are rejected.
    await expect(
      backend.addProjectDependency({
        projectId: project.id,
        predecessorTaskId: parent.id,
        successorTaskId: milestone.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });
    await backend.addProjectDependency({
      projectId: project.id,
      predecessorTaskId: child.id,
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
        successorTaskId: child.id,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    await backend.updateProjectTask({
      id: child.id,
      projectId: project.id,
      title: 'Draft v2',
      taskDate: '2026-12-22',
      endDate: null,
    });
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === milestone.id)?.taskDate).toBe(
      '2026-12-23',
    );
    // Parent summary dates follow its direct child.
    const parentAfterChildMove = detail.tasks.find((task) => task.id === parent.id);
    expect(parentAfterChildMove?.taskDate).toBe('2026-12-22');
    expect(parentAfterChildMove?.endDate).toBeNull();
    const depId = detail.dependencies[0]!.id;
    await backend.removeProjectDependency({ id: depId, projectId: project.id });
    expect((await backend.getProjectDetail(project.id)).dependencies).toEqual([]);

    await backend.deleteProject(project.id);
    expect(await backend.listProjects()).toEqual([]);
    expect(
      (await backend.listTasks('2026-12-21')).every(
        (task) => (task.projectId ?? null) === null,
      ),
    ).toBe(true);
  });

  it('supports project calendars, typed dependencies, parent spans, metadata, and baselines', async () => {
    const backend = createDemoBackend();
    const project = await backend.createProject({ title: 'v1 Plan' });
    const updatedProject = await backend.updateProjectSettings({
      id: project.id,
      workWeekdays: [1, 2, 3, 4, 5],
      nonWorkingDates: ['2026-12-25'],
      currency: 'USD',
    });
    expect(updatedProject.workWeekdays).toEqual([1, 2, 3, 4, 5]);
    expect(updatedProject.nonWorkingDates).toEqual(['2026-12-25']);
    expect(updatedProject.currency).toBe('USD');
    await expect(
      backend.updateProjectSettings({ id: project.id, workWeekdays: [] }),
    ).rejects.toMatchObject({ code: 'validation' });

    const parent = await backend.createProjectTask({
      projectId: project.id,
      title: 'Build',
      taskDate: '2026-12-21',
      endDate: '2026-12-22',
      assignee: 'Me',
      costCents: 12500,
    });
    const childA = await backend.createProjectTask({
      projectId: project.id,
      title: 'Draft',
      taskDate: '2026-12-21',
      parentTaskId: parent.id,
      assignee: 'Alex',
      costCents: 500,
    });
    const childB = await backend.createProjectTask({
      projectId: project.id,
      title: 'Review',
      taskDate: '2026-12-22',
      parentTaskId: parent.id,
    });
    const milestone = await backend.createProjectTask({
      projectId: project.id,
      title: 'Ship',
      taskDate: '2026-12-21',
      isMilestone: true,
    });
    await expect(
      backend.createProjectTask({
        projectId: project.id,
        title: 'Bad cost',
        taskDate: '2026-12-21',
        costCents: -1,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    let detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === childB.id)?.title).toBe('Review');
    let parentRow = detail.tasks.find((task) => task.id === parent.id)!;
    expect(parentRow.taskDate).toBe('2026-12-21');
    expect(parentRow.endDate).toBe('2026-12-22');
    expect(parentRow.assignee).toBe('Me');
    expect(parentRow.costCents).toBe(12500);

    // SS +2 working-day lag from Mon Dec 21 pushes the milestone to Wed Dec 23.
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
      dependencyType: 'SS',
      lagDays: 2,
    });
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === milestone.id)?.taskDate).toBe(
      '2026-12-23',
    );
    expect(detail.dependencies[0]).toMatchObject({
      dependencyType: 'SS',
      lagDays: 2,
    });
    expect(detail.criticalTaskIds).toContain(milestone.id);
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
        lagDays: 3651,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    const saved = await backend.saveProjectBaseline(project.id);
    expect(saved.project.baselineSavedAt).not.toBeNull();
    expect(
      saved.tasks.find((task) => task.id === childA.id)?.baselineStartDate,
    ).toBe('2026-12-21');
    expect(
      saved.tasks.find((task) => task.id === parent.id)?.baselineEndDate,
    ).toBe('2026-12-22');

    await backend.updateProjectTask({
      id: childA.id,
      projectId: project.id,
      title: 'Draft',
      taskDate: '2026-12-22',
      endDate: null,
      assignee: 'Alex',
      costCents: 700,
    });
    detail = await backend.getProjectDetail(project.id);
    expect(detail.tasks.find((task) => task.id === milestone.id)?.taskDate).toBe(
      '2026-12-24',
    );
    parentRow = detail.tasks.find((task) => task.id === parent.id)!;
    expect(parentRow.taskDate).toBe('2026-12-22');
    expect(parentRow.endDate).toBeNull();
    expect(
      detail.tasks.find((task) => task.id === childA.id)?.baselineStartDate,
    ).toBe('2026-12-21');
    expect(
      detail.tasks.find((task) => task.id === childA.id)?.costCents,
    ).toBe(700);

    const cleared = await backend.clearProjectBaseline(project.id);
    expect(cleared.project.baselineSavedAt).toBeNull();
    expect(
      cleared.tasks.every(
        (task) => task.baselineStartDate === null && task.baselineEndDate === null,
      ),
    ).toBe(true);

    await backend.deleteProject(project.id);
    const detached = await backend.listTasks('2026-12-22');
    expect(detached.length).toBeGreaterThan(0);
    expect(
      detached.every(
        (task) =>
          task.projectId === null &&
          task.assignee === '' &&
          task.costCents === null &&
          task.baselineStartDate === null,
      ),
    ).toBe(true);
  });

  it('reschedules a routine and syncs today occurrences', async () => {
    const backend = createDemoBackend();
    // 2026-12-14 is a Monday; start Monday-only and complete it.
    const monday = '2026-12-14';
    const tuesday = '2026-12-15';
    const routine = await backend.createRoutine({
      title: 'Gym',
      startDate: monday,
      weekdays: [1],
    });
    const mondayTask = (await backend.listTasks(monday)).find(
      (task) => task.routineId === routine.id,
    );
    expect(mondayTask).toBeTruthy();
    await backend.toggleTask(mondayTask!.id);
    expect(await backend.listTasks(tuesday)).toEqual([]);

    // Moving to Tue/Wed materializes today's open occurrence.
    const moved = await backend.updateRoutineSchedule({
      id: routine.id,
      weekdays: [3, 2],
      today: tuesday,
    });
    expect(moved.weekdays).toEqual([2, 3]);
    const tuesdayTasks = await backend.listTasks(tuesday);
    expect(tuesdayTasks.filter((task) => task.routineId === routine.id)).toHaveLength(1);
    expect(tuesdayTasks[0]?.completedAt).toBeNull();
    const board = await backend.listRoutineHeatmaps({
      year: 2026,
      today: tuesday,
    });
    expect(board[0]?.stats.scheduledDays).toBe(1);
    expect(board[0]?.stats.completedDays).toBe(0);

    // Moving off Tuesday removes today's open occurrence again.
    await backend.updateRoutineSchedule({
      id: routine.id,
      weekdays: [1, 3],
      today: tuesday,
    });
    expect(
      (await backend.listTasks(tuesday)).filter(
        (task) => task.routineId === routine.id,
      ),
    ).toEqual([]);

    await expect(
      backend.updateRoutineSchedule({
        id: routine.id,
        weekdays: [],
        today: tuesday,
      }),
    ).rejects.toMatchObject({ code: 'validation' });

    await backend.archiveRoutine({ id: routine.id, onDate: tuesday });
    await expect(
      backend.updateRoutineSchedule({
        id: routine.id,
        weekdays: [2],
        today: tuesday,
      }),
    ).rejects.toMatchObject({ code: 'validation' });
  });

  it('keeps one-off tasks scheduled for another day off today until that date', async () => {
    const backend = createDemoBackend();
    const future = '2026-12-25';
    const created = await backend.createTask({
      title: 'Call family',
      taskDate: future,
    });
    expect(created.taskDate).toBe(future);
    expect(await backend.listTasks('2026-12-18')).toEqual([]);
    expect((await backend.listTasks(future)).map((task) => task.id)).toEqual([
      created.id,
    ]);
  });

  it('returns a chronological active task/note year export snapshot', async () => {
    const backend = createDemoBackend();
    const first = await backend.createTask({
      title: 'First',
      notes: 'n1',
      taskDate: '2026-12-18',
    });
    const second = await backend.createTask({
      title: 'Second',
      taskDate: '2026-12-19',
    });
    await backend.createTask({ title: 'Next year', taskDate: '2027-01-01' });
    await backend.toggleTask(first.id);
    await backend.deleteTask(second.id);
    await backend.saveDayNote('2026-12-19', 'Saved note');
    await backend.saveDayNote('2026-12-18', '   ');

    const snapshot = await backend.getYearExport(2026);
    expect(snapshot.year).toBe(2026);
    expect(snapshot.tasks.map((task) => task.id)).toEqual([first.id]);
    expect(snapshot.notes).toHaveLength(1);
    expect(snapshot.notes[0]?.body).toBe('Saved note');
  });

  it('validates routine titles and rejects archiving before the start date', async () => {
    const backend = createDemoBackend();
    await expect(
      backend.createRoutine({ title: '   ', startDate: today }),
    ).rejects.toMatchObject({ code: 'validation' });

    const routine = await backend.createRoutine({ title: 'Stretch', startDate: today });
    await expect(
      backend.archiveRoutine({ id: routine.id, onDate: '2026-12-17' }),
    ).rejects.toMatchObject({ code: 'validation' });
    await expect(
      backend.renameRoutine({ id: 'missing', title: 'Nope' }),
    ).rejects.toMatchObject({ code: 'notFound' });

    // The floor scale keeps a single completed task at level 1 in demo too.
    const tasks = await backend.listTasks(today);
    await backend.toggleTask(tasks[0]!.id);
    expect(await backend.listDaySummaries(2026)).toEqual([
      { date: today, completed: 1, heatLevel: 1 },
    ]);
  });
});
