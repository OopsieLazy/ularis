import { describe, expect, it } from 'vitest';
import {
  HEATMAP_MAX_CELL,
  HEATMAP_MIN_CELL,
  HEATMAP_WEEKDAY_RESERVE,
  addDaysIso,
  buildHeatmapWeeks,
  countActiveDays,
  countCompleted,
  fitHeatmapMetrics,
  formatReadableDate,
  heatScale,
  isoDate,
  isLeapYear,
  levelForCompleted,
  monthLabels,
  toLocalIsoDate,
  weekdayNameOf,
  weekdayOf,
  yearDates,
  type HeatmapDay,
} from './heatmap';

/** Collect real days from nested week columns (drops null padding). */
function realDays(weeks: ReturnType<typeof buildHeatmapWeeks>): HeatmapDay[] {
  return weeks
    .flat()
    .filter((day): day is HeatmapDay => day !== null);
}

describe('levelForCompleted', () => {
  it('keeps the original fixed thresholds when the yearly peak is at or below 8', () => {
    // Mirrors crates/core/src/heatmap.rs (floor behaviour).
    for (const peak of [0, 1, 4, 8]) {
      expect(levelForCompleted(-3, peak)).toBe(0);
      expect(levelForCompleted(0, peak)).toBe(0);
      expect(levelForCompleted(1, peak)).toBe(1);
      expect(levelForCompleted(2, peak)).toBe(2);
      expect(levelForCompleted(3, peak)).toBe(2);
      expect(levelForCompleted(4, peak)).toBe(3);
      expect(levelForCompleted(5, peak)).toBe(3);
      expect(levelForCompleted(6, peak)).toBe(4);
    }
    expect(levelForCompleted(500)).toBe(4);
  });

  it('lightens earlier days as the yearly peak rises past 8', () => {
    // Peak 10: 5 tasks = 50% → level 3, peak day 10 → level 4.
    expect(levelForCompleted(5, 10)).toBe(3);
    expect(levelForCompleted(10, 10)).toBe(4);
    // Peak 12: 25% → 3, 50% → 6, 75% → 9.
    expect(levelForCompleted(2, 12)).toBe(1);
    expect(levelForCompleted(3, 12)).toBe(2);
    expect(levelForCompleted(6, 12)).toBe(3);
    expect(levelForCompleted(9, 12)).toBe(4);
    // Later peak 20: those same 5 and 10 task days get lighter.
    expect(levelForCompleted(5, 10)).toBe(3);
    expect(levelForCompleted(5, 20)).toBe(2);
    expect(levelForCompleted(10, 20)).toBe(3);
    expect(levelForCompleted(15, 20)).toBe(4);
    expect(levelForCompleted(20, 20)).toBe(4);
  });

  it('exposes the effective scale denominator', () => {
    expect(heatScale(0)).toBe(8);
    expect(heatScale(6)).toBe(8);
    expect(heatScale(20)).toBe(20);
  });
});

describe('calendar helpers', () => {
  it('recognises Gregorian leap years', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
  });

  it('computes weekdays in UTC so local time zones cannot shift a date', () => {
    // 2026-01-01 was a Thursday; 2026-02-01 was a Sunday.
    expect(weekdayOf(2026, 0, 1)).toBe(4);
    expect(weekdayOf(2026, 1, 1)).toBe(0);
  });

  it('lists every date of a common year and a leap year', () => {
    const common = yearDates(2026);
    expect(common).toHaveLength(365);
    expect(common[0]).toBe('2026-01-01');
    expect(common[364]).toBe('2026-12-31');

    const leap = yearDates(2028);
    expect(leap).toHaveLength(366);
    expect(leap[59]).toBe('2028-02-29');
    expect(leap[365]).toBe('2028-12-31');

    expect(new Set(leap).size).toBe(366);
  });

  it('pads single-digit months and days', () => {
    expect(isoDate(2026, 0, 5)).toBe('2026-01-05');
    expect(isoDate(2026, 11, 31)).toBe('2026-12-31');
  });

  it('formats the local calendar day rather than the UTC day', () => {
    // Constructing with local parts avoids the UTC-vs-local off-by-one bug
    // that bites late-evening users in western time zones.
    const lateEvening = new Date(2026, 11, 18, 23, 59, 0);
    expect(toLocalIsoDate(lateEvening)).toBe('2026-12-18');

    const earlyMorning = new Date(2026, 0, 1, 0, 1, 0);
    expect(toLocalIsoDate(earlyMorning)).toBe('2026-01-01');
  });

  it('produces readable labels and falls back gracefully on bad input', () => {
    expect(formatReadableDate('2026-12-18')).toBe('December 18, 2026');
    expect(formatReadableDate('not-a-date')).toBe('not-a-date');
    expect(formatReadableDate('2026-13-01')).toBe('2026-13-01');
  });

  it('names weekdays for tooltips and day-detail headings', () => {
    expect(weekdayNameOf('2026-12-18')).toBe('Friday');
    expect(weekdayNameOf('2026-12-17')).toBe('Thursday');
    expect(weekdayNameOf('2028-02-29')).toBe('Tuesday');
    expect(weekdayNameOf('not-a-date')).toBe('');
  });

  it('adds and subtracts calendar days across month, leap-year, and year edges', () => {
    expect(addDaysIso('2026-12-18', 1)).toBe('2026-12-19');
    expect(addDaysIso('2026-12-18', -1)).toBe('2026-12-17');
    expect(addDaysIso('2026-12-18', 7)).toBe('2026-12-25');
    expect(addDaysIso('2026-12-18', -7)).toBe('2026-12-11');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysIso('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysIso('garbage', 1)).toBeNull();
  });
});

describe('buildHeatmapWeeks', () => {
  it('lays out 2026 in 53 Sunday-first weeks with Jan 1 on Thursday', () => {
    const weeks = buildHeatmapWeeks(2026);

    expect(weeks).toHaveLength(53);
    expect(weeks.every((week) => week.length === 7)).toBe(true);

    // Jan 1, 2026 is a Thursday: four empty slots (Sun–Wed) come first.
    expect(weeks[0]?.slice(0, 4)).toEqual([null, null, null, null]);
    expect(weeks[0]?.[4]?.date).toBe('2026-01-01');

    const days = realDays(weeks);
    expect(days).toHaveLength(365);
    expect(days[0]?.date).toBe('2026-01-01');
    expect(days[364]?.date).toBe('2026-12-31');
  });

  it('uses a 54th column when a leap year starts on Saturday (2028)', () => {
    // 6 leading blanks + 366 days = 372 cells = 53 full weeks + 1 day,
    // which needs 54 columns. A hard-coded 53-column layout would lose a day.
    const weeks = buildHeatmapWeeks(2028);

    expect(weeks).toHaveLength(54);
    expect(realDays(weeks)).toHaveLength(366);
    expect(weeks[53]?.filter(Boolean)).toHaveLength(1);
  });

  it('fills quiet days with level 0 and computes levels from completed counts', () => {
    const weeks = buildHeatmapWeeks(2026, [
      { date: '2026-12-18', completed: 6, level: 0 }, // bogus level on purpose
      { date: '2026-01-02', completed: 1, level: 1 },
    ]);
    const byDate = new Map(realDays(weeks).map((day) => [day.date, day]));

    expect(byDate.size).toBe(365);
    // A day with no supplied activity is a quiet day, not a missing cell.
    expect(byDate.get('2026-06-15')).toEqual({
      date: '2026-06-15',
      completed: 0,
      level: 0,
    });
    // The level is recomputed, so inconsistent input cannot paint it wrong.
    expect(byDate.get('2026-12-18')).toEqual({
      date: '2026-12-18',
      completed: 6,
      level: 4,
    });
    expect(byDate.get('2026-01-02')?.level).toBe(1);
  });

  it('uses the supplied yearly peak so a busy year lightens smaller days', () => {
    const days: HeatmapDay[] = [
      { date: '2026-12-17', completed: 10, level: 4 },
      { date: '2026-12-18', completed: 5, level: 3 },
    ];
    const atPeak10 = new Map(
      realDays(buildHeatmapWeeks(2026, days, 10)).map((day) => [day.date, day]),
    );
    expect(atPeak10.get('2026-12-17')?.level).toBe(4);
    expect(atPeak10.get('2026-12-18')?.level).toBe(3);

    // Same days under a later peak of 20: 5 tasks is now 25% → level 2.
    const atPeak20 = new Map(
      realDays(buildHeatmapWeeks(2026, days, 20)).map((day) => [day.date, day]),
    );
    expect(atPeak20.get('2026-12-18')?.level).toBe(2);
  });

  it('counts completed tasks and active days accurately', () => {
    const weeks = buildHeatmapWeeks(2026, [
      { date: '2026-01-01', completed: 2, level: 2 },
      { date: '2026-01-02', completed: 4, level: 3 },
      { date: '2026-01-03', completed: 0, level: 0 },
    ]);

    expect(countCompleted(weeks)).toBe(6);
    expect(countActiveDays(weeks)).toBe(2);
  });
});

describe('fitHeatmapMetrics', () => {
  it('falls back to the original 10 px cell / 3 px gap on narrow or invalid widths', () => {
    expect(HEATMAP_MIN_CELL).toBe(10);
    expect(fitHeatmapMetrics(0, 53)).toEqual({ cell: 10, gap: 3 });
    expect(fitHeatmapMetrics(-20, 53)).toEqual({ cell: 10, gap: 3 });
    expect(fitHeatmapMetrics(Number.NaN, 53)).toEqual({ cell: 10, gap: 3 });
    expect(fitHeatmapMetrics(600, 0)).toEqual({ cell: 10, gap: 3 });
    // Minimum fitted 53-week grid with a 2 px gap is 666 px; below that the
    // phone-style horizontal scroller takes over instead of shrinking cells.
    expect(fitHeatmapMetrics(665, 53)).toEqual({ cell: 10, gap: 3 });
    expect(fitHeatmapMetrics(666, 53)).toEqual({ cell: 10, gap: 2 });
  });

  it('grows square cells to fill a desktop card without overflowing it', () => {
    const metrics = fitHeatmapMetrics(754, 53);
    expect(metrics).toEqual({ cell: 11.66, gap: 2 });
    const total =
      metrics.cell * 53 + (53 - 1) * metrics.gap + HEATMAP_WEEKDAY_RESERVE;
    expect(total).toBeLessThanOrEqual(754 + 1e-6);
    expect(754 - total).toBeLessThan(1);

    // A leap year adds a 54th week column, so cells shrink slightly.
    const leap = fitHeatmapMetrics(754, 54);
    const leapTotal =
      leap.cell * 54 + (54 - 1) * leap.gap + HEATMAP_WEEKDAY_RESERVE;
    expect(leapTotal).toBeLessThanOrEqual(754 + 1e-6);
    expect(leap.cell).toBeGreaterThan(10);
    expect(leap.cell).toBeLessThan(metrics.cell);
  });

  it('caps cell growth on very wide cards with a proportional gap', () => {
    const huge = fitHeatmapMetrics(4000, 53);
    expect(huge).toEqual({ cell: HEATMAP_MAX_CELL, gap: 5 });
    expect(huge.cell).toBeLessThanOrEqual(HEATMAP_MAX_CELL);
  });
});

describe('monthLabels', () => {
  it('places 12 labels over the columns where each month begins', () => {
    const labels = monthLabels(2026, 53);

    expect(labels).toHaveLength(12);
    expect(labels[0]).toEqual({ label: 'Jan', column: 0 });
    // Feb 1, 2026 is a Sunday in the sixth week column (index 5).
    expect(labels[1]).toEqual({ label: 'Feb', column: 5 });
    expect(labels[11]?.label).toBe('Dec');
    expect(labels.every(({ column }) => column >= 0 && column < 53)).toBe(true);
    expect(labels.map(({ column }) => column)).toEqual(
      [...labels].map(({ column }) => column).sort((a, b) => a - b),
    );
  });

  it('returns no labels when there are no week columns', () => {
    expect(monthLabels(2026, 0)).toEqual([]);
  });
});
