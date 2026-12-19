/**
 * Root — runtime entry point that sits in front of `App`.
 *
 * In the Tauri window and browser demo it renders the app immediately. In a
 * production browser/PWA build it talks to the hosted server and, when the
 * server requires authentication, shows a small token gate before any data
 * request is attempted:
 *   1. probe public `/api/v1/health` for `authRequired`;
 *   2. if required and no token is saved in this browser, ask for the token;
 *   3. validate with the protected `/api/v1/auth/check` endpoint, save the token
 *      to this browser's localStorage, then mount the real app.
 *
 * If the server is unreachable the gate offers a retry instead of a blank page.
 * Access tokens are never logged and never placed in URLs.
 */
import { useEffect, useState, type FormEvent } from 'react';
import App from './App';
import { toUserMessage } from './data/backend';
import { createBackend } from './data/backend';
import {
  checkToken,
  clearStoredToken,
  fetchServerAuthInfo,
  getStoredToken,
  storeToken,
} from './data/httpBackend';

const backend = createBackend();

type GateState = 'checking' | 'ready' | 'token' | 'unreachable';

export default function Root() {
  const isHttp = backend.mode === 'http';
  const [state, setState] = useState<GateState>(isHttp ? 'checking' : 'ready');
  const [retryToken, setRetryToken] = useState(0);
  const [tokenInput, setTokenInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          setState('ready');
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
          setState('ready');
        } else {
          clearStoredToken();
          setError('Your saved access token is no longer accepted. Enter the new token to continue.');
          setState('token');
        }
      } catch (infoError: unknown) {
        if (!cancelled) {
          setError(
            toUserMessage(
              infoError,
              'Could not reach the Tabular server. Check that it is running, then try again.',
            ),
          );
          setState('unreachable');
        }
      }
    }
    void checkServer();
    return () => {
      cancelled = true;
    };
  }, [isHttp, retryToken]);

  if (!isHttp || state === 'ready') {
    return <App backend={backend} />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidate = tokenInput.trim();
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
      setState('ready');
    } catch (submitError: unknown) {
      setError(
        toUserMessage(
          submitError,
          'Could not reach the Tabular server. Check that it is running, then try again.',
        ),
      );
    } finally {
      setSubmitting(false);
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
        <h1 id="gate-title">Tabular</h1>

        {state === 'checking' ? (
          <p className="gate-copy">Connecting to your Tabular server…</p>
        ) : state === 'token' ? (
          <>
            <p className="gate-copy">
              This server is protected. Enter its access token to unlock your
              tasks and notes.
            </p>
            <form className="gate-form" onSubmit={handleSubmit}>
              <label className="sr-only" htmlFor="gate-token">
                Access token
              </label>
              <input
                id="gate-token"
                type="password"
                className="gate-input"
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                placeholder="Access token"
                autoComplete="off"
                autoFocus
                spellCheck={false}
                disabled={submitting}
              />
              <button
                type="submit"
                className="gate-button"
                disabled={!tokenInput.trim() || submitting}
              >
                {submitting ? 'Checking…' : 'Unlock'}
              </button>
            </form>
            <p className="gate-hint">
              The token is stored only in this browser and sent only to this
              server. It is never shown in the address bar.
            </p>
          </>
        ) : (
          <>
            <p className="gate-copy">
              Tabular could not reach its server. Check that the server is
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
            >
              Try again
            </button>
          </>
        )}

        {error ? (
          <p className="gate-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}
