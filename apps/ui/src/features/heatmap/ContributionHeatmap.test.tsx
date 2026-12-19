import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ContributionHeatmap } from './ContributionHeatmap';
import {
  buildHeatmapWeeks,
  type HeatmapDay,
  type ScheduleDayInfo,
} from './heatmap';

const YEAR = 2026;
const TODAY = '2026-12-18';

function dayButton(container: HTMLElement, date: string): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(
    `button.heatmap-cell[data-date="${date}"]`,
  );
  if (!button) {
    throw new Error(`No heatmap button found for ${date}`);
  }
  return button;
}

function renderHeatmap(overrides: Partial<{
  year: number;
  weeks: ReturnType<typeof buildHeatmapWeeks>;
  highlightDate: string | undefined;
  selectedDate: string | undefined;
  size: 'large' | 'compact';
  scheduleDays: ReadonlyMap<string, ScheduleDayInfo>;
  onSelectDay: (date: string) => void;
}> = {}) {
  const days: HeatmapDay[] = [{ date: TODAY, completed: 3, level: 2 }];
  const weeks = overrides.weeks ?? buildHeatmapWeeks(YEAR, days);
  const onSelectDay = overrides.onSelectDay ?? vi.fn();
  const utils = render(
    <ContributionHeatmap
      year={overrides.year ?? YEAR}
      weeks={weeks}
      highlightDate={
        'highlightDate' in overrides ? overrides.highlightDate : TODAY
      }
      selectedDate={
        'selectedDate' in overrides ? overrides.selectedDate : TODAY
      }
      size={overrides.size}
      scheduleDays={overrides.scheduleDays}
      onSelectDay={onSelectDay}
    />,
  );
  return { ...utils, onSelectDay };
}

describe('<ContributionHeatmap /> rendering and semantics', () => {
  it('renders one button per real day with a single roving tab stop on today', () => {
    const { container } = renderHeatmap();

    const buttons = container.querySelectorAll<HTMLButtonElement>(
      'button.heatmap-cell[data-date]',
    );
    expect(buttons).toHaveLength(365);

    const today = dayButton(container, TODAY);
    expect(today.tabIndex).toBe(0);
    expect(today.getAttribute('aria-current')).toBe('date');
    expect(today.getAttribute('aria-label')).toBe(
      'Friday, December 18, 2026: 3 tasks completed (today)',
    );
    expect(today.classList.contains('is-today')).toBe(true);
    // Selecting today adds no second halo: the ink ring already marks it.
    expect(today.classList.contains('is-selected')).toBe(false);
    expect(today.dataset.level).toBe('2');

    // Every other day stays out of the tab order until arrow navigation moves it.
    const othersWithTabZero = [...buttons].filter(
      (button) => button !== today && button.tabIndex === 0,
    );
    expect(othersWithTabZero).toHaveLength(0);

    const jan1 = dayButton(container, '2026-01-01');
    expect(jan1.tabIndex).toBe(-1);
    expect(jan1.getAttribute('aria-label')).toBe(
      'Thursday, January 1, 2026: no completed tasks',
    );
  });

  it('shows secondary schedule markers with tooltip and screen-reader detail', async () => {
    const user = userEvent.setup();
    const scheduleDays = new Map<string, ScheduleDayInfo>([
      [TODAY, { scheduled: 2, completed: 1 }],
      ['2026-12-17', { scheduled: 1, completed: 0 }],
      ['2026-12-19', { scheduled: 1, completed: 0 }],
    ]);
    const { container } = renderHeatmap({ scheduleDays });

    const today = dayButton(container, TODAY);
    expect(today.dataset.schedule).toBe('partial');
    expect(today.getAttribute('aria-label')).toBe(
      'Friday, December 18, 2026: 3 tasks completed; 2 scheduled recurring tasks, 1 completed (today)',
    );
    expect(dayButton(container, '2026-12-17').dataset.schedule).toBe('missed');
    expect(dayButton(container, '2026-12-19').dataset.schedule).toBe('upcoming');
    expect(dayButton(container, '2026-12-16').dataset.schedule).toBeUndefined();

    await user.hover(dayButton(container, '2026-12-17'));
    expect(container.querySelector('.heatmap-tooltip')?.textContent).toContain(
      '1 scheduled recurring task, none completed yet',
    );
  });

  it('exposes keyboard instructions through the day group description', () => {
    renderHeatmap();
    const group = screen.getByRole('group', { name: 'Days in 2026' });
    const describedBy = group.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const instructions = document.getElementById(describedBy ?? '');
    expect(instructions?.textContent).toContain('arrow keys');
    expect(instructions?.textContent).toContain('Enter or Space');
  });

  it('marks a selected past day with the halo class while keeping today marked', () => {
    const { container } = renderHeatmap({ selectedDate: '2026-12-17' });

    const today = dayButton(container, TODAY);
    const selected = dayButton(container, '2026-12-17');
    expect(today.classList.contains('is-today')).toBe(true);
    expect(today.classList.contains('is-selected')).toBe(false);
    expect(selected.classList.contains('is-selected')).toBe(true);
    expect(selected.dataset.selected).toBe('true');
  });

  it('handles a 54-week leap year and defaults the active day to January 1', () => {
    const weeks = buildHeatmapWeeks(2028);
    const { container } = renderHeatmap({
      year: 2028,
      weeks,
      highlightDate: undefined,
      selectedDate: undefined,
    });

    expect(container.querySelectorAll('.heatmap-week')).toHaveLength(54);
    expect(container.querySelectorAll('button.heatmap-cell[data-date]')).toHaveLength(366);

    const jan1 = dayButton(container, '2028-01-01');
    expect(jan1.tabIndex).toBe(0);
    expect(jan1.getAttribute('aria-current')).toBeNull();
    expect(jan1.getAttribute('aria-label')).toBe(
      'Saturday, January 1, 2028: no completed tasks',
    );
  });
});

describe('<ContributionHeatmap /> large/compact sizing', () => {
  it('defaults to large auto-fit and keeps compact free of inline cell variables', () => {
    const large = renderHeatmap();
    const largeFigure = large.container.querySelector<HTMLElement>('.heatmap');
    expect(largeFigure?.getAttribute('data-size')).toBe('large');
    large.unmount();

    const compact = renderHeatmap({ size: 'compact' });
    const compactFigure = compact.container.querySelector<HTMLElement>('.heatmap');
    expect(compactFigure?.getAttribute('data-size')).toBe('compact');
    // Compact uses the CSS-root 10 px / 3 px defaults rather than fitted vars.
    expect(compactFigure?.style.getPropertyValue('--cell')).toBe('');
    expect(compactFigure?.style.getPropertyValue('--gap')).toBe('');
  });

  it('applies fitted square-cell CSS variables on a measured large card', () => {
    const original = HTMLElement.prototype.getBoundingClientRect;
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        const width = this.classList.contains('heatmap-stage') ? 754 : 0;
        return {
          width,
          height: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: 0,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      });
    try {
      const { container } = renderHeatmap();
      const figure = container.querySelector<HTMLElement>('.heatmap');
      expect(figure?.style.getPropertyValue('--cell')).toBe('11.66px');
      expect(figure?.style.getPropertyValue('--gap')).toBe('2px');
    } finally {
      spy.mockRestore();
      expect(original).toBe(HTMLElement.prototype.getBoundingClientRect);
    }
  });
});

describe('<ContributionHeatmap /> keyboard navigation', () => {
  it('moves by day and week with arrows, jumps with Home/End, and clamps at year edges', () => {
    const { container } = renderHeatmap();
    const today = dayButton(container, TODAY);

    act(() => {
      today.focus();
    });
    expect(document.activeElement).toBe(today);
    expect(container.querySelector('.heatmap-tooltip')?.textContent).toContain(
      'Friday, December 18, 2026',
    );

    // Up = previous day; Down = next day.
    fireEvent.keyDown(today, { key: 'ArrowUp' });
    const dec17 = dayButton(container, '2026-12-17');
    expect(document.activeElement).toBe(dec17);
    expect(dec17.tabIndex).toBe(0);
    expect(today.tabIndex).toBe(-1);
    expect(container.querySelector('.heatmap-tooltip')?.textContent).toContain(
      'Thursday, December 17, 2026',
    );

    fireEvent.keyDown(dec17, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(today);

    // Left = previous week; Right = next week.
    fireEvent.keyDown(today, { key: 'ArrowLeft' });
    const dec11 = dayButton(container, '2026-12-11');
    expect(document.activeElement).toBe(dec11);

    fireEvent.keyDown(dec11, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(today);

    // Home = January 1; an ArrowUp at the start of the year is clamped.
    fireEvent.keyDown(today, { key: 'Home' });
    const jan1 = dayButton(container, '2026-01-01');
    expect(document.activeElement).toBe(jan1);
    expect(jan1.tabIndex).toBe(0);

    const notCancelled = fireEvent.keyDown(jan1, { key: 'ArrowUp' });
    expect(notCancelled).toBe(false); // preventDefault was called (no page scroll)
    expect(document.activeElement).toBe(jan1);
    expect(jan1.tabIndex).toBe(0);

    // End = December 31; ArrowDown/ArrowRight at the end are clamped.
    fireEvent.keyDown(jan1, { key: 'End' });
    const dec31 = dayButton(container, '2026-12-31');
    expect(document.activeElement).toBe(dec31);

    fireEvent.keyDown(dec31, { key: 'ArrowDown' });
    fireEvent.keyDown(dec31, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(dec31);
  });

  it('leaves unrelated keys alone', () => {
    const { container } = renderHeatmap();
    const today = dayButton(container, TODAY);
    act(() => {
      today.focus();
    });

    const notCancelled = fireEvent.keyDown(today, { key: 'Tab' });
    expect(notCancelled).toBe(true);
    expect(document.activeElement).toBe(today);
  });

  it('opens a day with click, Enter, and Space', async () => {
    const onSelectDay = vi.fn();
    const user = userEvent.setup();
    const { container } = renderHeatmap({ onSelectDay });
    const today = dayButton(container, TODAY);
    const dec17 = dayButton(container, '2026-12-17');

    fireEvent.click(dec17);
    expect(onSelectDay).toHaveBeenLastCalledWith('2026-12-17');

    act(() => {
      today.focus();
    });
    await user.keyboard('{Enter}');
    expect(onSelectDay).toHaveBeenLastCalledWith(TODAY);

    await user.keyboard(' ');
    expect(onSelectDay).toHaveBeenCalledTimes(3);
    expect(onSelectDay).toHaveBeenLastCalledWith(TODAY);
  });
});

describe('<ContributionHeatmap /> tooltip', () => {
  it('appears on keyboard focus and pointer hover, then hides on blur/leave', () => {
    const { container } = renderHeatmap();
    const today = dayButton(container, TODAY);
    expect(container.querySelector('.heatmap-tooltip')).toBeNull();

    act(() => {
      today.focus();
    });
    const tooltip = container.querySelector('.heatmap-tooltip');
    expect(tooltip?.textContent).toContain('Friday, December 18, 2026 · Today');
    expect(tooltip?.textContent).toContain('3 tasks completed');
    expect(tooltip?.getAttribute('aria-hidden')).toBe('true');

    fireEvent.blur(today);
    expect(container.querySelector('.heatmap-tooltip')).toBeNull();

    const dec17 = dayButton(container, '2026-12-17');
    fireEvent.pointerEnter(dec17);
    const hoverTooltip = container.querySelector('.heatmap-tooltip');
    expect(hoverTooltip?.textContent).toContain('Thursday, December 17, 2026');
    expect(hoverTooltip?.textContent).toContain('No completed tasks');
    expect(hoverTooltip?.textContent).not.toContain('· Today');

    fireEvent.pointerLeave(dec17);
    expect(container.querySelector('.heatmap-tooltip')).toBeNull();
  });

  it('hides the tooltip when a day is activated so it never lingers over the grid', () => {
    const onSelectDay = vi.fn();
    const { container } = renderHeatmap({ onSelectDay });
    const today = dayButton(container, TODAY);

    act(() => {
      today.focus();
    });
    expect(container.querySelector('.heatmap-tooltip')).not.toBeNull();

    fireEvent.click(today);
    expect(onSelectDay).toHaveBeenCalledWith(TODAY);
    expect(container.querySelector('.heatmap-tooltip')).toBeNull();
  });

  it('uses singular wording for one completed task', () => {
    const weeks = buildHeatmapWeeks(YEAR, [
      { date: '2026-12-17', completed: 1, level: 1 },
    ]);
    const { container } = renderHeatmap({ weeks });
    const dec17 = dayButton(container, '2026-12-17');

    fireEvent.pointerEnter(dec17);
    expect(container.querySelector('.heatmap-tooltip')?.textContent).toContain(
      '1 task completed',
    );
    expect(dec17.getAttribute('aria-label')).toContain('1 task completed');
  });
});
