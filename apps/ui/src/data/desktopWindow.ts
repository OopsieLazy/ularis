/**
 * Thin, failure-tolerant wrappers around Tauri's window API for the custom
 * desktop widget frame (ADR 0008).
 *
 * The shared UI also runs in browsers/PWAs, so every function is a harmless
 * no-op unless the page is inside the Tauri webview. Window operations are
 * cosmetic (minimize/maximize/close/drag/resize); errors are swallowed so a
 * permission or platform hiccup never breaks the React app, except close which
 * is best-effort too (the OS close shortcut still works).
 *
 * Capability permissions added for this file live in
 * `apps/desktop/src-tauri/capabilities/default.json`: start-dragging,
 * start-resize-dragging, minimize, toggle-maximize, close, set-always-on-top
 * and is-always-on-top (for the desktop "Always on top" pin toggle).
 */
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauriRuntime } from './tauriBackend';

/** Tauri's resize-drag directions, matching `@tauri-apps/api/window`. */
export type DesktopResizeDirection =
  | 'East'
  | 'North'
  | 'NorthEast'
  | 'NorthWest'
  | 'South'
  | 'SouthEast'
  | 'SouthWest'
  | 'West';

function tauriWindow(): ReturnType<typeof getCurrentWindow> | null {
  return isTauriRuntime() ? getCurrentWindow() : null;
}

export async function minimizeDesktopWindow(): Promise<void> {
  const window = tauriWindow();
  if (!window) {
    return;
  }
  try {
    await window.minimize();
  } catch {
    // Best-effort window control; keyboard/OS shortcuts remain available.
  }
}

/** Toggle maximize and return the resulting state, or `null` outside Tauri. */
export async function toggleDesktopWindowMaximize(): Promise<boolean | null> {
  const window = tauriWindow();
  if (!window) {
    return null;
  }
  try {
    await window.toggleMaximize();
    return await window.isMaximized();
  } catch {
    return null;
  }
}

export async function closeDesktopWindow(): Promise<void> {
  const window = tauriWindow();
  if (!window) {
    return;
  }
  try {
    await window.close();
  } catch {
    // If close fails, the native window chrome/OS shortcut is still available.
  }
}

/**
 * Set whether the desktop widget stays above ordinary windows and return the
 * resulting state. Returns `null` outside Tauri or when the window API refuses
 * (for example a missing permission), letting the UI keep its previous state.
 */
export async function setDesktopAlwaysOnTop(
  alwaysOnTop: boolean,
): Promise<boolean | null> {
  const window = tauriWindow();
  if (!window) {
    return null;
  }
  try {
    await window.setAlwaysOnTop(alwaysOnTop);
    try {
      return await window.isAlwaysOnTop();
    } catch {
      return alwaysOnTop;
    }
  } catch {
    return null;
  }
}

export async function startDesktopWindowResize(
  direction: DesktopResizeDirection,
): Promise<void> {
  const window = tauriWindow();
  if (!window) {
    return;
  }
  try {
    await window.startResizeDragging(direction);
  } catch {
    // Resize handles are an enhancement over native window resizing.
  }
}

/**
 * Subscribe to maximize/restore changes (window resized events). Returns a
 * cleanup function synchronously through a promise; outside Tauri the returned
 * cleanup is a no-op. The callback runs immediately with current state.
 */
export async function subscribeDesktopWindowMaximized(
  onChange: (maximized: boolean) => void,
): Promise<() => void> {
  const window = tauriWindow();
  if (!window) {
    return () => undefined;
  }
  try {
    const refresh = async () => {
      try {
        onChange(await window.isMaximized());
      } catch {
        // Ignore transient query failures.
      }
    };
    await refresh();
    const unlisten = await window.onResized(() => {
      void refresh();
    });
    return () => {
      try {
        unlisten();
      } catch {
        // Unlisten is best-effort during unmount.
      }
    };
  } catch {
    return () => undefined;
  }
}
