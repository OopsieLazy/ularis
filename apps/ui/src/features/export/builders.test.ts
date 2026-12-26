import { describe, expect, it, vi } from 'vitest';
import type { DayNote, RoutineHeatmap, Task, YearExport } from '../../data/types';
import {
  buildDayExport,
  buildTaskExport,
  buildTasksCsv,
  buildYearOverviewHtml,
  dayFilename,
  escapeHtml,
  sanitizeFilenameSegment,
  taskFilename,
  tasksCsvFilename,
  yearFilename,
} from './builders';
import { downloadTextFile } from './download';

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Ship it',
    notes: 'Line one\nLine two',
    waitingOn: '',
    taskDate: '2026-12-19',
    completedAt: '2026-12-19T10:00:00.000Z',
    routineId: null,
    assignee: '',
    costCents: null,
    baselineStartDate: null,
    baselineEndDate: null,
    createdAt: '2026-12-19T08:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
    ...overrides,
  };
}

function note(overrides: Partial<DayNote> = {}): DayNote {
  return {
    date: '2026-12-19',
    body: 'Calm steady day.\nSecond line & <tag>.',
    createdAt: '2026-12-19T08:00:00.000Z',
    updatedAt: '2026-12-19T08:00:00.000Z',
    ...overrides,
  };
}

function routineHeatmap(): RoutineHeatmap {
  return {
    routine: {
      id: 'routine-1',
      title: 'Exercise',
      startDate: '2026-12-14',
      archivedOn: null,
      endDate: null,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-14T08:00:00.000Z',
      updatedAt: '2026-12-14T08:00:00.000Z',
    },
    year: 2026,
    days: [
      { date: '2026-12-19', scheduled: false, completed: false },
      { date: '2026-12-18', scheduled: true, completed: true },
    ],
    stats: {
      scheduledDays: 3,
      completedDays: 2,
      consistencyPercent: 67,
      currentStreak: 2,
      bestStreak: 2,
      last30ScheduledDays: 3,
      last30CompletedDays: 2,
    },
  };
}

describe('export builders', () => {
  it('escapes HTML and builds safe filenames', () => {
    expect(escapeHtml(`<script>alert("x") & 'y'</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;',
    );
    expect(sanitizeFilenameSegment('  ../bad:name?<>  ')).toBe('bad-name');
    expect(sanitizeFilenameSegment('', 'fallback')).toBe('fallback');
    expect(
      taskFilename(task({ title: 'A/B: "test"', taskDate: '2026-12-19' })),
    ).toBe('ularis-task-2026-12-19-A-B-test.md');
    expect(dayFilename('2026-12-19')).toBe('ularis-day-2026-12-19.md');
    expect(yearFilename(2026)).toBe('ularis-2026-overview.html');
  });

  it('builds Markdown for a task with notes preserved and empty notes marked', () => {
    const md = buildTaskExport(task());
    expect(md).toContain('# Ship it');
    expect(md).toContain('Date: December 19, 2026 (2026-12-19)');
    expect(md).toContain('Status: Completed');
    expect(md).toContain('Type: One-off task');
    expect(md).toContain('Line one\nLine two');

    const empty = buildTaskExport(
      task({ completedAt: null, notes: '', routineId: 'routine-1', title: 'Open' }),
    );
    expect(empty).toContain('Status: Open');
    expect(empty).toContain('Type: Recurring routine');
    expect(empty).toContain('(none)');

    const waiting = buildTaskExport(task({ waitingOn: 'Alex' }));
    expect(waiting).toContain('- Waiting on: Alex');
  });

  it('builds Markdown for a day with tasks, task notes, and the daily note', () => {
    const md = buildDayExport({
      date: '2026-12-19',
      tasks: [
        task(),
        task({
          id: 'task-2',
          title: 'Walk',
          notes: '',
          completedAt: null,
          routineId: 'routine-1',
          waitingOn: 'Sam',
        }),
      ],
      noteBody: 'Calm steady day.\nSecond line.',
    });
    expect(md).toContain('# December 19, 2026');
    expect(md).toContain('Completion: 1 of 2 tasks done');
    expect(md).toContain('- [x] Ship it');
    expect(md).toContain('- [ ] Walk (Recurring routine) (Waiting on: Sam)');
    expect(md).toContain('    Line one\n    Line two');
    expect(md).toContain('## Daily note');
    expect(md).toContain('Calm steady day.\nSecond line.');

    const empty = buildDayExport({ date: '2026-12-18', tasks: [], noteBody: '' });
    expect(empty).toContain('No tasks on this day.');
    expect(empty).toContain('(no note)');
  });

  it('builds an escaped tasks CSV with formula guards and stable columns', () => {
    expect(tasksCsvFilename(2026)).toBe('ularis-2026-tasks.csv');
    const csv = buildTasksCsv([
      task({
        id: 'task-b',
        title: 'Second, "quoted"',
        notes: 'Line one\nLine two',
        waitingOn: 'Alex',
        taskDate: '2026-12-20',
        completedAt: null,
        routineId: 'routine-1',
      }),
      task({ id: 'task-a', title: 'First', notes: '', taskDate: '2026-12-19' }),
      task({
        id: 'task-c',
        title: '=HYPERLINK("https://example.invalid")',
        notes: '+cmd|calc',
        waitingOn: '=SUM(A1)',
        taskDate: '2026-12-21',
        completedAt: null,
      }),
    ]);

    expect(
      csv.startsWith(
        'date,title,notes,completed,completed_at,routine,created_at,updated_at,id,waiting_on\r\n',
      ),
    ).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    const firstIndex = csv.indexOf('2026-12-19,First,,true,');
    const secondIndex = csv.indexOf('2026-12-20,"Second, ""quoted""",');
    const thirdIndex = csv.indexOf('2026-12-21,');
    expect(firstIndex).toBeGreaterThanOrEqual(0);
    expect(secondIndex).toBeGreaterThan(firstIndex);
    expect(thirdIndex).toBeGreaterThan(secondIndex);
    expect(csv).toContain('"Line one\nLine two"');
    expect(csv).toContain(
      ',true,2026-12-19T10:00:00.000Z,false,2026-12-19T08:00:00.000Z,2026-12-19T10:00:00.000Z,task-a,\r\n',
    );
    expect(csv).toContain(',false,,true,2026-12-19T08:00:00.000Z');
    expect(csv).toContain('task-b,Alex\r\n');
    expect(csv).toContain("'=SUM(A1)\r\n");
    // Cells starting with formula characters are prefixed with an apostrophe.
    expect(csv).toContain(`"'=HYPERLINK(""https://example.invalid"")"`);
    expect(csv).toContain("'+cmd|calc");
  });

  it('builds a self-contained escaped printable HTML year overview', () => {
    const snapshot: YearExport = {
      year: 2026,
      tasks: [
        task({
          title: '<script>alert("x")</script>',
          notes: 'Task note & <b>details</b>',
        }),
        task({
          id: 'task-2',
          title: 'Open task',
          notes: '',
          taskDate: '2026-12-18',
          completedAt: null,
          routineId: 'routine-1',
          waitingOn: 'Alex & <b>',
        }),
      ],
      notes: [note()],
    };
    const html = buildYearOverviewHtml({
      year: 2026,
      todayIso: '2026-12-19',
      generatedOn: '2026-12-19',
      snapshot,
      routineHeatmaps: [routineHeatmap()],
    });
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('Ularis — 2026 Year Overview');
    expect(html).toContain('Generated December 19, 2026');
    expect(html).toContain('<svg class="year-heatmap"');
    expect(html).toContain('Exercise');
    expect(html).toContain('Mon, Wed, Fri');
    expect(html).toContain('67% all-time (2/3 days)');
    expect(html).toContain('Day-by-day log');
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).toContain('Task note &amp; &lt;b&gt;details&lt;/b&gt;');
    expect(html).toContain('Waiting on Alex &amp; &lt;b&gt;');
    expect(html).not.toContain('Waiting on Alex & <b>');
    expect(html).toContain('Calm steady day.\nSecond line &amp; &lt;tag&gt;.');
    expect(html).not.toMatch(/<script\b/i);
    // Self-contained: no external stylesheet/script/font URLs.
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('downloads text through a Blob anchor without throwing', () => {
    const createObjectURL = vi.fn((blob: Blob) => {
      void blob;
      return 'blob:test-url';
    });
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    try {
      downloadTextFile('test.md', 'hello', 'text/markdown;charset=utf-8');
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
      expect(blob.type).toBe('text/markdown;charset=utf-8');
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(document.querySelector('a[download="test.md"]')).toBeNull();
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreate,
        configurable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevoke,
        configurable: true,
      });
      clickSpy.mockRestore();
    }
  });
});
