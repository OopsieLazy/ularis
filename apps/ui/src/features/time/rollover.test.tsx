import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  millisecondsUntilNextLocalMidnight,
  nextLocalDayIso,
} from './dayRollover';
import { useToday } from './useToday';

afterEach(() => {
  vi.useRealTimers();
});

describe('midnight rollover helpers', () => {
  it('computes the exact time to the next local midnight', () => {
    const lateEvening = new Date(2026, 11, 18, 23, 59, 30, 0);
    expect(millisecondsUntilNextLocalMidnight(lateEvening)).toBe(30_000);

    const justAfterMidnight = new Date(2026, 11, 18, 0, 0, 0, 1);
    expect(millisecondsUntilNextLocalMidnight(justAfterMidnight)).toBe(
      86_400_000 - 1,
    );
  });

  it('never returns zero, even exactly on midnight', () => {
    const midnight = new Date(2026, 11, 18, 0, 0, 0, 0);
    expect(millisecondsUntilNextLocalMidnight(midnight)).toBeGreaterThan(0);
  });

  it('advances local dates across day, leap-day, and year boundaries', () => {
    expect(nextLocalDayIso(new Date(2026, 11, 31, 23, 59, 59))).toBe('2027-01-01');
    expect(nextLocalDayIso(new Date(2028, 1, 28, 12, 0, 0))).toBe('2028-02-29');
    expect(nextLocalDayIso(new Date(2026, 11, 18, 12, 0, 0))).toBe('2026-12-19');
  });
});

describe('useToday', () => {
  it('rolls the local day over shortly after midnight and ignores duplicates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 23, 59, 59, 500));

    const { result, unmount } = renderHook(() => useToday());
    expect(result.current.todayIso).toBe('2026-12-18');
    expect(result.current.currentYear).toBe(2026);

    // 500 ms to midnight + 250 ms buffer = 750 ms; 1 s comfortably crosses it.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.todayIso).toBe('2026-12-19');
    expect(result.current.currentYear).toBe(2026);

    // Duplicate day-change signals (focus in the same minute) are no-ops.
    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.todayIso).toBe('2026-12-19');

    unmount();
  });

  it('updates the current year when rolling over New Year midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59, 900));

    const { result, unmount } = renderHook(() => useToday());
    expect(result.current.todayIso).toBe('2026-12-31');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.todayIso).toBe('2027-01-01');
    expect(result.current.currentYear).toBe(2027);

    unmount();
  });

  it('resyncs on focus when a long sleep skipped the scheduled timeout', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 22, 0, 0));

    const { result, unmount } = renderHook(() => useToday());
    expect(result.current.todayIso).toBe('2026-12-18');

    // Simulate the machine sleeping for two days: advance the mocked clock
    // *without* running timers, then fire the wake-up focus event.
    vi.setSystemTime(new Date(2026, 11, 20, 8, 0, 0));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(result.current.todayIso).toBe('2026-12-20');
    unmount();
  });
});
