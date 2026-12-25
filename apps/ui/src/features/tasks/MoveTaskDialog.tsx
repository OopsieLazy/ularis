/**
 * Move a one-off task to another day (M4.5 phase 2 transfer ability).
 *
 * Lazy-loaded from App so this modal stays out of the initial bundle. The
 * backend/core rejects routine occurrences; the UI only offers Move on
 * one-off tasks. Moving preserves title, notes, completion state, and created
 * time, and refreshes today/past lists + heatmap summaries.
 */
import { useRef, useState, type FormEvent } from 'react';
import { toUserMessage } from '../../data/backend';
import type { Task } from '../../data/types';
import { addDaysIso, formatReadableDate } from '../heatmap/heatmap';
import { useModalFocus } from '../a11y/modalFocus';

export default function MoveTaskDialog({
  task,
  todayIso,
  onClose,
  onMove,
}: {
  task: Task;
  todayIso: string;
  onClose: () => void;
  onMove: (newDate: string) => Promise<void>;
}) {
  const tomorrow = addDaysIso(todayIso, 1) ?? todayIso;
  const [date, setDate] = useState(
    task.taskDate < todayIso
      ? todayIso
      : task.taskDate === todayIso
        ? tomorrow
        : todayIso,
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(dialogRef, onClose, {
    closeDisabled: busy,
    returnFocusSelector: '.quick-add-input',
  });

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) {
      return;
    }
    if (!date || date < todayIso) {
      setError('Choose today or a future day.');
      return;
    }
    if (date === task.taskDate) {
      setError('Choose a different day.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onMove(date);
      onClose();
    } catch (moveError: unknown) {
      setError(toUserMessage(moveError, 'Could not move that task.'));
      setBusy(false);
    }
  }

  return (
    <div
      className="phone-host-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="phone-host-dialog move-task-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-task-title"
      >
        <header className="phone-host-header">
          <h2 id="move-task-title">Move task</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close move task dialog"
            title="Close"
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
              <path
                d="m4 4 8 8M12 4l-8 8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <p className="phone-host-copy">
          Move “{task.title}” from {formatReadableDate(task.taskDate)} to another
          day. Its title, notes, and completion state stay with the task.
        </p>
        {error ? (
          <p className="sync-error" role="alert">
            {error}
          </p>
        ) : null}
        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <label className="phone-host-token-label" htmlFor="move-task-date">
            New day
          </label>
          <input
            id="move-task-date"
            className="sync-input"
            type="date"
            min={todayIso}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            data-autofocus
          />
          <p className="phone-host-hint">
            Recurring task occurrences stay on their scheduled days.
          </p>
          <div className="phone-host-actions">
            <button
              type="submit"
              className="phone-host-copy sync-primary"
              disabled={busy}
            >
              {busy ? 'Moving…' : 'Move task'}
            </button>
            <button
              type="button"
              className="phone-host-close"
              disabled={busy}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
