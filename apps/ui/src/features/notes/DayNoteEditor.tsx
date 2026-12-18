/**
 * DayNoteEditor — collapsible, autosaving "Daily note" section shared by the
 * Today view and past-day detail inside the right-hand day panel.
 *
 * Interaction model:
 * - Collapsed by default: one compact row showing "Daily note" plus either a
 *   one-line preview of the note or a gentle prompt. Notes stay out of the way
 *   (ADHD-friendly minimalism) until wanted.
 * - Click / Enter / Space on that row expands a textarea that receives focus
 *   immediately. The toggle button stays mounted while expanded, so collapsing
 *   returns keyboard focus to the same control instead of dropping it.
 * - Text is saved automatically by `useDayNote` after a short pause; blurring
 *   the textarea or collapsing flushes immediately. The status line reports
 *   "Saving…", "Saved", or an error with a Retry button while never discarding
 *   the draft.
 * - A failed load disables the textarea and offers "Try again" so an unseen
 *   note can never be overwritten.
 */
import { useId, useState } from 'react';
import { DAY_NOTE_MAX_CHARS } from '../../data/backend';
import { formatReadableDate } from '../heatmap/heatmap';
import type { DayNoteController } from '../tasks/useDayNote';

interface DayNoteEditorProps {
  note: DayNoteController;
  /** True when the panel is showing today (changes the placeholder/copy). */
  isToday: boolean;
}

function NoteIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d="M3.2 2.6h9.6v10.8H3.2zM5.4 5.4h5.2M5.4 8h5.2M5.4 10.6h3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="13"
      height="13"
      aria-hidden="true"
      focusable="false"
      className={expanded ? 'note-chevron is-expanded' : 'note-chevron'}
    >
      <path
        d="m3.5 6 4.5 4.5L12.5 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DayNoteEditor({ note, isToday }: DayNoteEditorProps) {
  const [expanded, setExpanded] = useState(false);
  const statusId = useId();

  const emptyPrompt = isToday ? 'Add a note for today…' : 'Add a note for this day…';
  const dateLabel = formatReadableDate(note.date);

  // Text shown on the collapsed row, including honest error states.
  let collapsedText = note.previewText || emptyPrompt;
  let collapsedTone = note.previewText ? '' : ' is-empty';
  if (note.uiStatus === 'load-error') {
    collapsedText = 'Note unavailable — open to retry';
    collapsedTone = ' is-error';
  } else if (note.uiStatus === 'save-error') {
    collapsedText = `Not saved — ${note.previewText || emptyPrompt}`;
    collapsedTone = ' is-error';
  }

  let statusText: string;
  let statusTone: 'muted' | 'ok' | 'error' = 'muted';
  if (note.uiStatus === 'loading') {
    statusText = 'Loading…';
  } else if (note.uiStatus === 'load-error') {
    statusText = note.loadError ?? 'Could not load this day’s note.';
    statusTone = 'error';
  } else if (note.uiStatus === 'save-error') {
    statusText = note.saveError ?? 'Could not save this note.';
    statusTone = 'error';
  } else if (note.uiStatus === 'saving') {
    statusText = 'Saving…';
  } else if (note.uiStatus === 'saved') {
    statusText = 'Saved';
    statusTone = 'ok';
  } else {
    statusText = 'Notes save automatically';
  }

  function handleToggle() {
    if (expanded) {
      // Persist immediately when folding the editor away; the async result is
      // still reflected in status/preview if the user reopens it.
      void note.flush();
    }
    setExpanded((value) => !value);
  }

  return (
    <section className="note-section" aria-label="Daily note">
      <button
        type="button"
        className="note-toggle"
        aria-expanded={expanded}
        aria-controls="day-note-editor"
        onClick={handleToggle}
      >
        <span className="note-icon" aria-hidden="true">
          <NoteIcon />
        </span>
        <span className="note-heading">
          <span className="note-eyebrow">Daily note</span>
          {!expanded ? (
            <span className={`note-preview${collapsedTone}`}>{collapsedText}</span>
          ) : null}
        </span>
        <Chevron expanded={expanded} />
      </button>

      {expanded ? (
        <div id="day-note-editor" className="note-editor">
          <textarea
            className="note-textarea"
            value={note.body}
            onChange={(event) => note.changeBody(event.target.value)}
            onBlur={() => {
              void note.flush();
            }}
            disabled={!note.loaded}
            maxLength={DAY_NOTE_MAX_CHARS}
            autoFocus
            rows={3}
            spellCheck
            aria-label={`Daily note for ${isToday ? 'today' : dateLabel}`}
            aria-describedby={statusId}
            placeholder={
              isToday
                ? 'A line about today, a win, or something to remember…'
                : 'What happened on this day? A win, a thought, something to remember…'
            }
          />
          <div className="note-status-row">
            <span
              id={statusId}
              className={`note-status is-${statusTone}`}
              role="status"
              aria-live="polite"
            >
              {statusText}
            </span>
            {note.uiStatus === 'load-error' ? (
              <button type="button" className="note-retry" onClick={note.retryLoad}>
                Try again
              </button>
            ) : null}
            {note.uiStatus === 'save-error' ? (
              <button
                type="button"
                className="note-retry"
                onClick={() => {
                  void note.retrySave();
                }}
              >
                Retry
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
