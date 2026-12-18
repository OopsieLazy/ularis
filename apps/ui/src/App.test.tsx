import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';
import { toLocalIsoDate, yearDates } from './features/heatmap/heatmap';

/** Count real day squares rendered in the heatmap (padding cells excluded). */
function renderedDayCount(container: HTMLElement): number {
  return container.querySelectorAll('.heatmap-cell[data-date]').length;
}

describe('<App />', () => {
  it('renders the brand, the preview notice, and the heatmap as the hero', () => {
    const { container } = render(<App />);
    const currentYear = new Date().getFullYear();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tabular' }),
    ).toBeTruthy();
    expect(screen.getByText('Preview data')).toBeTruthy();

    // The figure is named by its screen-reader caption, which summarises the year.
    const figure = screen.getByRole('figure');
    expect(figure.textContent).toContain(
      `Contribution heatmap for ${currentYear}`,
    );

    // One real square per calendar day; leap years get 366 automatically.
    expect(renderedDayCount(container)).toBe(yearDates(currentYear).length);

    // The default screen should feel encouraging, never "0 tasks done".
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      '3 tasks done',
    );
  });

  it('rings today with the "is-today" marker', () => {
    const { container } = render(<App />);
    const todayCell = container.querySelector('.heatmap-cell.is-today');

    expect(todayCell?.getAttribute('data-date')).toBe(
      toLocalIsoDate(new Date()),
    );
  });

  it('switches years with the previous/next buttons and updates the grid', () => {
    const { container } = render(<App />);
    const currentYear = new Date().getFullYear();

    fireEvent.click(screen.getByRole('button', { name: 'Next year' }));

    expect(screen.getByText(String(currentYear + 1))).toBeTruthy();
    expect(renderedDayCount(container)).toBe(yearDates(currentYear + 1).length);
    // "Today" only belongs to the current year's grid.
    expect(container.querySelector('.heatmap-cell.is-today')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));

    expect(screen.getByText(String(currentYear))).toBeTruthy();
    expect(container.querySelector('.heatmap-cell.is-today')).not.toBeNull();
  });

  it('shows a readable legend for the colour scale', () => {
    render(<App />);

    expect(
      screen.getByRole('img', {
        name: /lighter to darker green means fewer to more/i,
      }),
    ).toBeTruthy();
  });
});
