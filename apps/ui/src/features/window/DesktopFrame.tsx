/**
 * Custom desktop widget chrome (ADR 0008) — rendered only inside the Tauri
 * shell (`backend.mode === 'local'`), never in the browser/PWA.
 *
 * - `DesktopTitlebar`: slim draggable rail above the app header with a subtle
 *   grip/title on the left (Tauri's built-in `data-tauri-drag-region="deep"`
 *   handles drag and double-click maximize) and accessible minimize / maximize
 *   (or restore) / close buttons on the right.
 * - `DesktopResizeHandles`: invisible 4 px edge / 8 px corner hit targets that
 *   call `startResizeDragging` so the frameless rounded window stays resizable
 *   everywhere. Hidden while maximized; pointer-only (not tab stops).
 */
import type { MouseEvent } from 'react';
import type { DesktopResizeDirection } from '../../data/desktopWindow';

interface DesktopTitlebarProps {
  maximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
}

function MinimizeIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path
        d="M3.5 8.5h9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MaximizeIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <rect
        x="3.8"
        y="3.8"
        width="8.4"
        height="8.4"
        rx="1.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function RestoreIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path
        d="M5.6 5.6V4.5c0-.7.6-1.3 1.3-1.3h4.4c.7 0 1.3.6 1.3 1.3v4.4c0 .7-.6 1.3-1.3 1.3h-1.1M4.7 5.4h5.6c.7 0 1.3.6 1.3 1.3v4.6c0 .7-.6 1.3-1.3 1.3H4.7c-.7 0-1.3-.6-1.3-1.3V6.7c0-.7.6-1.3 1.3-1.3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path
        d="m4.3 4.3 7.4 7.4M11.7 4.3l-7.4 7.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DesktopTitlebar({
  maximized,
  onMinimize,
  onToggleMaximize,
  onClose,
}: DesktopTitlebarProps) {
  return (
    <div
      className="desktop-titlebar"
      role="region"
      aria-label="Window title bar"
    >
      <div
        className="desktop-drag-zone"
        data-tauri-drag-region="deep"
        aria-hidden="true"
      >
        <span className="desktop-grip" />
        <span className="desktop-title-text">Tabular</span>
      </div>
      <div className="window-controls" role="group" aria-label="Window controls">
        <button
          type="button"
          className="window-control"
          aria-label="Minimize window"
          title="Minimize"
          onClick={onMinimize}
        >
          <MinimizeIcon />
        </button>
        <button
          type="button"
          className="window-control"
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          title={maximized ? 'Restore' : 'Maximize'}
          onClick={onToggleMaximize}
        >
          {maximized ? <RestoreIcon /> : <MaximizeIcon />}
        </button>
        <button
          type="button"
          className="window-control window-control--close"
          aria-label="Close window"
          title="Close"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}

const RESIZE_DIRECTIONS: readonly DesktopResizeDirection[] = [
  'North',
  'NorthEast',
  'East',
  'SouthEast',
  'South',
  'SouthWest',
  'West',
  'NorthWest',
];

interface DesktopResizeHandlesProps {
  disabled: boolean;
  onResizeStart: (direction: DesktopResizeDirection) => void;
}

export function DesktopResizeHandles({
  disabled,
  onResizeStart,
}: DesktopResizeHandlesProps) {
  if (disabled) {
    return null;
  }

  const startResize = (
    event: MouseEvent<HTMLDivElement>,
    direction: DesktopResizeDirection,
  ) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    onResizeStart(direction);
  };

  return (
    <>
      {RESIZE_DIRECTIONS.map((direction) => (
        <div
          key={direction}
          className={`desktop-resize-handle desktop-resize-handle--${direction.toLowerCase()}`}
          aria-hidden="true"
          onMouseDown={(event) => startResize(event, direction)}
        />
      ))}
    </>
  );
}
