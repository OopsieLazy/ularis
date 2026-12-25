/**
 * Desktop "always on top" preference remembered across relaunches.
 *
 * The desktop WebView2 profile keeps a tiny localStorage boolean so a pinned
 * widget reopens pinned. Browsers/PWAs ignore it because the shared UI hides
 * the control outside the Tauri shell. Invalid or blocked storage falls back
 * to Off (the OS default) without disturbing the app.
 */
export const ALWAYS_ON_TOP_STORAGE_KEY = 'ularis.alwaysOnTop';

/** Read the saved pin preference; defaults to false when absent/corrupt. */
export function loadAlwaysOnTopPreference(): boolean {
  try {
    return window.localStorage.getItem(ALWAYS_ON_TOP_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Persist the pin preference quietly; storage failures never block usage. */
export function saveAlwaysOnTopPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(ALWAYS_ON_TOP_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Pin state is a convenience; the window still works without persistence.
  }
}
