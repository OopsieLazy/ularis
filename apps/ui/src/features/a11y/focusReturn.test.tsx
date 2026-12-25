/**
 * Keyboard focus-return regressions for inline edits, delete/Undo, routine
 * editors, and quick-add announcements.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { createDemoBackend } from '../../data/demoBackend';
import { toLocalIsoDate } from '../heatmap/heatmap';

describe('keyboard focus return and live feedback', () => {
  it('returns focus to the task title after edit cancel and save', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = createDemoBackend();
    await backend.createTask({ title: 'Focus task', taskDate: todayIso });
    render(<App backend={backend} />);

    const edit = await screen.findByRole('button', { name: 'Edit "Focus task"' });
    edit.focus();
    fireEvent.click(edit);
    const input = await screen.findByLabelText('Edit task title');
    fireEvent.keyDown(input, { key: 'Escape' });

    await waitFor(() =>
      expect(screen.queryByLabelText('Edit task title')).toBeNull(),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Edit "Focus task"' }),
    );

    const reopen = screen.getByRole('button', { name: 'Edit "Focus task"' });
    reopen.focus();
    fireEvent.click(reopen);
    const editInput = await screen.findByLabelText('Edit task title');
    fireEvent.change(editInput, { target: { value: 'Focus task edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save task' }));

    const saved = await screen.findByRole('button', {
      name: 'Edit "Focus task edited"',
    });
    await waitFor(() => expect(document.activeElement).toBe(saved));
  });

  it('moves focus to Undo after delete and back to the restored task title', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = createDemoBackend();
    await backend.createTask({ title: 'Restore focus', taskDate: todayIso });
    render(<App backend={backend} />);

    const deleteButton = await screen.findByRole('button', {
      name: 'Delete "Restore focus"',
    });
    deleteButton.focus();
    fireEvent.click(deleteButton);

    const undo = await screen.findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(document.activeElement).toBe(undo));

    fireEvent.click(undo);
    const restored = await screen.findByRole('button', {
      name: 'Edit "Restore focus"',
    });
    await waitFor(() => expect(document.activeElement).toBe(restored));
    expect((await screen.findByRole('status')).textContent).toBe('Task restored.');
  });

  it('announces a newly added task through a polite live region', async () => {
    const backend = createDemoBackend();
    render(<App backend={backend} />);
    const input = await screen.findByLabelText('New task title');
    fireEvent.change(input, { target: { value: 'Announce me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));

    await screen.findByRole('button', { name: 'Edit "Announce me"' });
    const live = screen.getByText('Task added: Announce me');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.className).toContain('sr-only');
  });

  it('returns focus after routine rename, schedule edits, and archive confirmation', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = createDemoBackend();
    await backend.createRoutine({ title: 'Focus routine', startDate: todayIso });
    render(<App backend={backend} />);
    await screen.findByLabelText('New task title');
    fireEvent.click(screen.getByRole('tab', { name: 'Tasks' }));

    const rename = await screen.findByRole('button', {
      name: 'Rename "Focus routine"',
    });
    rename.focus();
    fireEvent.click(rename);
    const editInput = await screen.findByLabelText('Edit recurring task title');
    fireEvent.keyDown(editInput, { key: 'Escape' });
    const renameAgain = await screen.findByRole('button', {
      name: 'Rename "Focus routine"',
    });
    await waitFor(() => expect(document.activeElement).toBe(renameAgain));

    const schedule = screen.getByRole('button', {
      name: 'Edit schedule for "Focus routine"',
    });
    schedule.focus();
    fireEvent.click(schedule);
    const scheduleForm = await screen.findByRole('form', {
      name: 'Schedule for "Focus routine"',
    });
    fireEvent.keyDown(scheduleForm, { key: 'Escape' });
    await waitFor(() =>
      expect(
        screen.queryByRole('form', { name: 'Schedule for "Focus routine"' }),
      ).toBeNull(),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', {
        name: 'Edit schedule for "Focus routine"',
      }),
    );

    const archive = screen.getByRole('button', {
      name: 'Archive "Focus routine"',
    });
    archive.focus();
    fireEvent.click(archive);
    const confirm = await screen.findByRole('group', { name: 'Confirm archive' });
    const cancel = within(confirm).getByRole('button', { name: 'Cancel' });
    await waitFor(() => expect(document.activeElement).toBe(cancel));
    fireEvent.click(cancel);
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Confirm archive' })).toBeNull(),
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Archive "Focus routine"' }),
    );

    // Escape also cancels the inline archive confirmation.
    fireEvent.click(screen.getByRole('button', { name: 'Archive "Focus routine"' }));
    const confirmAgain = await screen.findByRole('group', {
      name: 'Confirm archive',
    });
    fireEvent.keyDown(confirmAgain, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Confirm archive' })).toBeNull(),
    );
  });

  it('moves focus to the archived card heading after archive confirmation', async () => {
    const todayIso = toLocalIsoDate(new Date());
    const backend = createDemoBackend();
    await backend.createRoutine({ title: 'Archive focus', startDate: todayIso });
    render(<App backend={backend} />);
    await screen.findByLabelText('New task title');
    fireEvent.click(screen.getByRole('tab', { name: 'Tasks' }));
    const archive = await screen.findByRole('button', {
      name: 'Archive "Archive focus"',
    });
    fireEvent.click(archive);
    const confirm = await screen.findByRole('group', { name: 'Confirm archive' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Archive' }));

    const heading = await screen.findByRole('heading', {
      level: 3,
      name: /Archive focus/,
    });
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });
});
