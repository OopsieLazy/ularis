import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BackendError } from '../../data/backend';
import { createDemoBackend } from '../../data/demoBackend';
import type { TaskBackend } from '../../data/types';
import { useDayNote } from './useDayNote';

const FAST_AUTOSAVE_MS = 15;
const DATE_A = '2026-12-17';
const DATE_B = '2026-12-18';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('useDayNote', () => {
  it('loads an existing note for the day', async () => {
    const base = createDemoBackend();
    await base.saveDayNote(DATE_A, 'Already written');
    const { result } = renderHook(() => useDayNote(base, DATE_A, FAST_AUTOSAVE_MS));

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.body).toBe('Already written');
    expect(result.current.uiStatus).toBe('idle');
    expect(result.current.hasContent).toBe(true);
    expect(result.current.previewText).toBe('Already written');
    expect(result.current.isDirty).toBe(false);
  });

  it('debounces rapid typing into a single save and marks the note Saved', async () => {
    const base = createDemoBackend();
    const saveSpy = vi.fn((date: string, body: string) => base.saveDayNote(date, body));
    const backend: TaskBackend = { ...base, saveDayNote: saveSpy };
    const { result } = renderHook(() => useDayNote(backend, DATE_A, 30));

    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => {
      result.current.changeBody('F');
      result.current.changeBody('Fi');
      result.current.changeBody('First draft');
    });
    expect(result.current.isDirty).toBe(true);
    expect(result.current.uiStatus).toBe('saving');

    await waitFor(() => expect(result.current.uiStatus).toBe('saved'));
    expect(result.current.isDirty).toBe(false);
    expect(result.current.body).toBe('First draft');
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect((await base.getDayNote(DATE_A))?.body).toBe('First draft');

    // Flushing clean text is a no-op.
    await act(async () => {
      await result.current.flush();
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('clears the note when the draft becomes empty', async () => {
    const base = createDemoBackend();
    await base.saveDayNote(DATE_A, 'Temporary');
    const { result } = renderHook(() => useDayNote(base, DATE_A, FAST_AUTOSAVE_MS));

    await waitFor(() => expect(result.current.body).toBe('Temporary'));
    act(() => {
      result.current.changeBody('');
    });

    await waitFor(() => expect(result.current.uiStatus).toBe('saved'));
    expect(await base.getDayNote(DATE_A)).toBeNull();
    expect(result.current.hasContent).toBe(false);
  });

  it('keeps the draft on save failure, shows the error, and succeeds on Retry', async () => {
    const base = createDemoBackend();
    let shouldFail = true;
    const backend: TaskBackend = {
      ...base,
      async saveDayNote(date, body) {
        if (shouldFail) {
          shouldFail = false;
          throw new BackendError('storage', 'Tabular could not save that change.');
        }
        return base.saveDayNote(date, body);
      },
    };
    const { result } = renderHook(() => useDayNote(backend, DATE_A, FAST_AUTOSAVE_MS));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => {
      result.current.changeBody('Do not lose this draft');
    });

    await waitFor(() => expect(result.current.uiStatus).toBe('save-error'));
    expect(result.current.body).toBe('Do not lose this draft');
    expect(result.current.saveError).toContain('could not save');
    expect(result.current.hasContent).toBe(true);
    expect(await base.getDayNote(DATE_A)).toBeNull();

    await act(async () => {
      await result.current.retrySave();
    });
    await waitFor(() => expect(result.current.uiStatus).toBe('saved'));
    expect(result.current.saveError).toBeNull();
    expect((await base.getDayNote(DATE_A))?.body).toBe('Do not lose this draft');
  });

  it('clears a save error when the user types again and autosaves the new draft', async () => {
    const base = createDemoBackend();
    let shouldFail = true;
    const backend: TaskBackend = {
      ...base,
      async saveDayNote(date, body) {
        if (shouldFail) {
          shouldFail = false;
          throw new BackendError('storage', 'Temporary failure.');
        }
        return base.saveDayNote(date, body);
      },
    };
    const { result } = renderHook(() => useDayNote(backend, DATE_A, FAST_AUTOSAVE_MS));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => {
      result.current.changeBody('Draft one');
    });
    await waitFor(() => expect(result.current.uiStatus).toBe('save-error'));

    act(() => {
      result.current.changeBody('Draft two');
    });
    await waitFor(() => expect(result.current.uiStatus).toBe('saved'));
    expect(result.current.saveError).toBeNull();
    expect((await base.getDayNote(DATE_A))?.body).toBe('Draft two');
  });

  it('a failed load keeps the editor read-only and Retry loads without overwriting', async () => {
    const base = createDemoBackend();
    await base.saveDayNote(DATE_A, 'Precious existing note');
    let shouldFail = true;
    const saveSpy = vi.fn((date: string, body: string) => base.saveDayNote(date, body));
    const backend: TaskBackend = {
      ...base,
      saveDayNote: saveSpy,
      async getDayNote(date) {
        if (shouldFail) {
          shouldFail = false;
          throw new BackendError('storage', 'Could not load this day.');
        }
        return base.getDayNote(date);
      },
    };
    const { result } = renderHook(() => useDayNote(backend, DATE_A, FAST_AUTOSAVE_MS));

    await waitFor(() => expect(result.current.uiStatus).toBe('load-error'));
    expect(result.current.loaded).toBe(false);
    expect(result.current.loadError).toContain('Could not load');
    expect(result.current.body).toBe('');

    // Typing before a successful load must be ignored.
    act(() => {
      result.current.changeBody('Accidental overwrite');
    });
    expect(result.current.body).toBe('');

    act(() => {
      result.current.retryLoad();
    });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.body).toBe('Precious existing note');
    expect(result.current.uiStatus).toBe('idle');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('flushes the old day’s pending draft when switching dates', async () => {
    const base = createDemoBackend();
    await base.saveDayNote(DATE_B, 'Next day note');
    const { result, rerender } = renderHook(
      ({ date }: { date: string }) => useDayNote(base, date, 5000),
      { initialProps: { date: DATE_A } },
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));

    // Type for day A but switch days before the long debounce could fire.
    act(() => {
      result.current.changeBody('Unsaved thought for A');
    });
    rerender({ date: DATE_B });

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.body).toBe('Next day note');

    // The cleanup flush for day A runs in the background promise chain.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
    expect((await base.getDayNote(DATE_A))?.body).toBe('Unsaved thought for A');
  });

  it('serialises saves so a slow earlier write cannot overtake a newer draft', async () => {
    const base = createDemoBackend();
    const gate = deferred();
    const calls: string[] = [];
    const backend: TaskBackend = {
      ...base,
      async saveDayNote(date, body) {
        calls.push(body);
        if (body === 'A') {
          await gate.promise;
        }
        return base.saveDayNote(date, body);
      },
    };
    const { result } = renderHook(() => useDayNote(backend, DATE_A, 10));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => {
      result.current.changeBody('A');
    });
    await waitFor(() => expect(calls).toEqual(['A']));

    // Type newer text while the first save is still blocked.
    act(() => {
      result.current.changeBody('AB');
    });
    gate.resolve();

    await waitFor(() => expect(result.current.uiStatus).toBe('saved'));
    expect(result.current.body).toBe('AB');
    expect(calls[calls.length - 1]).toBe('AB');
    expect((await base.getDayNote(DATE_A))?.body).toBe('AB');
  });
});
