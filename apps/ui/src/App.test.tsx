import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import {
  BackendError,
  type Task,
  type TaskBackend,
} from './data/backend';
import { createDemoBackend } from './data/demoBackend';
import type { HostedSyncInfo } from './data/types';
import * as desktopHost from './data/desktopHost';
import * as desktopWindow from './data/desktopWindow';
import * as desktopUpdater from './data/desktopUpdater';
import { ALWAYS_ON_TOP_STORAGE_KEY } from './features/window/alwaysOnTopPreference';
import {
  addDaysIso,
  formatReadableDate,
  levelForCompleted,
  toLocalIsoDate,
  yearDates,
} from './features/heatmap/heatmap';
import { LAYOUT_STORAGE_KEY } from './features/layout/layoutPreference';
import {
  WEEKDAY_OPTIONS,
  endDateForRepeatPreset,
  formatShortDate,
  formatWeekdaySchedule,
} from './features/routines/schedule';
import { downloadTextFile } from './features/export/download';

vi.mock('./features/export/download', () => ({
  downloadTextFile: vi.fn(),
}));

afterEach(() => {
  // Layout persistence writes to localStorage on mount; isolate every App test.
  window.localStorage.removeItem(LAYOUT_STORAGE_KEY);
  window.localStorage.removeItem(ALWAYS_ON_TOP_STORAGE_KEY);
  window.localStorage.removeItem(desktopUpdater.UPDATE_AUTO_CHECK_KEY);
  vi.mocked(downloadTextFile).mockClear();
  vi.restoreAllMocks();
});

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

function panelQueries() {
  // Scoping queries to the single day panel avoids re-computing accessible
  // names for 365 heatmap buttons on every task assertion.
  return within(screen.getByRole('complementary'));
}

function headerQueries() {
  // The app header is the first <header>; the day panel has its own inner
  // header, so scope by class to keep header lookups unambiguous.
  const header = document.querySelector<HTMLElement>('.app-header');
  if (!header) {
    throw new Error('App header is missing');
  }
  return within(header);
}

function taskCheckbox(title: string, done: boolean): HTMLInputElement {
  return panelQueries().getByRole('checkbox', {
    name: done ? `Mark "${title}" as not done` : `Mark "${title}" as done`,
  }) as HTMLInputElement;
}

describe('<App /> shell', () => {
  it('renders the heatmap and an open Today panel with no preview labels', async () => {
    const { container } = render(<App backend={wrapBackend()} />);
    const currentYear = new Date().getFullYear();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Ularis' }),
    ).toBeTruthy();
    // The brand is just logo + title; the old tagline under the title is gone.
    const brand = container.querySelector('.brand');
    expect(brand?.querySelector('h1')?.textContent).toBe('Ularis');
    expect(brand?.querySelector('p')).toBeNull();
    expect(brand?.textContent).toBe('Ularis');
    expect(screen.getByRole('heading', { level: 2, name: 'Today' })).toBeTruthy();

    // Panel is open by default and empty before any tasks exist.
    const panel = screen.getByRole('complementary', { name: 'Today' });
    expect(panel.id).toBe('today-panel');
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
    expect(panel.textContent).toContain('Completed tasks turn the grid green.');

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

  it('shows browser-only copy and backup guidance for the browser-local backend', async () => {
    const backend = wrapBackend({
      mode: 'browser',
      exportBackup: vi.fn(async () => ({
        schemaVersion: 6,
        tasks: [],
        notes: [],
        routines: [],
        dayTags: [],
      })),
    });
    render(<App backend={backend} />);

    expect(await screen.findByText('Browser only')).toBeTruthy();
    expect(screen.queryByText(/demo · not saved/i)).toBeNull();
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Backup/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Backup & restore' });
    expect(
      within(dialog).getByText(/saved in this browser and cannot be undone/i),
    ).toBeTruthy();
    expect(
      within(dialog).getByText(/Clearing this browser's site data can erase/i),
    ).toBeTruthy();
  });

  it('shows hosted offline sync status and refreshes after a hosted merge', async () => {
    const base = createDemoBackend();
    let listTaskCalls = 0;
    let currentInfo: HostedSyncInfo = {
      state: 'offline',
      pending: true,
      lastSyncedAt: null,
    };
    const listeners = new Set<(info: HostedSyncInfo) => void>();
    const backend = wrapBackend(
      {
        mode: 'http',
        getHostedSyncInfo: () => currentInfo,
        subscribeHostedSync: (listener) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        async listTasks(date) {
          listTaskCalls += 1;
          return base.listTasks(date);
        },
      },
      base,
    );
    render(<App backend={backend} />);

    expect(await screen.findByText('Offline · saved here')).toBeTruthy();
    await screen.findByText('Nothing here yet.');
    const callsBeforeSync = listTaskCalls;

    act(() => {
      currentInfo = {
        state: 'synced',
        pending: false,
        lastSyncedAt: '2026-12-24T10:00:00.000Z',
      };
      for (const listener of listeners) {
        listener(currentInfo);
      }
    });
    await waitFor(() =>
      expect(screen.queryByText('Offline · saved here')).toBeNull(),
    );

    act(() => {
      window.dispatchEvent(new Event('ularis-hosted-synced'));
    });
    await waitFor(() => expect(listTaskCalls).toBeGreaterThan(callsBeforeSync));
  });
});

describe('<App /> exports (M3.8)', () => {
  it('downloads a task export from a task row', async () => {
    const base = createDemoBackend();
    const todayIso = toLocalIsoDate(new Date());
    const created = await base.createTask({
      title: 'Export me',
      notes: 'Task note line',
      taskDate: todayIso,
    });
    await base.toggleTask(created.id);
    render(<App backend={wrapBackend({}, base)} />);

    fireEvent.click(
      await panelQueries().findByRole('button', {
        name: 'Export task "Export me"',
      }),
    );
    await waitFor(() =>
      expect(vi.mocked(downloadTextFile)).toHaveBeenCalledWith(
        `ularis-task-${todayIso}-Export-me.md`,
        expect.stringContaining('Task note line'),
        'text/markdown;charset=utf-8',
      ),
    );
    const content = vi.mocked(downloadTextFile).mock.calls[0]?.[1] as string;
    expect(content).toContain('Status: Completed');
  });

  it('exports the day with tasks and flushes the unsaved daily note draft', async () => {
    const base = createDemoBackend();
    const todayIso = toLocalIsoDate(new Date());
    await base.createTask({ title: 'Day task', taskDate: todayIso });
    render(<App backend={wrapBackend({}, base)} />);
    await panelQueries().findByText('Day task');

    fireEvent.click(panelQueries().getByRole('button', { name: /Daily note/i }));
    fireEvent.change(panelQueries().getByLabelText('Daily note for today'), {
      target: { value: 'Fresh draft line' },
    });
    fireEvent.click(panelQueries().getByRole('button', { name: 'Export day' }));

    await waitFor(() => expect(vi.mocked(downloadTextFile)).toHaveBeenCalled());
    const [filename, content] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(filename).toBe(`ularis-day-${todayIso}.md`);
    expect(String(content)).toContain('- [ ] Day task');
    expect(String(content)).toContain('Fresh draft line');
    await waitFor(async () =>
      expect((await base.getDayNote(todayIso))?.body).toBe('Fresh draft line'),
    );
  });

  it('downloads a self-contained printable year overview', async () => {
    const base = createDemoBackend();
    const todayIso = toLocalIsoDate(new Date());
    const year = new Date().getFullYear();
    await base.createTask({ title: 'Year task', taskDate: todayIso });
    render(<App backend={wrapBackend({}, base)} />);
    await panelQueries().findByText('Year task');

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /^Year overview/ }),
    );
    await waitFor(() => expect(vi.mocked(downloadTextFile)).toHaveBeenCalled());
    const [filename, content, mime] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(filename).toBe(`ularis-${year}-overview.html`);
    expect(mime).toBe('text/html;charset=utf-8');
    expect(String(content)).toContain(`Ularis — ${year} Year Overview`);
    expect(String(content)).toContain('Year task');
  });

  it('downloads the viewed year tasks as CSV from Settings', async () => {
    const base = createDemoBackend();
    const todayIso = toLocalIsoDate(new Date());
    const year = new Date().getFullYear();
    const created = await base.createTask({
      title: 'CSV task',
      notes: 'CSV notes',
      taskDate: todayIso,
    });
    await base.toggleTask(created.id);
    render(<App backend={wrapBackend({}, base)} />);
    await panelQueries().findByText('CSV task');

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /^Tasks CSV/ }),
    );
    await waitFor(() => expect(vi.mocked(downloadTextFile)).toHaveBeenCalled());
    const [filename, content, mime] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(filename).toBe(`ularis-${year}-tasks.csv`);
    expect(mime).toBe('text/csv;charset=utf-8');
    expect(String(content)).toContain(
      'date,title,notes,completed,completed_at,routine,created_at,updated_at,id,waiting_on',
    );
    expect(String(content)).toContain('CSV task');
    expect(String(content)).toContain('CSV notes');
    expect(String(content)).toContain(',true,');
  });

  it('opens the share card dialog and downloads SVG and HTML cards without task text', async () => {
    const base = createDemoBackend();
    const todayIso = toLocalIsoDate(new Date());
    const year = new Date().getFullYear();
    const created = await base.createTask({ title: 'Share task', taskDate: todayIso });
    await base.toggleTask(created.id);
    render(<App backend={wrapBackend({}, base)} />);
    await panelQueries().findByText('Share task');

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /^Share card/ }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Share progress card',
    });
    const downloadSvg = await within(dialog).findByRole('button', {
      name: 'Download SVG',
    });
    fireEvent.change(within(dialog).getByLabelText('Display name (optional)'), {
      target: { value: 'Alex' },
    });
    fireEvent.click(downloadSvg);
    await waitFor(() => expect(vi.mocked(downloadTextFile)).toHaveBeenCalledTimes(1));
    const [svgName, svgContent, svgMime] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(svgName).toBe(`ularis-${year}-progress-card.svg`);
    expect(svgMime).toBe('image/svg+xml;charset=utf-8');
    expect(String(svgContent)).toContain('Alex');
    expect(String(svgContent)).toContain('1 task completed');
    expect(String(svgContent)).not.toContain('Share task');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Download HTML page' }));
    await waitFor(() => expect(vi.mocked(downloadTextFile)).toHaveBeenCalledTimes(2));
    const [htmlName, htmlContent, htmlMime] = vi.mocked(downloadTextFile).mock.calls[1]!;
    expect(htmlName).toBe(`ularis-${year}-progress-card.html`);
    expect(htmlMime).toBe('text/html;charset=utf-8');
    expect(String(htmlContent)).toContain('Ularis - ' + year + ' progress card');
    expect(String(htmlContent)).not.toContain('Share task');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Share progress card' })).toBeNull();
  });

  it('exports and restores a JSON backup from Settings with confirmation and refresh', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backup = {
      schemaVersion: 6,
      tasks: [],
      notes: [],
      routines: [],
      dayTags: [],
    };
    const exportBackup = vi.fn(async () => backup);
    const importBackup = vi.fn(async () => backup);
    const base = createDemoBackend();
    await base.createTask({ title: 'Before restore', taskDate: todayIso });
    const listTasksSpy = vi.spyOn(base, 'listTasks');
    const backend = wrapBackend({ mode: 'local', exportBackup, importBackup }, base);
    render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Before restore"' });

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /^Backup/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Backup & restore' });

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Download backup JSON' }),
    );
    await waitFor(() =>
      expect(vi.mocked(downloadTextFile)).toHaveBeenCalledWith(
        `ularis-backup-${todayIso}.json`,
        JSON.stringify(backup, null, 2),
        'application/json;charset=utf-8',
      ),
    );
    expect(exportBackup).toHaveBeenCalledTimes(1);

    const input = within(dialog).getByLabelText('Choose backup file') as HTMLInputElement;
    const file = {
      name: 'my-backup.json',
      text: async () => JSON.stringify(backup),
    } as unknown as File;
    fireEvent.change(input, { target: { files: [file] } });
    await within(dialog).findByText(/my-backup\.json/);
    expect(importBackup).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore backup' }));
    await waitFor(() => expect(importBackup).toHaveBeenCalledWith(backup));
    await within(dialog).findByText('Backup restored. Data reloaded from the backup.');
    await waitFor(() => expect(listTasksSpy.mock.calls.length).toBeGreaterThan(1));

    const badFile = {
      name: 'bad.json',
      text: async () => 'not json',
    } as unknown as File;
    fireEvent.change(input, { target: { files: [badFile] } });
    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toContain('not valid JSON');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Backup & restore' })).toBeNull();
  });

  it('shows desktop automatic backup status and folder in the backup dialog', async () => {
    const getBackupStatus = vi.fn(async () => ({
      backupDirectory: 'C:\\Users\\demo\\AppData\\Roaming\\com.ularis.desktop\\backups',
      lastAutoBackupDate: '2026-12-22',
      autoBackupCount: 3,
      autoBackupRetention: 7,
    }));
    const backend = wrapBackend({ mode: 'local', getBackupStatus });
    render(<App backend={backend} />);

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /^Backup/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Backup & restore' });
    await within(dialog).findByText(
      /Automatic backups: 3 of 7 daily copies saved \(latest 2026-12-22\)/,
    );
    expect(
      within(dialog).getByText(/com\.ularis\.desktop\\backups/),
    ).toBeTruthy();
    expect(getBackupStatus).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  });
});

describe('<App /> daily loop', () => {
  it('schedules a one-off task for a future day without showing it in Today', async () => {
    const base = createDemoBackend();
    const backend = wrapBackend({}, base);
    const todayIso = toLocalIsoDate(new Date());
    const tomorrow = addDaysIso(todayIso, 1);
    if (!tomorrow) {
      throw new Error('Could not compute tomorrow');
    }
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.change(panelQueries().getByLabelText('Task date'), {
      target: { value: tomorrow },
    });
    fireEvent.change(panelQueries().getByLabelText('New task title'), {
      target: { value: 'Tomorrow task' },
    });
    fireEvent.click(panelQueries().getByRole('button', { name: 'Add task' }));

    expect(
      await panelQueries().findByText(
        `Task added for ${formatReadableDate(tomorrow)}.`,
      ),
    ).toBeTruthy();
    expect(panelQueries().queryByText('Tomorrow task')).toBeNull();
    expect(
      (panelQueries().getByLabelText('Task date') as HTMLInputElement).value,
    ).toBe(todayIso);
    expect((await base.listTasks(tomorrow)).map((task) => task.title)).toEqual([
      'Tomorrow task',
    ]);

    // Selecting the future day shows the scheduled task in read-only detail.
    const futureCell = container.querySelector<HTMLButtonElement>(
      `button.heatmap-cell[data-date="${tomorrow}"]`,
    );
    if (futureCell) {
      fireEvent.click(futureCell);
      expect(await panelQueries().findByText('Tomorrow task')).toBeTruthy();
    }
  });

  it('adds a trimmed task, completes it with instant heatmap feedback, and reopens it', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const input = screen.getByLabelText('New task title');
    const addButton = panelQueries().getByRole('button', { name: 'Add task' });
    expect((addButton as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(input, { target: { value: '  First small win  ' } });
    expect((addButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(addButton);

    const titleButton = await panelQueries().findByRole('button', {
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

  it('scores the heatmap relative to the year peak so smaller days lighten', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const currentYear = Number(todayIso.slice(0, 4));
    const busyDate =
      todayIso === `${currentYear}-01-01`
        ? `${currentYear}-01-02`
        : `${currentYear}-01-01`;
    const base = createDemoBackend();
    for (const title of ['One', 'Two']) {
      const task = await base.createTask({ title, taskDate: todayIso });
      await base.toggleTask(task.id);
    }
    const backend = wrapBackend(
      {
        // Yesterday/busy day had 10 completed tasks: the adaptive peak is 10.
        listDaySummaries: async () => [
          { date: busyDate, completed: 10, heatLevel: 4 },
        ],
      },
      base,
    );

    const { container } = render(<App backend={backend} />);
    // 2 completed tasks is 20% of peak 10 → level 1 (the fixed table gave 2).
    await waitFor(() => expect(todayCell(container).dataset.level).toBe('1'));
    expect(
      container.querySelector<HTMLElement>(
        `.heatmap-cell[data-date="${busyDate}"]`,
      )?.dataset.level,
    ).toBe('4');
  });

  it("walks today's square through levels 1-4 as 1, 2, 4, and 6 tasks complete", async () => {
    const titles = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
    const backend = await seedToday(titles);
    const { container } = render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "One"' });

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
    await panelQueries().findByRole('button', { name: 'Edit "Optimistic task"' });

    expect(todayCell(container).dataset.level).toBe('0');
    fireEvent.click(taskCheckbox('Optimistic task', false));

    // Before the backend has replied, the UI already shows the reward.
    expect(taskCheckbox('Optimistic task', true).checked).toBe(true);
    expect(todayCell(container).dataset.level).toBe('1');
    expect(taskCheckbox('Optimistic task', true).disabled).toBe(true);

    // The write fails → row and heatmap return to their pre-click state.
    gate.reject(new BackendError('storage', 'Ularis could not save that change.'));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('0');
    });
    expect(taskCheckbox('Optimistic task', false).checked).toBe(false);
    expect(taskCheckbox('Optimistic task', false).disabled).toBe(false);
    expect(screen.getByRole('alert').textContent).toContain(
      'Ularis could not save that change.',
    );
  });

  it('renames a task inline with Enter and cancels with Escape', async () => {
    const backend = await seedToday(['Draft title']);
    render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Draft title"' });

    fireEvent.click(panelQueries().getByRole('button', { name: 'Edit "Draft title"' }));
    const editInput = screen.getByLabelText('Edit task title') as HTMLInputElement;
    expect(editInput.value).toBe('Draft title');

    // Escape discards the edit and returns to the text view.
    fireEvent.change(editInput, { target: { value: 'Discard me' } });
    fireEvent.keyDown(editInput, { key: 'Escape' });
    expect(screen.queryByLabelText('Edit task title')).toBeNull();
    expect(panelQueries().getByRole('button', { name: 'Edit "Draft title"' })).toBeTruthy();

    // Enter (form submit) saves a trimmed title.
    fireEvent.click(panelQueries().getByRole('button', { name: 'Edit "Draft title"' }));
    const secondInput = screen.getByLabelText('Edit task title') as HTMLInputElement;
    fireEvent.change(secondInput, { target: { value: '  Final title  ' } });
    fireEvent.submit(secondInput.closest('form') as HTMLFormElement);

    expect(
      await panelQueries().findByRole('button', { name: 'Edit "Final title"' }),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Edit task title')).toBeNull();
    // Renaming does not complete the task, so the panel still shows 0 of 1 done.
    expect(screen.getByText(/0 of 1 done/i)).toBeTruthy();
  });

  it('edits task notes in the inline task form and clears them on save', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = await seedToday(['Notes task']);
    render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Notes task"' });

    fireEvent.click(panelQueries().getByRole('button', { name: 'Edit "Notes task"' }));
    const titleInput = screen.getByLabelText('Edit task title');
    const notesInput = screen.getByLabelText('Task notes') as HTMLTextAreaElement;
    expect(notesInput.value).toBe('');
    fireEvent.change(notesInput, {
      target: { value: 'Bring the folder\nAsk about parking' },
    });
    fireEvent.submit(titleInput.closest('form') as HTMLFormElement);

    await waitFor(async () => {
      const [stored] = await backend.listTasks(todayIso);
      expect(stored?.notes).toBe('Bring the folder\nAsk about parking');
    });

    fireEvent.click(
      await panelQueries().findByRole('button', { name: 'Edit "Notes task"' }),
    );
    expect((screen.getByLabelText('Task notes') as HTMLTextAreaElement).value).toBe(
      'Bring the folder\nAsk about parking',
    );
    fireEvent.change(screen.getByLabelText('Edit task title'), {
      target: { value: 'Renamed with notes' },
    });
    fireEvent.change(screen.getByLabelText('Task notes'), {
      target: { value: '' },
    });
    fireEvent.submit(
      screen.getByLabelText('Edit task title').closest('form') as HTMLFormElement,
    );

    await waitFor(async () => {
      const tasks = await backend.listTasks(todayIso);
      expect(tasks[0]?.title).toBe('Renamed with notes');
      expect(tasks[0]?.notes).toBe('');
    });
    expect(
      await panelQueries().findByRole('button', { name: 'Edit "Renamed with notes"' }),
    ).toBeTruthy();
  });

  it('edits waiting-on text, shows a chip, and filters open waiting tasks', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = await seedToday(['Chase invoice', 'Send file']);
    render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Chase invoice"' });

    fireEvent.click(panelQueries().getByRole('button', { name: 'Edit "Chase invoice"' }));
    const titleInput = screen.getByLabelText('Edit task title');
    const waitingInput = screen.getByLabelText('Waiting on') as HTMLInputElement;
    expect(waitingInput.value).toBe('');
    fireEvent.change(waitingInput, { target: { value: '  Alex  ' } });
    fireEvent.submit(titleInput.closest('form') as HTMLFormElement);

    expect(await panelQueries().findByText('Waiting on Alex')).toBeTruthy();
    await waitFor(
      async () => {
        const stored = (await backend.listTasks(todayIso)).find(
          (task) => task.title === 'Chase invoice',
        );
        expect(stored?.waitingOn).toBe('Alex');
      },
      { timeout: 4000 },
    );

    const filter = panelQueries().getByRole('button', { name: 'Waiting on others (1)' });
    expect(filter.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(filter);
    expect(filter.getAttribute('aria-pressed')).toBe('true');
    expect(panelQueries().getByText('Chase invoice')).toBeTruthy();
    expect(panelQueries().queryByText('Send file')).toBeNull();

    // Completing the task removes its chip and clears the waiting-only view.
    fireEvent.click(taskCheckbox('Chase invoice', false));
    await waitFor(() =>
      expect(panelQueries().queryByText('Waiting on Alex')).toBeNull(),
    );
    expect(
      await panelQueries().findByText('No open tasks waiting on someone else.'),
    ).toBeTruthy();
    fireEvent.click(panelQueries().getByRole('button', { name: 'Waiting on others (0)' }));
    expect(await panelQueries().findByText('Send file')).toBeTruthy();
  });

  it('supports keyboard shortcuts and opens the lazy shortcut sheet outside inputs', async () => {
    const backend = await seedToday(['Shortcut task']);
    render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Shortcut task"' });

    // Hide the panel, switch to Tasks, then N opens Today and focuses quick-add.
    fireEvent.click(headerQueries().getByRole('button', { name: 'Today' }));
    await waitFor(() =>
      expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull(),
    );
    fireEvent.keyDown(document.body, { key: '2' });
    await waitFor(() =>
      expect(
        headerQueries().getByRole('tab', { name: 'Tasks' }).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    fireEvent.keyDown(document.body, { key: 'n' });
    await waitFor(() =>
      expect(panelQueries().getByLabelText('New task title')).toBe(document.activeElement),
    );
    expect(
      headerQueries().getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected'),
    ).toBe('true');

    // Shortcut sheet opens from `?`, lists shortcuts, and closes with Escape.
    const quickAdd = panelQueries().getByLabelText('New task title');
    quickAdd.blur();
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(dialog).getByText('Open Today and focus quick-add')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull(),
    );

    // Typing in a text field never triggers global shortcuts.
    fireEvent.keyDown(quickAdd, { key: '2' });
    fireEvent.keyDown(quickAdd, { key: 't' });
    expect(
      headerQueries().getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected'),
    ).toBe('true');

    // The Settings menu item opens the same sheet; the Close button closes it.
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Keyboard shortcuts' }),
    );
    const dialog2 = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull(),
    );
  });

  it('deletes a task, shows Undo, and restores it with its completion state', async () => {
    const backend = await seedToday(['Keep me']);
    const { container } = render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Keep me"' });

    fireEvent.click(taskCheckbox('Keep me', false));
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('1');
    });
    await waitFor(() => {
      expect(taskCheckbox('Keep me', true).disabled).toBe(false);
    });

    fireEvent.click(panelQueries().getByRole('button', { name: 'Delete "Keep me"' }));

    await waitFor(() => {
      expect(panelQueries().queryByRole('button', { name: 'Edit "Keep me"' })).toBeNull();
    });
    expect(todayCell(container).dataset.level).toBe('0');

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Task deleted.');
    fireEvent.click(panelQueries().getByRole('button', { name: 'Undo' }));

    expect(
      await panelQueries().findByRole('button', { name: 'Edit "Keep me"' }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(todayCell(container).dataset.level).toBe('1');
    });
    expect(taskCheckbox('Keep me', true).checked).toBe(true);
    expect((await screen.findByRole('status')).textContent).toBe('Task restored.');
    expect(panelQueries().queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('keeps Undo available when restore fails and retries successfully', async () => {
    const backend = await seedToday(['Retry me']);
    let failRestore = true;
    const wrapped = wrapBackend(
      {
        async restoreTask(id: string) {
          if (failRestore) {
            failRestore = false;
            throw new BackendError('storage', 'Temporary storage failure.');
          }
          return backend.restoreTask(id);
        },
      },
      backend,
    );
    render(<App backend={wrapped} />);
    await panelQueries().findByRole('button', { name: 'Edit "Retry me"' });

    fireEvent.click(panelQueries().getByRole('button', { name: 'Delete "Retry me"' }));
    expect((await screen.findByRole('status')).textContent).toContain('Task deleted.');

    fireEvent.click(panelQueries().getByRole('button', { name: 'Undo' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Temporary storage failure.',
    );
    expect(panelQueries().queryByRole('button', { name: 'Edit "Retry me"' })).toBeNull();
    const retryButton = panelQueries().getByRole('button', { name: 'Undo' }) as HTMLButtonElement;
    await waitFor(() => expect(retryButton.disabled).toBe(false));

    fireEvent.click(retryButton);
    expect(
      await panelQueries().findByRole('button', { name: 'Edit "Retry me"' }),
    ).toBeTruthy();
    expect((await screen.findByRole('status')).textContent).toBe('Task restored.');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('replaces a restored notice when another task is deleted', async () => {
    const backend = await seedToday(['First', 'Second']);
    render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "First"' });

    fireEvent.click(panelQueries().getByRole('button', { name: 'Delete "First"' }));
    expect((await screen.findByRole('status')).textContent).toContain('Task deleted.');
    fireEvent.click(panelQueries().getByRole('button', { name: 'Undo' }));
    expect(await panelQueries().findByRole('button', { name: 'Edit "First"' })).toBeTruthy();
    expect((await screen.findByRole('status')).textContent).toBe('Task restored.');

    fireEvent.click(panelQueries().getByRole('button', { name: 'Delete "Second"' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('Task deleted.');
    });
  });

  it('keeps quick-add enabled while tasks load and merges the delayed list', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const base = createDemoBackend();
    await base.createTask({ title: 'Existing task', taskDate: todayIso });
    const existing = await base.listTasks(todayIso);
    const listGate = deferred<Task[]>();
    const backend = wrapBackend({ listTasks: () => listGate.promise }, base);

    render(<App backend={backend} />);
    const input = screen.getByLabelText('New task title') as HTMLInputElement;
    // The input is never disabled: midnight reloads must not blur it.
    expect(input.disabled).toBe(false);
    expect(panelQueries().getByText(/loading…/i)).toBeTruthy();

    fireEvent.change(input, { target: { value: 'Added while loading' } });
    fireEvent.click(
      panelQueries().getByRole('button', { name: 'Add task' }),
    );
    expect(
      await panelQueries().findByRole('button', {
        name: 'Edit "Added while loading"',
      }),
    ).toBeTruthy();

    // The delayed list response arrives with the pre-existing task; it must be
    // merged with the task that was just added instead of overwriting it.
    listGate.resolve(existing);
    expect(
      await panelQueries().findByRole('button', { name: 'Edit "Existing task"' }),
    ).toBeTruthy();
    expect(
      panelQueries().getByRole('button', { name: 'Edit "Added while loading"' }),
    ).toBeTruthy();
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

    fireEvent.click(screen.getByText('Dismiss'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('<App /> panel and year controls', () => {
  it('toggles the Today panel from both the header and the panel close button', async () => {
    const backend = wrapBackend();
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const toggle = headerQueries().getByRole('button', { name: 'Today' });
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
    fireEvent.click(panelQueries().getByRole('button', { name: 'Hide task panel' }));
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

    fireEvent.click(headerQueries().getByRole('button', { name: 'Next year' }));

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

    fireEvent.click(headerQueries().getByRole('button', { name: 'Previous year' }));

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

describe('<App /> heatmap size toggle', () => {
  it('defaults to Large auto-fit and Compact hides the panel and shrinks the window; Large restores both', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const large = headerQueries().getByRole('button', { name: 'Large' });
    const compact = headerQueries().getByRole('button', { name: 'Compact' });
    expect(large.getAttribute('aria-pressed')).toBe('true');
    expect(compact.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();

    fireEvent.click(compact);
    expect(large.getAttribute('aria-pressed')).toBe('false');
    expect(compact.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.heatmap')?.getAttribute('data-size')).toBe('compact');
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    expect(
      headerQueries().getByRole('button', { name: 'Today' }).getAttribute('aria-pressed'),
    ).toBe('false');
    await waitFor(() => expect(backend.panelCalls).toEqual([false]));

    fireEvent.click(large);
    expect(large.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
    expect(
      headerQueries().getByRole('button', { name: 'Today' }).getAttribute('aria-pressed'),
    ).toBe('true');
    await waitFor(() => expect(backend.panelCalls).toEqual([false, true]));
  });

  it('opens the day panel in Large mode when Today is clicked from Compact', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.click(headerQueries().getByRole('button', { name: 'Compact' }));
    await waitFor(() => expect(backend.panelCalls).toEqual([false]));

    const todayToggle = headerQueries().getByRole('button', { name: 'Today' });
    fireEvent.click(todayToggle);
    expect(container.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(
      headerQueries().getByRole('button', { name: 'Large' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(todayToggle.getAttribute('aria-pressed')).toBe('true');
    expect(todayToggle.getAttribute('aria-controls')).toBe('today-panel');
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
    await waitFor(() => expect(backend.panelCalls).toEqual([false, true]));
  });

  it('remembers a hidden Today panel across Compact → Large and opens it when selecting a day', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    // Hide the panel first in Large mode.
    fireEvent.click(headerQueries().getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(backend.panelCalls).toEqual([false]));

    // Compact then Large keeps the panel hidden (restores prior state).
    fireEvent.click(headerQueries().getByRole('button', { name: 'Compact' }));
    await waitFor(() => expect(backend.panelCalls).toEqual([false, false]));
    fireEvent.click(headerQueries().getByRole('button', { name: 'Large' }));
    await waitFor(() => expect(backend.panelCalls).toEqual([false, false, false]));
    expect(container.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();

    // Compact again, then select a day: day detail opens in Large mode so the
    // panel can be read.
    fireEvent.click(headerQueries().getByRole('button', { name: 'Compact' }));
    await waitFor(() => expect(backend.panelCalls).toEqual([false, false, false, false]));
    fireEvent.click(heatmapDayButton(container, pickOtherDateInCurrentYear()));
    expect(container.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(
      headerQueries().getByRole('button', { name: 'Large' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      await screen.findByRole('button', { name: 'Back to today' }),
    ).toBeTruthy();
    expect(screen.getByRole('complementary')).toBeTruthy();
  });

  it('keeps Compact while visiting Tasks and shrinks the window again on return', async () => {
    const backend = wrapBackend();
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.click(headerQueries().getByRole('button', { name: 'Compact' }));
    await waitFor(() => expect(backend.panelCalls).toEqual([false]));

    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));
    await screen.findByRole('heading', { level: 2, name: 'Recurring tasks' });
    // Today and size toggles belong to Overview only.
    expect(headerQueries().queryByRole('button', { name: 'Compact' })).toBeNull();
    expect(headerQueries().queryByRole('button', { name: 'Large' })).toBeNull();
    expect(headerQueries().queryByRole('button', { name: 'Today' })).toBeNull();
    await waitFor(() => expect(backend.panelCalls).toEqual([false, true]));

    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    await waitFor(() =>
      expect(document.querySelector('.heatmap')?.getAttribute('data-size')).toBe('compact'),
    );
    await waitFor(() => expect(backend.panelCalls).toEqual([false, true, false]));
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    expect(
      headerQueries().getByRole('button', { name: 'Compact' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });
});

describe('<App /> desktop shell frame', () => {
  it('integrates the custom window controls into the header line only for the Tauri/local backend', async () => {
    const browserView = render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    expect(document.querySelector('.desktop-stage')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Window controls' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Phone' })).toBeNull();
    expect(headerQueries().getByRole('button', { name: 'Settings' })).toBeTruthy();
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    expect(
      screen.getByRole('menuitem', { name: /^Year overview/ }),
    ).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: /^Phone access/ })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /^Day tags/ })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /^Sync/ })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /^Check for updates/ })).toBeNull();
    expect(screen.queryByRole('menuitemcheckbox', { name: /^Always on top/ })).toBeNull();
    expect(document.querySelector('.desktop-resize-handle')).toBeNull();
    expect(
      document.querySelector('.app-header')?.getAttribute('data-tauri-drag-region'),
    ).toBeNull();
    browserView.unmount();

    const desktopBackend = wrapBackend({ mode: 'local' });
    const desktopView = render(<App backend={desktopBackend} />);
    await screen.findByText('Nothing here yet.');
    expect(document.documentElement.classList.contains('desktop-shell')).toBe(true);
    expect(desktopView.container.querySelector('.desktop-stage .app.app--desktop')).toBeTruthy();
    // No separate title rail; the existing app header is the draggable title row
    // and the window controls live in its action group with the other buttons.
    expect(desktopView.container.querySelector('.desktop-titlebar')).toBeNull();
    expect(desktopView.container.querySelector('.desktop-drag-zone')).toBeNull();
    const header = desktopView.container.querySelector<HTMLElement>('.app-header');
    expect(header?.getAttribute('data-tauri-drag-region')).toBe('deep');
    expect(
      header?.querySelector('.header-actions [role="group"][aria-label="Window controls"]'),
    ).toBeTruthy();
    expect(
      desktopView.container.querySelectorAll('.desktop-resize-handle'),
    ).toHaveLength(8);
    expect(
      screen.getByRole('button', { name: 'Minimize window' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Maximize window' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close window' })).toBeTruthy();

    // The controls are safe no-ops outside the real Tauri runtime (jsdom tests).
    fireEvent.click(screen.getByRole('button', { name: 'Minimize window' }));
    fireEvent.click(screen.getByRole('button', { name: 'Maximize window' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close window' }));
    // Existing header controls share the same line inside the widget card.
    expect(headerQueries().getByRole('tab', { name: 'Tasks' })).toBeTruthy();
    expect(headerQueries().getByRole('button', { name: 'Large' })).toBeTruthy();
    expect(headerQueries().getByRole('button', { name: 'Today' })).toBeTruthy();
    const settingsButton = headerQueries().getByRole('button', { name: 'Settings' });
    fireEvent.click(settingsButton);
    expect(
      await screen.findByRole('menuitem', { name: /^Phone access/ }),
    ).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /^Day tags/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /^Sync/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /^Check for updates/ })).toBeTruthy();
    const alwaysOnTop = screen.getByRole('menuitemcheckbox', {
      name: /^Always on top Off$/,
    });
    expect(alwaysOnTop.getAttribute('aria-checked')).toBe('false');
    expect(
      screen.getByRole('menuitem', { name: /^Year overview/ }),
    ).toBeTruthy();
    // Arrow keys cycle menu items; Escape closes and returns focus to Settings.
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(
      screen.getByRole('menuitem', { name: /^Day tags/ }),
    ).toBe(document.activeElement);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(settingsButton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(settingsButton);
    // Outside the real Tauri runtime the host wrapper is a safe no-op.
    fireEvent.click(settingsButton);
    fireEvent.click(
      await screen.findByRole('menuitem', { name: /^Phone access/ }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    desktopView.unmount();
    expect(document.documentElement.classList.contains('desktop-shell')).toBe(false);
  });
});

describe('<App /> phone access QR codes', () => {
  it('renders QR previews for reachable addresses without embedding the token', async () => {
    const token = 'a'.repeat(64);
    const urls = [
      'http://100.64.0.10:4173/',
      'http://192.168.1.10:4173/',
      'http://127.0.0.1:4173/',
    ];
    const start = vi.spyOn(desktopHost, 'startDesktopPhoneHost').mockResolvedValue({
      running: true,
      port: 4173,
      urls,
      token,
    });
    const renderQr = vi
      .spyOn(desktopHost, 'renderDesktopPhoneUrlQr')
      .mockResolvedValue('<svg viewBox="0 0 180 180"></svg>');

    render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Phone access/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Phone access' });
    const images = await within(dialog).findAllByRole('img');
    expect(images).toHaveLength(2);
    expect(images.map((image) => image.getAttribute('alt'))).toEqual([
      'QR code for the Tailscale phone address',
      'QR code for the Wi-Fi / LAN phone address',
    ]);
    for (const image of images) {
      const src = image.getAttribute('src') ?? '';
      expect(src.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
      expect(src).not.toContain(token);
    }
    expect(within(dialog).getByText(/never the access token/i)).toBeTruthy();
    expect(start).toHaveBeenCalled();
    await waitFor(() =>
      expect(renderQr).toHaveBeenCalledWith('http://100.64.0.10:4173/'),
    );
    expect(renderQr).toHaveBeenCalledWith('http://192.168.1.10:4173/');
    expect(renderQr).not.toHaveBeenCalledWith('http://127.0.0.1:4173/');
  });

  it('explains when only a loopback address is available', async () => {
    vi.spyOn(desktopHost, 'startDesktopPhoneHost').mockResolvedValue({
      running: true,
      port: 4173,
      urls: ['http://127.0.0.1:4173/'],
      token: 'b'.repeat(64),
    });
    const renderQr = vi.spyOn(desktopHost, 'renderDesktopPhoneUrlQr');

    render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Phone access/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Phone access' });
    expect(
      within(dialog).getByText(/No phone-reachable address was found/i),
    ).toBeTruthy();
    expect(within(dialog).queryAllByRole('img')).toHaveLength(0);
    expect(renderQr).not.toHaveBeenCalled();
  });
});

describe('<App /> phone passphrase rotation', () => {
  it('replaces the phone token with a new word passphrase and restarts access', async () => {
    const firstToken = 'a'.repeat(64);
    const newToken = 'amber-cabin-drift-ember-frost-grove-honey';
    const start = vi
      .spyOn(desktopHost, 'startDesktopPhoneHost')
      .mockResolvedValueOnce({
        running: true,
        port: 4173,
        urls: ['http://100.64.0.10:4173/'],
        token: firstToken,
      })
      .mockResolvedValueOnce({
        running: true,
        port: 4174,
        urls: ['http://100.64.0.10:4174/'],
        token: newToken,
      });
    const stop = vi.spyOn(desktopHost, 'stopDesktopPhoneHost').mockResolvedValue();
    const rotate = vi
      .spyOn(desktopHost, 'rotateDesktopPhoneToken')
      .mockResolvedValue(newToken);
    vi.spyOn(desktopHost, 'getDesktopPhoneHostStatus').mockResolvedValue(null);
    vi.spyOn(desktopHost, 'renderDesktopPhoneUrlQr').mockResolvedValue(
      '<svg viewBox="0 0 180 180"></svg>',
    );

    render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Phone access/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Phone access' });
    expect(
      (within(dialog).getByLabelText('Access token or passphrase') as HTMLInputElement).value,
    ).toBe(firstToken);

    fireEvent.click(within(dialog).getByRole('button', { name: 'New passphrase' }));
    expect(
      await within(dialog).findByText('New passphrase created. Enter it on your phone once.'),
    ).toBeTruthy();
    expect(
      (within(dialog).getByLabelText('Access token or passphrase') as HTMLInputElement).value,
    ).toBe(newToken);
    expect(stop).toHaveBeenCalled();
    expect(rotate).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(2);
    expect(
      within(dialog).getByText(/enter the words with spaces or hyphens/i),
    ).toBeTruthy();
  });
});

describe('<App /> desktop always-on-top pin', () => {
  it('restores a saved pin on launch and toggles On/Off from Settings', async () => {
    window.localStorage.setItem(ALWAYS_ON_TOP_STORAGE_KEY, 'true');
    const setPin = vi
      .spyOn(desktopWindow, 'setDesktopAlwaysOnTop')
      .mockResolvedValue(true);
    const view = render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');
    await waitFor(() => expect(setPin).toHaveBeenCalledWith(true));

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    const toggle = await screen.findByRole('menuitemcheckbox', {
      name: 'Always on top On',
    });
    expect(toggle.textContent).toContain('Always on top');
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    setPin.mockResolvedValue(false);
    fireEvent.click(toggle);
    await waitFor(() => expect(setPin).toHaveBeenLastCalledWith(false));
    const offToggle = await screen.findByRole('menuitemcheckbox', {
      name: 'Always on top Off',
    });
    expect(offToggle.getAttribute('aria-checked')).toBe('false');
    // The menu stays open so the updated On/Off state is immediately visible.
    expect(screen.getByRole('menu', { name: 'Settings' })).toBeTruthy();
    expect(window.localStorage.getItem(ALWAYS_ON_TOP_STORAGE_KEY)).toBe('false');

    setPin.mockResolvedValue(true);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(
        screen.getByRole('menuitemcheckbox', { name: 'Always on top On' }),
      ).toBeTruthy(),
    );
    expect(window.localStorage.getItem(ALWAYS_ON_TOP_STORAGE_KEY)).toBe('true');
    view.unmount();
  });

  it('stays Off when the desktop window API refuses or is unavailable', async () => {
    const setPin = vi
      .spyOn(desktopWindow, 'setDesktopAlwaysOnTop')
      .mockResolvedValue(null);
    render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    const toggle = await screen.findByRole('menuitemcheckbox', {
      name: 'Always on top Off',
    });
    fireEvent.click(toggle);
    await waitFor(() => expect(setPin).toHaveBeenCalledWith(true));
    expect(
      screen.getByRole('menuitemcheckbox', { name: 'Always on top Off' }),
    ).toBeTruthy();
    expect(window.localStorage.getItem(ALWAYS_ON_TOP_STORAGE_KEY)).toBeNull();
  });
});

describe('<App /> layout persistence', () => {
  it('remembers Compact and restores its compact window and panel memory on relaunch', async () => {
    const first = wrapBackend();
    const firstView = render(<App backend={first} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('button', { name: 'Compact' }));
    await waitFor(() => expect(first.panelCalls).toEqual([false]));
    firstView.unmount();
    expect(
      JSON.parse(window.localStorage.getItem(LAYOUT_STORAGE_KEY) ?? 'null'),
    ).toEqual({ heatmapSize: 'compact', panelOpen: true });

    const relaunched = wrapBackend();
    render(<App backend={relaunched} />);
    // Compact layout asks the desktop shell to restore the 820 × 304 window.
    await waitFor(() => expect(relaunched.panelCalls).toEqual([false]));
    expect(document.querySelector('.heatmap')?.getAttribute('data-size')).toBe('compact');
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    expect(
      headerQueries().getByRole('button', { name: 'Compact' }).getAttribute('aria-pressed'),
    ).toBe('true');
    // Large still restores the remembered Today panel preference (open).
    fireEvent.click(headerQueries().getByRole('button', { name: 'Large' }));
    await waitFor(() => expect(relaunched.panelCalls).toEqual([false, true]));
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
  });

  it('remembers a hidden Today panel, restores compact window on launch, and skips resize for large+panel-open', async () => {
    const first = wrapBackend();
    const firstView = render(<App backend={first} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(first.panelCalls).toEqual([false]));
    firstView.unmount();
    expect(
      JSON.parse(window.localStorage.getItem(LAYOUT_STORAGE_KEY) ?? 'null'),
    ).toEqual({ heatmapSize: 'large', panelOpen: false });

    const second = wrapBackend();
    const secondView = render(<App backend={second} />);
    await waitFor(() => expect(second.panelCalls).toEqual([false]));
    expect(document.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    await waitFor(() =>
      expect(
        headerQueries().getByRole('button', { name: 'Today' }).getAttribute('aria-pressed'),
      ).toBe('false'),
    );
    fireEvent.click(headerQueries().getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(second.panelCalls).toEqual([false, true]));
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
    secondView.unmount();
    expect(
      JSON.parse(window.localStorage.getItem(LAYOUT_STORAGE_KEY) ?? 'null'),
    ).toEqual({ heatmapSize: 'large', panelOpen: true });

    // Relaunching large + panel open starts at the desktop with-panel default:
    // no extra resize IPC is needed.
    const third = wrapBackend();
    render(<App backend={third} />);
    await screen.findByText('Nothing here yet.');
    expect(third.panelCalls).toEqual([]);
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
    expect(headerQueries().getByRole('button', { name: 'Large' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('ignores corrupt saved layout and falls back to Large + panel open', async () => {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, '{not json');
    const backend = wrapBackend();
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    expect(backend.panelCalls).toEqual([]);
    expect(document.querySelector('.heatmap')?.getAttribute('data-size')).toBe('large');
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
  });
});

/** Pick a date in the current year that is definitely not today. */
function pickOtherDateInCurrentYear(): string {
  const todayIso = toLocalIsoDate(new Date());
  const year = todayIso.slice(0, 4);
  const candidate = `${year}-01-01`;
  return todayIso === candidate ? `${year}-12-31` : candidate;
}

function heatmapDayButton(container: HTMLElement, date: string): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(
    `button.heatmap-cell[data-date="${date}"]`,
  );
  if (!button) {
    throw new Error(`No heatmap button for ${date}`);
  }
  return button;
}

describe('<App /> day detail', () => {
  it('opens a past-day view with completion toggles and returns to Today', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const pastDate = pickOtherDateInCurrentYear();
    const base = createDemoBackend();
    const pastDone = await base.createTask({ title: 'Past win', taskDate: pastDate });
    await base.createTask({ title: 'Past open', taskDate: pastDate });
    await base.toggleTask(pastDone.id);
    await base.createTask({ title: 'Today task', taskDate: todayIso });
    const backend = wrapBackend({}, base);

    const { container } = render(<App backend={backend} />);
    await panelQueries().findByRole('button', { name: 'Edit "Today task"' });
    const pastButton = heatmapDayButton(container, pastDate);
    await waitFor(() => expect(pastButton.dataset.level).toBe('1'));

    fireEvent.click(pastButton);

    const headingName = formatReadableDate(pastDate);
    expect(
      await screen.findByRole('heading', { level: 2, name: headingName }),
    ).toBeTruthy();
    expect(screen.getByRole('complementary', { name: headingName })).toBeTruthy();
    expect(panelQueries().getByRole('button', { name: 'Back to today' })).toBeTruthy();
    expect(pastButton.classList.contains('is-selected')).toBe(true);
    expect(screen.queryByLabelText('New task title')).toBeNull();

    // Read-only rows show both tasks and the completion count; no edit/delete.
    expect(await screen.findByText('Past win')).toBeTruthy();
    expect(screen.getByText('Past open')).toBeTruthy();
    expect(panelQueries().queryByRole('button', { name: 'Edit "Past win"' })).toBeNull();
    expect(panelQueries().queryByRole('button', { name: 'Delete "Past win"' })).toBeNull();
    expect(
      panelQueries().getByRole('checkbox', { name: 'Mark "Past open" as done' }),
    ).toBeTruthy();
    expect(screen.getByText(/1 of 2 done/i)).toBeTruthy();

    fireEvent.click(panelQueries().getByRole('button', { name: 'Back to today' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Today' })).toBeTruthy();
    expect(screen.getByLabelText('New task title')).toBeTruthy();
    expect(panelQueries().getByRole('button', { name: 'Edit "Today task"' })).toBeTruthy();
    expect(pastButton.classList.contains('is-selected')).toBe(false);
    // Back on Today, no cell carries the extra selected halo.
    expect(container.querySelector('.heatmap-cell.is-selected')).toBeNull();
  });

  it('opens a scanned day tag on mount, lets an incomplete past task complete, and refreshes the heatmap', async () => {
    const pastDate = pickOtherDateInCurrentYear();
    const tagId = '0193a5b0-0000-7000-8000-000000000777';
    const base = createDemoBackend();
    await base.createTask({ title: 'Tagged open task', taskDate: pastDate });
    const backend = wrapBackend(
      {
        resolveDayTag: async (id: string) =>
          id === tagId
            ? {
                id,
                label: 'Week tag',
                assignedDate: pastDate,
                createdAt: '2026-12-20T00:00:00.000Z',
                updatedAt: '2026-12-20T00:00:00.000Z',
                deletedAt: null,
              }
            : null,
      },
      base,
    );
    window.history.replaceState({}, '', `/?tag=${tagId}`);
    try {
      const { container } = render(<App backend={backend} />);
      expect(
        await screen.findByRole('heading', {
          level: 2,
          name: formatReadableDate(pastDate),
        }),
      ).toBeTruthy();
      const checkbox = await panelQueries().findByRole('checkbox', {
        name: 'Mark "Tagged open task" as done',
      });
      fireEvent.click(checkbox);
      await waitFor(() =>
        expect(
          panelQueries().getByRole('checkbox', {
            name: 'Mark "Tagged open task" as not done',
          }),
        ).toBeTruthy(),
      );
      await waitFor(() =>
        expect(heatmapDayButton(container, pastDate).dataset.level).toBe('1'),
      );
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });

  it('shows a calm error when a scanned tag is unknown or unassigned', async () => {
    const tagId = '0193a5b0-0000-7000-8000-000000000778';
    window.history.replaceState({}, '', `/?tag=${tagId}`);
    try {
      render(
        <App
          backend={wrapBackend({
            resolveDayTag: async () => ({
              id: tagId,
              label: 'Blank',
              assignedDate: null,
              createdAt: '2026-12-20T00:00:00.000Z',
              updatedAt: '2026-12-20T00:00:00.000Z',
              deletedAt: null,
            }),
          })}
        />,
      );
      expect(
        await screen.findByText('This day tag is not linked to a day yet.'),
      ).toBeTruthy();
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });

  it('moves a one-off past task to another day through the Move dialog', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const pastDate = pickOtherDateInCurrentYear();
    const base = createDemoBackend();
    await base.createTask({ title: 'Move me', taskDate: pastDate });
    const backend = wrapBackend({}, base);
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.click(heatmapDayButton(container, pastDate));
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: formatReadableDate(pastDate),
      }),
    ).toBeTruthy();
    fireEvent.click(
      await panelQueries().findByRole('button', {
        name: 'Move "Move me" to another day',
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Move task' });
    const dateInput = within(dialog).getByLabelText('New day') as HTMLInputElement;
    expect(dateInput.value).toBe(todayIso);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move task' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () =>
      expect(
        (await backend.listTasks(todayIso)).map((task) => task.title),
      ).toContain('Move me'),
    );
    await waitFor(async () =>
      expect(await backend.listTasks(pastDate)).toHaveLength(0),
    );
    await waitFor(() => expect(panelQueries().queryByText('Move me')).toBeNull());
  });

  it('opens the panel when a day is selected while the panel is hidden', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.click(headerQueries().getByRole('button', { name: 'Today' }));
    expect(screen.queryByRole('complementary', { name: 'Today' })).toBeNull();
    await waitFor(() => expect(backend.panelCalls).toEqual([false]));

    const pastDate = pickOtherDateInCurrentYear();
    fireEvent.click(heatmapDayButton(container, pastDate));

    const headingName = formatReadableDate(pastDate);
    expect(
      await screen.findByRole('heading', { level: 2, name: headingName }),
    ).toBeTruthy();
    expect(headerQueries().getByRole('button', { name: 'Today' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    await waitFor(() => expect(backend.panelCalls).toEqual([false, true]));
    expect(await screen.findByText('No tasks on this day.')).toBeTruthy();
    expect(panelQueries().getByText(/Pick another date on the grid/)).toBeTruthy();
  });

  it('returns to the Today view when the panel is hidden and reopened from day detail', async () => {
    const { container } = render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    const pastDate = pickOtherDateInCurrentYear();

    fireEvent.click(heatmapDayButton(container, pastDate));
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: formatReadableDate(pastDate),
      }),
    ).toBeTruthy();

    const toggle = headerQueries().getByRole('button', { name: 'Today' });
    fireEvent.click(toggle);
    expect(screen.queryByRole('complementary')).toBeNull();

    fireEvent.click(toggle);
    expect(screen.getByRole('heading', { level: 2, name: 'Today' })).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Today' })).toBeTruthy();
  });

  it('switching years closes a selected past-day view', async () => {
    const { container } = render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    const pastDate = pickOtherDateInCurrentYear();

    fireEvent.click(heatmapDayButton(container, pastDate));
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: formatReadableDate(pastDate),
      }),
    ).toBeTruthy();

    fireEvent.click(headerQueries().getByRole('button', { name: 'Next year' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Today' }),
    ).toBeTruthy();
    expect(container.querySelector('.heatmap-cell.is-selected')).toBeNull();
  });
});

describe('<App /> daily notes', () => {
  it('expands, autosaves on blur, shows a preview, survives a remount, and clears', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = wrapBackend();
    const { container, unmount } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const toggle = panelQueries().getByRole('button', { name: /Daily note/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Daily note for today')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const textarea = (await screen.findByLabelText(
      'Daily note for today',
    )) as HTMLTextAreaElement;
    await waitFor(() => expect(textarea.disabled).toBe(false));
    expect(screen.getByRole('status').textContent).toBe('Notes save automatically');

    const body = '  Slow is smooth.\nSmall wins add up.  ';
    fireEvent.change(textarea, { target: { value: body } });
    fireEvent.blur(textarea);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    expect((await backend.getDayNote(todayIso))?.body).toBe(body);

    // Collapsing keeps the draft in a one-line preview and flushes it.
    fireEvent.click(toggle);
    expect(screen.queryByLabelText('Daily note for today')).toBeNull();
    expect(container.querySelector('.note-preview')?.textContent).toBe(
      'Slow is smooth. Small wins add up.',
    );

    // Simulate a relaunch against the same in-memory store: the note is reloaded.
    unmount();
    const second = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    const reopenedToggle = panelQueries().getByRole('button', { name: /Daily note/i });
    expect(reopenedToggle.textContent).toContain('Slow is smooth. Small wins add up.');
    fireEvent.click(reopenedToggle);
    const reopenedTextarea = (await screen.findByLabelText(
      'Daily note for today',
    )) as HTMLTextAreaElement;
    await waitFor(() => expect(reopenedTextarea.value).toBe(body));

    // Clearing the textarea clears the stored note (soft delete in backend).
    fireEvent.change(reopenedTextarea, { target: { value: '   ' } });
    fireEvent.blur(reopenedTextarea);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    expect(await backend.getDayNote(todayIso)).toBeNull();
    fireEvent.click(reopenedToggle);
    expect(second.container.querySelector('.note-preview')?.textContent).toBe(
      'Add a note for today…',
    );
  });

  it('is fully usable with the keyboard: arrows → Enter → Tab → type → save → reload', async () => {
    const user = userEvent.setup();
    const todayIso = toLocalIsoDate(new Date());
    const currentYear = Number(todayIso.slice(0, 4));
    const backend = wrapBackend();
    const { container, unmount } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    const targetDate =
      todayIso === `${currentYear}-12-31`
        ? `${currentYear}-01-01`
        : `${currentYear}-12-31`;
    const edgeKey = targetDate.endsWith('01-01') ? '{Home}' : '{End}';

    // Focus the single tab stop in the grid (today), jump to the year edge.
    const todayButton = heatmapDayButton(container, todayIso);
    act(() => {
      todayButton.focus();
    });
    await user.keyboard(edgeKey);
    const targetButton = heatmapDayButton(container, targetDate);
    expect(document.activeElement).toBe(targetButton);

    // Enter opens that day's detail. The footer has no action buttons now, so
    // the next tab stop is the panel's Back button, then Export day, Hide, Note.
    await user.keyboard('{Enter}');
    const headingName = formatReadableDate(targetDate);
    expect(
      await screen.findByRole('heading', { level: 2, name: headingName }),
    ).toBeTruthy();

    await user.tab();
    expect(panelQueries().getByRole('button', { name: 'Back to today' })).toBe(
      document.activeElement,
    );
    await user.tab();
    expect(panelQueries().getByRole('button', { name: 'Export day' })).toBe(
      document.activeElement,
    );
    await user.tab();
    expect(panelQueries().getByRole('button', { name: 'Hide task panel' })).toBe(
      document.activeElement,
    );
    await user.tab();
    const noteToggle = panelQueries().getByRole('button', { name: /Daily note/i });
    expect(noteToggle).toBe(document.activeElement);

    await user.keyboard('{Enter}');
    const textarea = (await screen.findByLabelText(
      `Daily note for ${headingName}`,
    )) as HTMLTextAreaElement;
    await waitFor(() => expect(textarea.disabled).toBe(false));
    expect(document.activeElement).toBe(textarea);

    await user.keyboard('Written with the keyboard only.');
    expect(textarea.value).toBe('Written with the keyboard only.');
    fireEvent.blur(textarea);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    expect((await backend.getDayNote(targetDate))?.body).toBe(
      'Written with the keyboard only.',
    );

    // Collapse and remount: the preview is still there and can be reopened.
    fireEvent.click(noteToggle);
    expect(container.querySelector('.note-preview')?.textContent).toBe(
      'Written with the keyboard only.',
    );
    unmount();
    const relaunched = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    // After a relaunch the panel opens on Today; navigate back by keyboard only.
    const relaunchedToday = heatmapDayButton(relaunched.container, todayIso);
    act(() => {
      relaunchedToday.focus();
    });
    await user.keyboard(edgeKey);
    await user.keyboard('{Enter}');
    expect(
      await screen.findByRole('heading', { level: 2, name: headingName }),
    ).toBeTruthy();
    const relaunchedToggle = await panelQueries().findByRole('button', { name: /Daily note/i });
    expect(relaunchedToggle.textContent).toContain('Written with the keyboard only.');
  });
});

/** Seed a routine starting `daysAgo` days ago with completions on chosen offsets. */
async function seedRoutineHistory(
  base: ReturnType<typeof createDemoBackend>,
  title: string,
  daysAgo: number,
  completedOffsets: number[],
): Promise<void> {
  const todayIso = toLocalIsoDate(new Date());
  const startDate = addDaysIso(todayIso, -daysAgo);
  if (!startDate) {
    throw new Error('Could not compute a start date');
  }
  const routine = await base.createRoutine({ title, startDate });
  for (let offset = -daysAgo; offset <= 0; offset += 1) {
    const date = addDaysIso(todayIso, offset);
    if (!date) {
      continue;
    }
    const tasks = await base.listTasks(date);
    const occurrence = tasks.find((task) => task.routineId === routine.id);
    if (!occurrence) {
      throw new Error(`Missing routine occurrence for ${date}`);
    }
    if (completedOffsets.includes(offset)) {
      await base.toggleTask(occurrence.id);
    }
  }
}

describe('<App /> tasks tab (per-task consistency)', () => {
  it('adds a weekday recurring task from the picker and marks scheduled heatmap days', async () => {
    const jsDay = new Date().getDay();
    const todayWeekday = jsDay === 0 ? 7 : jsDay;
    const otherWeekday = todayWeekday === 1 ? 2 : 1;
    const selected = [todayWeekday, otherWeekday].sort((a, b) => a - b);
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));
    await screen.findByRole('heading', { level: 2, name: 'Recurring tasks' });
    fireEvent.change(screen.getByLabelText('New recurring task title'), {
      target: { value: 'Gym' },
    });
    const picker = screen.getByRole('group', { name: 'Days scheduled' });
    for (const option of WEEKDAY_OPTIONS) {
      if (!selected.includes(option.value)) {
        fireEvent.click(
          within(picker).getByRole('button', { name: option.label }),
        );
      }
    }
    fireEvent.click(screen.getByRole('button', { name: 'Add recurring task' }));

    const heading = await screen.findByRole('heading', { level: 3, name: 'Gym' });
    expect(heading.closest('article')?.textContent).toContain(
      `${formatWeekdaySchedule(selected)} ·`,
    );

    // Today is selected, so the occurrence is in Today; its marker is an open
    // scheduled dot until checked off.
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    expect(
      await panelQueries().findByRole('checkbox', { name: 'Mark "Gym" as done' }),
    ).toBeTruthy();
    await waitFor(() => expect(todayCell(container).dataset.schedule).toBe('open'));
    fireEvent.click(
      panelQueries().getByRole('checkbox', { name: 'Mark "Gym" as done' }),
    );
    await waitFor(() => expect(todayCell(container).dataset.schedule).toBe('done'));
  });

  it('switches to Tasks, adds a daily task, and shows its Today occurrence and live consistency', async () => {
    const backend = wrapBackend();
    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const overviewTab = headerQueries().getByRole('tab', { name: 'Overview' });
    const tasksTab = headerQueries().getByRole('tab', { name: 'Tasks' });
    expect(overviewTab.getAttribute('aria-selected')).toBe('true');
    expect(tasksTab.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(tasksTab);
    expect(tasksTab.getAttribute('aria-selected')).toBe('true');
    expect(overviewTab.getAttribute('aria-selected')).toBe('false');
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Recurring tasks' }),
    ).toBeTruthy();
    expect(await screen.findByText('No recurring tasks yet.')).toBeTruthy();
    // The Today toggle belongs to Overview only.
    expect(headerQueries().queryByRole('button', { name: 'Today' })).toBeNull();

    const input = screen.getByLabelText('New recurring task title') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Read 10 pages' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add recurring task' }));

    const cardHeading = await screen.findByRole('heading', {
      level: 3,
      name: 'Read 10 pages',
    });
    expect(input.value).toBe('');
    const card = cardHeading.closest('article');
    expect(card?.textContent).toContain('0% all-time (0/1 days)');

    // Back on Overview, today's list contains the generated occurrence with a
    // Daily badge and no per-copy edit/delete controls.
    fireEvent.click(overviewTab);
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Today' }),
    ).toBeTruthy();
    expect(panelQueries().getByText('Read 10 pages')).toBeTruthy();
    expect(panelQueries().getByText('Routine')).toBeTruthy();
    expect(
      panelQueries().queryByRole('button', { name: 'Edit "Read 10 pages"' }),
    ).toBeNull();
    expect(
      panelQueries().queryByRole('button', { name: 'Delete "Read 10 pages"' }),
    ).toBeNull();

    fireEvent.click(
      panelQueries().getByRole('checkbox', { name: 'Mark "Read 10 pages" as done' }),
    );
    await waitFor(() => expect(todayCell(container).dataset.level).toBe('1'));
    await waitFor(() =>
      expect(
        (
          panelQueries().getByRole('checkbox', {
            name: 'Mark "Read 10 pages" as not done',
          }) as HTMLInputElement
        ).disabled,
      ).toBe(false),
    );

    // Returning to Tasks reloads the board: today counts as 1/1, streak 1 day.
    fireEvent.click(tasksTab);
    await waitFor(() => {
      const heading = screen.getByRole('heading', { level: 3, name: 'Read 10 pages' });
      expect(heading.closest('article')?.textContent).toContain('100% all-time (1/1 days)');
      expect(heading.closest('article')?.textContent).toContain('1 day');
    });
  });

  it('shows seeded consistency stats, renames a daily task, and archives with confirmation', async () => {
    const base = createDemoBackend();
    // 5 scheduled days (today and the 4 before it); complete 4 days ago,
    // 3 days ago, and yesterday → 3/5 = 60%, best streak 2, current streak 1
    // (today gets grace while still open).
    await seedRoutineHistory(base, 'Exercise', 4, [-4, -3, -1]);
    const backend = wrapBackend({}, base);

    render(<App backend={backend} />);
    // Today already has the routine's occurrence, so wait for it rather than
    // the empty state before switching tabs.
    await panelQueries().findByText('Exercise');
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));

    const heading = await screen.findByRole('heading', { level: 3, name: 'Exercise' });
    const card = heading.closest('article') as HTMLElement;
    await waitFor(() =>
      expect(card.textContent).toContain('60% all-time (3/5 days)'),
    );
    expect(card.textContent).toContain('60%');
    expect(card.textContent).toContain('3/5');
    expect(card.textContent).toContain('1 day');
    expect(card.textContent).toContain('2 days');
    const heatmap = within(card).getByRole('img');
    expect(heatmap.getAttribute('aria-label')).toContain(
      '3 of 5 scheduled days completed (60%)',
    );
    expect(card.textContent).toContain('Exercise');

    // Rename inline in the card.
    fireEvent.click(within(card).getByRole('button', { name: 'Rename "Exercise"' }));
    const editInput = screen.getByLabelText('Edit recurring task title') as HTMLInputElement;
    fireEvent.change(editInput, { target: { value: 'Morning exercise' } });
    fireEvent.submit(editInput.closest('form') as HTMLFormElement);
    await screen.findByRole('heading', { level: 3, name: /Morning exercise/ });
    await waitFor(() => expect(screen.queryByLabelText('Edit recurring task title')).toBeNull());

    // Overview's Today occurrence picked up the new title.
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    expect(
      await panelQueries().findByRole('checkbox', {
        name: 'Mark "Morning exercise" as done',
      }),
    ).toBeTruthy();
    expect(panelQueries().queryByText('Exercise')).toBeNull();

    // Archive from Tasks: requires the inline confirmation first.
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));
    const renamedHeading = await screen.findByRole('heading', {
      level: 3,
      name: /Morning exercise/,
    });
    const renamedCard = renamedHeading.closest('article') as HTMLElement;
    fireEvent.click(within(renamedCard).getByRole('button', { name: 'Archive "Morning exercise"' }));
    const confirmGroup = within(renamedCard).getByRole('group', { name: 'Confirm archive' });
    expect(confirmGroup.textContent).toContain('Stop tracking future days?');
    fireEvent.click(within(confirmGroup).getByRole('button', { name: 'Archive' }));

    await waitFor(() => {
      const archivedHeading = screen.getByRole('heading', { level: 3, name: /Morning exercise/ });
      const archivedCard = archivedHeading.closest('article') as HTMLElement;
      expect(archivedCard.textContent).toContain('Archived');
      // Archiving today leaves Dec 14–17 scheduled: 3/4 = 75%.
      expect(archivedCard.textContent).toContain('75% all-time (3/4 days)');
      expect(within(archivedCard).queryByRole('button', { name: /Rename/ })).toBeNull();
      expect(
        within(archivedCard).queryByRole('button', { name: /Edit schedule/ }),
      ).toBeNull();
    });

    // Today's open occurrence was removed when the routine was archived.
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    await screen.findByRole('heading', { level: 2, name: 'Today' });
    await waitFor(() =>
      expect(panelQueries().queryByText('Morning exercise')).toBeNull(),
    );
    expect(panelQueries().getByText('Nothing here yet.')).toBeTruthy();
  });

  it('edits a recurring task schedule inline and syncs Today', async () => {
    const jsDay = new Date().getDay();
    const todayWeekday = jsDay === 0 ? 7 : jsDay;
    const otherWeekday = todayWeekday === 1 ? 2 : 1;
    const base = createDemoBackend();
    await seedRoutineHistory(base, 'Gym', 4, [-4, -3, -1]);
    const backend = wrapBackend({}, base);

    render(<App backend={backend} />);
    await panelQueries().findByText('Gym');
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));
    const heading = await screen.findByRole('heading', { level: 3, name: 'Gym' });
    const card = heading.closest('article') as HTMLElement;
    await waitFor(() => expect(card.textContent).toContain('Daily'));

    fireEvent.click(
      within(card).getByRole('button', { name: 'Edit schedule for "Gym"' }),
    );
    const picker = screen.getByRole('group', { name: 'Scheduled days for "Gym"' });
    for (const option of WEEKDAY_OPTIONS) {
      if (option.value !== otherWeekday) {
        fireEvent.click(
          within(picker).getByRole('button', { name: option.label }),
        );
      }
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: 'Scheduled days for "Gym"' }),
      ).toBeNull(),
    );
    const otherLabel = formatWeekdaySchedule([otherWeekday]);
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 3, name: 'Gym' }).closest('article')
          ?.textContent,
      ).toContain(otherLabel),
    );

    // Today is no longer scheduled, so its open occurrence leaves Today.
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    await screen.findByRole('heading', { level: 2, name: 'Today' });
    await waitFor(() => expect(panelQueries().queryByText('Gym')).toBeNull());
    expect(panelQueries().getByText('Nothing here yet.')).toBeTruthy();

    // Escape cancels an in-progress schedule edit without saving it.
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));
    const updatedCard = (
      await screen.findByRole('heading', { level: 3, name: 'Gym' })
    ).closest('article') as HTMLElement;
    fireEvent.click(
      within(updatedCard).getByRole('button', { name: 'Edit schedule for "Gym"' }),
    );
    const todayOption = WEEKDAY_OPTIONS.find(
      (option) => option.value === todayWeekday,
    )!;
    const pickerAgain = screen.getByRole('group', { name: 'Scheduled days for "Gym"' });
    fireEvent.click(
      within(pickerAgain).getByRole('button', { name: todayOption.label }),
    );
    fireEvent.keyDown(pickerAgain, { key: 'Escape' });
    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: 'Scheduled days for "Gym"' }),
      ).toBeNull(),
    );

    // Adding Today back materializes today's occurrence again.
    fireEvent.click(
      within(updatedCard).getByRole('button', { name: 'Edit schedule for "Gym"' }),
    );
    const pickerFinal = screen.getByRole('group', { name: 'Scheduled days for "Gym"' });
    expect(
      within(pickerFinal)
        .getByRole('button', { name: todayOption.label })
        .getAttribute('aria-pressed'),
    ).toBe('false');
    fireEvent.click(
      within(pickerFinal).getByRole('button', { name: todayOption.label }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: 'Scheduled days for "Gym"' }),
      ).toBeNull(),
    );
    const combinedLabel = formatWeekdaySchedule(
      [todayWeekday, otherWeekday].sort((left, right) => left - right),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 3, name: 'Gym' }).closest('article')
          ?.textContent,
      ).toContain(combinedLabel),
    );

    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    expect(
      await panelQueries().findByRole('checkbox', { name: 'Mark "Gym" as done' }),
    ).toBeTruthy();
  });

  it('adds a finite weekly recurring task with the 1 week preset', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const expectedEnd = endDateForRepeatPreset('week1', todayIso);
    expect(expectedEnd).not.toBeNull();
    render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));
    await screen.findByRole('heading', { level: 2, name: 'Recurring tasks' });

    fireEvent.change(screen.getByLabelText('New recurring task title'), {
      target: { value: 'Record a video' },
    });
    fireEvent.change(screen.getByLabelText('Repeat duration'), {
      target: { value: 'week1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add recurring task' }));

    const heading = await screen.findByRole('heading', {
      level: 3,
      name: 'Record a video',
    });
    const card = heading.closest('article') as HTMLElement;
    expect(card.textContent).toContain(
      `Daily · ends ${formatShortDate(expectedEnd!)} · 0% all-time (0/1 days)`,
    );
    expect((screen.getByLabelText('Repeat duration') as HTMLSelectElement).value).toBe(
      'ongoing',
    );
  });

  it('shows an ended finite routine as read-only history', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const startDate = addDaysIso(todayIso, -8) ?? todayIso;
    const endDate = addDaysIso(todayIso, -2) ?? todayIso;
    const base = createDemoBackend();
    await base.createRoutine({
      title: 'Week plan',
      startDate,
      endDate,
    });
    const backend = wrapBackend({}, base);
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Tasks' }));

    const heading = await screen.findByRole('heading', { level: 3, name: /Week plan/ });
    const card = heading.closest('article') as HTMLElement;
    expect(card.textContent).toContain('Ended');
    expect(card.textContent).toContain(`Daily · ended ${formatShortDate(endDate)}`);
    expect(within(card).queryByRole('button', { name: /Rename/ })).toBeNull();
    expect(within(card).queryByRole('button', { name: /Edit schedule/ })).toBeNull();
    expect(within(card).queryByRole('button', { name: /Archive/ })).toBeNull();
  });

  it('opens the lazy Projects tab and adds a task, subtask, dependency, and visual timeline', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const endIso = addDaysIso(todayIso, 2) ?? todayIso;
    const base = createDemoBackend();
    render(<App backend={wrapBackend({}, base)} />);
    await screen.findByText('Nothing here yet.');

    fireEvent.click(headerQueries().getByRole('tab', { name: 'Projects' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Projects' }),
    ).toBeTruthy();
    expect(await screen.findByText('No projects yet.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('New project name'), {
      target: { value: 'Launch' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add project' }));
    await screen.findByRole('heading', { level: 3, name: 'Launch' });

    // Add a top-level task spanning today..+2.
    fireEvent.change(screen.getByLabelText('New project task title'), {
      target: { value: 'Build' },
    });
    fireEvent.change(screen.getByLabelText('New task start date'), {
      target: { value: todayIso },
    });
    fireEvent.change(screen.getByLabelText('New task end date'), {
      target: { value: endIso },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    await screen.findByRole('button', { name: 'Edit "Build"' });

    // Add a subtask under Build.
    fireEvent.change(screen.getByLabelText('New project task title'), {
      target: { value: 'Draft' },
    });
    const parentSelect = screen.getByLabelText('Parent task') as HTMLSelectElement;
    const buildOption = within(parentSelect).getByRole('option', {
      name: 'Build',
    }) as HTMLOptionElement;
    fireEvent.change(parentSelect, { target: { value: buildOption.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    await screen.findByRole('button', { name: 'Edit "Draft"' });

    // Add a second top-level leaf task so Draft -> Ship can be linked.
    fireEvent.change(screen.getByLabelText('New project task title'), {
      target: { value: 'Ship' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    await screen.findByRole('button', { name: 'Edit "Ship"' });

    // Timeline visualization and accessible table are both rendered.
    const timeline = await screen.findByRole('img', {
      name: /Timeline for Launch: 3 tasks/,
    });
    expect(timeline).toBeTruthy();
    expect(screen.getByRole('table', { name: /Tasks and subtasks for Launch/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Month' }));
    expect(
      screen.getByRole('button', { name: 'Month' }).getAttribute('aria-pressed'),
    ).toBe('true');

    // Add a finish-to-start dependency Draft -> Ship (leaf tasks only).
    const predSelect = screen.getByLabelText('Predecessor task') as HTMLSelectElement;
    const succSelect = screen.getByLabelText('Successor task') as HTMLSelectElement;
    const draftPred = within(predSelect).getByRole('option', {
      name: '↳ Draft',
    }) as HTMLOptionElement;
    const shipSucc = within(succSelect).getByRole('option', {
      name: 'Ship',
    }) as HTMLOptionElement;
    fireEvent.change(predSelect, { target: { value: draftPred.value } });
    fireEvent.change(succSelect, { target: { value: shipSucc.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Add dependency' }));
    await screen.findByRole('button', {
      name: 'Remove dependency Draft to Ship',
    });

    // Completing the subtask rolls the parent up, and Today shows Project badges.
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Mark "Draft" as done' }),
    );
    await screen.findByRole('checkbox', { name: 'Mark "Build" as not done' });
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Overview' }));
    expect(
      await panelQueries().findByRole('checkbox', { name: 'Mark "Build" as not done' }),
    ).toBeTruthy();
    expect(panelQueries().getAllByText('Project').length).toBeGreaterThan(0);
  });

  it('edits project working calendar, metadata, baseline, and typed dependencies in Projects', async () => {
    const base = createDemoBackend();
    render(<App backend={wrapBackend({}, base)} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Projects' }));
    await screen.findByText('No projects yet.');
    fireEvent.change(screen.getByLabelText('New project name'), {
      target: { value: 'Plan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add project' }));
    await screen.findByRole('heading', { level: 3, name: 'Plan' });
    const hasTagText = (tag: string, text: string) =>
      screen.getAllByText(
        (_, element) =>
          element?.tagName === tag &&
          (element.textContent ?? '').includes(text),
      ).length > 0;

    // Working weekdays, non-working date, currency.
    fireEvent.click(screen.getByLabelText('Working day Sat'));
    fireEvent.click(screen.getByLabelText('Working day Sun'));
    fireEvent.change(screen.getByLabelText('Non-working date'), {
      target: { value: '2026-12-25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add date' }));
    expect(
      screen.getByRole('button', { name: 'Remove non-working date 2026-12-25' }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Project currency'), {
      target: { value: 'USD' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await screen.findByText('Project settings saved.');
    expect(hasTagText('P', 'Working days: Mon\u2013Fri')).toBe(true);

    // Add a task with assignee and flat cost.
    fireEvent.change(screen.getByLabelText('New project task title'), {
      target: { value: 'Build' },
    });
    fireEvent.change(screen.getByLabelText('New task start date'), {
      target: { value: '2026-12-21' },
    });
    fireEvent.change(screen.getByLabelText('New task end date'), {
      target: { value: '2026-12-22' },
    });
    fireEvent.change(screen.getByLabelText('New task assignee'), {
      target: { value: 'Me' },
    });
    fireEvent.change(screen.getByLabelText('New task cost'), {
      target: { value: '125.50' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    await screen.findByRole('button', { name: 'Edit "Build"' });
    expect(hasTagText('SPAN', 'Assignee: Me')).toBe(true);
    expect(hasTagText('SPAN', 'Cost: USD 125.50')).toBe(true);
    expect(hasTagText('P', 'Total cost: USD 125.50')).toBe(true);

    // Add a milestone leaf and save baseline.
    fireEvent.change(screen.getByLabelText('New project task title'), {
      target: { value: 'Ship' },
    });
    fireEvent.change(screen.getByLabelText('New task start date'), {
      target: { value: '2026-12-21' },
    });
    fireEvent.click(screen.getByLabelText('New task is a milestone'));
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    await screen.findByRole('button', { name: 'Edit "Ship"' });
    fireEvent.click(
      screen.getByRole('button', { name: 'Save baseline for "Plan"' }),
    );
    await screen.findByText('Baseline saved from the current task dates.');
    expect(
      hasTagText('SPAN', 'Baseline: Dec 21, 2026 \u2013 Dec 22, 2026'),
    ).toBe(true);

    // Typed dependency with working-day lag.
    const predSelect = screen.getByLabelText('Predecessor task') as HTMLSelectElement;
    const succSelect = screen.getByLabelText('Successor task') as HTMLSelectElement;
    const buildPred = within(predSelect).getByRole('option', {
      name: 'Build',
    }) as HTMLOptionElement;
    const shipSucc = within(succSelect).getByRole('option', {
      name: 'Ship',
    }) as HTMLOptionElement;
    fireEvent.change(predSelect, { target: { value: buildPred.value } });
    fireEvent.change(succSelect, { target: { value: shipSucc.value } });
    fireEvent.change(screen.getByLabelText('Dependency type'), {
      target: { value: 'SS' },
    });
    fireEvent.change(screen.getByLabelText('Dependency lag in working days'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add dependency' }));
    await screen.findByRole('button', {
      name: 'Remove dependency Build to Ship',
    });
    expect(
      hasTagText('SPAN', 'SS \u00b7 Start-to-start +2d lag'),
    ).toBe(true);

    // Edit assignee/cost inline and clear baseline.
    fireEvent.click(screen.getByRole('button', { name: 'Edit "Build"' }));
    fireEvent.change(screen.getByLabelText('Edit task assignee'), {
      target: { value: 'Alex' },
    });
    fireEvent.change(screen.getByLabelText('Edit task cost'), {
      target: { value: '10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Task saved: Build');
    expect(hasTagText('SPAN', 'Assignee: Alex')).toBe(true);
    expect(hasTagText('SPAN', 'Cost: USD 10.00')).toBe(true);
    fireEvent.click(
      screen.getByRole('button', { name: 'Clear baseline for "Plan"' }),
    );
    await screen.findByText('Baseline cleared.');
    expect(hasTagText('P', 'No baseline saved yet')).toBe(true);
  });

  it('supports arrow-key navigation between Overview and Tasks tabs', async () => {
    render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    const overview = headerQueries().getByRole('tab', { name: 'Overview' });
    const tasks = headerQueries().getByRole('tab', { name: 'Tasks' });

    act(() => {
      overview.focus();
    });
    fireEvent.keyDown(overview, { key: 'ArrowRight' });
    expect(tasks.getAttribute('aria-selected')).toBe('true');
    expect(overview.getAttribute('aria-selected')).toBe('false');
    expect(document.activeElement).toBe(tasks);

    fireEvent.keyDown(tasks, { key: 'ArrowLeft' });
    expect(overview.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(overview);
  });
});

describe('<App /> assistive hardening', () => {
  it('offers a skip link, main focus target, and programmatic keyboard shortcut metadata', async () => {
    render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    const main = document.getElementById('main-content');
    expect(main?.tagName).toBe('MAIN');
    expect(main?.getAttribute('tabindex')).toBe('-1');
    expect(skip.compareDocumentPosition(main!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    act(() => {
      skip.focus();
    });
    expect(document.activeElement).toBe(skip);
    fireEvent.click(skip);
    expect(document.activeElement).toBe(main);

    expect(
      headerQueries().getByRole('tab', { name: 'Overview' }).getAttribute('aria-keyshortcuts'),
    ).toBe('1');
    expect(
      headerQueries().getByRole('tab', { name: 'Tasks' }).getAttribute('aria-keyshortcuts'),
    ).toBe('2');
    expect(
      headerQueries().getByRole('tab', { name: 'Projects' }).getAttribute('aria-keyshortcuts'),
    ).toBe('3');
    expect(screen.getByLabelText('New task title').getAttribute('aria-keyshortcuts')).toBe('N');
  });

  it('explains the project timeline with its accessible table hint and keeps focus stable after project/task deletes', async () => {
    render(<App backend={wrapBackend()} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(headerQueries().getByRole('tab', { name: 'Projects' }));
    await waitFor(() => expect(screen.queryByText('Loading projects…')).toBeNull());

    const newProject = screen.getByLabelText('New project name');
    fireEvent.change(newProject, { target: { value: 'Alpha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add project' }));
    const title = await screen.findByRole('heading', { level: 3, name: 'Alpha' });
    await waitFor(() => expect(document.activeElement).toBe(title));

    const taskInput = screen.getByLabelText('New project task title');
    fireEvent.change(taskInput, { target: { value: 'First task' } });
    fireEvent.submit(taskInput.closest('form') as HTMLFormElement);
    await screen.findByText('Task added: First task');
    expect(screen.getByText('Task added: First task').getAttribute('role')).toBe('status');

    const timeline = screen.getByRole('region', {
      name: 'Alpha timeline (scroll horizontally)',
    });
    expect(timeline.getAttribute('aria-describedby')).toBe('project-timeline-hint');
    expect(screen.getByText(/table above is the accessible task list\/editor/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete "First task"' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete "First task"' }));
    await screen.findByText('Task deleted: First task');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('New project task title')),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete project "Alpha"' }));
    const confirmGroup = screen.getByRole('group', { name: 'Confirm delete project' });
    fireEvent.click(within(confirmGroup).getByRole('button', { name: 'Delete project' }));
    await screen.findByText('Project deleted. Its tasks are now ordinary tasks.');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('New project name')),
    );
  });
});

describe('<App /> desktop updates', () => {
  it('shows a prompt when a signed update is available on launch without installing automatically', async () => {
    const check = vi.spyOn(desktopUpdater, 'checkDesktopUpdate').mockResolvedValue({
      currentVersion: '1.0.0',
      portable: false,
      available: { version: '1.1.0', notes: 'Safety and fixes.', date: null },
    });
    const install = vi.spyOn(desktopUpdater, 'installDesktopUpdate').mockResolvedValue();
    render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');

    const dialog = await screen.findByRole('dialog', { name: 'Ularis updates' });
    expect(within(dialog).getByText('1.1.0')).toBeTruthy();
    expect(within(dialog).getByText('Safety and fixes.')).toBeTruthy();
    expect(check).toHaveBeenCalledTimes(1);
    expect(install).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Later' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ularis updates' })).toBeNull());
  });

  it('respects an off launch preference and opens a manual check from Settings', async () => {
    window.localStorage.setItem(desktopUpdater.UPDATE_AUTO_CHECK_KEY, 'false');
    const check = vi.spyOn(desktopUpdater, 'checkDesktopUpdate').mockResolvedValue({
      currentVersion: '1.0.0',
      portable: false,
      available: null,
    });
    render(<App backend={wrapBackend({ mode: 'local' })} />);
    await screen.findByText('Nothing here yet.');
    await waitFor(() => expect(check).not.toHaveBeenCalled());

    fireEvent.click(headerQueries().getByRole('button', { name: 'Settings' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Check for updates/ }));
    expect(await screen.findByRole('dialog', { name: 'Ularis updates' })).toBeTruthy();
    expect(await screen.findByText('Ularis 1.0.0 is up to date.')).toBeTruthy();
    expect(check).toHaveBeenCalledTimes(1);
  });
});
