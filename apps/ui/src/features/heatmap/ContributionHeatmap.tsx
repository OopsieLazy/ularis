/**
 * Heatmap: the contribution-style grid that is the heart of Tabular.
 *
 * Layout: one column per week, one row per weekday (Sunday at the top), with
 * short month labels above. The grid scrolls horizontally when the window is
 * too narrow (for example on a phone) instead of shrinking cells below a
 * readable size.
 *
 * Accessibility: the 365+ decorative cells are hidden from assistive tech and
 * summarized in a screen-reader-only caption. Sighted users get a native
 * tooltip per cell via `title`. Milestone 2 adds keyboard-accessible day
 * exploration when cells become interactive.
 */
import {
  DAYS_PER_WEEK,
  WEEKDAY_LABELS,
  countActiveDays,
  countCompleted,
  formatReadableDate,
  monthLabels,
  type HeatmapDay,
  type HeatmapWeek,
} from './heatmap';

interface HeatmapProps {
  /** Calendar year being shown; used for month labels and the caption. */
  year: number;
  /** Week columns produced by `buildHeatmapWeeks`. */
  weeks: readonly HeatmapWeek[];
  /** ISO date to ring as "today"; omitted when viewing another year. */
  highlightDate?: string;
}

/** Human-readable tooltip for one cell. */
function describeDay(day: HeatmapDay, isToday: boolean): string {
  const taskWord = day.completed === 1 ? 'task' : 'tasks';
  const todaySuffix = isToday ? ' (today)' : '';
  return `${formatReadableDate(day.date)}: ${day.completed} ${taskWord} completed${todaySuffix}`;
}

export function Heatmap({ year, weeks, highlightDate }: HeatmapProps) {
  const months = monthLabels(year, weeks.length);
  const completed = countCompleted(weeks);
  const activeDays = countActiveDays(weeks);
  const summary =
    `Contribution heatmap for ${year}: ${completed} completed tasks across ` +
    `${activeDays} active days. Darker green means more tasks completed in a day.`;

  return (
    <figure className="heatmap">
      <figcaption className="sr-only">{summary}</figcaption>

      <div className="heatmap-scroll">
        <div className="heatmap-inner">
          {/* Month names sit over the week column where each month starts. */}
          <div
            className="heatmap-months"
            aria-hidden="true"
            style={{
              gridTemplateColumns: `repeat(${weeks.length}, var(--cell))`,
            }}
          >
            {months.map(({ label, column }) => (
              <span key={label} style={{ gridColumnStart: column + 1 }}>
                {label}
              </span>
            ))}
          </div>

          <div className="heatmap-body" aria-hidden="true">
            <div className="heatmap-weekdays">
              {WEEKDAY_LABELS.map((label, weekdayIndex) => (
                <span key={weekdayIndex}>{label}</span>
              ))}
            </div>

            <div className="heatmap-weeks">
              {weeks.map((week, weekIndex) => (
                <div className="heatmap-week" key={weekIndex}>
                  {Array.from({ length: DAYS_PER_WEEK }, (_, weekdayIndex) => {
                    const day = week[weekdayIndex] ?? null;

                    if (!day) {
                      // Padding cell before Jan 1 or after Dec 31: keeps the
                      // seven-row rhythm without drawing a square.
                      return (
                        <span
                          className="heatmap-cell"
                          data-empty="true"
                          key={`empty-${weekIndex}-${weekdayIndex}`}
                        />
                      );
                    }

                    const isToday = day.date === highlightDate;

                    return (
                      <span
                        className={
                          isToday ? 'heatmap-cell is-today' : 'heatmap-cell'
                        }
                        data-level={day.level}
                        data-date={day.date}
                        key={day.date}
                        title={describeDay(day, isToday)}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
