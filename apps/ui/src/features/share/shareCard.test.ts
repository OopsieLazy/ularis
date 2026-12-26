import { describe, expect, it } from 'vitest';
import type { RoutineHeatmap, Task, YearExport } from '../../data/types';
import {
  buildShareCardHtml,
  buildShareCardSvg,
  computeShareCardStats,
  sanitizeShareLink,
  shareCardFilename,
  type ShareCardInput,
} from './shareCard';

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Secret task title',
    notes: 'Private task notes',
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

function routineHeatmap(): RoutineHeatmap {
  return {
    routine: {
      id: 'routine-1',
      title: 'Secret routine name',
      startDate: '2026-12-14',
      archivedOn: null,
      endDate: null,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-14T08:00:00.000Z',
      updatedAt: '2026-12-14T08:00:00.000Z',
    },
    year: 2026,
    days: [
      { date: '2026-12-18', scheduled: true, completed: true },
      { date: '2026-12-19', scheduled: true, completed: false },
    ],
    stats: {
      scheduledDays: 2,
      completedDays: 1,
      consistencyPercent: 50,
      currentStreak: 1,
      bestStreak: 1,
      last30ScheduledDays: 2,
      last30CompletedDays: 1,
    },
  };
}

function input(overrides: Partial<ShareCardInput> = {}): ShareCardInput {
  const snapshot: YearExport = {
    year: 2026,
    tasks: [
      task({ taskDate: '2026-12-18' }),
      task({ id: 'task-2', taskDate: '2026-12-19' }),
      task({
        id: 'task-3',
        title: 'Open task',
        notes: '',
        taskDate: '2026-12-21',
        completedAt: null,
      }),
      task({
        id: 'task-4',
        title: 'Other year',
        taskDate: '2025-12-31',
        completedAt: '2025-12-31T10:00:00.000Z',
      }),
    ],
    notes: [],
  };
  return {
    year: 2026,
    todayIso: '2026-12-21',
    snapshot,
    routineHeatmaps: [routineHeatmap()],
    ...overrides,
  };
}

describe('share progress card builder', () => {
  it('computes yearly totals, active days, and longest streak', () => {
    const stats = computeShareCardStats(2026, input().snapshot);
    expect(stats.completed).toBe(2);
    expect(stats.activeDays).toBe(2);
    expect(stats.longestStreak).toBe(2);
    expect(computeShareCardStats(2026, { year: 2026, tasks: [], notes: [] })).toEqual({
      completed: 0,
      activeDays: 0,
      longestStreak: 0,
      routineCount: 0,
    });
  });

  it('builds a privacy-safe SVG card with heatmap, stats, and optional fields', () => {
    const svg = buildShareCardSvg(
      input({
        displayName: 'Alex & <friends>',
        tagline: 'One day at a time',
        link: 'example.com/progress',
      }),
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('Ularis');
    expect(svg).toContain('2026');
    expect(svg).toContain('2 tasks completed');
    expect(svg).toContain('2 active days');
    expect(svg).toContain('2-day best streak');
    expect(svg).toContain('1 recurring routine');
    expect(svg).toContain('Alex &amp; &lt;friends&gt;');
    expect(svg).toContain('One day at a time');
    expect(svg).toContain('example.com/progress');
    expect(svg).toContain('fill="#b7dfc0"');
    // Privacy: task titles, task notes, routine names, and daily notes never leak.
    expect(svg).not.toContain('Secret task title');
    expect(svg).not.toContain('Private task notes');
    expect(svg).not.toContain('Secret routine name');
    expect(svg).not.toContain('<script');
  });

  it('rejects unsafe links and falls back to the calm default tagline', () => {
    const svg = buildShareCardSvg(
      input({
        displayName: '',
        tagline: '',
        link: 'javascript:alert(1)',
      }),
    );
    expect(svg).toContain('Small wins, one square at a time.');
    expect(svg).not.toContain('alert(1)');
    expect(svg).not.toContain('javascript:');

    expect(sanitizeShareLink('example.com')).toBe('https://example.com/');
    expect(sanitizeShareLink('https://example.com/a?b=1')).toBe(
      'https://example.com/a?b=1',
    );
    expect(sanitizeShareLink('javascript:alert(1)')).toBe('');
    expect(sanitizeShareLink('ftp://example.com/file')).toBe('');
    expect(sanitizeShareLink('   ')).toBe('');
  });

  it('builds a self-contained HTML page around the SVG', () => {
    const html = buildShareCardHtml(
      input({ displayName: 'Alex', tagline: '<safe> & calm' }),
    );
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<svg');
    expect(html).toContain('Ularis - 2026 progress card');
    expect(html).toContain('&lt;safe&gt; &amp; calm');
    expect(html).not.toMatch(/<script\b/i);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/https?:\/\/fonts/i);
    expect(shareCardFilename(2026, 'svg')).toBe('ularis-2026-progress-card.svg');
    expect(shareCardFilename(2026, 'html')).toBe('ularis-2026-progress-card.html');
  });
});
