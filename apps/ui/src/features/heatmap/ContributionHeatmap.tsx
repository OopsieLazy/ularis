/**
 * ContributionHeatmap — the contribution-style grid that is the heart of Tabular.
 *
 * Layout: one column per week, one row per weekday (Sunday at the top), with
 * short month labels above. The grid scrolls horizontally when its container
 * is too narrow (phones), scrolling the active day into view instead of
 * shrinking cells below a readable size.
 *
 * Keyboard model (Milestone 2):
 * - Every real day is a button. Only the **active** day is in the tab order
 *   (`tabIndex=0`); all other days are `-1` (roving tabindex), so Tab enters the
 *   grid once and leaves to the day panel instead of stopping 365 times.
 * - ArrowLeft / ArrowRight move ±7 days (same weekday, previous/next week).
 * - ArrowUp / ArrowDown move ±1 day.
 * - Home jumps to January 1; End jumps to December 31.
 * - Enter or Space (native button activation) opens the day in the day panel.
 * - The default active day is today when viewing the current year, otherwise
 *   January 1. Boundaries clamp naturally: moving outside the displayed year
 *   does nothing (and never scrolls the page).
 *
 * Tooltip: a single positioned element inside `.heatmap-stage` replaces native
 * `title` tooltips. It appears on pointer hover and keyboard focus, flips below
 * cells near the top edge, and stays clamped inside the stage horizontally.
 * Each button's accessible name already contains the full date, weekday, count,
 * and "today" marker, so the visual tooltip is `aria-hidden`.
 *
 * Performance: the 365+ buttons are memoised `DayCell`s and all pointer/keyboard
 * handling is delegated to the week container. Clicking, arrowing, hovering, or
 * changing the tooltip only re-renders the cells whose props actually changed.
 * `onSelectDay` is still read through a ref so the delegated click handler is
 * always stable; the memoised wrapper re-renders whenever the callback prop
 * changes so that ref stays current.
 */
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import {
  DAYS_PER_WEEK,
  WEEKDAY_LABELS,
  addDaysIso,
  countActiveDays,
  countCompleted,
  fitHeatmapMetrics,
  formatReadableDate,
  monthLabels,
  scheduleCellStateFor,
  weekdayNameOf,
  type HeatmapDay,
  type HeatmapFitMetrics,
  type HeatmapSize,
  type HeatmapWeek,
  type ScheduleCellState,
  type ScheduleDayInfo,
} from './heatmap';

interface ContributionHeatmapProps {
  /** Calendar year being shown; used for month labels, Home/End, and caption. */
  year: number;
  /** Week columns produced by `buildHeatmapWeeks`. */
  weeks: readonly HeatmapWeek[];
  /** ISO date to ring as "today"; omitted when viewing another year. */
  highlightDate?: string;
  /**
   * ISO date currently open in the day panel. A selected day other than today
   * gets the green halo; today keeps only its ink ring so the two markers never
   * double up on the same cell.
   */
  selectedDate?: string;
  /**
   * `'large'` (default) auto-fits square cells to the card width; `'compact'`
   * keeps the original fixed 10 px cells for the small heatmap + compact window.
   */
  size?: HeatmapSize;
  /**
   * Optional per-day scheduled/completed recurring-task counts for the
   * secondary schedule marker (ADR 0009). Missing days have no marker.
   */
  scheduleDays?: ReadonlyMap<string, ScheduleDayInfo>;
  /** Called when a day is activated by click, Enter, or Space. */
  onSelectDay: (date: string) => void;
}

interface TooltipState {
  date: string;
  x: number;
  y: number;
  below: boolean;
}

/** Human-readable schedule marker line shared by tooltip and screen readers. */
function describeSchedule(
  info: ScheduleDayInfo,
  state: ScheduleCellState | undefined,
): string {
  const total = `${info.scheduled} scheduled recurring ${info.scheduled === 1 ? 'task' : 'tasks'}`;
  if (info.completed >= info.scheduled) {
    return `${total}, all completed`;
  }
  if (info.completed > 0) {
    return `${total}, ${info.completed} completed`;
  }
  if (state === 'upcoming') {
    return `${total}, upcoming`;
  }
  return `${total}, none completed yet`;
}

/** Accessible label for one day button. */
function describeDayForScreenReader(
  day: HeatmapDay,
  isToday: boolean,
  scheduleInfo?: ScheduleDayInfo,
  scheduleState?: ScheduleCellState,
): string {
  const dateLabel = `${weekdayNameOf(day.date)}, ${formatReadableDate(day.date)}`;
  const countLabel =
    day.completed === 0
      ? 'no completed tasks'
      : `${day.completed} ${day.completed === 1 ? 'task' : 'tasks'} completed`;
  const scheduleLabel =
    scheduleInfo && scheduleInfo.scheduled > 0
      ? `; ${describeSchedule(scheduleInfo, scheduleState)}`
      : '';
  return `${dateLabel}: ${countLabel}${scheduleLabel}${isToday ? ' (today)' : ''}`;
}

/** Human-readable count line shared by the tooltip. */
function describeCount(day: HeatmapDay): string {
  if (day.completed === 0) {
    return 'No completed tasks';
  }
  return `${day.completed} ${day.completed === 1 ? 'task' : 'tasks'} completed`;
}

/** Half of the tooltip's maximum width plus breathing room, used for clamping. */
const TOOLTIP_CLAMP_HALF = 96;

/** Read the ISO date from a delegated event target (a day button). */
function dateFromEventTarget(target: EventTarget | null): string | null {
  if (!(target instanceof HTMLElement)) {
    return null;
  }
  return target.dataset.date ?? null;
}

/** Memoised day button: no per-cell handlers, so only changed cells re-render. */
const DayCell = memo(function DayCell({
  day,
  isToday,
  isSelected,
  isActive,
  scheduleInfo,
  scheduleState,
}: {
  day: HeatmapDay;
  isToday: boolean;
  isSelected: boolean;
  isActive: boolean;
  scheduleInfo?: ScheduleDayInfo;
  scheduleState?: ScheduleCellState;
}) {
  const classNames = [
    'heatmap-cell',
    isToday ? 'is-today' : '',
    isSelected ? 'is-selected' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={classNames}
      data-level={day.level}
      data-date={day.date}
      data-selected={isSelected ? 'true' : undefined}
      data-schedule={scheduleState}
      tabIndex={isActive ? 0 : -1}
      aria-label={describeDayForScreenReader(
        day,
        isToday,
        scheduleInfo,
        scheduleState,
      )}
      aria-current={isToday ? 'date' : undefined}
    />
  );
});

/**
 * Track the available card width and solve for the largest square cell size
 * that fits (ADR 0006). Runs in a layout effect so the resized grid paints
 * before the user sees the default, then follows window/panel resizes with a
 * guarded ResizeObserver (absent in jsdom, where the 10 px defaults apply).
 */
function useFittedCellMetrics(
  enabled: boolean,
  stageRef: RefObject<HTMLDivElement | null>,
  weekCount: number,
): HeatmapFitMetrics | null {
  const [fit, setFit] = useState<HeatmapFitMetrics | null>(null);

  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    const measure = () => {
      const width =
        stage.getBoundingClientRect().width || stage.clientWidth || 0;
      if (!(width > 0)) {
        return;
      }
      const next = fitHeatmapMetrics(width, weekCount);
      setFit((previous) =>
        previous &&
        previous.cell === next.cell &&
        previous.gap === next.gap
          ? previous
          : next,
      );
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [enabled, stageRef, weekCount]);

  return enabled ? fit : null;
}

function ContributionHeatmapInner({
  year,
  weeks,
  highlightDate,
  selectedDate,
  size = 'large',
  scheduleDays,
  onSelectDay,
}: ContributionHeatmapProps) {
  const instructionsId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const fit = useFittedCellMetrics(size === 'large', stageRef, weeks.length);

  // Always call the latest onSelectDay without making it a dependency of every
  // cell or invalidating the memoised heatmap on unrelated parent renders.
  const onSelectDayRef = useRef(onSelectDay);
  useEffect(() => {
    onSelectDayRef.current = onSelectDay;
  }, [onSelectDay]);

  /** Last cell the user deliberately focused; drives the roving tabindex. */
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const months = monthLabels(year, weeks.length);
  const completed = countCompleted(weeks);
  const activeDays = countActiveDays(weeks);
  const summary =
    `Contribution heatmap for ${year}: ${completed} completed tasks across ` +
    `${activeDays} active days. Darker green means more tasks completed in a day. ` +
    'A small dot marks days with scheduled recurring tasks.';
  const instructions =
    'Use the arrow keys to move between days: Left and Right move by one week, ' +
    'Up and Down move by one day, Home jumps to January 1, and End jumps to ' +
    'December 31. Press Enter or Space to open the selected day.';
  const yearText = String(year).padStart(4, '0');

  // Quick lookup of real days in this year's grid (padding cells are null).
  const dayMap = useMemo(() => {
    const map = new Map<string, HeatmapDay>();
    for (const week of weeks) {
      for (const day of week) {
        if (day) {
          map.set(day.date, day);
        }
      }
    }
    return map;
  }, [weeks]);

  // Which single cell holds tabIndex=0: last focused date if it still exists
  // in this year, else today (current year), else January 1.
  const januaryFirst = `${yearText}-01-01`;
  const fallbackDate =
    highlightDate && dayMap.has(highlightDate)
      ? highlightDate
      : dayMap.has(januaryFirst)
        ? januaryFirst
        : (weeks.flat().find((day): day is HeatmapDay => day !== null)?.date ?? '');
  const activeDate =
    focusDate && dayMap.has(focusDate) ? focusDate : fallbackDate;

  const hideTooltipFor = useCallback((date: string) => {
    setTooltip((current) => (current && current.date === date ? null : current));
  }, []);

  const showTooltipFor = useCallback((date: string, element: HTMLElement) => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    const cellRect = element.getBoundingClientRect();
    const stageWidth = stageRect.width || 720;
    const rawX = cellRect.left - stageRect.left + cellRect.width / 2;
    const maxX = Math.max(TOOLTIP_CLAMP_HALF, stageWidth - TOOLTIP_CLAMP_HALF);
    const x = Math.min(Math.max(rawX, TOOLTIP_CLAMP_HALF), maxX);

    // Top-row cells would push an above-tooltip into the month labels/header,
    // so flip it below the cell when there is not enough room above.
    const offsetTop = cellRect.top - stageRect.top;
    const below = offsetTop < 64;
    const y = below
      ? cellRect.bottom - stageRect.top + 8
      : cellRect.top - stageRect.top - 8;

    setTooltip({ date, x, y, below });
  }, []);

  // Keep the active cell visible inside the horizontal scroller. On narrow
  // screens the initial active day is today (far right), so the grid opens near
  // the current week instead of January. On desktop nothing overflows and this
  // is a no-op.
  const ensureActiveCellVisible = useCallback(() => {
    const scroller = scrollRef.current;
    const cell = gridRef.current?.querySelector<HTMLButtonElement>(
      `button[data-date="${activeDate}"]`,
    );
    if (!scroller || !cell) {
      return;
    }
    const scrollerRect = scroller.getBoundingClientRect();
    if (scrollerRect.width === 0) {
      return;
    }
    const cellRect = cell.getBoundingClientRect();
    const margin = 16;
    if (cellRect.left < scrollerRect.left + margin) {
      scroller.scrollLeft -= scrollerRect.left + margin - cellRect.left;
    } else if (cellRect.right > scrollerRect.right - margin) {
      scroller.scrollLeft += cellRect.right - (scrollerRect.right - margin);
    }
  }, [activeDate]);

  useEffect(() => {
    ensureActiveCellVisible();
  }, [ensureActiveCellVisible, fit, size]);

  // Re-run when the scroller changes width (window resize, day panel shown or
  // hidden, phone rotation). ResizeObserver is absent in jsdom, so guard it.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => ensureActiveCellVisible());
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [ensureActiveCellVisible]);

  const focusCell = (date: string) => {
    setFocusDate(date);
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`)
      ?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const date = dateFromEventTarget(event.target);
    if (!date) {
      return;
    }

    let target: string | null;
    switch (event.key) {
      case 'ArrowLeft':
        target = addDaysIso(date, -7);
        break;
      case 'ArrowRight':
        target = addDaysIso(date, 7);
        break;
      case 'ArrowUp':
        target = addDaysIso(date, -1);
        break;
      case 'ArrowDown':
        target = addDaysIso(date, 1);
        break;
      case 'Home':
        target = januaryFirst;
        break;
      case 'End':
        target = `${yearText}-12-31`;
        break;
      default:
        return;
    }

    // These keys are ours even at a year boundary; preventDefault stops the
    // page/window from scrolling while arrowing around the grid.
    event.preventDefault();
    if (target && dayMap.has(target)) {
      focusCell(target);
    }
  };

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const date = dateFromEventTarget(event.target);
    if (!date) {
      return;
    }
    // Selecting a day opens the panel, so the floating tooltip has done its job.
    // Hiding it here also stops a tap on a phone from leaving a tooltip stuck
    // over the grid while the pointer stays "over" the cell.
    setTooltip(null);
    setFocusDate(date);
    onSelectDayRef.current(date);
  };

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    const date = dateFromEventTarget(event.target);
    if (!date || !(event.target instanceof HTMLElement)) {
      return;
    }
    showTooltipFor(date, event.target);
    setFocusDate((previous) => (previous === date ? previous : date));
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const date = dateFromEventTarget(event.target);
    if (date) {
      hideTooltipFor(date);
    }
  };

  const handlePointerOver = (event: PointerEvent<HTMLDivElement>) => {
    const date = dateFromEventTarget(event.target);
    if (date && event.target instanceof HTMLElement) {
      showTooltipFor(date, event.target);
    }
  };

  const handlePointerOut = (event: PointerEvent<HTMLDivElement>) => {
    const date = dateFromEventTarget(event.target);
    if (date) {
      hideTooltipFor(date);
    }
  };

  const tooltipDay = tooltip ? dayMap.get(tooltip.date) : undefined;
  const tooltipScheduleInfo = tooltip ? scheduleDays?.get(tooltip.date) : undefined;
  const tooltipScheduleState =
    tooltipDay && tooltipScheduleInfo && tooltipScheduleInfo.scheduled > 0
      ? scheduleCellStateFor(tooltipDay.date, tooltipScheduleInfo, highlightDate)
      : undefined;

  const sizeStyle =
    size === 'large' && fit
      ? ({
          '--cell': `${fit.cell}px`,
          '--gap': `${fit.gap}px`,
        } as CSSProperties)
      : undefined;

  return (
    <figure className="heatmap" data-size={size} style={sizeStyle}>
      <figcaption className="sr-only">{summary}</figcaption>
      <p id={instructionsId} className="sr-only">
        {instructions}
      </p>

      <div className="heatmap-stage" ref={stageRef}>
        <div
          className="heatmap-scroll"
          ref={scrollRef}
          onScroll={() => {
            if (tooltip) {
              setTooltip(null);
            }
          }}
        >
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

            <div className="heatmap-body">
              <div className="heatmap-weekdays" aria-hidden="true">
                {WEEKDAY_LABELS.map((label, weekdayIndex) => (
                  <span key={weekdayIndex}>{label}</span>
                ))}
              </div>

              <div
                ref={gridRef}
                className="heatmap-weeks"
                role="group"
                aria-label={`Days in ${year}`}
                aria-describedby={instructionsId}
                onClick={handleClick}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onPointerOver={handlePointerOver}
                onPointerOut={handlePointerOut}
                onPointerLeave={() => setTooltip(null)}
              >
                {weeks.map((week, weekIndex) => (
                  <div className="heatmap-week" key={weekIndex}>
                    {Array.from({ length: DAYS_PER_WEEK }, (_, weekdayIndex) => {
                      const day = week[weekdayIndex] ?? null;

                      if (!day) {
                        // Padding cell before Jan 1 or after Dec 31: keeps the
                        // seven-row rhythm without drawing or focusing a square.
                        return (
                          <span
                            className="heatmap-cell"
                            data-empty="true"
                            aria-hidden="true"
                            key={`empty-${weekIndex}-${weekdayIndex}`}
                          />
                        );
                      }

                      const scheduleInfo = scheduleDays?.get(day.date);
                      const scheduleState = scheduleCellStateFor(
                        day.date,
                        scheduleInfo,
                        highlightDate,
                      );
                      return (
                        <DayCell
                          key={day.date}
                          day={day}
                          isToday={day.date === highlightDate}
                          // Today already has its ink ring and the panel is
                          // visibly on Today; only a selected *other* day needs
                          // the green halo.
                          isSelected={
                            day.date === selectedDate && day.date !== highlightDate
                          }
                          isActive={day.date === activeDate}
                          scheduleInfo={
                            scheduleInfo && scheduleInfo.scheduled > 0
                              ? scheduleInfo
                              : undefined
                          }
                          scheduleState={scheduleState}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {tooltip && tooltipDay ? (
          <div
            className={`heatmap-tooltip${tooltip.below ? ' is-below' : ''}`}
            style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
            aria-hidden="true"
          >
            <strong>
              {weekdayNameOf(tooltipDay.date)}, {formatReadableDate(tooltipDay.date)}
              {tooltipDay.date === highlightDate ? ' · Today' : ''}
            </strong>
            <span>{describeCount(tooltipDay)}</span>
            {tooltipScheduleInfo && tooltipScheduleInfo.scheduled > 0 ? (
              <span>{describeSchedule(tooltipScheduleInfo, tooltipScheduleState)}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </figure>
  );
}

/**
 * Memoised public component. Shallow props mean the wrapper skips re-renders
 * only when year, weeks, highlight, selection, and the callback are unchanged;
 * when `onSelectDay` changes the wrapper re-renders so its ref stays current,
 * while unchanged `DayCell`s still bail out of rendering.
 */
export const ContributionHeatmap = memo(ContributionHeatmapInner);
