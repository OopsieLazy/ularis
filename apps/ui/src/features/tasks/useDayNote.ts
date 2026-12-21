/**
 * useDayNote — loads, edits, autosaves, retries, and clears one day's note.
 *
 * Why a dedicated hook:
 * - The note belongs to a **date**, not to the whole app. Switching to another
 *   day must never show the previous day's text or let an in-flight save
 *   overwrite the new day.
 * - Saves are **debounced** (`NOTE_AUTOSAVE_MS`) and then sent through a
 *   **single promise chain**, so two saves can never race or arrive out of
 *   order. Unchanged text is not resent.
 * - If a save is still waiting on the debounce timer when the user switches
 *   days or closes/unmounts, the pending draft is flushed before the key
 *   changes. Callers can also `flush()` explicitly (blur, collapsing the
 *   editor, Back to today).
 * - **Failed saves keep the draft** and stop auto-retrying (which would hammer
 *   a broken backend). The editor shows "Not saved" with a Retry button; typing
 *   again also clears the error and schedules a fresh save.
 * - **Failed loads disable editing** and offer "Try again", so the user can
 *   never overwrite an unseen note with an empty draft.
 *
 * State is keyed by `{ backend, date }` and derived in render; effects only set
 * state inside async/event callbacks (React 19 hooks lint friendly).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import type { TaskBackend } from '../../data/types';

/** Debounce between the last keystroke and the autosave write. */
export const NOTE_AUTOSAVE_MS = 500;

/** Combined status for the editor's small status line. */
export type NoteUiStatus =
  | 'loading'
  | 'idle'
  | 'saving'
  | 'saved'
  | 'load-error'
  | 'save-error';

/** Everything the note editor needs to render and act. */
export interface DayNoteController {
  /** Local date this controller is bound to. */
  date: string;
  /** Current draft text (empty while loading or after a failed load). */
  body: string;
  /** True once the existing note has loaded successfully. Editing is allowed only then. */
  loaded: boolean;
  /** User-safe message when loading failed, otherwise `null`. */
  loadError: string | null;
  /** User-safe message when the last save failed, otherwise `null`. */
  saveError: string | null;
  uiStatus: NoteUiStatus;
  /** Draft differs from the last persisted body. */
  isDirty: boolean;
  /** True when the draft has non-whitespace text (drives the collapsed preview). */
  hasContent: boolean;
  /** Collapsed whitespace preview used on the collapsed header button. */
  previewText: string;
  /** Update the draft. Clears a previous save error so typing retries automatically. */
  changeBody: (value: string) => void;
  /** Persist the current draft immediately if it is dirty (no-op when clean). */
  flush: () => Promise<void>;
  /** Retry after a failed save (keeps the draft). */
  retrySave: () => Promise<void>;
  /** Retry/reload the persisted note (failed load or after desktop sync). */
  retryLoad: () => void;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface NoteState {
  backend: TaskBackend;
  date: string;
  loaded: boolean;
  body: string;
  savedBody: string;
  status: SaveStatus;
  loadError: string | null;
  saveError: string | null;
}

/** True when the draft should be written to the backend. */
function isDirtyState(state: NoteState): boolean {
  if (!state.loaded || state.body === state.savedBody) {
    return false;
  }
  // Spaces/newlines with nothing persisted and nothing saved are equivalent to
  // an empty note; don't autosave them (which would otherwise loop after core
  // normalises whitespace-only bodies to "no note").
  if (state.body.trim() === '' && state.savedBody === '') {
    return false;
  }
  return true;
}

/** Short single-line preview for the collapsed editor header. */
function toPreviewText(state: NoteState | null): string {
  if (!state?.loaded) {
    return '';
  }
  return state.body.replace(/\s+/g, ' ').trim();
}

/**
 * @param backend     Transport for the current runtime.
 * @param date        Local date (`YYYY-MM-DD`) whose note is loaded/edited.
 * @param autosaveMs  Debounce delay; tests pass a short value.
 */
export function useDayNote(
  backend: TaskBackend,
  date: string,
  autosaveMs: number = NOTE_AUTOSAVE_MS,
): DayNoteController {
  const [state, setState] = useState<NoteState | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  /** Serialises every save so requests can never overtake one another. */
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  /** Latest state snapshot, read only by cleanup/unmount flushes. */
  const latestRef = useRef<NoteState | null>(null);

  const matches =
    state && state.backend === backend && state.date === date ? state : null;
  const loaded = matches?.loaded ?? false;
  const body = matches?.body ?? '';
  const dirty = matches ? isDirtyState(matches) : false;

  let uiStatus: NoteUiStatus;
  if (!matches) {
    uiStatus = 'loading';
  } else if (!matches.loaded) {
    uiStatus = 'load-error';
  } else if (matches.status === 'error') {
    uiStatus = 'save-error';
  } else if (matches.status === 'saving' || dirty) {
    uiStatus = 'saving';
  } else if (matches.status === 'saved') {
    uiStatus = 'saved';
  } else {
    uiStatus = 'idle';
  }

  // Keep the snapshot ref current after every commit (never written in render).
  useEffect(() => {
    latestRef.current = state;
  }, [state]);

  /**
   * Queue one save behind any earlier save. State is only updated when the
   * response still belongs to the same backend + date, so a slow save for
   * yesterday cannot touch today's draft.
   */
  const enqueueSave = useCallback(
    (targetBackend: TaskBackend, targetDate: string, targetBody: string): Promise<void> => {
      const markSaving = (previous: NoteState | null): NoteState | null => {
        if (
          !previous ||
          previous.backend !== targetBackend ||
          previous.date !== targetDate ||
          !previous.loaded
        ) {
          return previous;
        }
        return { ...previous, status: 'saving', saveError: null };
      };
      setState(markSaving);

      const run = saveChainRef.current.then(async () => {
        try {
          const saved = await targetBackend.saveDayNote(targetDate, targetBody);
          const persistedBody = saved?.body ?? '';

          setState((previous) => {
            if (
              !previous ||
              previous.backend !== targetBackend ||
              previous.date !== targetDate
            ) {
              return previous;
            }
            // Whitespace-only drafts are cleared by core (null response), so
            // "   " is clean once savedBody is empty.
            const clean =
              previous.body === persistedBody ||
              (previous.body.trim() === '' && persistedBody === '');
            return {
              ...previous,
              savedBody: persistedBody,
              // If the user typed more while this save was in flight, fall back
              // to 'idle' so the debounce effect schedules the newer draft.
              status: clean ? 'saved' : 'idle',
              saveError: null,
            };
          });
        } catch (saveError: unknown) {
          setState((previous) => {
            if (
              !previous ||
              previous.backend !== targetBackend ||
              previous.date !== targetDate
            ) {
              return previous;
            }
            return {
              ...previous,
              status: 'error',
              saveError: toUserMessage(saveError, 'Could not save this note.'),
            };
          });
        }
      });

      // Keep the chain alive even if this run's UI state update is irrelevant
      // (for example the user already switched to another day).
      saveChainRef.current = run.catch(() => undefined);
      return run;
    },
    [],
  );

  // Load the note whenever the backend, date, or reload token changes.
  useEffect(() => {
    let cancelled = false;
    const isExplicitReload = reloadToken > 0;

    backend
      .getDayNote(date)
      .then((note) => {
        if (cancelled) {
          return;
        }
        setState((previous) => {
          // Keep an already-loaded draft for this key unless a caller
          // explicitly asked to reload the persisted note (after sync/retry).
          if (
            previous &&
            previous.backend === backend &&
            previous.date === date &&
            previous.loaded &&
            !isExplicitReload
          ) {
            return previous;
          }
          const persisted = note?.body ?? '';
          return {
            backend,
            date,
            loaded: true,
            body: persisted,
            savedBody: persisted,
            status: 'idle',
            loadError: null,
            saveError: null,
          };
        });
      })
      .catch((loadError: unknown) => {
        if (cancelled) {
          return;
        }
        setState((previous) => {
          if (
            previous &&
            previous.backend === backend &&
            previous.date === date &&
            previous.loaded
          ) {
            return previous;
          }
          return {
            backend,
            date,
            loaded: false,
            body: '',
            savedBody: '',
            status: 'idle',
            loadError: toUserMessage(loadError, 'Could not load this day’s note.'),
            saveError: null,
          };
        });
      });

    return () => {
      cancelled = true;
    };
  }, [backend, date, reloadToken]);

  // Debounced autosave. Runs only while the draft is dirty and no save is
  // currently in flight for it; each keystroke resets the timer.
  useEffect(() => {
    if (!matches || !matches.loaded || matches.status === 'error') {
      return;
    }
    // While a save is in flight it will resolve to 'idle' (if newer text
    // arrived) or 'saved'; both paths re-run this effect with fresh state.
    if (matches.status === 'saving') {
      return;
    }
    if (!isDirtyState(matches)) {
      return;
    }

    const targetBackend = matches.backend;
    const targetDate = matches.date;
    const targetBody = matches.body;

    const timer = window.setTimeout(() => {
      void enqueueSave(targetBackend, targetDate, targetBody);
    }, autosaveMs);

    return () => window.clearTimeout(timer);
  }, [matches, autosaveMs, enqueueSave]);

  // Flush an unsaved draft when leaving this date/unmounting (e.g. if local
  // midnight arrives while the user is mid-sentence). The ref is read so the
  // cleanup always sees the latest committed draft for the *old* date.
  useEffect(() => {
    return () => {
      const pending = latestRef.current;
      if (
        !pending ||
        pending.backend !== backend ||
        pending.date !== date ||
        !pending.loaded ||
        pending.status === 'error' ||
        !isDirtyState(pending)
      ) {
        return;
      }
      void enqueueSave(pending.backend, pending.date, pending.body);
    };
  }, [backend, date, enqueueSave]);

  const changeBody = useCallback(
    (value: string) => {
      setState((previous) => {
        if (
          !previous ||
          previous.backend !== backend ||
          previous.date !== date ||
          !previous.loaded
        ) {
          return previous;
        }
        return {
          ...previous,
          body: value,
          // Keep 'saving' while a write is in flight; its completion decides
          // whether to schedule another save. Any other state becomes 'idle'
          // (dirty), including clearing a previous save error.
          status: previous.status === 'saving' ? 'saving' : 'idle',
          saveError: null,
        };
      });
    },
    [backend, date],
  );

  const flush = useCallback(async (): Promise<void> => {
    if (!matches || !matches.loaded || matches.status === 'error') {
      return;
    }
    if (!isDirtyState(matches)) {
      return;
    }
    await enqueueSave(matches.backend, matches.date, matches.body);
  }, [matches, enqueueSave]);

  const retrySave = useCallback(async (): Promise<void> => {
    if (!matches || !matches.loaded) {
      return;
    }
    await enqueueSave(matches.backend, matches.date, matches.body);
  }, [matches, enqueueSave]);

  const retryLoad = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return {
    date,
    body,
    loaded,
    loadError: matches?.loadError ?? null,
    saveError: matches?.saveError ?? null,
    uiStatus,
    isDirty: dirty,
    hasContent: loaded && body.trim().length > 0,
    previewText: toPreviewText(matches),
    changeBody,
    flush,
    retrySave,
    retryLoad,
  };
}
