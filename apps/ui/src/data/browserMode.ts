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
const HOSTED_CACHE_KEY = 'ularis.hostedCache';
const HOSTED_CACHE_READY = 'ready';

/** True when the query explicitly asks for the in-memory demo (`?demo`). */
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

/**
 * Remember that the hosted offline cache has completed at least one sync.
 * The marker lets the unreachable gate reopen the saved copy without probing
 * the server again (the IndexedDB snapshot itself is the real cache).
 */
export function rememberHostedCache(): void {
  try {
    window.localStorage.setItem(HOSTED_CACHE_KEY, HOSTED_CACHE_READY);
  } catch {
    // Storage can be disabled; the in-memory session still works.
  }
}

/** True when a prior hosted sync left a durable offline cache to reopen. */
export function canOpenHostedOfflineCache(): boolean {
  try {
    return window.localStorage.getItem(HOSTED_CACHE_KEY) === HOSTED_CACHE_READY;
  } catch {
    return false;
  }
}
