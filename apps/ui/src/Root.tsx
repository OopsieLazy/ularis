/**
 * Root — runtime entry point that sits in front of `App`.
 *
 * Runtime selection:
 * - Tauri desktop window: local SQLite via IPC (rendered immediately).
 * - Vite dev / `?demo=1`: lazy-loaded in-memory demo backend (badged, not saved).
 * - Production browser/PWA with a reachable server: hosted HTTP backend backed
 *   by a lazy offline IndexedDB cache merged with `POST /api/v1/sync`, with the
 *   token gate below when authentication is required. If the server becomes
 *   unreachable, a saved offline copy reopens automatically.
 * - Static/browser-local mode (`?local=1` or the "Use this browser only"
 *   choice remembered in localStorage): lazy-loaded IndexedDB backend. No
 *   network request is needed; data stays in this browser profile.
 *
 * If no server answers, the gate offers Retry plus the explicit browser-local
 * choice instead of silently creating a separate store. Access tokens are
 * never logged and never placed in URLs.
 */
import { useEffect, useState, type FormEvent } from 'react';
import App from './App';
import {
  createBackend,
  shouldUseDemoBackend,
  toUserMessage,
} from './data/backend';
import {
  canOpenHostedOfflineCache,
  forgetBrowserLocal,
  rememberBrowserLocal,
  shouldUseBrowserLocal,
} from './data/browserMode';
import {
  checkToken,
  clearStoredToken,
  fetchServerAuthInfo,
  getStoredToken,
  normalizeAccessTokenInput,
  storeToken,
} from './data/httpBackend';
import { isTauriRuntime } from './data/tauriBackend';
import type { TaskBackend } from './data/types';

type GateState =
  | 'checking'
  | 'opening-hosted'
  | 'opening-offline'
  | 'ready'
  | 'token'
  | 'unreachable'
  | 'opening-browser'
  | 'opening-demo'
  | 'browser-error'
  | 'demo-error';

export default function Root() {
  const demoRequested = shouldUseDemoBackend(window.location.search);
  const [preferBrowserLocal] = useState(() => {
    if (isTauriRuntime() || demoRequested) {
      return false;
    }
    return shouldUseBrowserLocal(window.location.search);
  });
  const [serverBackend, setServerBackend] = useState<TaskBackend | null>(() =>
    preferBrowserLocal || demoRequested ? null : createBackend(),
  );
  const [lazyBackend, setLazyBackend] = useState<TaskBackend | null>(null);
  const backend = lazyBackend ?? serverBackend;
  const isHttp = backend?.mode === 'http';
  const [state, setState] = useState<GateState>(() => {
    if (demoRequested) {
      return 'opening-demo';
    }
    if (!backend) {
      return 'opening-browser';
    }
    return backend.mode === 'http' ? 'checking' : 'ready';
  });
  const [retryToken, setRetryToken] = useState(0);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Lazy-load the hosted offline cache wrapper. Initial hosted use falls back
   * to direct HTTP if IndexedDB or the first sync is unavailable; reopening a
   * saved copy returns false so the caller can show the unreachable gate.
   */
  async function openHostedBackend(
    requireInitialSync: boolean,
    isCancelled: () => boolean = () => false,
  ): Promise<boolean> {
    if (!isCancelled()) {
      setState(requireInitialSync ? 'opening-hosted' : 'opening-offline');
    }
    try {
      const module = await import('./data/hostedOfflineBackend');
      const hosted = await module.createHostedOfflineBackend({
        requireInitialSync,
        initialOffline: !requireInitialSync,
      });
      if (isCancelled()) {
        return false;
      }
      setLazyBackend(hosted);
      setError(null);
      setState('ready');
      return true;
    } catch {
      if (isCancelled()) {
        return false;
      }
      if (requireInitialSync) {
        // Keep the hosted PWA usable online when offline storage or the
        // optional sync endpoint is unavailable, matching pre-v0.37 behavior.
        setLazyBackend(null);
        setError(null);
        setState('ready');
        return true;
      }
      return false;
    }
  }

  // `?local=1` / `?local=0` explicitly choose or leave browser-local mode.
  // Ignored by the desktop shell and when `?demo=1` asks for the in-memory demo.
  useEffect(() => {
    if (isTauriRuntime() || demoRequested) {
      return;
    }
    const localParam = new URLSearchParams(window.location.search).get('local');
    if (localParam === '1') {
      rememberBrowserLocal();
    } else if (localParam === '0') {
      forgetBrowserLocal();
    }
  }, [demoRequested]);

  // Lazy-load offline transports (IndexedDB browser-local or in-memory demo)
  // so neither enters the initial JS bundle.
  useEffect(() => {
    if (state !== 'opening-browser' && state !== 'opening-demo') {
      return;
    }
    if (lazyBackend) {
      return;
    }
    const openingDemo = state === 'opening-demo';
    let cancelled = false;
    const opening = openingDemo
      ? import('./data/demoBackend').then((module) => module.createDemoBackend())
      : import('./data/browserLocalBackend').then((module) =>
          module.createBrowserLocalBackend(),
        );
    void opening
      .then((opened) => {
        if (!cancelled) {
          setLazyBackend(opened);
          setError(null);
          setState('ready');
        }
      })
      .catch((openError: unknown) => {
        if (!cancelled) {
          setError(
            toUserMessage(
              openError,
              openingDemo
                ? 'Could not load the in-memory demo.'
                : 'Could not open browser storage. Allow site data for this page, then try again.',
            ),
          );
          setState(openingDemo ? 'demo-error' : 'browser-error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [state, lazyBackend]);

  useEffect(() => {
    if (!isHttp) {
      return;
    }
    let cancelled = false;
    async function checkServer() {
      try {
        const info = await fetchServerAuthInfo();
        if (cancelled) {
          return;
        }
        if (!info.authRequired) {
          await openHostedBackend(true, () => cancelled);
          return;
        }

        const stored = getStoredToken();
        if (!stored) {
          setState('token');
          return;
        }

        // Validate a previously saved token against the server. If the token
        // was rotated, clear it and show the gate instead of mounting the app
        // on a 401 loop; if the server is merely unreachable, show Retry.
        const valid = await checkToken(stored);
        if (cancelled) {
          return;
        }
        if (valid) {
          await openHostedBackend(true, () => cancelled);
        } else {
          clearStoredToken();
          setError('Your saved access token is no longer accepted. Enter the new token to continue.');
          setState('token');
        }
      } catch (infoError: unknown) {
        if (cancelled) {
          return;
        }
        // Local-first: reopen a previously synced copy when the server cannot
        // be reached, then let the wrapper sync when connectivity returns.
        if (canOpenHostedOfflineCache()) {
          const opened = await openHostedBackend(false, () => cancelled);
          if (opened || cancelled) {
            return;
          }
        }
        setError(
          toUserMessage(
            infoError,
            'Could not reach the Ularis server. Check that it is running, then try again.',
          ),
        );
        setState('unreachable');
      }
    }
    void checkServer();
    return () => {
      cancelled = true;
    };
  }, [isHttp, retryToken]);

  if (state === 'ready' && backend) {
    return <App backend={backend} />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidate = normalizeAccessTokenInput(tokenInput);
    if (!candidate || submitting) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const valid = await checkToken(candidate);
      if (!valid) {
        setError('That access token was not accepted. Check it and try again.');
        return;
      }
      storeToken(candidate);
      await openHostedBackend(true);
    } catch (submitError: unknown) {
      setError(
        toUserMessage(
          submitError,
          'Could not reach the Ularis server. Check that it is running, then try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleUseBrowser() {
    rememberBrowserLocal();
    setError(null);
    setState('opening-browser');
  }

  function handleUseServer() {
    forgetBrowserLocal();
    const nextBackend = createBackend();
    setLazyBackend(null);
    setServerBackend(nextBackend);
    setError(null);
    if (nextBackend.mode === 'http') {
      setRetryToken((value) => value + 1);
      setState('checking');
    } else {
      setState('ready');
    }
  }

  return (
    <main className="gate-screen">
      <section className="gate-card" aria-labelledby="gate-title">
        <div className="gate-brand" aria-hidden="true">
          <span data-level="2" />
          <span data-level="4" />
          <span data-level="1" />
          <span data-level="3" />
          <span data-level="0" />
          <span data-level="2" />
          <span data-level="1" />
          <span data-level="3" />
          <span data-level="4" />
        </div>
        <h1 id="gate-title">Ularis</h1>

        {state === 'checking' ? (
          <p className="gate-copy" role="status">
            Connecting to your Ularis server...
          </p>
        ) : state === 'opening-hosted' ? (
          <p className="gate-copy" role="status">
            Preparing offline access...
          </p>
        ) : state === 'opening-offline' ? (
          <p className="gate-copy" role="status">
            Opening the saved offline copy...
          </p>
        ) : state === 'opening-browser' ? (
          <p className="gate-copy" role="status">
            Opening browser storage...
          </p>
        ) : state === 'opening-demo' ? (
          <p className="gate-copy" role="status">
            Opening the in-memory demo...
          </p>
        ) : state === 'demo-error' ? (
          <>
            <p className="gate-copy">
              Ularis could not load the in-memory demo. Reload the page to try
              again.
            </p>
            <button
              type="button"
              className="gate-button gate-button--wide"
              onClick={() => {
                setError(null);
                setState('opening-demo');
              }}
              autoFocus
            >
              Try again
            </button>
          </>
        ) : state === 'token' ? (
          <>
            <p className="gate-copy" id="gate-token-copy" role="status">
              This server is protected. Enter its access token or phone
              passphrase to unlock your tasks and notes.
            </p>
            <form className="gate-form" onSubmit={handleSubmit}>
              <label className="sr-only" htmlFor="gate-token">
                Access token or passphrase
              </label>
              <input
                id="gate-token"
                type={showToken ? 'text' : 'password'}
                className="gate-input"
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                placeholder="Access token or passphrase"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                autoFocus
                spellCheck={false}
                enterKeyHint="go"
                disabled={submitting}
                aria-describedby={`gate-token-copy gate-token-hint${error ? ' gate-error' : ''}`}
                aria-invalid={error ? true : undefined}
              />
              <button
                type="button"
                className="gate-toggle"
                aria-pressed={showToken}
                aria-label={showToken ? 'Hide access token or passphrase' : 'Show access token or passphrase'}
                onClick={() => setShowToken((visible) => !visible)}
              >
                {showToken ? 'Hide' : 'Show'}
              </button>
              <button
                type="submit"
                className="gate-button"
                disabled={!normalizeAccessTokenInput(tokenInput) || submitting}
              >
                {submitting ? 'Checking...' : 'Unlock'}
              </button>
            </form>
            <p className="gate-hint" id="gate-token-hint">
              Passphrase words can be typed with spaces or hyphens;
              capitalization does not matter. The token is stored only in this
              browser and sent only to this server. It is never shown in the
              address bar.
            </p>
          </>
        ) : state === 'browser-error' ? (
          <>
            <p className="gate-copy">
              Ularis could not open this browser's local storage. Allow site
              data for this page, then try again, or connect to a Ularis server.
            </p>
            <button
              type="button"
              className="gate-button gate-button--wide"
              onClick={() => {
                setError(null);
                setState('opening-browser');
              }}
              autoFocus
            >
              Try again
            </button>
            <button
              type="button"
              className="gate-button gate-button--wide"
              onClick={handleUseServer}
            >
              Use a Ularis server instead
            </button>
          </>
        ) : (
          <>
            <p className="gate-copy">
              Ularis could not reach its server. Check that the server is
              running and that this device is on the same network or VPN.
            </p>
            <button
              type="button"
              className="gate-button gate-button--wide"
              onClick={() => {
                setError(null);
                setState('checking');
                setRetryToken((value) => value + 1);
              }}
              autoFocus
            >
              Try again
            </button>
            <button
              type="button"
              className="gate-button gate-button--wide"
              onClick={handleUseBrowser}
            >
              Use this browser only
            </button>
            <p className="gate-hint">
              Tasks are saved in this browser profile, separate from any
              server data. Download a JSON backup in Settings -&gt; Backup
              before clearing site data.
            </p>
          </>
        )}

        {error ? (
          <p className="gate-error" id="gate-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}
