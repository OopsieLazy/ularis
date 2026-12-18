/**
 * useToday — tracks the viewer's local calendar day while the app stays open.
 *
 * How rollover works:
 * 1. A timeout is scheduled for the next local midnight plus a 250 ms buffer
 *    (so clock/timer jitter can never fire it a hair *before* midnight).
 * 2. When it fires, the date is recomputed from the system clock. State only
 *    changes if the ISO date actually differs, which makes duplicate triggers
 *    harmless and avoids pointless re-renders.
 * 3. Laptop sleep/wake or minimizing the window can make a long timeout fire
 *    late. `focus` and `visibilitychange` listeners therefore resync and
 *    reschedule whenever the user returns to the app.
 *
 * Only the derived date string is stored. Consumers key their effects on the
 * date (tasks, note, summaries), so a rollover reuses the existing loading and
 * derived-state patterns instead of layering special cases on top.
 */
import { useEffect, useState } from 'react';
import { toLocalIsoDate } from '../heatmap/heatmap';
import { millisecondsUntilNextLocalMidnight } from './dayRollover';

/** Wait slightly past midnight so timers never fire early due to jitter. */
const MIDNIGHT_BUFFER_MS = 250;

export interface TodayInfo {
  /** Current local calendar day as `YYYY-MM-DD`. */
  todayIso: string;
  /** Four-digit local year derived from `todayIso`. */
  currentYear: number;
}

export function useToday(): TodayInfo {
  const [todayIso, setTodayIso] = useState(() => toLocalIsoDate(new Date()));

  useEffect(() => {
    let timer: number | null = null;

    const sync = () => {
      const current = toLocalIsoDate(new Date());
      // Returning the previous string makes React bail out when the day has
      // not changed (for example a focus event fired twice in one minute).
      setTodayIso((previous) => (previous === current ? previous : current));
    };

    const schedule = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      const delay = millisecondsUntilNextLocalMidnight(new Date()) + MIDNIGHT_BUFFER_MS;
      timer = window.setTimeout(() => {
        sync();
        schedule();
      }, delay);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sync();
        schedule();
      }
    };

    const handleFocus = () => {
      sync();
      schedule();
    };

    schedule();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return {
    todayIso,
    currentYear: Number(todayIso.slice(0, 4)),
  };
}
