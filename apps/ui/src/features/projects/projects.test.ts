import { describe, expect, it } from 'vitest';
import type { ProjectDependency, Task } from '../../data/types';
import {
  buildTimelineGeometry,
  formatTaskDateRange,
  orderProjectTasks,
  projectProgress,
  taskProgress,
} from './projects';

function task(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    title: 'Task',
    notes: '',
    waitingOn: '',
    taskDate: '2026-12-20',
    completedAt: null,
    routineId: null,
    projectId: 'p1',
    parentTaskId: null,
    endDate: null,
    isMilestone: false,
    createdAt: '2026-12-20T08:00:00Z',
    updatedAt: '2026-12-20T08:00:00Z',
    ...overrides,
  };
}

describe('project tree and progress helpers', () => {
  it('orders parents then subtasks by start date and treats orphans as roots', () => {
    const tasks = [
      task({ id: 'parent', title: 'Parent', taskDate: '2026-12-22' }),
      task({ id: 'early', title: 'Early', taskDate: '2026-12-20' }),
      task({
        id: 'child-b',
        title: 'Child B',
        parentTaskId: 'parent',
        taskDate: '2026-12-24',
      }),
      task({
        id: 'child-a',
        title: 'Child A',
        parentTaskId: 'parent',
        taskDate: '2026-12-23',
      }),
      task({
        id: 'orphan',
        title: 'Orphan',
        parentTaskId: 'missing',
        taskDate: '2026-12-21',
      }),
    ];
    const rows = orderProjectTasks(tasks);
    expect(rows.map((row) => `${row.depth}:${row.task.id}`)).toEqual([
      '0:early',
      '0:orphan',
      '0:parent',
      '1:child-a',
      '1:child-b',
    ]);
  });

  it('rolls parent progress up from direct children and leaves leaves simple', () => {
    const childDone = task({ id: 'c1', completedAt: '2026-12-20T09:00:00Z' });
    const childOpen = task({ id: 'c2' });
    const parent = task({ id: 'p', title: 'Parent' });
    const parentProgress = taskProgress(parent, [childDone, childOpen]);
    expect(parentProgress).toEqual({
      hasChildren: true,
      done: 1,
      total: 2,
      percent: 50,
      complete: false,
    });
    const leafProgress = taskProgress(childDone, []);
    expect(leafProgress).toEqual({
      hasChildren: false,
      done: 1,
      total: 1,
      percent: 100,
      complete: true,
    });
    expect(projectProgress({ taskCount: 4, completedCount: 3 })).toBe(75);
    expect(projectProgress({ taskCount: 0, completedCount: 0 })).toBe(0);
  });

  it('formats single, multi-day, and milestone ranges', () => {
    expect(formatTaskDateRange(task({ taskDate: '2026-12-20' }))).toBe(
      'Dec 20, 2026',
    );
    expect(
      formatTaskDateRange(
        task({ taskDate: '2026-12-20', endDate: '2026-12-22' }),
      ),
    ).toBe('Dec 20, 2026 – Dec 22, 2026');
    expect(
      formatTaskDateRange(
        task({
          taskDate: '2026-12-20',
          isMilestone: true,
          endDate: null,
        }),
      ),
    ).toBe('Dec 20, 2026');
  });
});

describe('buildTimelineGeometry', () => {
  it('lays out bars, milestones, dependency arrows, and the today line', () => {
    const parent = task({
      id: 'parent',
      title: 'Parent',
      taskDate: '2026-12-20',
      endDate: '2026-12-22',
    });
    const child = task({
      id: 'child',
      title: 'Child',
      parentTaskId: 'parent',
      taskDate: '2026-12-21',
      completedAt: '2026-12-21T10:00:00Z',
    });
    const milestone = task({
      id: 'milestone',
      title: 'Ship',
      taskDate: '2026-12-24',
      isMilestone: true,
    });
    const deps: ProjectDependency[] = [
      {
        id: 'dep',
        projectId: 'p1',
        predecessorTaskId: 'parent',
        successorTaskId: 'milestone',
        createdAt: '2026-12-20T08:00:00Z',
        updatedAt: '2026-12-20T08:00:00Z',
      },
    ];
    const geometry = buildTimelineGeometry(
      [parent, child, milestone],
      deps,
      '2026-12-21',
      'week',
    )!;
    expect(geometry.startIso).toBe('2026-12-18');
    // Week zoom pads to a minimum two-week window from the padded start.
    expect(geometry.endIso).toBe('2026-12-31');
    expect(geometry.rows.map((row) => row.task.id)).toEqual([
      'parent',
      'child',
      'milestone',
    ]);
    expect(geometry.rows[0]?.percent).toBe(100);
    expect(geometry.rows[0]?.done).toBe(1);
    expect(geometry.rows[0]?.total).toBe(1);
    // Parent shifts one day after the padded start; 3 inclusive days at 24 px.
    expect(geometry.rows[0]?.barX).toBe(48);
    expect(geometry.rows[0]?.barWidth).toBe(72);
    expect(geometry.rows[2]?.barWidth).toBe(24);
    expect(geometry.dependencies).toHaveLength(1);
    expect(geometry.dependencies[0]?.path).toContain('M ');
    expect(geometry.dependencies[0]?.label).toBe('Parent → Ship');
    expect(geometry.todayX).toBe(84);
    expect(geometry.todayInRange).toBe(true);

    const month = buildTimelineGeometry(
      [parent, child, milestone],
      deps,
      '2027-02-01',
      'month',
    )!;
    expect(month.todayX).toBeNull();
    expect(month.todayInRange).toBe(false);
    expect(month.width).toBeGreaterThan(400);
    expect(month.months.length).toBeGreaterThanOrEqual(1);
    expect(buildTimelineGeometry([], deps, '2026-12-21', 'week')).toBeNull();
  });
});
