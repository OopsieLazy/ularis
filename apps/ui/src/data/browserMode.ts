/**
 * Remember whether this browser profile chose browser-local storage.
 *
 * Static PWA deployments have no Ularis server. The Root screen offers
 * "Use this browser only" when no server answers, or `?local=1` opens local
 * mode directly; `?local=0` clears the preference and asks the server again.
 * The desktop Tauri shell ignores this preference.
 */
const STORAGE_KEY = 'ularis.storageMode';
const BROWSER_VALUE = 'browser';

/** True when the query explicitly requests demo, local, or stored local mode. */
export function hasDemoRequest(search: string): boolean {
  return new URLSearchParams(search).has('demo');
}

export function shouldUseBrowserLocal(search: string): boolean {
  const params = new URLSearchParams(search);
  const explicit = params.get('local');
  if (explicit === '1') {
    return true;
  }
  if (explicit === '0') {
    return false;
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY) === BROWSER_VALUE;
  } catch {
    return false;
  }
}

export function rememberBrowserLocal(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, BROWSER_VALUE);
  } catch {
    // Storage can be disabled; the current session still uses local mode.
  }
}

export function forgetBrowserLocal(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
