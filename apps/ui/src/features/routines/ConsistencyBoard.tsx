/**
 * ConsistencyBoard — the Tasks tab's per-task consistency view.
 *
 * Each recurring task ("routine") gets a compact card with:
 * - its title (rename via pencil button; scheduled weekdays editable inline),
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
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { RoutineHeatmap } from '../../data/types';
import { RoutineHeatmap as RoutineHeatmapView } from './RoutineHeatmap';
import {
  ALL_WEEKDAYS,
  REPEAT_OPTIONS,
  WEEKDAY_OPTIONS,
  endDateForRepeatPreset,
  formatShortDate,
  formatWeekdaySchedule,
  hasScheduledOccurrence,
  toggleWeekday,
  type RepeatPreset,
} from './schedule';

interface ConsistencyBoardProps {
  todayIso: string;
  /** `null` while loading for the active year. */
  heatmaps: RoutineHeatmap[] | null;
  onAddRoutine: (
    title: string,
    weekdays: readonly number[],
    endDate?: string,
  ) => Promise<boolean>;
  onRenameRoutine: (id: string, title: string) => Promise<boolean>;
  onArchiveRoutine: (id: string) => Promise<boolean>;
  onUpdateSchedule: (
    id: string,
    weekdays: readonly number[],
  ) => Promise<boolean>;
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

function ScheduleIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        d="M2.9 4.4h10.2v8.3H2.9zM2.9 6.8h10.2M5.4 2.8v2.3M10.6 2.8v2.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface WeekdayPickerProps {
  selected: readonly number[];
  onToggle: (day: number) => void;
  ariaLabel: string;
  autoFocusFirst?: boolean;
}

/** Compact Mon–Sun pill picker shared by quick-add and schedule editing. */
function WeekdayPicker({
  selected,
  onToggle,
  ariaLabel,
  autoFocusFirst = false,
}: WeekdayPickerProps) {
  return (
    <div className="weekday-picker" role="group" aria-label={ariaLabel}>
      {WEEKDAY_OPTIONS.map((option, index) => {
        const isSelected = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            className="weekday-option"
            aria-pressed={isSelected}
            aria-label={option.label}
            title={option.label}
            autoFocus={autoFocusFirst && index === 0}
            onClick={() => onToggle(option.value)}
          >
            {option.short}
          </button>
        );
      })}
    </div>
  );
}

interface RoutineCardProps {
  heatmap: RoutineHeatmap;
  todayIso: string;
  onRename: (id: string, title: string) => Promise<boolean>;
  onArchive: (id: string) => Promise<boolean>;
  onUpdateSchedule: (
    id: string,
    weekdays: readonly number[],
  ) => Promise<boolean>;
}

function RoutineCard({
  heatmap,
  todayIso,
  onRename,
  onArchive,
  onUpdateSchedule,
}: RoutineCardProps) {
  const { routine, stats } = heatmap;
  const isArchived = routine.archivedOn !== null;
  const isEnded =
    !isArchived && routine.endDate !== null && routine.endDate < todayIso;
  const isInactive = isArchived || isEnded;
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(routine.title);
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [scheduleDays, setScheduleDays] = useState<number[]>([
    ...routine.weekdays,
  ]);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [busy, setBusy] = useState(false);
  const renameButtonRef = useRef<HTMLButtonElement | null>(null);
  const scheduleButtonRef = useRef<HTMLButtonElement | null>(null);
  const archiveButtonRef = useRef<HTMLButtonElement | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const pendingFocusRef = useRef<'rename' | 'schedule' | 'archive' | 'archived' | null>(
    null,
  );

  useEffect(() => {
    if (confirmArchive) {
      confirmCancelRef.current?.focus({ preventScroll: true });
      return;
    }
    const pending = pendingFocusRef.current;
    if (!pending) {
      return;
    }
    if (pending === 'rename' && !editing && !isArchived) {
      pendingFocusRef.current = null;
      renameButtonRef.current?.focus({ preventScroll: true });
    } else if (pending === 'schedule' && !editingSchedule && !isArchived) {
      pendingFocusRef.current = null;
      scheduleButtonRef.current?.focus({ preventScroll: true });
    } else if (pending === 'archive' && !isArchived) {
      pendingFocusRef.current = null;
      archiveButtonRef.current?.focus({ preventScroll: true });
    } else if (pending === 'archived' && isArchived) {
      pendingFocusRef.current = null;
      titleRef.current?.focus({ preventScroll: true });
    }
  }, [confirmArchive, editing, editingSchedule, isArchived]);

  const titleId = `routine-title-${routine.id}`;
  const scheduleLabel = formatWeekdaySchedule(routine.weekdays);
  const endLabel =
    routine.endDate === null
      ? ''
      : ` · ${isEnded ? 'ended' : 'ends'} ${formatShortDate(routine.endDate)}`;
  const meta =
    stats.scheduledDays === 0
      ? `${scheduleLabel}${endLabel} · no scheduled days yet`
      : `${scheduleLabel}${endLabel} · ${stats.consistencyPercent}% all-time (${stats.completedDays}/${stats.scheduledDays} days)`;

  const last30Percent =
    stats.last30ScheduledDays > 0
      ? Math.round((stats.last30CompletedDays * 100) / stats.last30ScheduledDays)
      : null;

  function startEditing() {
    setEditTitle(routine.title);
    setEditing(true);
  }

  function cancelEditing() {
    pendingFocusRef.current = 'rename';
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
      pendingFocusRef.current = 'rename';
      setEditing(false);
    }
  }

  function handleEditKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  }

  function startEditingSchedule() {
    setScheduleDays([...routine.weekdays]);
    setEditingSchedule(true);
  }

  function cancelEditingSchedule() {
    if (busy) {
      return;
    }
    pendingFocusRef.current = 'schedule';
    setEditingSchedule(false);
    setScheduleDays([...routine.weekdays]);
  }

  async function handleSaveSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || scheduleDays.length === 0) {
      return;
    }
    const unchanged =
      scheduleDays.length === routine.weekdays.length &&
      scheduleDays.every((day) => routine.weekdays.includes(day));
    if (unchanged) {
      pendingFocusRef.current = 'schedule';
      setEditingSchedule(false);
      return;
    }
    setBusy(true);
    const saved = await onUpdateSchedule(routine.id, scheduleDays);
    setBusy(false);
    if (saved) {
      pendingFocusRef.current = 'schedule';
      setEditingSchedule(false);
    }
  }

  function handleScheduleKeys(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditingSchedule();
    }
  }

  async function handleArchive() {
    if (busy) {
      return;
    }
    setBusy(true);
    await onArchive(routine.id);
    setBusy(false);
    pendingFocusRef.current = 'archived';
    setConfirmArchive(false);
  }

  function cancelArchiveConfirm() {
    if (busy) {
      return;
    }
    pendingFocusRef.current = 'archive';
    setConfirmArchive(false);
  }

  return (
    <article
      className={`routine-card${isInactive ? ' is-archived' : ''}`}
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
            <h3 id={titleId} className="routine-title" ref={titleRef} tabIndex={-1}>
              {routine.title}
              {isArchived ? (
                <span className="routine-archived-badge">Archived</span>
              ) : isEnded ? (
                <span className="routine-archived-badge">Ended</span>
              ) : null}
            </h3>
          )}
          <p className="routine-meta">{meta}</p>
        </div>

        {!isInactive && !editing && !editingSchedule ? (
          <div className="routine-actions">
            <button
              ref={renameButtonRef}
              type="button"
              className="routine-action"
              onClick={startEditing}
              aria-label={`Rename "${routine.title}"`}
              title="Rename recurring task"
            >
              <EditIcon />
            </button>
            <button
              ref={scheduleButtonRef}
              type="button"
              className="routine-action"
              onClick={startEditingSchedule}
              aria-label={`Edit schedule for "${routine.title}"`}
              title="Edit scheduled days"
            >
              <ScheduleIcon />
            </button>
            <button
              ref={archiveButtonRef}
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

      {editingSchedule && !isInactive ? (
        <form
          className="routine-schedule-form"
          onSubmit={handleSaveSchedule}
          onKeyDown={handleScheduleKeys}
          aria-label={`Schedule for "${routine.title}"`}
        >
          <WeekdayPicker
            selected={scheduleDays}
            onToggle={(day) =>
              setScheduleDays((previous) => toggleWeekday(previous, day))
            }
            ariaLabel={`Scheduled days for "${routine.title}"`}
            autoFocusFirst
          />
          <div className="routine-schedule-actions">
            <button
              type="submit"
              className="edit-save"
              disabled={busy || scheduleDays.length === 0}
              aria-label="Save schedule"
              title="Save schedule"
            >
              <CheckIcon />
            </button>
            <button
              type="button"
              className="routine-confirm-no"
              onClick={cancelEditingSchedule}
              disabled={busy}
              aria-label="Cancel schedule edit"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {confirmArchive && !isInactive ? (
        <div
          className="routine-confirm"
          role="group"
          aria-label="Confirm archive"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              cancelArchiveConfirm();
            }
          }}
        >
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
              ref={confirmCancelRef}
              type="button"
              className="routine-confirm-no"
              onClick={cancelArchiveConfirm}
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
            {isInactive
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
  onUpdateSchedule,
}: ConsistencyBoardProps) {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([
    ...ALL_WEEKDAYS,
  ]);
  const [repeatPreset, setRepeatPreset] = useState<RepeatPreset>('ongoing');
  const [customEndDate, setCustomEndDate] = useState('');

  const computedEndDate =
    repeatPreset === 'custom'
      ? customEndDate
      : endDateForRepeatPreset(repeatPreset, todayIso);
  const customDateInvalid =
    repeatPreset === 'custom' &&
    (customEndDate === '' || customEndDate < todayIso);
  const windowHasOccurrence =
    !customDateInvalid &&
    (computedEndDate === null ||
      (computedEndDate !== null &&
        hasScheduledOccurrence(selectedWeekdays, todayIso, computedEndDate)));
  const canAdd =
    Boolean(draft.trim()) &&
    !adding &&
    selectedWeekdays.length > 0 &&
    !customDateInvalid &&
    windowHasOccurrence;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!canAdd) {
      return;
    }
    setAdding(true);
    const added = await onAddRoutine(
      title,
      selectedWeekdays,
      computedEndDate ?? undefined,
    );
    setAdding(false);
    if (added) {
      setDraft('');
      setSelectedWeekdays([...ALL_WEEKDAYS]);
      setRepeatPreset('ongoing');
      setCustomEndDate('');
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
          <WeekdayPicker
            selected={selectedWeekdays}
            onToggle={(day) =>
              setSelectedWeekdays((previous) => toggleWeekday(previous, day))
            }
            ariaLabel="Days scheduled"
          />
          <label className="routine-repeat">
            <span className="routine-repeat-label">Repeat</span>
            <select
              className="routine-repeat-select"
              aria-label="Repeat duration"
              title="How long this recurring task should run"
              value={repeatPreset}
              onChange={(event) =>
                setRepeatPreset(event.target.value as RepeatPreset)
              }
            >
              {REPEAT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {repeatPreset === 'custom' ? (
            <input
              type="date"
              className="routine-end-input"
              aria-label="End date"
              title="Last scheduled day (inclusive)"
              min={todayIso}
              value={customEndDate}
              onChange={(event) => setCustomEndDate(event.target.value)}
            />
          ) : null}
          <button
            type="submit"
            className="routine-add-button"
            disabled={!canAdd}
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
            Add one above, pick its days, and choose how long it repeats
            (ongoing or a short plan like 1 week). It appears in Today only on
            its scheduled days — check it off to turn each day&apos;s square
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
              onUpdateSchedule={onUpdateSchedule}
            />
          ))}
        </div>
      )}
    </section>
  );
}
