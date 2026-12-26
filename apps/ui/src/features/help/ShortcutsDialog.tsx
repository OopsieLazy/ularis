/**
 * Keyboard shortcuts help sheet (lazy-loaded from App).
 *
 * Kept out of the initial bundle; opens from `?`, Settings -> Shortcuts, and
 * closes with Escape, backdrop click, or the Close button.
 */
import { useRef } from 'react';
import { useModalFocus } from '../a11y/modalFocus';

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(dialogRef, onClose, { returnFocusSelector: '.settings-toggle' });
  const shortcuts: ReadonlyArray<[string, string]> = [
    ['N', 'Open Today and focus quick-add'],
    ['T', 'Return to Today'],
    ['1', 'Overview tab'],
    ['2', 'Tasks tab'],
    ['3', 'Projects tab'],
    ['?', 'Show this shortcut sheet'],
    ['Esc', 'Close this sheet or cancel an inline edit'],
  ];
  return (
    <div
      className="phone-host-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="phone-host-dialog shortcuts-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
      >
        <header className="phone-host-header">
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            title="Close"
            data-autofocus
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
              <path
                d="m4 4 8 8M12 4l-8 8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <p className="phone-host-copy">
          Global shortcuts are ignored while typing in a text field or when a
          dialog is open.
        </p>
        <dl className="shortcuts-list">
          {shortcuts.map(([key, description]) => (
            <div className="shortcuts-row" key={key}>
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
        <p className="phone-host-hint">
          Heatmap grid: arrow keys move by day/week, Home/End jump to Jan 1 /
          Dec 31, Enter/Space opens the focused day.
        </p>
        <div className="phone-host-actions">
          <button type="button" className="phone-host-close" onClick={onClose}>
            Close
          </button>
        </div>
      </section>
    </div>
  );
}
