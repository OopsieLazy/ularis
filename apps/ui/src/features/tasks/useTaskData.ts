/**
 * useTaskData — the one place where task mutations and their optimistic UI
 * updates live.
 *
 * Design choices:
 * - **Toggling is optimistic.** The checkbox and heatmap update on the next
 *   render (before the backend replies). If the write fails, the row rolls
 *   back to the exact snapshot from before the click and an error banner
 *   explains what happened. This keeps the green-square reward instant.
 * - **Deleting is optimistic with Undo.** The row disappears immediately; once
 *   the soft delete is confirmed, a 6-second "Undo" bar appears. Undo calls
 *   `restoreTask` so the original ID and completion state come back.
 * - **Adding waits for the created task.** Local IPC takes a few milliseconds
 *   and the core assigns the real UUIDv7; if saving fails, the typed text stays
 *   in the input instead of vanishing.
 * - **Rapid double-toggles are ignored** while a toggle is in flight, which
 *   avoids out-of-order responses and stale rollbacks.
 * - **Loaded data is tagged with its key** (backend + year, backend + day), so
 *   switching years never shows the previous year's numbers even for one
 *   frame, and stale responses from a previous key are ignored.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import {
  TASK_WAITING_ON_MAX_CHARS,
  type DaySummary,
  type Task,
  type TaskBackend,
} from '../../data/types';
import { sortTasks } from './sortTasks';

/** How long the "Task deleted · Undo" bar stays available. */
const UNDO_TIMEOUT_MS = 6000;

/** How long the non-blocking "Task restored." confirmation stays visible. */
const RESTORE_NOTICE_MS = 4000;

export interface TaskData {
  /** Active tasks for today, oldest first. */
  tasks: Task[];
  /** False only while the initial `listTasks` call is in flight. */
  tasksLoaded: boolean;
  /** Heatmap rows for the viewed year, or `null` while loading. */
  summaries: DaySummary[] | null;
  /** User-facing error for the banner, or `null`. */
  error: string | null;
  /** Task IDs whose toggle is currently being persisted. */
  pendingIds: ReadonlySet<string>;
  /** Task that was just deleted and can still be restored, or `null`. */
  undoTarget: Task | null;
  /** True while a successful delete is being restored through Undo. */
  undoBusy: boolean;
  /** Brief "Task restored." feedback after Undo, or `null`. */
  restoreNotice: string | null;
  dismissError: () => void;
  /** Show a user-safe message in the shared error banner (used by sibling hooks). */
  reportError: (message: string) => void;
  /** Add a task for `taskDate` (defaults to today). Future dates stay off Today's list. */
  addTask: (title: string, taskDate?: string) => Promise<boolean>;
  toggleTask: (task: Task) => Promise<void>;
  updateTaskDetails: (
    id: string,
    title: string,
    notes: string,
    waitingOn: string,
  ) => Promise<boolean>;
  deleteTask: (task: Task) => Promise<void>;
  undoDelete: () => Promise<void>;
  /**
   * Re-fetch today's tasks and replace the in-memory list. Used after routine
   * create/rename/archive so Today immediately shows the new/changed occurrences.
   */
  refreshTasks: () => Promise<void>;
  /** Re-fetch the viewed year's heatmap summaries (for example after sync). */
  refreshSummaries: () => void;
}

/** Shared empty list so "not loaded" renders do not allocate a new array. */
const NO_TASKS: Task[] = [];

/** Insert or replace one task while keeping the list order stable. */
function upsertSorted(tasks: readonly Task[], task: Task): Task[] {
  return sortTasks([...tasks.filter((item) => item.id !== task.id), task]);
}

/** Summaries remember which backend + year they belong to. */
interface SummariesState {
  backend: TaskBackend;
  year: number;
  rows: DaySummary[];
}

/** Today's task list remembers which backend + date it belongs to. */
interface TasksState {
  backend: TaskBackend;
  date: string;
  tasks: Task[];
  loaded: boolean;
}

/**
 * @param backend  Transport selected for this runtime (Tauri, demo, future HTTP).
 * @param todayIso Local calendar date (`YYYY-MM-DD`) whose tasks are shown.
 * @param year     Calendar year currently displayed in the heatmap.
 */
export function useTaskData(
  backend: TaskBackend,
  todayIso: string,
  year: number,
): TaskData {
  const [tasksState, setTasksState] = useState<TasksState | null>(null);
  const [summariesState, setSummariesState] = useState<SummariesState | null>(null);
  const [summariesRefreshToken, setSummariesRefreshToken] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [undoTarget, setUndoTarget] = useState<Task | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  // Refs are used for values that must be read synchronously inside handlers
  // (guards against double clicks) or that must survive re-renders (timer id).
  const pendingRef = useRef<Set<string>>(new Set());
  const undoTimerRef = useRef<number | null>(null);
  const undoBusyRef = useRef(false);
  const restoreNoticeTimerRef = useRef<number | null>(null);

  // Derive the visible data from state only when it matches the current key.
  // This avoids clearing state synchronously inside effects (a React anti-pattern).
  const tasksMatch = tasksState?.backend === backend && tasksState.date === todayIso;
  const tasks = tasksMatch && tasksState ? tasksState.tasks : NO_TASKS;
  const tasksLoaded = tasksMatch && tasksState ? tasksState.loaded : false;

  const summariesMatch =
    summariesState?.backend === backend && summariesState.year === year;
  const summaries = summariesMatch && summariesState ? summariesState.rows : null;

  const updateTasks = useCallback(
    (updater: (previous: Task[]) => Task[]) => {
      setTasksState((previous) => {
        const base: TasksState =
          previous && previous.backend === backend && previous.date === todayIso
            ? previous
            : { backend, date: todayIso, tasks: [], loaded: true };
        return { ...base, tasks: updater(base.tasks), loaded: true };
      });
    },
    [backend, todayIso],
  );

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const clearRestoreNotice = useCallback(() => {
    if (restoreNoticeTimerRef.current !== null) {
      window.clearTimeout(restoreNoticeTimerRef.current);
      restoreNoticeTimerRef.current = null;
    }
    setRestoreNotice(null);
  }, []);

  // Clear pending timers if the component unmounts.
  useEffect(
    () => () => {
      clearUndoTimer();
      if (restoreNoticeTimerRef.current !== null) {
        window.clearTimeout(restoreNoticeTimerRef.current);
        restoreNoticeTimerRef.current = null;
      }
    },
    [clearUndoTimer],
  );

  const markPending = useCallback((id: string, pending: boolean) => {
    if (pending) {
      pendingRef.current.add(id);
    } else {
      pendingRef.current.delete(id);
    }
    setPendingIds(new Set(pendingRef.current));
  }, []);

  // Load heatmap summaries whenever the backend, viewed year, or local day
  // changes. `todayIso` is included so a midnight rollover refetches the year:
  // yesterday's square then reflects tasks completed after the initial load,
  // while today's square is merged live from the new day's task list.
  // State is updated only inside the promise callbacks, never synchronously.
  useEffect(() => {
    let cancelled = false;

    backend
      .listDaySummaries(year)
      .then((loaded) => {
        if (!cancelled) {
          setSummariesState({ backend, year, rows: loaded });
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setSummariesState({ backend, year, rows: [] });
          setError(
            toUserMessage(loadError, `Could not load the heatmap for ${year}.`),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [backend, year, todayIso, summariesRefreshToken]);

  // Load today's tasks once per backend/day.
  useEffect(() => {
    let cancelled = false;

    backend
      .listTasks(todayIso)
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        setTasksState((previous) => {
          const sameKey =
            previous !== null &&
            previous.backend === backend &&
            previous.date === todayIso;

          // If a mutation populated this key before the list response arrived
          // (for example a task added right at midnight while the new day was
          // still loading), keep the newer in-memory tasks and merge in any
          // existing tasks from the response by id.
          if (sameKey && previous.loaded) {
            const knownIds = new Set(previous.tasks.map((task) => task.id));
            const merged = [
              ...previous.tasks,
              ...loaded.filter((task) => !knownIds.has(task.id)),
            ];
            return { ...previous, tasks: sortTasks(merged), loaded: true };
          }

          return {
            backend,
            date: todayIso,
            tasks: sortTasks(loaded),
            loaded: true,
          };
        });
      })
      .catch((loadError: unknown) => {
        if (cancelled) {
          return;
        }
        setTasksState((previous) => {
          // Keep a newer in-memory task list for this key if one already exists
          // (a mutation succeeded even though this refresh failed).
          if (
            previous &&
            previous.backend === backend &&
            previous.date === todayIso &&
            previous.loaded
          ) {
            return previous;
          }
          return { backend, date: todayIso, tasks: [], loaded: true };
        });
        setError(toUserMessage(loadError, "Could not load today's tasks."));
      });

    return () => {
      cancelled = true;
    };
  }, [backend, todayIso]);

  const addTask = useCallback(
    async (title: string, taskDate = todayIso): Promise<boolean> => {
      const trimmed = title.trim();
      if (!trimmed) {
        return false;
      }

      try {
        const created = await backend.createTask({
          title: trimmed,
          taskDate,
        });
        // Only today's list lives in this hook; a task scheduled for another
        // day will appear when that day is opened (or becomes Today).
        if (created.taskDate === todayIso) {
          updateTasks((previous) => upsertSorted(previous, created));
        }
        setError(null);
        return true;
      } catch (addError: unknown) {
        setError(toUserMessage(addError, 'Could not add that task.'));
        return false;
      }
    },
    [backend, todayIso, updateTasks],
  );

  const toggleTask = useCallback(
    async (task: Task): Promise<void> => {
      // Ignore a second click while this task's write is still in flight.
      if (pendingRef.current.has(task.id)) {
        return;
      }
      markPending(task.id, true);

      // Optimistic snapshot: the square turns green right now.
      const optimisticCompletedAt =
        task.completedAt === null ? new Date().toISOString() : null;
      const optimisticUpdatedAt = optimisticCompletedAt ?? new Date().toISOString();

      updateTasks((previous) =>
        previous.map((item) =>
          item.id === task.id
            ? {
                ...item,
                completedAt: optimisticCompletedAt,
                updatedAt: optimisticUpdatedAt,
              }
            : item,
        ),
      );

      try {
        const updated = await backend.toggleTask(task.id);
        updateTasks((previous) =>
          previous.map((item) => (item.id === task.id ? updated : item)),
        );
        setError(null);
      } catch (toggleError: unknown) {
        // Roll back to the exact pre-click snapshot.
        updateTasks((previous) =>
          previous.map((item) => (item.id === task.id ? task : item)),
        );
        setError(toUserMessage(toggleError, 'Could not update that task.'));
      } finally {
        markPending(task.id, false);
      }
    },
    [backend, markPending, updateTasks],
  );

  const updateTaskDetails = useCallback(
    async (
      id: string,
      rawTitle: string,
      rawNotes: string,
      rawWaitingOn: string,
    ): Promise<boolean> => {
      const trimmed = rawTitle.trim();
      if (!trimmed) {
        setError('Task title cannot be empty.');
        return false;
      }
      const waitingOn = rawWaitingOn.trim();
      if ([...waitingOn].length > TASK_WAITING_ON_MAX_CHARS) {
        setError(
          `Waiting on must be ${TASK_WAITING_ON_MAX_CHARS} characters or fewer.`,
        );
        return false;
      }

      const existing = tasks.find((task) => task.id === id);
      if (!existing) {
        setError('That task no longer exists.');
        return false;
      }
      if (
        trimmed === existing.title &&
        rawNotes === existing.notes &&
        waitingOn === existing.waitingOn
      ) {
        return true;
      }

      const snapshot = existing;
      updateTasks((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                title: trimmed,
                notes: rawNotes,
                waitingOn,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      );

      try {
        const updated = await backend.updateTask({
          id,
          title: trimmed,
          notes: rawNotes,
          waitingOn,
        });
        updateTasks((previous) =>
          previous.map((item) => (item.id === id ? updated : item)),
        );
        setError(null);
        return true;
      } catch (updateError: unknown) {
        updateTasks((previous) =>
          previous.map((item) => (item.id === id ? snapshot : item)),
        );
        setError(toUserMessage(updateError, 'Could not save that task.'));
        return false;
      }
    },
    [backend, tasks, updateTasks],
  );

  const showRestoreNotice = useCallback(() => {
    clearRestoreNotice();
    setRestoreNotice('Task restored.');
    restoreNoticeTimerRef.current = window.setTimeout(() => {
      setRestoreNotice(null);
      restoreNoticeTimerRef.current = null;
    }, RESTORE_NOTICE_MS);
  }, [clearRestoreNotice]);

  const showUndoBar = useCallback(
    (task: Task) => {
      clearUndoTimer();
      clearRestoreNotice();
      setUndoTarget(task);
      undoTimerRef.current = window.setTimeout(() => {
        setUndoTarget(null);
        undoTimerRef.current = null;
      }, UNDO_TIMEOUT_MS);
    },
    [clearRestoreNotice, clearUndoTimer],
  );

  const deleteTask = useCallback(
    async (task: Task): Promise<void> => {
      // Optimistic removal; the row disappears at once.
      updateTasks((previous) => previous.filter((item) => item.id !== task.id));

      try {
        await backend.deleteTask(task.id);
        setError(null);
        // Only offer Undo once the soft delete is safely persisted.
        showUndoBar(task);
      } catch (deleteError: unknown) {
        updateTasks((previous) => upsertSorted(previous, task));
        setError(toUserMessage(deleteError, 'Could not delete that task.'));
      }
    },
    [backend, showUndoBar, updateTasks],
  );

  const undoDelete = useCallback(async (): Promise<void> => {
    if (!undoTarget || undoBusyRef.current) {
      return;
    }
    const task = undoTarget;
    undoBusyRef.current = true;
    setUndoBusy(true);
    clearUndoTimer();

    try {
      const restored = await backend.restoreTask(task.id);
      updateTasks((previous) => upsertSorted(previous, restored));
      setUndoTarget(null);
      setError(null);
      showRestoreNotice();
    } catch (restoreError: unknown) {
      // Keep the Undo bar available so a transient restore failure can retry.
      showUndoBar(task);
      setError(toUserMessage(restoreError, 'Could not restore that task.'));
    } finally {
      undoBusyRef.current = false;
      setUndoBusy(false);
    }
  }, [
    backend,
    clearUndoTimer,
    showRestoreNotice,
    showUndoBar,
    undoTarget,
    updateTasks,
  ]);

  const dismissError = useCallback(() => setError(null), []);
  const reportError = useCallback((message: string) => setError(message), []);

  const refreshSummaries = useCallback(() => {
    setSummariesRefreshToken((token) => token + 1);
  }, []);

  const refreshTasks = useCallback(async (): Promise<void> => {
    try {
      const loaded = await backend.listTasks(todayIso);
      setTasksState({
        backend,
        date: todayIso,
        tasks: sortTasks(loaded),
        loaded: true,
      });
      setError(null);
    } catch (refreshError: unknown) {
      setError(
        toUserMessage(refreshError, 'Could not refresh today’s tasks.'),
      );
    }
  }, [backend, todayIso]);

  return {
    tasks,
    tasksLoaded,
    summaries,
    error,
    pendingIds,
    undoTarget,
    undoBusy,
    restoreNotice,
    dismissError,
    reportError,
    addTask,
    toggleTask,
    updateTaskDetails,
    deleteTask,
    undoDelete,
    refreshTasks,
    refreshSummaries,
  };
}
