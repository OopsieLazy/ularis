/**
 * useRoutineData — loads the per-routine consistency board and owns routine
 * mutations (add, rename, archive) for the Tasks tab.
 *
 * - Callers pass `enabled`; App enables it on both tabs because Overview uses
 *   the per-day routine flags for the secondary schedule heatmap markers and
 *   Tasks reuses the same cached board.
 * - State is keyed by `{ backend, year, today }`; switching year or rolling
 *   over midnight shows a loading state instead of the previous key's cards.
 * - Mutations wait for the backend, then re-fetch the board before resolving so
 *   the caller knows the UI is up to date (and can refresh Today's task list).
 * - All errors are user-safe strings surfaced through the shared error banner.
 */
import { useCallback, useEffect, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import type { RoutineHeatmap, TaskBackend } from '../../data/types';

interface RoutineState {
  backend: TaskBackend;
  year: number;
  today: string;
  items: RoutineHeatmap[];
}

export interface RoutineData {
  /** `null` until the active key has loaded. */
  items: RoutineHeatmap[] | null;
  addRoutine: (
    title: string,
    weekdays: readonly number[],
    endDate?: string,
  ) => Promise<boolean>;
  renameRoutine: (id: string, title: string) => Promise<boolean>;
  archiveRoutine: (id: string) => Promise<boolean>;
  updateSchedule: (
    id: string,
    weekdays: readonly number[],
  ) => Promise<boolean>;
  /** Re-fetch the board (for example after toggling a routine occurrence). */
  refresh: () => Promise<boolean>;
}

export function useRoutineData(
  backend: TaskBackend,
  year: number,
  todayIso: string,
  enabled: boolean,
  reportError: (message: string) => void,
): RoutineData {
  const [state, setState] = useState<RoutineState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const matches =
    state &&
    state.backend === backend &&
    state.year === year &&
    state.today === todayIso
      ? state
      : null;

  // Initial load for the active key. State is only set inside async callbacks.
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    backend
      .listRoutineHeatmaps({ year, today: todayIso })
      .then((items) => {
        if (!cancelled) {
          setState({ backend, year, today: todayIso, items });
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setState({ backend, year, today: todayIso, items: [] });
          reportError(
            toUserMessage(loadError, 'Could not load task consistency.'),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [backend, year, todayIso, enabled, reloadToken, reportError]);

  /**
   * Re-fetch the board and wait for it. Used after a successful mutation so
   * callers can sequence `refreshTasks()` from `useTaskData` afterwards.
   */
  const reload = useCallback(async (): Promise<boolean> => {
    try {
      const items = await backend.listRoutineHeatmaps({ year, today: todayIso });
      setState({ backend, year, today: todayIso, items });
      return true;
    } catch (loadError: unknown) {
      reportError(
        toUserMessage(loadError, 'Could not reload task consistency.'),
      );
      setReloadToken((token) => token + 1);
      return false;
    }
  }, [backend, reportError, todayIso, year]);

  const addRoutine = useCallback(
    async (
      title: string,
      weekdays: readonly number[],
      endDate?: string,
    ): Promise<boolean> => {
      const trimmed = title.trim();
      if (!trimmed) {
        reportError('Task title cannot be empty.');
        return false;
      }
      if (weekdays.length === 0) {
        reportError('Choose at least one weekday for the recurring task.');
        return false;
      }
      try {
        await backend.createRoutine({
          title: trimmed,
          startDate: todayIso,
          weekdays: [...weekdays],
          ...(endDate ? { endDate } : {}),
        });
        await reload();
        return true;
      } catch (addError: unknown) {
        reportError(
          toUserMessage(addError, 'Could not add that recurring task.'),
        );
        return false;
      }
    },
    [backend, reload, reportError, todayIso],
  );

  const renameRoutine = useCallback(
    async (id: string, rawTitle: string): Promise<boolean> => {
      const trimmed = rawTitle.trim();
      if (!trimmed) {
        reportError('Task title cannot be empty.');
        return false;
      }
      try {
        await backend.renameRoutine({ id, title: trimmed });
        await reload();
        return true;
      } catch (renameError: unknown) {
        reportError(toUserMessage(renameError, 'Could not rename that task.'));
        return false;
      }
    },
    [backend, reload, reportError],
  );

  const archiveRoutine = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await backend.archiveRoutine({ id, onDate: todayIso });
        await reload();
        return true;
      } catch (archiveError: unknown) {
        reportError(
          toUserMessage(archiveError, 'Could not archive that task.'),
        );
        return false;
      }
    },
    [backend, reload, reportError, todayIso],
  );

  const updateSchedule = useCallback(
    async (id: string, weekdays: readonly number[]): Promise<boolean> => {
      if (weekdays.length === 0) {
        reportError('Choose at least one weekday for the recurring task.');
        return false;
      }
      try {
        await backend.updateRoutineSchedule({
          id,
          weekdays: [...weekdays],
          today: todayIso,
        });
        await reload();
        return true;
      } catch (scheduleError: unknown) {
        reportError(
          toUserMessage(scheduleError, 'Could not update that schedule.'),
        );
        return false;
      }
    },
    [backend, reload, reportError, todayIso],
  );

  return {
    items: matches ? matches.items : null,
    addRoutine,
    renameRoutine,
    archiveRoutine,
    updateSchedule,
    refresh: reload,
  };
}
