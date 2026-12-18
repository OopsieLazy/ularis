/**
 * TodayPanel — the hideable right-hand task list approved in ADR 0002.
 *
 * Contains everything needed for the daily loop without leaving the window:
 * - quick-add input (Enter adds; the button is there for mouse/touch users)
 * - today's tasks, oldest first, with a checkbox, click-to-edit title, delete
 * - a six-second Undo bar after deleting
 *
 * The component is deliberately presentational: all persistence and optimistic
 * state lives in `useTaskData`, so this file is easy to read and test.
 */
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import type { Task } from '../../data/types';
import { formatReadableDate } from '../heatmap/heatmap';

interface TodayPanelProps {
  /** Local date shown by the panel (`YYYY-MM-DD`). */
  todayIso: string;
  tasks: Task[];
  tasksLoaded: boolean;
  pendingIds: ReadonlySet<string>;
  undoTarget: Task | null;
  onAddTask: (title: string) => Promise<boolean>;
  onToggleTask: (task: Task) => void;
  onRenameTask: (id: string, title: string) => Promise<boolean>;
  onDeleteTask: (task: Task) => void;
  onUndoDelete: () => void;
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
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d="m3.5 8.4 3 3 6-6.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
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

/** One task row. Editing state is lifted to the panel so only one row edits. */
interface TaskRowProps {
  task: Task;
  isEditing: boolean;
  editTitle: string;
  isPending: boolean;
  onEditTitleChange: (value: string) => void;
  onStartEdit: (task: Task) => void;
  onSaveEdit: (event: FormEvent<HTMLFormElement>) => void;
  onCancelEdit: () => void;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
}

function TaskRow({
  task,
  isEditing,
  editTitle,
  isPending,
  onEditTitleChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onToggle,
  onDelete,
}: TaskRowProps) {
  const isComplete = task.completedAt !== null;

  function handleEditKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancelEdit();
    }
  }

  return (
    <li className={`task-row${isComplete ? ' is-complete' : ''}`}>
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

      {isEditing ? (
        <form className="task-edit-form" onSubmit={onSaveEdit}>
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
          <button type="submit" className="edit-save" aria-label="Save title">
            <CheckIcon />
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="task-title"
          onClick={() => onStartEdit(task)}
          title="Click to edit"
          aria-label={`Edit "${task.title}"`}
        >
          {task.title}
        </button>
      )}

      <button
        type="button"
        className="task-delete"
        onClick={() => onDelete(task)}
        aria-label={`Delete "${task.title}"`}
        title="Delete task"
      >
        <TrashIcon />
      </button>
    </li>
  );
}

export function TodayPanel({
  todayIso,
  tasks,
  tasksLoaded,
  pendingIds,
  undoTarget,
  onAddTask,
  onToggleTask,
  onRenameTask,
  onDeleteTask,
  onUndoDelete,
  onHide,
}: TodayPanelProps) {
  const [draft, setDraft] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const completedCount = tasks.filter((task) => task.completedAt !== null).length;
  const progressLabel =
    tasks.length === 0
      ? tasksLoaded
        ? 'no tasks yet'
        : 'loading…'
      : `${completedCount} of ${tasks.length} done`;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!title || isAdding) {
      return;
    }

    setIsAdding(true);
    const added = await onAddTask(title);
    setIsAdding(false);

    // Keep the typed text if saving failed so the user can retry.
    if (added) {
      setDraft('');
    }
  }

  function startEditing(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditTitle('');
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) {
      return;
    }
    const saved = await onRenameTask(editingId, editTitle);
    if (saved) {
      cancelEditing();
    }
  }

  function handleDelete(task: Task) {
    // Deleting the row currently being edited must also clear edit mode;
    // otherwise undoing the delete would restore the row mid-edit with stale text.
    if (editingId === task.id) {
      cancelEditing();
    }
    onDeleteTask(task);
  }

  return (
    <aside
      id="today-panel"
      className="task-panel"
      aria-labelledby="today-panel-title"
    >
      <header className="task-panel-header">
        <div className="task-panel-heading">
          <h2 id="today-panel-title">Today</h2>
          <p className="task-panel-subtitle">
            {formatReadableDate(todayIso)} · {progressLabel}
          </p>
        </div>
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

      <form className="quick-add" onSubmit={handleAdd}>
        <input
          type="text"
          className="quick-add-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a task for today…"
          aria-label="New task title"
          maxLength={200}
          autoFocus
          autoComplete="off"
          spellCheck
          // Only disable while initial data loads. Do NOT disable while
          // `isAdding`: disabling a focused input blurs it, forcing the user
          // to click again before typing their next task (caught in M1 smoke).
          disabled={!tasksLoaded}
        />
        <button
          type="submit"
          className="quick-add-button"
          disabled={!tasksLoaded || !draft.trim() || isAdding}
          aria-label="Add task"
          title="Add task"
        >
          <PlusIcon />
        </button>
      </form>

      <div
        className={`task-list-region${undoTarget ? ' has-undo' : ''}`}
        aria-live="polite"
      >
        {tasksLoaded && tasks.length === 0 ? (
          <p className="empty-state">
            <strong>Nothing here yet.</strong>
            Add one small thing to start the day.
          </p>
        ) : null}

        {tasks.length > 0 ? (
          <ul className="task-list">
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                isEditing={editingId === task.id}
                editTitle={editTitle}
                isPending={pendingIds.has(task.id)}
                onEditTitleChange={setEditTitle}
                onStartEdit={startEditing}
                onSaveEdit={handleSaveEdit}
                onCancelEdit={cancelEditing}
                onToggle={onToggleTask}
                onDelete={handleDelete}
              />
            ))}
          </ul>
        ) : null}
      </div>

      {undoTarget ? (
        <div className="undo-bar" role="status">
          <span className="undo-text">Task deleted.</span>
          <button type="button" className="undo-button" onClick={onUndoDelete}>
            Undo
          </button>
        </div>
      ) : null}
    </aside>
  );
}
