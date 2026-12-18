import { describe, expect, it } from 'vitest';
import {
  levelForCompleted,
  yearDates,
  type HeatLevel,
} from '../features/heatmap/heatmap';
import { createPreviewDays } from './preview';

describe('createPreviewDays (scaffold-only fixture)', () => {
  it('is deterministic so screenshots and tests stay stable', () => {
    expect(createPreviewDays(2026)).toEqual(createPreviewDays(2026));
  });

  it('covers every day of the year exactly once', () => {
    const days = createPreviewDays(2026);

    expect(days.map((day) => day.date)).toEqual(yearDates(2026));
    expect(createPreviewDays(2028)).toHaveLength(366);
  });

  it('keeps levels consistent with completion counts', () => {
    const days = createPreviewDays(2026);

    for (const day of days) {
      expect(day.level).toBe(levelForCompleted(day.completed));
    }
  });

  it('pins the highlighted day (today) to a positive mid-green state', () => {
    const days = createPreviewDays(2026, '2026-12-18');
    const today = days.find((day) => day.date === '2026-12-18');

    expect(today).toEqual({
      date: '2026-12-18',
      completed: 3,
      level: 2,
    });
    // Other days keep their deterministic hash values.
    expect(createPreviewDays(2026, '2026-12-18')[0]).toEqual(
      createPreviewDays(2026)[0],
    );
  });

  it('exercises the whole green palette for visual review', () => {
    const levelsSeen = new Set<HeatLevel>(
      createPreviewDays(2026).map((day) => day.level),
    );

    // If this fails, the preview would not show all five legend colours.
    expect([...levelsSeen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});
