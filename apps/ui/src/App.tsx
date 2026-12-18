/**
 * App — the compact Tabular shell (Milestone 2).
 *
 * Layout (ADR 0002/0003): header with brand, year switcher, and Today-panel
 * toggle; below it the heatmap card (always visible, hero) and — when open —
 * the right-hand Day panel. The panel shows Today's interactive task list and
 * daily note by default, or a read-only task list + note for any day selected
 * from the heatmap. The desktop window is 1140 × 420 while the panel is open
 * and returns to the compact 820 × 304 heatmap-only size when hidden.
 *
 * Date state:
 * - `useToday` tracks the local calendar day and rolls over at midnight.
 * - `pickedDate === null` means "follow Today"; a non-null value is an
 *   explicitly selected day. That means midnight rollover automatically moves
 *   the Today view (and its tasks, note, and heatmap highlight) to the new day,
 *   while an explicitly opened past day stays put.
 * - `viewedYear === null` follows the current year; arrow navigation pins an
 *   explicit year.
 */
import { useCallback, useMemo, useState } from 'react';
import {
  createBackend,
  type TaskBackend,
} from './data/backend';
import {
  // NOTE: the component file is deliberately not named `Heatmap.tsx`. Next to
  // `heatmap.ts` that differs only in casing, which breaks on Windows/macOS.
  ContributionHeatmap,
} from './features/heatmap/ContributionHeatmap';
import {
  HEAT_LEVELS,
  buildHeatmapWeeks,
  countActiveDays,
  countCompleted,
  levelForCompleted,
  type HeatmapDay,
} from './features/heatmap/heatmap';
import { DayPanel } from './features/tasks/DayPanel';
import { useDayNote } from './features/tasks/useDayNote';
import { usePastDayTasks } from './features/tasks/usePastDayTasks';
import { useTaskData } from './features/tasks/useTaskData';
import { useToday } from './features/time/useToday';

/** Reasonable navigation range for the heatmap; real limits come with sync. */
const EARLIEST_YEAR = 2000;
const LATEST_YEAR = 2100;

/**
 * One transport per page load. Tauri is detected before React mounts, so this
 * never switches mid-session.
 */
const defaultBackend = createBackend();

/**
 * Brand mark: a tiny 3×3 contribution grid using the same green palette as
 * the heatmap. Decorative, so assistive tech ignores it and reads the heading.
 */
function BrandMark() {
  const cells: ReadonlyArray<{ x: number; y: number; level: number }> = [
    { x: 1, y: 1, level: 2 },
    { x: 10.25, y: 1, level: 4 },
    { x: 19.5, y: 1, level: 1 },
    { x: 1, y: 10.25, level: 3 },
    { x: 10.25, y: 10.25, level: 0 },
    { x: 19.5, y: 10.25, level: 2 },
    { x: 1, y: 19.5, level: 1 },
    { x: 10.25, y: 19.5, level: 3 },
    { x: 19.5, y: 19.5, level: 4 },
  ];

  return (
    <svg
      className="brand-mark"
      viewBox="0 0 28 28"
      width="28"
      height="28"
      aria-hidden="true"
      focusable="false"
    >
      {cells.map(({ x, y, level }) => (
        <rect
          key={`${x}-${y}`}
          data-level={level}
          x={x}
          y={y}
          width="7.5"
          height="7.5"
          rx="2"
        />
      ))}
    </svg>
  );
}

/** Small chevron used by the year navigation buttons. */
function Chevron({ direction }: { direction: 'left' | 'right' }) {
  const path =
    direction === 'left' ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5';

  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bullet-list glyph for the Today panel toggle. */
function ListIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="15"
      height="15"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5.5 4.25h7M5.5 8h7M5.5 11.75h7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="2.9" cy="4.25" r="1" fill="currentColor" />
      <circle cx="2.9" cy="8" r="1" fill="currentColor" />
      <circle cx="2.9" cy="11.75" r="1" fill="currentColor" />
    </svg>
  );
}

interface AppProps {
  /** Override the runtime transport, used by tests. */
  backend?: TaskBackend;
}

export default function App({ backend = defaultBackend }: AppProps = {}) {
  // Local calendar day, rolled over automatically at midnight (see useToday).
  const { todayIso, currentYear } = useToday();

  // `null` = follow Today; a string = an explicitly selected day.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  // `null` = follow the current year; a number = user navigated to a year.
  const [viewedYear, setViewedYear] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  const activeDate = pickedDate ?? todayIso;
  const year = viewedYear ?? currentYear;

  const {
    tasks,
    tasksLoaded,
    summaries,
    error,
    pendingIds,
    undoTarget,
    dismissError,
    reportError,
    addTask,
    toggleTask,
    updateTaskTitle,
    deleteTask,
    undoDelete,
  } = useTaskData(backend, todayIso, year);

  const pastDay = usePastDayTasks(backend, activeDate, todayIso, reportError);
  const note = useDayNote(backend, activeDate);
  const { flush: flushNote } = note;

  // Convert core DaySummary rows into heatmap cells. While viewing the current
  // year, today's square is merged from the live task list so checking a task
  // recolours it immediately without refetching.
  const heatmapDays = useMemo<HeatmapDay[]>(() => {
    const loadedDays: HeatmapDay[] = (summaries ?? []).map((summary) => ({
      date: summary.date,
      completed: summary.completed,
      level: summary.heatLevel,
    }));

    if (year !== currentYear || !tasksLoaded) {
      return loadedDays;
    }

    const completedToday = tasks.filter(
      (task) => task.completedAt !== null,
    ).length;

    return [
      ...loadedDays.filter((day) => day.date !== todayIso),
      {
        date: todayIso,
        completed: completedToday,
        level: levelForCompleted(completedToday),
      },
    ];
  }, [summaries, year, currentYear, tasksLoaded, tasks, todayIso]);

  const weeks = useMemo(
    () => buildHeatmapWeeks(year, heatmapDays),
    [year, heatmapDays],
  );
  const totalCompleted = useMemo(() => countCompleted(weeks), [weeks]);
  const activeDays = useMemo(() => countActiveDays(weeks), [weeks]);

  const completedToday = tasks.filter(
    (task) => task.completedAt !== null,
  ).length;

  /** Open the panel (if needed). Window resizing is cosmetic (ADR 0002). */
  const openPanel = useCallback(() => {
    setPanelOpen(true);
    void backend.setTaskPanelOpen(true).catch(() => undefined);
  }, [backend]);

  /**
   * Hide the panel, persist any unsaved note, and return the panel to its
   * Today view so reopening always starts from today.
   */
  const closePanel = useCallback(() => {
    void flushNote();
    setPickedDate(null);
    setPanelOpen(false);
    void backend.setTaskPanelOpen(false).catch(() => undefined);
  }, [backend, flushNote]);

  const handleTogglePanel = useCallback(() => {
    if (panelOpen) {
      closePanel();
    } else {
      openPanel();
    }
  }, [closePanel, openPanel, panelOpen]);

  /** Open the day panel for a clicked/activated heatmap day. */
  const handleSelectDay = useCallback(
    (date: string) => {
      const nextPicked = date === todayIso ? null : date;
      if (nextPicked !== pickedDate) {
        // Persist the note for the day we are leaving before switching keys.
        void flushNote();
        setPickedDate(nextPicked);
      }
      if (!panelOpen) {
        openPanel();
      }
    },
    [flushNote, openPanel, panelOpen, pickedDate, todayIso],
  );

  const handleBackToToday = useCallback(() => {
    if (pickedDate !== null) {
      void flushNote();
      setPickedDate(null);
    }
  }, [flushNote, pickedDate]);

  const handleShiftYear = useCallback(
    (delta: number) => {
      const nextYear = Math.min(
        LATEST_YEAR,
        Math.max(EARLIEST_YEAR, year + delta),
      );
      if (nextYear === year) {
        return;
      }
      if (pickedDate !== null) {
        void flushNote();
        setPickedDate(null);
      }
      // Returning to the current year restores "follow today's year" so a
      // midnight rollover across New Year still advances the heatmap.
      setViewedYear(nextYear === currentYear ? null : nextYear);
    },
    [currentYear, flushNote, pickedDate, year],
  );

  const isFirstYear = year <= EARLIEST_YEAR;
  const isLastYear = year >= LATEST_YEAR;

  let todayStat;
  if (year !== currentYear) {
    todayStat = (
      <>
        {year}: <strong>{totalCompleted} {totalCompleted === 1 ? 'task' : 'tasks'}</strong>{' '}
        across {activeDays} {activeDays === 1 ? 'active day' : 'active days'}
      </>
    );
  } else if (!tasksLoaded) {
    todayStat = (
      <>
        Today: <strong>loading…</strong>
      </>
    );
  } else if (tasks.length === 0) {
    todayStat = (
      <>
        Today: <strong>no tasks yet</strong>
      </>
    );
  } else {
    const noun = tasks.length === 1 ? 'task' : 'tasks';
    todayStat =
      completedToday === tasks.length ? (
        <>
          Today: <strong>all {tasks.length} {noun} done</strong>
        </>
      ) : (
        <>
          Today:{' '}
          <strong>
            {completedToday} of {tasks.length} {noun} done
          </strong>
        </>
      );
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <BrandMark />
          <div className="brand-copy">
            <h1>Tabular</h1>
            <p>Small wins, one square at a time.</p>
          </div>
        </div>

        <div className="header-actions">
          {backend.mode === 'demo' ? (
            <span
              className="mode-badge"
              title="Browser demo: tasks and notes live only in this tab and are not saved. Run the desktop app for real local storage."
            >
              Demo · not saved
            </span>
          ) : null}

          <div className="year-nav" role="group" aria-label="Choose year">
            <button
              type="button"
              className="icon-button"
              onClick={() => handleShiftYear(-1)}
              disabled={isFirstYear}
              aria-label="Previous year"
            >
              <Chevron direction="left" />
            </button>
            <span className="year-label" aria-live="polite">
              {year}
            </span>
            <button
              type="button"
              className="icon-button"
              onClick={() => handleShiftYear(1)}
              disabled={isLastYear}
              aria-label="Next year"
            >
              <Chevron direction="right" />
            </button>
          </div>

          <button
            type="button"
            className="panel-toggle"
            aria-pressed={panelOpen}
            aria-controls={panelOpen ? 'today-panel' : undefined}
            onClick={handleTogglePanel}
            title={panelOpen ? 'Hide the day panel' : 'Show today and notes'}
          >
            <ListIcon />
            <span>Today</span>
          </button>
        </div>
      </header>

      <main className="app-main">
        {error ? (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="error-dismiss"
              onClick={dismissError}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <div
          className={`workspace${panelOpen ? ' workspace--panel-open' : ''}`}
        >
          <section
            className="heatmap-card"
            aria-label={`Consistency for ${year}`}
          >
            <ContributionHeatmap
              year={year}
              weeks={weeks}
              highlightDate={year === currentYear ? todayIso : undefined}
              selectedDate={activeDate}
              onSelectDay={handleSelectDay}
            />

            <footer className="heatmap-footer">
              <p className="today-stat">
                <span className="today-dot" aria-hidden="true" />
                <span>{todayStat}</span>
              </p>

              <div
                className="heatmap-legend"
                role="img"
                aria-label="Legend: lighter to darker green means fewer to more completed tasks"
              >
                <span className="legend-label" aria-hidden="true">
                  Less
                </span>
                {HEAT_LEVELS.map((level) => (
                  <span
                    key={level}
                    className="legend-cell"
                    data-level={level}
                    aria-hidden="true"
                  />
                ))}
                <span className="legend-label" aria-hidden="true">
                  More
                </span>
              </div>
            </footer>
          </section>

          {panelOpen ? (
            <DayPanel
              todayIso={todayIso}
              activeDate={activeDate}
              tasks={tasks}
              tasksLoaded={tasksLoaded}
              pendingIds={pendingIds}
              undoTarget={undoTarget}
              onAddTask={addTask}
              onToggleTask={(task) => {
                void toggleTask(task);
              }}
              onRenameTask={updateTaskTitle}
              onDeleteTask={(task) => {
                void deleteTask(task);
              }}
              onUndoDelete={() => {
                void undoDelete();
              }}
              pastTasks={pastDay.tasks}
              pastTasksLoaded={pastDay.loaded}
              note={note}
              onBackToToday={handleBackToToday}
              onHide={closePanel}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
}
