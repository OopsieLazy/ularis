/**
 * ConsistencyBoard — the Tasks tab's per-task consistency view.
 *
 * Each recurring task ("routine") gets a compact card with:
 * - its title (rename via pencil button),
 * - all-time completion rate and a schedule meta line ("Daily" or weekdays),
 * - rolling 30-day completion rate, current streak, and best streak,
 * - a mini contribution heatmap for the selected year (RoutineHeatmap).
 *
 * The toolbar's quick-add creates a routine starting today, with a weekday
 * picker (all days selected by default = daily); it shows up in Today only on
 * its scheduled days and can be checked off there like any other task.
 * Archiving is permanent and uses a two-step inline confirmation (no blocking
 * browser dialogs); archived cards move to the end, muted, with history intact.
 */
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import type { RoutineHeatmap } from '../../data/types';
import { RoutineHeatmap as RoutineHeatmapView } from './RoutineHeatmap';
import {
  ALL_WEEKDAYS,
  WEEKDAY_OPTIONS,
  formatWeekdaySchedule,
  toggleWeekday,
} from './schedule';

interface ConsistencyBoardProps {
  todayIso: string;
  /** `null` while loading for the active year. */
  heatmaps: RoutineHeatmap[] | null;
  onAddRoutine: (title: string, weekdays: readonly number[]) => Promise<boolean>;
  onRenameRoutine: (id: string, title: string) => Promise<boolean>;
  onArchiveRoutine: (id: string) => Promise<boolean>;
}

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
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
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

function EditIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="M9.6 3.6 12.4 6.4M3 13l.8-2.9 6.7-6.7c.4-.4 1-.4 1.4 0l.7.7c.4.4.4 1 0 1.4L5.9 12.2 3 13Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="M2.6 4.6h10.8v2.2H2.6zM3.5 6.8v5.2c0 .5.4.8.8.8h7.4c.4 0 .8-.3.8-.8V6.8M6.2 9h3.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface RoutineCardProps {
  heatmap: RoutineHeatmap;
  todayIso: string;
  onRename: (id: string, title: string) => Promise<boolean>;
  onArchive: (id: string) => Promise<boolean>;
}

function RoutineCard({ heatmap, todayIso, onRename, onArchive }: RoutineCardProps) {
  const { routine, stats } = heatmap;
  const isArchived = routine.archivedOn !== null;
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(routine.title);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [busy, setBusy] = useState(false);

  const titleId = `routine-title-${routine.id}`;
  const scheduleLabel = formatWeekdaySchedule(routine.weekdays);
  const meta =
    stats.scheduledDays === 0
      ? `${scheduleLabel} · no scheduled days yet`
      : `${scheduleLabel} · ${stats.consistencyPercent}% all-time (${stats.completedDays}/${stats.scheduledDays} days)`;

  const last30Percent =
    stats.last30ScheduledDays > 0
      ? Math.round((stats.last30CompletedDays * 100) / stats.last30ScheduledDays)
      : null;

  function startEditing() {
    setEditTitle(routine.title);
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setEditTitle(routine.title);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    const saved = await onRename(routine.id, editTitle);
    setBusy(false);
    if (saved) {
      setEditing(false);
    }
  }

  function handleEditKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  }

  async function handleArchive() {
    if (busy) {
      return;
    }
    setBusy(true);
    await onArchive(routine.id);
    setBusy(false);
    setConfirmArchive(false);
  }

  return (
    <article
      className={`routine-card${isArchived ? ' is-archived' : ''}`}
      aria-labelledby={titleId}
    >
      <header className="routine-card-header">
        <div className="routine-heading">
          {editing ? (
            <form className="routine-edit-form" onSubmit={handleSave}>
              <input
                type="text"
                className="routine-edit-input"
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                onKeyDown={handleEditKeys}
                onFocus={(event) => event.currentTarget.select()}
                maxLength={200}
                autoFocus
                aria-label="Edit recurring task title"
                title="Press Enter to save, Escape to cancel"
              />
              <button
                type="submit"
                className="edit-save"
                disabled={busy}
                aria-label="Save title"
              >
                <CheckIcon />
              </button>
            </form>
          ) : (
            <h3 id={titleId} className="routine-title">
              {routine.title}
              {isArchived ? <span className="routine-archived-badge">Archived</span> : null}
            </h3>
          )}
          <p className="routine-meta">{meta}</p>
        </div>

        {!isArchived && !editing ? (
          <div className="routine-actions">
            <button
              type="button"
              className="routine-action"
              onClick={startEditing}
              aria-label={`Rename "${routine.title}"`}
              title="Rename recurring task"
            >
              <EditIcon />
            </button>
            <button
              type="button"
              className="routine-action"
              onClick={() => setConfirmArchive(true)}
              aria-label={`Archive "${routine.title}"`}
              title="Stop tracking from today onward"
            >
              <ArchiveIcon />
            </button>
          </div>
        ) : null}
      </header>

      {confirmArchive && !isArchived ? (
        <div className="routine-confirm" role="group" aria-label="Confirm archive">
          <span>Stop tracking future days? History stays visible.</span>
          <span className="routine-confirm-actions">
            <button
              type="button"
              className="routine-confirm-yes"
              onClick={() => {
                void handleArchive();
              }}
              disabled={busy}
            >
              Archive
            </button>
            <button
              type="button"
              className="routine-confirm-no"
              onClick={() => setConfirmArchive(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </span>
        </div>
      ) : null}

      <dl className="routine-stats">
        <div>
          <dt>Last 30 days</dt>
          <dd>
            {last30Percent === null ? (
              '—'
            ) : (
              <>
                {last30Percent}%{' '}
                <span className="routine-stat-sub">
                  {stats.last30CompletedDays}/{stats.last30ScheduledDays}
                </span>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Current streak</dt>
          <dd>
            {isArchived
              ? '—'
              : `${stats.currentStreak} ${stats.currentStreak === 1 ? 'day' : 'days'}`}
          </dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{`${stats.bestStreak} ${stats.bestStreak === 1 ? 'day' : 'days'}`}</dd>
        </div>
      </dl>

      <RoutineHeatmapView heatmap={heatmap} todayIso={todayIso} />
    </article>
  );
}

export function ConsistencyBoard({
  todayIso,
  heatmaps,
  onAddRoutine,
  onRenameRoutine,
  onArchiveRoutine,
}: ConsistencyBoardProps) {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([
    ...ALL_WEEKDAYS,
  ]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!title || adding || selectedWeekdays.length === 0) {
      return;
    }
    setAdding(true);
    const added = await onAddRoutine(title, selectedWeekdays);
    setAdding(false);
    if (added) {
      setDraft('');
      setSelectedWeekdays([...ALL_WEEKDAYS]);
    }
  }

  return (
    <section className="consistency-board" aria-labelledby="consistency-heading">
      <header className="consistency-toolbar">
        <div className="consistency-heading">
          <h2 id="consistency-heading">Recurring tasks</h2>
          <p>One consistency grid per recurring task. Green means done.</p>
        </div>
        <form className="routine-add" onSubmit={handleAdd}>
          <input
            type="text"
            className="routine-add-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add a recurring task to track…"
            aria-label="New recurring task title"
            maxLength={200}
            autoComplete="off"
            spellCheck
          />
          <div className="weekday-picker" role="group" aria-label="Days scheduled">
            {WEEKDAY_OPTIONS.map((option) => {
              const selected = selectedWeekdays.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  className="weekday-option"
                  aria-pressed={selected}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() =>
                    setSelectedWeekdays((previous) =>
                      toggleWeekday(previous, option.value),
                    )
                  }
                >
                  {option.short}
                </button>
              );
            })}
          </div>
          <button
            type="submit"
            className="routine-add-button"
            disabled={!draft.trim() || adding || selectedWeekdays.length === 0}
            aria-label="Add recurring task"
            title="Add recurring task"
          >
            <PlusIcon />
          </button>
        </form>
      </header>

      {heatmaps === null ? (
        <p className="board-loading">Loading recurring tasks…</p>
      ) : heatmaps.length === 0 ? (
        <div className="board-empty">
          <strong>No recurring tasks yet.</strong>
          <span>
            Add one above, pick its days, and it will appear in Today only on
            those days. Check it off to turn each scheduled day&apos;s square
            green and watch your streaks grow.
          </span>
        </div>
      ) : (
        <div className="routine-grid">
          {heatmaps.map((heatmap) => (
            <RoutineCard
              key={heatmap.routine.id}
              heatmap={heatmap}
              todayIso={todayIso}
              onRename={onRenameRoutine}
              onArchive={onArchiveRoutine}
            />
          ))}
        </div>
      )}
    </section>
  );
}
