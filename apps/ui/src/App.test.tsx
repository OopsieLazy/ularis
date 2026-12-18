import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';
import {
  BackendError,
  type Task,
  type TaskBackend,
} from './data/backend';
import { createDemoBackend } from './data/demoBackend';
import {
  levelForCompleted,
  toLocalIsoDate,
  yearDates,
} from './features/heatmap/heatmap';

/**
 * Wrap the in-memory demo backend so tests can observe panel-resize calls and
 * override individual methods without re-implementing the whole contract.
 */
function wrapBackend(
  overrides: Partial<TaskBackend> = {},
  base: TaskBackend = createDemoBackend(),
): TaskBackend & { panelCalls: boolean[] } {
  const panelCalls: boolean[] = [];
  return {
    ...base,
    ...overrides,
    panelCalls,
    async setTaskPanelOpen(open: boolean) {
      panelCalls.push(open);
      await base.setTaskPanelOpen(open);
    },
  };
}

/** Create a backend pre-populated with open tasks for today. */
async function seedToday(titles: string[]): Promise<TaskBackend & { panelCalls: boolean[] }> {
  const base = createDemoBackend();
  const todayIso = toLocalIsoDate(new Date());
  for (const title of titles) {
    await base.createTask({ title, taskDate: todayIso });
  }
  return wrapBackend({}, base);
}

function todayCell(container: HTMLElement): HTMLElement {
  const cell = container.querySelector<HTMLElement>('.heatmap-cell.is-today');
  if (!cell) {
    throw new Error('Expected the heatmap to contain a highlighted today cell');
  }
  return cell;
}

function renderedDayCount(container: HTMLElement): number {
  return container.querySelectorAll('.heatmap-cell[data-date]').length;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function taskCheckbox(title: string, done: boolean): HTMLInputElement {
  return screen.getByRole('checkbox', {
    name: done ? `Mark "${title}" as not done` : `Mark "${title}" as done`,
  }) as HTMLInputElement;
}

describe('<App /> shell', () => {
  it('renders the heatmap and an open Today panel with no preview labels', async () => {
    const { container } = render(<App backend={wrapBackend()} />);
    const currentYear = new Date().getFullYear();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tabular' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Today' })).toBeTruthy();

    // Panel is open by default and empty before any tasks exist.
    const panel = screen.getByRole('complementary', { name: 'Today' });
    expect(panel.id).toBe('today-panel');
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();

    // The M0 preview fixture and its badge are gone.
    expect(screen.queryByText(/preview data/i)).toBeNull();

    // jsdom is a plain browser, not Tauri → the in-memory demo badge is shown.
    expect(screen.getByText('Demo · not saved')).toBeTruthy();

    // Heatmap figure and one square per calendar day.
    const figure = screen.getByRole('figure');
    expect(figure.textContent).toContain(`Contribution heatmap for ${currentYear}`);
    expect(renderedDayCount(container)).toBe(yearDates(currentYear).length);
    expect(todayCell(container).getAttribute('data-date')).toBe(
      toLocalIsoDate(new Date()),
    );
    expect(todayCell(container).dataset.level).toBe('0');
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      'no tasks yet',
    );

    expect(
      screen.getByRole('img', {
        name: /lighter to darker green means fewer to more/i,
      }),
    ).toBeTruthy();
  });

  it('hides the demo badge when a real local backend is active', async () => {
    render(<App backend={wrapBackend({ mode: 'local' })} />);

    await screen.findByText('Nothing here yet.');
    expect(screen.queryByText(/demo · not saved/i)).toBeNull();
  });
});

describe('<App /> daily loop', () => {
  it('adds a trimmed task, completes it with instant heatmap feedback, and reopens it', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const input = screen.getByLabelText('New task title');
    const addButton = screen.getByRole('button', { name: 'Add task' });
    expect((addButton as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(input, { target: { value: '  First small win  ' } });
    expect((addButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(addButton);

    const titleButton = await screen.findByRole('button', {
      name: 'Edit "First small win"',
    });
    expect(titleButton.textContent).toBe('First small win');
    expect((input as HTMLInputElement).value).toBe('');
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
    expect(todayCell(container).dataset.level).toBe('0');
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      '0 of 1 task done',
    );

    // Complete the task: checkbox and today's square turn green.
    fireEvent.click(taskCheckbox('First small win', false));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('1');
    });
    await waitFor(() => {
      expect(taskCheckbox('First small win', true).checked).toBe(true);
    });
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      'all 1 task done',
    );

    // Wait for the optimistic write to settle, then reopen the task.
    await waitFor(() => {
      expect(taskCheckbox('First small win', true).disabled).toBe(false);
    });
    fireEvent.click(taskCheckbox('First small win', true));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('0');
    });
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      '0 of 1 task done',
    );
  });

  it('walks today’s square through levels 1–4 as 1, 2, 4, and 6 tasks complete', async () => {
    const titles = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
    const backend = await seedToday(titles);
    const { container } = render(<App backend={backend} />);
    await screen.findByRole('button', { name: 'Edit "One"' });

    for (let index = 0; index < titles.length; index += 1) {
      const title = titles[index] ?? '';
      fireEvent.click(taskCheckbox(title, false));
      const expectedLevel = levelForCompleted(index + 1);

      await waitFor(() => {
        expect(todayCell(container).dataset.level).toBe(String(expectedLevel));
      });
      // Let the pending flag clear before the next click so none is ignored.
      await waitFor(() => {
        expect(taskCheckbox(title, true).disabled).toBe(false);
      });
    }

    expect(todayCell(container).dataset.level).toBe('4');
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      'all 6 tasks done',
    );

    // Unchecking the sixth drops the day from 6 (level 4) to 5 (level 3).
    fireEvent.click(taskCheckbox('Six', true));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('3');
    });
    expect(container.querySelector('.today-stat')?.textContent).toContain(
      '5 of 6 tasks done',
    );
  });

  it('updates the square optimistically and rolls back if saving fails', async () => {
    const base = createDemoBackend();
    const todayIso = toLocalIsoDate(new Date());
    await base.createTask({
      title: 'Optimistic task',
      taskDate: todayIso,
    });
    const gate = deferred<Task>();
    const backend = wrapBackend({ toggleTask: () => gate.promise }, base);
    const { container } = render(<App backend={backend} />);
    await screen.findByRole('button', { name: 'Edit "Optimistic task"' });

    expect(todayCell(container).dataset.level).toBe('0');
    fireEvent.click(taskCheckbox('Optimistic task', false));

    // Before the backend has replied, the UI already shows the reward.
    expect(taskCheckbox('Optimistic task', true).checked).toBe(true);
    expect(todayCell(container).dataset.level).toBe('1');
    expect(taskCheckbox('Optimistic task', true).disabled).toBe(true);

    // The write fails → row and heatmap return to their pre-click state.
    gate.reject(new BackendError('storage', 'Tabular could not save that change.'));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('0');
    });
    expect(taskCheckbox('Optimistic task', false).checked).toBe(false);
    expect(taskCheckbox('Optimistic task', false).disabled).toBe(false);
    expect(screen.getByRole('alert').textContent).toContain(
      'Tabular could not save that change.',
    );
  });

  it('renames a task inline with Enter and cancels with Escape', async () => {
    const backend = await seedToday(['Draft title']);
    render(<App backend={backend} />);
    await screen.findByRole('button', { name: 'Edit "Draft title"' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit "Draft title"' }));
    const editInput = screen.getByLabelText('Edit task title') as HTMLInputElement;
    expect(editInput.value).toBe('Draft title');

    // Escape discards the edit and returns to the text view.
    fireEvent.change(editInput, { target: { value: 'Discard me' } });
    fireEvent.keyDown(editInput, { key: 'Escape' });
    expect(screen.queryByLabelText('Edit task title')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit "Draft title"' })).toBeTruthy();

    // Enter (form submit) saves a trimmed title.
    fireEvent.click(screen.getByRole('button', { name: 'Edit "Draft title"' }));
    const secondInput = screen.getByLabelText('Edit task title') as HTMLInputElement;
    fireEvent.change(secondInput, { target: { value: '  Final title  ' } });
    fireEvent.submit(secondInput.closest('form') as HTMLFormElement);

    expect(
      await screen.findByRole('button', { name: 'Edit "Final title"' }),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Edit task title')).toBeNull();
    // Renaming does not complete the task, so the panel still shows 0 of 1 done.
    expect(screen.getByText(/0 of 1 done/i)).toBeTruthy();
  });

  it('deletes a task, shows Undo, and restores it with its completion state', async () => {
    const backend = await seedToday(['Keep me']);
    const { container } = render(<App backend={backend} />);
    await screen.findByRole('button', { name: 'Edit "Keep me"' });

    fireEvent.click(taskCheckbox('Keep me', false));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('1');
    });
    await waitFor(() => {
      expect(taskCheckbox('Keep me', true).disabled).toBe(false);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete "Keep me"' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Edit "Keep me"' })).toBeNull();
    });
    expect(todayCell(container).dataset.level).toBe('0');

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Task deleted.');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    expect(
      await screen.findByRole('button', { name: 'Edit "Keep me"' }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('1');
    });
    expect(taskCheckbox('Keep me', true).checked).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows a dismissible error banner when the heatmap cannot load', async () => {
    const backend = wrapBackend({
      listDaySummaries: async () => {
        throw new BackendError('storage', 'Could not load the heatmap.');
      },
    });
    render(<App backend={backend} />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not load the heatmap.');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('<App /> panel and year controls', () => {
  it('toggles the Today panel from both the header and the panel close button', async () => {
    const backend = wrapBackend();
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const toggle = screen.getByRole('button', { name: 'Today' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('today-panel');

    // Header toggle hides the panel and asks the shell to shrink the window.
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    await waitFor(() => {
      expect(backend.panelCalls).toEqual([false]);
    });

    // Header toggle opens it again and the window widens.
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
    await waitFor(() => {
      expect(backend.panelCalls).toEqual([false, true]);
    });

    // The close button inside the panel does the same as toggling off.
    fireEvent.click(screen.getByRole('button', { name: 'Hide task panel' }));
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    await waitFor(() => {
      expect(backend.panelCalls).toEqual([false, true, false]);
    });
  });

  it('switches years, updates the grid length, and moves the ring off today', async () => {
    const { container } = render(<App backend={wrapBackend()} />);
    const currentYear = new Date().getFullYear();
    await screen.findByText('Nothing here yet.');

    fireEvent.click(screen.getByRole('button', { name: 'Next year' }));

    expect(screen.getByText(String(currentYear + 1))).toBeTruthy();
    await waitFor(() => {
      expect(renderedDayCount(container)).toBe(yearDates(currentYear + 1).length);
    });
    expect(container.querySelector('.heatmap-cell.is-today')).toBeNull();
    await waitFor(() => {
      expect(container.querySelector('.today-stat')?.textContent).toContain(
        `${currentYear + 1}: 0 tasks across 0 active days`,
      );
    });

    // Today's panel still shows today even while browsing another year.
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));

    expect(screen.getByText(String(currentYear))).toBeTruthy();
    await waitFor(() => {
      expect(container.querySelector('.heatmap-cell.is-today')).not.toBeNull();
    });
    await waitFor(() => {
      expect(container.querySelector('.today-stat')?.textContent).toContain(
        'no tasks yet',
      );
    });
  });
});
