/**
 * DayPanel — the hideable right-hand panel approved in ADR 0002 and extended
 * for Milestone 2 (ADR 0003).
 *
 * Two views share one panel and the id `today-panel`:
 * 1. **Today** (`activeDate === todayIso`): quick-add, today's interactive task
 *    list (checkbox, inline edit, delete + Undo), and the collapsible daily note.
 * 2. **Day detail** (any other date): a back button, a read-only list of that
 *    day's tasks with completion count, and the same collapsible daily note.
 *
 * The panel is deliberately presentational: persistence and optimistic state
 * live in `useTaskData`, `usePastDayTasks`, and `useDayNote`. The note section
 * stays below the task list in normal flow; the Undo bar is now an in-flow row
 * rather than an overlay so it can never cover the note editor.
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  TASK_NOTES_MAX_CHARS,
  TASK_WAITING_ON_MAX_CHARS,
  type Task,
} from '../../data/types';
import { formatReadableDate, weekdayNameOf } from '../heatmap/heatmap';
import { DayNoteEditor } from '../notes/DayNoteEditor';
import type { DayNoteController } from './useDayNote';

interface DayPanelProps {
  /** Local today (`YYYY-MM-DD`). */
  todayIso: string;
  /** The date currently shown in the panel: today or a selected day. */
  activeDate: string;
  /** Today's tasks + pending toggles (interactive view). */
  tasks: Task[];
  tasksLoaded: boolean;
  pendingIds: ReadonlySet<string>;
  undoTarget: Task | null;
  /** True while an Undo restore is in flight. */
  undoBusy: boolean;
  /** Brief "Task restored." confirmation after Undo, or null. */
  restoreNotice: string | null;
  /** Add a task for `taskDate` (today by default, or a future day). */
  onAddTask: (title: string, taskDate: string) => Promise<boolean>;
  onToggleTask: (task: Task) => void;
  onUpdateTask: (
    id: string,
    title: string,
    notes: string,
    waitingOn: string,
  ) => Promise<boolean>;
  onDeleteTask: (task: Task) => void;
  onMoveTask: (task: Task) => void;
  onUndoDelete: () => void;
  /** Download one task as Markdown/plain text (M3.8). */
  onExportTask: (task: Task) => void;
  /** Download the active day's tasks + daily note as Markdown (M3.8). */
  onExportDay: () => void;
  /** Selected day's tasks (past days allow completion toggles; future stays read-only). */
  pastTasks: Task[];
  pastTasksLoaded: boolean;
  pastPendingIds: ReadonlySet<string>;
  onTogglePastTask: (task: Task) => void;
  /** Daily note controller bound to `activeDate`. */
  note: DayNoteController;
  /**
   * Whether the Today view's quick-add input should take focus when it mounts.
   * The shell enables this on launch and when opening the panel, but disables
   * it when returning from the Tasks tab so keyboard focus stays on the tab.
   */
  autoFocusQuickAdd: boolean;
  onBackToToday: () => void;
  onHide: () => void;
}

/** Small inline icons keep the bundle free of an icon library. */
function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
      <path
        d="M8 3.25v9.5M3.25 8h9.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path
        d="m3.5 8.4 3 3 6-6.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d="M3.2 4.6h9.6M6.2 4.6V3.4c0-.4.3-.7.7-.7h2.2c.4 0 .7.3.7.7v1.2M4.6 4.6l.5 7.5c0 .5.4.9.9.9h4c.5 0 .9-.4.9-.9l.5-7.5M6.7 7v3.7M9.3 7v3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="m4 4 8 8M12 4l-8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="M8 2.5v7.2M5.2 7.2 8 10l2.8-2.8M3 12.7h10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="M9.5 3.5 5 8l4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Open tasks explicitly waiting on someone or something else. */
function isOpenWaiting(task: Task): boolean {
  return task.completedAt === null && task.waitingOn !== '';
}

/** Move keyboard focus back to a task's edit button after an inline edit. */
function focusTaskTitle(panel: HTMLElement | null, taskId: string): boolean {
  const row = Array.from(
    panel?.querySelectorAll<HTMLElement>('[data-task-id]') ?? [],
  ).find((item) => item.dataset.taskId === taskId);
  const title = row?.querySelector<HTMLElement>('.task-title');
  if (!title) {
    return false;
  }
  title.focus({ preventScroll: true });
  return true;
}

/** Fallback focus target when a transient row/control disappears. */
function focusQuickAdd(panel: HTMLElement | null): void {
  panel?.querySelector<HTMLElement>('.quick-add-input')?.focus({ preventScroll: true });
}

/** One interactive task row for the Today view. */
interface TaskRowProps {
  task: Task;
  isEditing: boolean;
  editTitle: string;
  editNotes: string;
  editWaitingOn: string;
  isPending: boolean;
  onEditTitleChange: (value: string) => void;
  onEditNotesChange: (value: string) => void;
  onEditWaitingOnChange: (value: string) => void;
  onStartEdit: (task: Task) => void;
  onSaveEdit: (event: FormEvent<HTMLFormElement>) => void;
  onCancelEdit: () => void;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task) => void;
  onExport: (task: Task) => void;
}

function TaskRow({
  task,
  isEditing,
  editTitle,
  editNotes,
  editWaitingOn,
  isPending,
  onEditTitleChange,
  onEditNotesChange,
  onEditWaitingOnChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onToggle,
  onDelete,
  onMove,
  onExport,
}: TaskRowProps) {
  const isComplete = task.completedAt !== null;
  // Occurrences of recurring routines are managed from the Tasks tab: here the
  // user checks them off, but cannot rename/delete an individual day's copy.
  const isRoutine = task.routineId !== null;

  function handleEditKeys(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancelEdit();
    }
  }

  return (
    <li
      className={`task-row${isComplete ? ' is-complete' : ''}${isEditing ? ' is-editing' : ''}`}
      data-task-id={task.id}
    >
      <label className="task-checkbox-hit">
        <input
          type="checkbox"
          className="task-checkbox"
          checked={isComplete}
          disabled={isPending}
          onChange={() => onToggle(task)}
          aria-label={
            isComplete
              ? `Mark "${task.title}" as not done`
              : `Mark "${task.title}" as done`
          }
        />
      </label>

      {isEditing && !isRoutine ? (
        <form className="task-edit-form" onSubmit={onSaveEdit}>
          <div className="task-edit-title-row">
            <input
              type="text"
              className="task-edit-input"
              value={editTitle}
              onChange={(event) => onEditTitleChange(event.target.value)}
              onKeyDown={handleEditKeys}
              onFocus={(event) => event.currentTarget.select()}
              maxLength={200}
              autoFocus
              aria-label="Edit task title"
              title="Press Enter to save, Escape to cancel"
            />
            <button type="submit" className="edit-save" aria-label="Save task">
              <CheckIcon />
            </button>
          </div>
          <textarea
            className="task-edit-notes"
            value={editNotes}
            onChange={(event) => onEditNotesChange(event.target.value)}
            onKeyDown={handleEditKeys}
            maxLength={TASK_NOTES_MAX_CHARS}
            rows={2}
            placeholder="Add notes for this task (optional)"
            aria-label="Task notes"
            title="Task notes are saved with the task title"
          />
          <input
            type="text"
            className="task-edit-waiting"
            value={editWaitingOn}
            onChange={(event) => onEditWaitingOnChange(event.target.value)}
            onKeyDown={handleEditKeys}
            maxLength={TASK_WAITING_ON_MAX_CHARS}
            placeholder="Waiting on (person or thing, optional)"
            aria-label="Waiting on"
            title="Shows a Waiting on chip on open tasks and in exports"
          />
        </form>
      ) : isRoutine ? (
        <span
          className="task-title task-title--static task-title--routine"
          title="Recurring task — rename or archive it in the Tasks tab"
        >
          <span className="task-title-text">{task.title}</span>
          <span className="routine-badge">Routine</span>
        </span>
      ) : (
        <button
          type="button"
          className="task-title"
          onClick={() => onStartEdit(task)}
          title={task.notes.trim() ? 'Click to edit (has notes)' : 'Click to edit'}
          aria-label={`Edit "${task.title}"`}
        >
          {task.title}
        </button>
      )}

      {!isEditing && (task.projectId ?? null) !== null ? (
        <span className="project-badge" title="Project task — dates live in Projects">
          Project
        </span>
      ) : null}

      {!isEditing && task.waitingOn !== '' && !isComplete ? (
        <span className="waiting-chip" title={`Waiting on ${task.waitingOn}`}>
          Waiting on {task.waitingOn}
        </span>
      ) : null}

      {!isEditing && !isRoutine && (task.projectId ?? null) === null ? (
        <button
          type="button"
          className="task-move"
          onClick={() => onMove(task)}
          aria-label={`Move "${task.title}" to another day`}
          title="Move to another day"
        >
          <span aria-hidden="true">→</span>
        </button>
      ) : null}

      {!isEditing ? (
        <button
          type="button"
          className="task-export"
          onClick={() => onExport(task)}
          aria-label={`Export task "${task.title}"`}
          title="Download task notes as Markdown"
        >
          <DownloadIcon />
        </button>
      ) : null}

      {!isEditing && !isRoutine ? (
        <button
          type="button"
          className="task-delete"
          onClick={() => onDelete(task)}
          aria-label={`Delete "${task.title}"`}
          title="Delete task"
        >
          <TrashIcon />
        </button>
      ) : null}
    </li>
  );
}

/**
 * Read-only task row used in day detail. Non-interactive spans (instead of a
 * disabled checkbox) keep the reading order clean for screen readers and avoid
 * dead form controls.
 */
function PastTaskRow({
  task,
  onExport,
  onMove,
  interactive,
  pending,
  onToggle,
}: {
  task: Task;
  onExport: (task: Task) => void;
  onMove: (task: Task) => void;
  interactive: boolean;
  pending: boolean;
  onToggle: (task: Task) => void;
}) {
  const isComplete = task.completedAt !== null;
  return (
    <li
      className={`task-row${interactive ? '' : ' task-row--readonly'}${isComplete ? ' is-complete' : ''}`}
    >
      {interactive ? (
        <label className="task-checkbox-hit">
          <input
            type="checkbox"
            className="task-checkbox"
            checked={isComplete}
            disabled={pending}
            onChange={() => onToggle(task)}
            aria-label={
              isComplete
                ? `Mark "${task.title}" as not done`
                : `Mark "${task.title}" as done`
            }
          />
        </label>
      ) : (
        <>
          <span className="task-state" aria-hidden="true">
            {isComplete ? <CheckIcon /> : null}
          </span>
          <span className="sr-only">{isComplete ? 'Completed: ' : 'Open: '}</span>
        </>
      )}
      <span className="task-title task-title--static">
        {task.title}
        {task.routineId !== null ? (
          <span className="routine-badge routine-badge--inline">Routine</span>
        ) : null}
        {(task.projectId ?? null) !== null ? (
          <span className="project-badge">Project</span>
        ) : null}
      </span>
      {task.waitingOn !== '' && !isComplete ? (
        <span className="waiting-chip" title={`Waiting on ${task.waitingOn}`}>
          Waiting on {task.waitingOn}
        </span>
      ) : null}
      {interactive && task.routineId === null && (task.projectId ?? null) === null ? (
        <button
          type="button"
          className="task-move"
          onClick={() => onMove(task)}
          aria-label={`Move "${task.title}" to another day`}
          title="Move to another day"
        >
          <span aria-hidden="true">→</span>
        </button>
      ) : null}
      <button
        type="button"
        className="task-export"
        onClick={() => onExport(task)}
        aria-label={`Export task "${task.title}"`}
        title="Download task notes as Markdown"
      >
        <DownloadIcon />
      </button>
    </li>
  );
}

export function DayPanel({
  todayIso,
  activeDate,
  tasks,
  tasksLoaded,
  pendingIds,
  undoTarget,
  undoBusy,
  restoreNotice,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onMoveTask,
  onUndoDelete,
  onExportTask,
  onExportDay,
  pastTasks,
  pastTasksLoaded,
  pastPendingIds,
  onTogglePastTask,
  note,
  autoFocusQuickAdd,
  onBackToToday,
  onHide,
}: DayPanelProps) {
  const isToday = activeDate === todayIso;
  const pastInteractive = activeDate < todayIso;
  const [draft, setDraft] = useState('');
  const [scheduleDate, setScheduleDate] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [addAnnouncement, setAddAnnouncement] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editWaitingOn, setEditWaitingOn] = useState('');
  // Storing the filtered date means opening another day resets the filter
  // automatically, without a state-setting effect.
  const [waitingOnlyDate, setWaitingOnlyDate] = useState<string | null>(null);
  const waitingOnly = waitingOnlyDate === activeDate;
  // Null follows today (so a midnight rollover keeps the default current).
  const taskDateDraft = scheduleDate ?? todayIso;
  const panelRef = useRef<HTMLElement | null>(null);
  // Pending focus targets for controls that unmount during inline edits,
  // delete/Undo, and restore success/failure.
  const pendingTaskFocusRef = useRef<string | null>(null);
  const pendingRestoreRef = useRef<string | null>(null);
  const seenUndoBusyRef = useRef(false);
  const hadUndoTargetRef = useRef(false);
  const undoBarHadFocusRef = useRef(false);

  useEffect(() => {
    if (editingId !== null) {
      return;
    }
    const taskId = pendingTaskFocusRef.current;
    if (!taskId) {
      return;
    }
    pendingTaskFocusRef.current = null;
    if (!focusTaskTitle(panelRef.current, taskId)) {
      focusQuickAdd(panelRef.current);
    }
  }, [editingId, tasks]);

  useEffect(() => {
    const hadUndo = hadUndoTargetRef.current;
    hadUndoTargetRef.current = undoTarget !== null;
    // After delete removes the focused row, hand focus to Undo for quick
    // recovery (only if focus was dropped to the page body, never steal it).
    if (undoTarget && document.activeElement === document.body) {
      panelRef.current
        ?.querySelector<HTMLElement>('.undo-button')
        ?.focus({ preventScroll: true });
    }
    // If the Undo bar times out while focused, move focus somewhere stable.
    if (hadUndo && undoTarget === null && !restoreNotice && undoBarHadFocusRef.current) {
      focusQuickAdd(panelRef.current);
    }
    if (undoTarget === null) {
      undoBarHadFocusRef.current = false;
    }
  }, [undoTarget, restoreNotice]);

  useEffect(() => {
    if (undoBusy) {
      seenUndoBusyRef.current = true;
      return;
    }
    if (!seenUndoBusyRef.current) {
      return;
    }
    seenUndoBusyRef.current = false;
    const taskId = pendingRestoreRef.current;
    if (!taskId) {
      return;
    }
    pendingRestoreRef.current = null;
    if (restoreNotice) {
      if (!focusTaskTitle(panelRef.current, taskId)) {
        focusQuickAdd(panelRef.current);
      }
    } else if (document.activeElement === document.body) {
      // Restore failed; the Undo bar is back for retry.
      panelRef.current
        ?.querySelector<HTMLElement>('.undo-button')
        ?.focus({ preventScroll: true });
    }
  }, [undoBusy, restoreNotice, tasks]);

  const completedToday = tasks.filter((task) => task.completedAt !== null).length;
  const todayProgress =
    tasks.length === 0
      ? tasksLoaded
        ? 'no tasks yet'
        : 'loading…'
      : `${completedToday} of ${tasks.length} done`;

  const completedPast = pastTasks.filter((task) => task.completedAt !== null).length;
  const pastProgress = !pastTasksLoaded
    ? 'loading…'
    : pastTasks.length === 0
      ? 'no tasks'
      : `${completedPast} of ${pastTasks.length} done`;

  const heading = isToday ? 'Today' : formatReadableDate(activeDate);
  const weekday = weekdayNameOf(activeDate);
  const subtitle = isToday
    ? `${formatReadableDate(todayIso)} · ${todayProgress}`
    : weekday
      ? `${weekday} · ${pastProgress}`
      : pastProgress;

  const openWaitingToday = tasks.filter(isOpenWaiting);
  const visibleTodayTasks = waitingOnly ? openWaitingToday : tasks;
  const openWaitingPast = pastTasks.filter(isOpenWaiting);
  const visiblePastTasks = waitingOnly ? openWaitingPast : pastTasks;
  const showTodayFilter = tasksLoaded && (openWaitingToday.length > 0 || waitingOnly);
  const showPastFilter = pastTasksLoaded && (openWaitingPast.length > 0 || waitingOnly);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!title || isAdding) {
      return;
    }
    const taskDate = taskDateDraft || todayIso;
    if (taskDate < todayIso) {
      setScheduleNotice('Choose today or a future date.');
      return;
    }

    setIsAdding(true);
    setAddAnnouncement('');
    const added = await onAddTask(title, taskDate);
    setIsAdding(false);

    // Keep the typed text if saving failed so the user can retry.
    if (added) {
      setDraft('');
      setScheduleDate(null);
      setScheduleNotice(
        taskDate === todayIso
          ? null
          : `Task added for ${formatReadableDate(taskDate)}.`,
      );
      if (taskDate === todayIso) {
        setAddAnnouncement(`Task added: ${title}`);
      }
    }
  }

  function startEditing(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes);
    setEditWaitingOn(task.waitingOn);
  }

  function cancelEditing(restoreFocus = true) {
    if (restoreFocus && editingId) {
      pendingTaskFocusRef.current = editingId;
    }
    setEditingId(null);
    setEditTitle('');
    setEditNotes('');
    setEditWaitingOn('');
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) {
      return;
    }
    const saved = await onUpdateTask(
      editingId,
      editTitle,
      editNotes,
      editWaitingOn,
    );
    if (saved) {
      cancelEditing();
    }
  }

  function handleDelete(task: Task) {
    // Deleting the row currently being edited must also clear edit mode;
    // otherwise undoing the delete would restore the row mid-edit with stale text.
    if (editingId === task.id) {
      cancelEditing(false);
    }
    onDeleteTask(task);
  }

  function handleUndoClick() {
    if (undoTarget) {
      pendingRestoreRef.current = undoTarget.id;
    }
    onUndoDelete();
  }

  return (
    <aside
      ref={panelRef}
      id="today-panel"
      className="task-panel"
      aria-labelledby="day-panel-title"
    >
      <header className="day-panel-header">
        {!isToday ? (
          <button
            type="button"
            className="back-button"
            onClick={onBackToToday}
            aria-label="Back to today"
            title="Back to today"
          >
            <ArrowLeftIcon />
            <span>Today</span>
          </button>
        ) : null}

        <div className="day-panel-heading">
          <h2 id="day-panel-title">{heading}</h2>
          <p className="day-panel-subtitle">{subtitle}</p>
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={onExportDay}
          disabled={isToday ? !tasksLoaded : !pastTasksLoaded}
          aria-label="Export day"
          title="Download this day's tasks and note as Markdown"
        >
          <DownloadIcon />
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={onHide}
          aria-label="Hide task panel"
          title="Hide task panel"
        >
          <CloseIcon />
        </button>
      </header>

      {isToday ? (
        <>
          <div className="quick-add-area">
            <form className="quick-add" onSubmit={handleAdd}>
              <input
                type="text"
                className="quick-add-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Add a task for today…"
                aria-label="New task title"
                aria-keyshortcuts="N"
                maxLength={200}
                autoFocus={autoFocusQuickAdd}
                autoComplete="off"
                spellCheck
                // Never disabled: disabling a focused input blurs it. Keeping it
                // enabled while adding preserves Enter-to-add flow, and keeping
                // it enabled during a midnight reload preserves focus. `useTaskData`
                // merges any task created during a pending list refresh.
              />
              <button
                type="submit"
                className="quick-add-button"
                disabled={!draft.trim() || isAdding}
                aria-label="Add task"
                title={taskDateDraft === todayIso ? 'Add task' : `Add task for ${formatReadableDate(taskDateDraft)}`}
              >
                <PlusIcon />
              </button>
            </form>
            <div className="quick-add-schedule">
              <label className="quick-add-date-label" htmlFor="quick-add-date">
                Day
              </label>
              <input
                id="quick-add-date"
                type="date"
                className="quick-add-date"
                value={taskDateDraft}
                min={todayIso}
                onChange={(event) => {
                  setScheduleDate(event.target.value || null);
                  setScheduleNotice(null);
                }}
                aria-label="Task date"
                title="Schedule this task for today or a future day"
              />
              <span className="quick-add-date-hint" aria-live="polite">
                {taskDateDraft === todayIso
                  ? 'Today'
                  : formatReadableDate(taskDateDraft)}
              </span>
            </div>
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {addAnnouncement}
            </span>
            {scheduleNotice ? (
              <p className="quick-add-notice" role="status">
                {scheduleNotice}
              </p>
            ) : null}
          </div>

          <div className="task-list-region">
            {tasksLoaded && tasks.length === 0 ? (
              <p className="empty-state">
                <strong>Nothing here yet.</strong>
                Add one small thing above to start the day. Completed tasks turn
                the grid green.
              </p>
            ) : null}

            {showTodayFilter ? (
              <div className="task-filter-row">
                <button
                  type="button"
                  className="waiting-filter"
                  aria-pressed={waitingOnly}
                  onClick={() =>
                    setWaitingOnlyDate((value) =>
                      value === activeDate ? null : activeDate,
                    )
                  }
                  title="Show only open tasks waiting on someone else"
                >
                  Waiting on others ({openWaitingToday.length})
                </button>
              </div>
            ) : null}

            {tasksLoaded &&
            tasks.length > 0 &&
            waitingOnly &&
            visibleTodayTasks.length === 0 ? (
              <p className="empty-state">
                <strong>No open tasks waiting on someone else.</strong>
                Complete or edit a task to change its waiting status.
              </p>
            ) : null}

            {visibleTodayTasks.length > 0 ? (
              <ul className="task-list">
                {visibleTodayTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    isEditing={editingId === task.id}
                    editTitle={editTitle}
                    editNotes={editNotes}
                    editWaitingOn={editWaitingOn}
                    isPending={pendingIds.has(task.id)}
                    onEditTitleChange={setEditTitle}
                    onEditNotesChange={setEditNotes}
                    onEditWaitingOnChange={setEditWaitingOn}
                    onStartEdit={startEditing}
                    onSaveEdit={handleSaveEdit}
                    onCancelEdit={cancelEditing}
                    onToggle={onToggleTask}
                    onDelete={handleDelete}
                    onMove={onMoveTask}
                    onExport={onExportTask}
                  />
                ))}
              </ul>
            ) : null}
          </div>

          {undoTarget ? (
            <div
              className="undo-bar"
              role="status"
              onFocus={() => {
                undoBarHadFocusRef.current = true;
              }}
              onBlur={(event) => {
                if (
                  !event.currentTarget.contains(event.relatedTarget as Node | null)
                ) {
                  undoBarHadFocusRef.current = false;
                }
              }}
            >
              <span className="undo-text">Task deleted.</span>
              <button
                type="button"
                className="undo-button"
                disabled={undoBusy}
                onClick={handleUndoClick}
              >
                Undo
              </button>
            </div>
          ) : restoreNotice ? (
            <div className="undo-bar undo-bar--restored" role="status">
              <span className="undo-text">{restoreNotice}</span>
            </div>
          ) : null}
        </>
      ) : (
        <div className="task-list-region">
          {pastTasksLoaded && pastTasks.length === 0 ? (
            <p className="empty-state">
              <strong>No tasks on this day.</strong>
              Pick another date on the grid, or leave a note below.
            </p>
          ) : null}

          {showPastFilter ? (
            <div className="task-filter-row">
              <button
                type="button"
                className="waiting-filter"
                aria-pressed={waitingOnly}
                onClick={() =>
                  setWaitingOnlyDate((value) =>
                    value === activeDate ? null : activeDate,
                  )
                }
                title="Show only open tasks waiting on someone else"
              >
                Waiting on others ({openWaitingPast.length})
              </button>
            </div>
          ) : null}

          {pastTasksLoaded &&
          pastTasks.length > 0 &&
          waitingOnly &&
          visiblePastTasks.length === 0 ? (
            <p className="empty-state">
              <strong>No open tasks waiting on someone else.</strong>
              Complete or edit a task to change its waiting status.
            </p>
          ) : null}

          {visiblePastTasks.length > 0 ? (
            <ul
              className="task-list"
              aria-label={`Tasks for ${formatReadableDate(activeDate)}`}
            >
              {visiblePastTasks.map((task) => (
                <PastTaskRow
                  key={task.id}
                  task={task}
                  onExport={onExportTask}
                  interactive={pastInteractive}
                  pending={pastPendingIds.has(task.id)}
                  onToggle={onTogglePastTask}
                  onMove={onMoveTask}
                />
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <DayNoteEditor note={note} isToday={isToday} />
    </aside>
  );
}
