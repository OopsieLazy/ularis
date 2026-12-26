/**
 * Automated accessibility smoke test using axe-core against real rendered
 * markup (Today view + past-day detail + open note editor).
 *
 * jsdom has no layout or paint engine, so the `color-contrast` rule cannot run
 * here and is disabled. Text contrast is verified with measured WCAG ratios in
 * `docs/ux.md`; keyboard behaviour is covered by App/ContributionHeatmap tests.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import App from './App';
import { createDemoBackend } from './data/demoBackend';
import { addDaysIso, formatReadableDate, toLocalIsoDate } from './features/heatmap/heatmap';

async function expectNoAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
    },
  });

  const summary = results.violations.map((violation) => {
    const targets = violation.nodes
      .map((node) => node.target.join(' '))
      .join(', ');
    return `${violation.id} [${violation.impact ?? 'unknown'}]: ${violation.help} -> ${targets}`;
  });
  expect(summary).toEqual([]);
}

describe('accessibility (axe-core, jsdom)', () => {
  it('has no axe violations in the Today view with tasks and an open note editor', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = createDemoBackend();
    const task = await backend.createTask({
      title: 'Ship the accessible note flow',
      taskDate: todayIso,
    });
    await backend.toggleTask(task.id);

    render(<App backend={backend} />);
    await screen.findByRole('button', {
      name: 'Edit "Ship the accessible note flow"',
    });

    // Expand the daily note editor so the textarea, status, and toggle are audited.
    fireEvent.click(screen.getByRole('button', { name: /Daily note/i }));
    const textarea = (await screen.findByLabelText(
      'Daily note for today',
    )) as HTMLTextAreaElement;
    await waitFor(() => expect(textarea.disabled).toBe(false));
    fireEvent.change(textarea, { target: { value: 'A short note for the audit.' } });

    await expectNoAxeViolations(document.body);
  }, 60_000);

  it('has no axe violations in past-day detail with tasks and a saved note', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const year = todayIso.slice(0, 4);
    const pastDate = todayIso === `${year}-01-01` ? `${year}-12-31` : `${year}-01-01`;
    const backend = createDemoBackend();
    const done = await backend.createTask({ title: 'Finished thing', taskDate: pastDate });
    await backend.createTask({ title: 'Open thing', taskDate: pastDate });
    await backend.toggleTask(done.id);
    await backend.saveDayNote(pastDate, 'A saved reflection for this day.');

    const { container } = render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');

    const pastButton = container.querySelector<HTMLButtonElement>(
      `button.heatmap-cell[data-date="${pastDate}"]`,
    );
    if (!pastButton) {
      throw new Error('Past day button missing');
    }
    fireEvent.click(pastButton);
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: formatReadableDate(pastDate),
      }),
    ).toBeTruthy();
    expect(await screen.findByText('Finished thing')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Daily note/i }));
    expect(await screen.findByLabelText(`Daily note for ${formatReadableDate(pastDate)}`)).toBeTruthy();

    await expectNoAxeViolations(document.body);
  }, 60_000);

  it('has no axe violations in the Tasks consistency view with routine cards', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = createDemoBackend();
    const start = addDaysIso(todayIso, -3);
    if (!start) {
      throw new Error('start date');
    }
    const routine = await backend.createRoutine({ title: 'Exercise', startDate: start });
    for (const offset of [-3, -2, -1]) {
      const date = addDaysIso(todayIso, offset);
      if (!date) {
        continue;
      }
      const tasks = await backend.listTasks(date);
      const occurrence = tasks.find((task) => task.routineId === routine.id);
      if (occurrence) {
        await backend.toggleTask(occurrence.id);
      }
    }

    render(<App backend={backend} />);
    const todayPanel = screen.getByRole('complementary', { name: 'Today' });
    expect(await within(todayPanel).findByText('Exercise')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Tasks' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Exercise' })).toBeTruthy();

    await expectNoAxeViolations(document.body);
  }, 60_000);

  it('keeps desktop Settings menu accessible names aligned with visible labels', async () => {
    const backend = { ...createDemoBackend(), mode: 'local' as const };
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const menu = await screen.findByRole('menu', { name: 'Settings' });
    const items = Array.from(
      menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]'),
    );
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
      'Phone access Off',
      'Day tags QR / NFC',
      'Sync Off',
      'Always on top Off',
      'Check for updates GitHub',
      `Year overview HTML · print to PDF`,
      'Tasks CSV Spreadsheet',
      'Share card SVG / HTML',
      'Backup JSON',
      'Keyboard shortcuts',
    ]);
    const alwaysOnTop = within(menu).getByRole('menuitemcheckbox', {
      name: 'Always on top Off',
    });
    expect(alwaysOnTop.getAttribute('aria-checked')).toBe('false');
    await expectNoAxeViolations(document.body);
  }, 60_000);

  it('keeps focus inside the desktop Settings Backup dialog and restores it on Escape', async () => {
    const backend = { ...createDemoBackend(), mode: 'local' as const };
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    const settings = screen.getByRole('button', { name: 'Settings' });
    fireEvent.click(settings);
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Backup/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Backup & restore' });
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Re-open if the first click did not land on a later interactive element.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(settings);

    fireEvent.click(settings);
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Backup/ }));
    const reopened = await screen.findByRole('dialog', { name: 'Backup & restore' });
    const buttons = reopened.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    const lastButton = buttons[buttons.length - 1]!;
    lastButton.focus();
    fireEvent.keyDown(lastButton, { key: 'Tab' });
    expect(reopened.contains(document.activeElement)).toBe(true);
  }, 60_000);

  it('has no axe violations in the desktop widget frame with titlebar and window controls', async () => {
    const backend = { ...createDemoBackend(), mode: 'local' as const };
    render(<App backend={backend} />);
    await screen.findByText('Nothing here yet.');
    expect(document.querySelector('.app.app--desktop')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Window controls' })).toBeTruthy();

    await expectNoAxeViolations(document.body);
  }, 60_000);
});
