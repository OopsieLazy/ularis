/**
 * App — the compact Tabular shell.
 *
 * Layout (ADR 0002): a header with brand, year switcher, and Today-panel
 * toggle; below it the heatmap card (always visible, hero) and — when toggled
 * open — the right-hand Today panel. The desktop shell widens its window while
 * the panel is open and returns to 820 × 304 when it is hidden.
 *
 * Data flows through `useTaskData` and a `TaskBackend`:
 * - desktop (Tauri) → real local SQLite;
 * - plain browser / tests → in-memory demo, clearly badged "Demo · not saved".
 */
import { useCallback, useMemo, useState } from 'react';
import {
  createBackend,
  type TaskBackend,
} from './data/backend';
import {
  // NOTE: the component file is deliberately not named `Heatmap.tsx`. Next to
  // `heatmap.ts` that differs only in casing, which breaks on Windows/macOS.
  Heatmap,
} from './features/heatmap/ContributionHeatmap';
import {
  HEAT_LEVELS,
  buildHeatmapWeeks,
  countActiveDays,
  countCompleted,
  levelForCompleted,
  toLocalIsoDate,
  type HeatmapDay,
} from './features/heatmap/heatmap';
import { TodayPanel } from './features/tasks/TodayPanel';
import { useTaskData } from './features/tasks/useTaskData';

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
  // Captured once when the app opens. Midnight rollover in a long-running
  // window is scoped to Milestone 2; a fixed "today" is fine for M1.
  const [today] = useState(() => new Date());
  const currentYear = today.getFullYear();
  const todayIso = toLocalIsoDate(today);
  const [year, setYear] = useState(currentYear);
  const [panelOpen, setPanelOpen] = useState(true);

  const {
    tasks,
    tasksLoaded,
    summaries,
    error,
    pendingIds,
    undoTarget,
    dismissError,
    addTask,
    toggleTask,
    updateTaskTitle,
    deleteTask,
    undoDelete,
  } = useTaskData(backend, todayIso, year);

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

  const setPanelVisibility = useCallback(
    (open: boolean) => {
      setPanelOpen(open);
      // Window resizing is cosmetic (ADR 0002): if it fails, the panel still
      // opens or closes in the current window, so there is nothing to report.
      void backend.setTaskPanelOpen(open).catch(() => undefined);
    },
    [backend],
  );

  const handleTogglePanel = useCallback(() => {
    setPanelVisibility(!panelOpen);
  }, [panelOpen, setPanelVisibility]);

  const handleHidePanel = useCallback(() => {
    setPanelVisibility(false);
  }, [setPanelVisibility]);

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
              title="Browser demo: tasks live only in this tab and are not saved. Run the desktop app for real local storage."
            >
              Demo · not saved
            </span>
          ) : null}

          <div className="year-nav" role="group" aria-label="Choose year">
            <button
              type="button"
              className="icon-button"
              onClick={() =>
                setYear((value) => Math.max(EARLIEST_YEAR, value - 1))
              }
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
              onClick={() =>
                setYear((value) => Math.min(LATEST_YEAR, value + 1))
              }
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
            <Heatmap
              year={year}
              weeks={weeks}
              highlightDate={year === currentYear ? todayIso : undefined}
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
            <TodayPanel
              todayIso={todayIso}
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
              onHide={handleHidePanel}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
}
