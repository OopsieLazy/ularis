/**
 * RoutineHeatmap — a compact, non-interactive contribution grid for ONE daily
 * task inside its consistency card.
 *
 * Visual language differs deliberately from the overall heatmap:
 * - **green** = completed that day (today completed also keeps its ink ring)
 * - **pale green-grey** = scheduled day that was missed
 * - **pale square with ink ring** = today, still open
 * - **faint outlined square** = future scheduled day (not yet due)
 * - **transparent** = not scheduled (before the start date or after archiving)
 *
 * It is decorative for assistive tech (`role="img"` + one summary label) rather
 * than 365 extra tab stops per task; the card's stats and the committed/history
 * labels carry the exact numbers. Native `title` tooltips give mouse users the
 * date + state for each square.
 */
import { useEffect, useRef } from 'react';
import type { RoutineDay, RoutineHeatmap as RoutineHeatmapData } from '../../data/types';
import {
  buildHeatmapWeeks,
  formatReadableDate,
  monthLabels,
} from '../heatmap/heatmap';

type CellState = 'done' | 'done-today' | 'missed' | 'today' | 'future' | 'off';

function stateFor(day: RoutineDay | undefined, todayIso: string): CellState {
  if (!day) {
    return 'off';
  }
  if (day.completed) {
    return day.date === todayIso ? 'done-today' : 'done';
  }
  if (day.date > todayIso) {
    return day.scheduled ? 'future' : 'off';
  }
  if (!day.scheduled) {
    return 'off';
  }
  return day.date === todayIso ? 'today' : 'missed';
}

function tooltipFor(date: string, state: CellState, isToday: boolean): string | undefined {
  const suffix = isToday ? ' (today)' : '';
  switch (state) {
    case 'done':
    case 'done-today':
      return `${formatReadableDate(date)}${suffix}: Done`;
    case 'missed':
      return `${formatReadableDate(date)}: Not done`;
    case 'today':
      return `${formatReadableDate(date)}${suffix}: Not done yet`;
    case 'future':
      return `${formatReadableDate(date)}: Upcoming`;
    default:
      return undefined;
  }
}

export function RoutineHeatmap({
  heatmap,
  todayIso,
}: {
  heatmap: RoutineHeatmapData;
  todayIso: string;
}) {
  const { routine, year, days, stats } = heatmap;
  const scrollRef = useRef<HTMLDivElement>(null);
  // Reuse the same calendar layout as the main heatmap so week columns line up.
  const weeks = buildHeatmapWeeks(year, []);
  const months = monthLabels(year, weeks.length);
  const byDate = new Map(days.map((day) => [day.date, day]));

  // If the card is ever narrower than the full year (tiny phones), start at
  // the newest weeks so today's squares are visible without sideways scrolling.
  // On normal phone widths the responsive cell size fits the whole year.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller) {
      scroller.scrollLeft = scroller.scrollWidth;
    }
  }, [routine.id, year]);

  const summary =
    `Consistency for ${routine.title} in ${year}: ${stats.completedDays} of ` +
    `${stats.scheduledDays} scheduled days completed (${stats.consistencyPercent}%). ` +
    'Green squares are completed days, pale squares are missed days, and empty ' +
    'squares are days the task was not scheduled.';

  return (
    <div className="routine-heatmap" role="img" aria-label={summary}>
      <div className="routine-heatmap-scroll" ref={scrollRef}>
        <div className="routine-heatmap-inner" aria-hidden="true">
          <div
            className="routine-heatmap-months"
            style={{ gridTemplateColumns: `repeat(${weeks.length}, var(--routine-cell))` }}
          >
            {months.map(({ label, column }) => (
              <span key={label} style={{ gridColumnStart: column + 1 }}>
                {label}
              </span>
            ))}
          </div>
          <div className="routine-heatmap-weeks">
            {weeks.map((week, weekIndex) => (
              <div className="routine-heatmap-week" key={weekIndex}>
                {week.map((day, weekdayIndex) => {
                  if (!day) {
                    return (
                      <span
                        className="routine-cell is-off"
                        key={`off-${weekIndex}-${weekdayIndex}`}
                      />
                    );
                  }
                  const state = stateFor(byDate.get(day.date), todayIso);
                  const isToday = day.date === todayIso;
                  return (
                    <span
                      className={`routine-cell is-${state}`}
                      key={day.date}
                      title={tooltipFor(day.date, state, isToday)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
