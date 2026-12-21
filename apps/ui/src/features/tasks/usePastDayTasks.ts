/**
 * usePastDayTasks — loads the task list for a day selected in the heatmap.
 *
 * Today's tasks are owned by `useTaskData` (interactive quick-add + optimistic
 * toggles). When the user opens a different day in the day panel, this small
 * hook fetches that day's tasks in read-only form. Results are keyed by
 * `{ backend, date }` so a slow response for a previously selected day can
 * never appear under the newly selected date.
 */
import { useCallback, useEffect, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import type { Task, TaskBackend } from '../../data/types';
import { sortTasks } from './sortTasks';

interface PastTasksState {
  backend: TaskBackend;
  date: string;
  tasks: Task[];
  loaded: boolean;
}

const NO_TASKS: Task[] = [];

export interface PastDayTasks {
  tasks: Task[];
  loaded: boolean;
  pendingIds: ReadonlySet<string>;
  refresh: () => void;
  toggleTask: (task: Task) => Promise<boolean>;
}

/**
 * @param backend      Current transport.
 * @param selectedDate Active day in the panel (`YYYY-MM-DD`).
 * @param todayIso     Local today; when `selectedDate === todayIso` this hook
 *                     stays idle because `useTaskData` supplies today's list.
 * @param reportError  Stable callback that shows a user-safe error banner.
 */
export function usePastDayTasks(
  backend: TaskBackend,
  selectedDate: string,
  todayIso: string,
  reportError: (message: string) => void,
): PastDayTasks {
  const [state, setState] = useState<PastTasksState | null>(null);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [reloadToken, setReloadToken] = useState(0);
  const isPastView = selectedDate !== todayIso;
  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    if (!isPastView) {
      return;
    }

    let cancelled = false;
    backend
      .listTasks(selectedDate)
      .then((loaded) => {
        if (!cancelled) {
          setState({
            backend,
            date: selectedDate,
            tasks: sortTasks(loaded),
            loaded: true,
          });
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setState({ backend, date: selectedDate, tasks: [], loaded: true });
          reportError(
            toUserMessage(loadError, 'Could not load tasks for that day.'),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [backend, selectedDate, isPastView, reportError, reloadToken]);

  const toggleTask = useCallback(
    async (task: Task): Promise<boolean> => {
      if (pendingIds.has(task.id)) {
        return false;
      }
      setPendingIds((previous) => new Set(previous).add(task.id));
      try {
        const updated = await backend.toggleTask(task.id);
        setState((previous) =>
          !previous ||
          previous.backend !== backend ||
          previous.date !== selectedDate
            ? previous
            : {
                ...previous,
                tasks: sortTasks(
                  previous.tasks.map((item) =>
                    item.id === updated.id ? updated : item,
                  ),
                ),
              },
        );
        return true;
      } catch (toggleError: unknown) {
        reportError(
          toUserMessage(toggleError, 'Could not update that task.'),
        );
        return false;
      } finally {
        setPendingIds((previous) => {
          const next = new Set(previous);
          next.delete(task.id);
          return next;
        });
      }
    },
    [backend, pendingIds, reportError, selectedDate],
  );

  const matches =
    isPastView && state && state.backend === backend && state.date === selectedDate
      ? state
      : null;

  return {
    tasks: matches ? matches.tasks : NO_TASKS,
    loaded: matches ? matches.loaded : false,
    pendingIds,
    refresh,
    toggleTask,
  };
}
