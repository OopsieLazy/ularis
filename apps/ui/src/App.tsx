/**
 * App: the compact application shell.
 *
 * Milestone 0 shows the real layout (header + heatmap + legend) filled with
 * deterministic preview data. Milestone 1 replaces the preview with real
 * tasks, adds quick-add and today's list, and keeps this same visual frame.
 */
import { useMemo, useState } from 'react';
import { createPreviewDays } from './data/preview';
// NOTE: the component file is deliberately not named `Heatmap.tsx`. Next to
// `heatmap.ts` that differs only in casing, which breaks on Windows/macOS.
import { Heatmap } from './features/heatmap/ContributionHeatmap';
import {
  HEAT_LEVELS,
  buildHeatmapWeeks,
  countActiveDays,
  countCompleted,
  toLocalIsoDate,
} from './features/heatmap/heatmap';

/** Reasonable navigation range for the preview; real limits come with sync. */
const EARLIEST_YEAR = 2000;
const LATEST_YEAR = 2100;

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

export default function App() {
  // Captured once when the app opens. A long-running window will need a
  // midnight rollover in Milestone 1; a fixed "today" is fine for the preview.
  const [today] = useState(() => new Date());
  const currentYear = today.getFullYear();
  const todayIso = toLocalIsoDate(today);
  const [year, setYear] = useState(currentYear);

  const days = useMemo(
    () => createPreviewDays(year, year === currentYear ? todayIso : undefined),
    [year, currentYear, todayIso],
  );
  const weeks = useMemo(() => buildHeatmapWeeks(year, days), [year, days]);
  const totalCompleted = useMemo(() => countCompleted(weeks), [weeks]);
  const activeDays = useMemo(() => countActiveDays(weeks), [weeks]);

  const todayInPreview =
    year === currentYear
      ? days.find((day) => day.date === todayIso)
      : undefined;

  const isFirstYear = year <= EARLIEST_YEAR;
  const isLastYear = year >= LATEST_YEAR;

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
          <span
            className="preview-badge"
            title="Scaffold preview data. Real entries arrive in Milestone 1."
          >
            Preview data
          </span>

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
        </div>
      </header>

      <main className="app-main">
        <section className="heatmap-card" aria-label={`Consistency for ${year}`}>
          <Heatmap
            year={year}
            weeks={weeks}
            highlightDate={year === currentYear ? todayIso : undefined}
          />

          <footer className="heatmap-footer">
            <p className="today-stat">
              <span className="today-dot" aria-hidden="true" />
              {todayInPreview ? (
                <span>
                  Today in preview:{' '}
                  <strong>
                    {todayInPreview.completed}{' '}
                    {todayInPreview.completed === 1 ? 'task' : 'tasks'}
                  </strong>{' '}
                  done
                </span>
              ) : (
                <span>
                  {year} in preview: <strong>{totalCompleted} tasks</strong>{' '}
                  across {activeDays} active days
                </span>
              )}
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
      </main>
    </div>
  );
}
