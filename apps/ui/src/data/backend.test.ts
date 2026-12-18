import { describe, expect, it } from 'vitest';
import { DAY_NOTE_MAX_CHARS } from './types';
import { BackendError, toUserMessage } from './errors';
import { createDemoBackend } from './demoBackend';

describe('error helpers', () => {
  it('keeps the message from Tauri-style { code, message } objects', () => {
    expect(
      toUserMessage({ code: 'validation', message: 'Task title cannot be empty.' }),
    ).toBe('Task title cannot be empty.');
  });

  it('reads plain Error instances and BackendError codes', () => {
    expect(toUserMessage(new BackendError('notFound', 'That task no longer exists.'))).toBe(
      'That task no longer exists.',
    );
    expect(toUserMessage(new Error('Network unavailable'))).toBe('Network unavailable');
  });

  it('never exposes empty or unknown values to the user', () => {
    expect(toUserMessage(null)).toBe('Something went wrong. Please try again.');
    expect(toUserMessage({ code: 'storage' })).toBe(
      'Something went wrong. Please try again.',
    );
    expect(toUserMessage('', 'Custom fallback')).toBe('Custom fallback');
  });
});

describe('demo backend (browser-only preview transport)', () => {
  const today = '2026-12-18';

  it('trims titles, rejects blank ones, and computes heat summaries', async () => {
    const backend = createDemoBackend();
    expect(backend.mode).toBe('demo');

    const created = await backend.createTask({ title: '  Demo task  ', taskDate: today });
    expect(created.title).toBe('Demo task');
    expect(created.completedAt).toBeNull();

    await expect(backend.createTask({ title: '   ', taskDate: today })).rejects.toMatchObject({
      code: 'validation',
    });

    const completed = await backend.toggleTask(created.id);
    expect(completed.completedAt).not.toBeNull();

    expect(await backend.listDaySummaries(2026)).toEqual([
      { date: today, completed: 1, heatLevel: 1 },
    ]);
    expect(await backend.listDaySummaries(2027)).toEqual([]);
  });

  it('soft-deletes (hidden from lists and summaries) and restores tasks', async () => {
    const backend = createDemoBackend();
    const task = await backend.createTask({ title: 'Recover me', taskDate: today });
    await backend.toggleTask(task.id);

    await backend.deleteTask(task.id);
    expect(await backend.listTasks(today)).toEqual([]);
    expect(await backend.listDaySummaries(2026)).toEqual([]);

    const restored = await backend.restoreTask(task.id);
    expect(restored.id).toBe(task.id);
    expect(restored.completedAt).not.toBeNull();
    expect(await backend.listTasks(today)).toHaveLength(1);
    expect((await backend.listDaySummaries(2026))[0]?.completed).toBe(1);
  });

  it('updates a title while preserving notes when notes are omitted', async () => {
    const backend = createDemoBackend();
    const task = await backend.createTask({
      title: 'Old',
      notes: 'Keep me',
      taskDate: today,
    });

    const updated = await backend.updateTask({ id: task.id, title: 'New' });
    expect(updated.title).toBe('New');
    expect(updated.notes).toBe('Keep me');
    expect(updated.updatedAt >= task.updatedAt).toBe(true);
  });

  it('saves, edits, clears, and revives a daily note like the core', async () => {
    const backend = createDemoBackend();
    expect(await backend.getDayNote(today)).toBeNull();

    const saved = await backend.saveDayNote(today, 'First thought');
    expect(saved).toMatchObject({ date: today, body: 'First thought' });
    expect(await backend.getDayNote(today)).toEqual(saved);

    const edited = await backend.saveDayNote(today, 'Second  thought\nwith a line break');
    expect(edited?.body).toBe('Second  thought\nwith a line break');
    expect(edited?.createdAt).toBe(saved?.createdAt);
    expect(await backend.getDayNote('2026-12-17')).toBeNull();

    // Whitespace-only body clears the note; saving again revives the row.
    expect(await backend.saveDayNote(today, '   \n ')).toBeNull();
    expect(await backend.getDayNote(today)).toBeNull();

    const revived = await backend.saveDayNote(today, 'Back again');
    expect(revived?.body).toBe('Back again');
    expect(revived?.createdAt).toBe(saved?.createdAt);
  });

  it('rejects overlong daily notes without overwriting the saved text', async () => {
    const backend = createDemoBackend();
    await backend.saveDayNote(today, 'Keep me');

    const atLimit = 'n'.repeat(DAY_NOTE_MAX_CHARS);
    expect((await backend.saveDayNote(today, atLimit))?.body).toHaveLength(
      DAY_NOTE_MAX_CHARS,
    );

    await expect(
      backend.saveDayNote(today, 'n'.repeat(DAY_NOTE_MAX_CHARS + 1)),
    ).rejects.toMatchObject({ code: 'validation' });
    expect((await backend.getDayNote(today))?.body).toHaveLength(DAY_NOTE_MAX_CHARS);
  });
});
