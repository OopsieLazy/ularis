import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearStoredToken, getStoredToken, storeToken } from './data/httpBackend';
import { createBrowserLocalBackend } from './data/browserLocalBackend';
import { createDemoBackend } from './data/demoBackend';
import { createHostedOfflineBackend } from './data/hostedOfflineBackend';
import Root from './Root';

vi.mock('./App', () => ({
  default: () => 'app-mounted',
}));

const demoMode = vi.hoisted(() => ({ enabled: false }));
const hostedMode = vi.hoisted(() => ({ failInit: false }));

// Root decides whether to show its token gate from `backend.mode`. Mock just
// the backend selector so Root exercises the real HTTP auth helpers + fetch.
vi.mock('./data/backend', () => ({
  createBackend: () => ({ mode: 'http' }),
  shouldUseDemoBackend: () => demoMode.enabled,
  toUserMessage: (error: unknown, fallback: string) =>
    error instanceof Error && error.message.trim() ? error.message : fallback,
}));

// The in-memory demo parser is tiny; Root tests substitute a stub and assert
// it is lazy-loaded only when demo mode is requested.
vi.mock('./data/demoBackend', () => ({
  createDemoBackend: vi.fn(() => ({ mode: 'demo' })),
}));

// The real browser-local module needs IndexedDB, so Root tests substitute a
// tiny backend object and assert it is lazy-selected in browser-local mode.
vi.mock('./data/browserLocalBackend', () => ({
  createBrowserLocalBackend: vi.fn(async () => ({ mode: 'browser' })),
}));

// The hosted offline wrapper also needs IndexedDB; substitute and assert the
// hosted ready/fallback paths without opening a real database.
vi.mock('./data/hostedOfflineBackend', () => ({
  createHostedOfflineBackend: vi.fn(async () => {
    if (hostedMode.failInit) {
      throw new Error('IndexedDB unavailable');
    }
    return { mode: 'http' };
  }),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  clearStoredToken();
  window.localStorage.removeItem('ularis.storageMode');
  window.localStorage.removeItem('ularis.hostedCache');
  window.history.replaceState({}, '', '/');
  vi.mocked(createBrowserLocalBackend).mockClear();
  vi.mocked(createDemoBackend).mockClear();
  vi.mocked(createHostedOfflineBackend).mockClear();
  demoMode.enabled = false;
  hostedMode.failInit = false;
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  clearStoredToken();
  window.localStorage.removeItem('ularis.storageMode');
  window.localStorage.removeItem('ularis.hostedCache');
  window.history.replaceState({}, '', '/');
  demoMode.enabled = false;
  hostedMode.failInit = false;
  vi.unstubAllGlobals();
});

describe('Root token gate', () => {
  it('mounts the app directly when the server reports no auth required', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: false }));
    render(<Root />);

    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/v1/health');
  });

  it('asks for a token when required, rejects a wrong one, and unlocks with the right one', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: true }))
      .mockResolvedValueOnce(jsonResponse({ code: 'unauthorized', message: 'No' }, 401))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    render(<Root />);
    expect(await screen.findByText(/This server is protected/)).toBeTruthy();
    expect(screen.queryByText('app-mounted')).toBeNull();

    const input = screen.getByLabelText('Access token or passphrase') as HTMLInputElement;
    const submit = screen.getByRole('button', { name: 'Unlock' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.change(input, { target: { value: 'wrong-token' } });
    fireEvent.click(submit);
    expect(
      await screen.findByText('That access token was not accepted. Check it and try again.'),
    ).toBeTruthy();
    const gateError = screen.getByRole('alert');
    expect(gateError.id).toBe('gate-error');
    expect(
      screen.getByLabelText('Access token or passphrase').getAttribute('aria-describedby'),
    ).toBe('gate-token-copy gate-token-hint gate-error');
    expect(
      screen.getByLabelText('Access token or passphrase').getAttribute('aria-invalid'),
    ).toBe('true');
    expect(getStoredToken()).toBeNull();
    expect(screen.queryByText('app-mounted')).toBeNull();

    fireEvent.change(input, { target: { value: '  correct-token-123  ' } });
    fireEvent.click(submit);
    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(getStoredToken()).toBe('correct-token-123');
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('/api/v1/auth/check');
  });

  it('accepts a phone passphrase with spaces/case and can reveal it while typing', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: true }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    render(<Root />);
    await screen.findByText(/This server is protected/);
    const input = screen.getByLabelText('Access token or passphrase') as HTMLInputElement;
    expect(input.type).toBe('password');
    const toggle = screen.getByRole('button', { name: 'Show access token or passphrase' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(input.type).toBe('text');
    expect(
      screen.getByRole('button', { name: 'Hide access token or passphrase' }).getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.change(input, {
      target: { value: '  Amber Cabin drift ember-frost GROVE honey  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(getStoredToken()).toBe('amber-cabin-drift-ember-frost-grove-honey');
    const headers = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe(
      'Bearer amber-cabin-drift-ember-frost-grove-honey',
    );
  });

  it('validates a saved token and returns to the gate if the server rotated it', async () => {
    storeToken('stale-token-123456');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: true }))
      .mockResolvedValueOnce(jsonResponse({ code: 'unauthorized', message: 'No' }, 401));

    render(<Root />);
    expect(
      await screen.findByText(/Your saved access token is no longer accepted/),
    ).toBeTruthy();
    expect(getStoredToken()).toBeNull();
    expect(screen.getByLabelText('Access token or passphrase')).toBeTruthy();
    expect(screen.queryByText('app-mounted')).toBeNull();
  });

  it('skips the gate when a saved token is still valid', async () => {
    storeToken('valid-token-123456');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: true }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    render(<Root />);
    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('offers a retry when the server is unreachable', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: false }));

    render(<Root />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not reach the Ularis server',
    );
    const retry = screen.getByRole('button', { name: 'Try again' });
    await waitFor(() => expect(document.activeElement).toBe(retry));
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByText('app-mounted')).toBeTruthy());
  });

  it('announces the token gate copy and describes the token field', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: true }));
    render(<Root />);

    await screen.findByText(/This server is protected/);
    const copy = screen.getByRole('status');
    expect(copy.textContent).toContain('This server is protected');
    const input = screen.getByLabelText('Access token or passphrase');
    expect(input.getAttribute('aria-describedby')).toBe(
      'gate-token-copy gate-token-hint',
    );
  });

  it('opens browser-local storage when no server answers and remembers the choice', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    render(<Root />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not reach the Ularis server',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use this browser only' }));

    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(window.localStorage.getItem('ularis.storageMode')).toBe('browser');
    expect(createBrowserLocalBackend).toHaveBeenCalledTimes(1);
  });

  it('lazy-loads the in-memory demo without probing the server', async () => {
    demoMode.enabled = true;
    window.history.replaceState({}, '', '/?demo=1');
    render(<Root />);

    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(createDemoBackend).toHaveBeenCalledTimes(1);
  });

  it('offers a retry when the in-memory demo fails to load', async () => {
    demoMode.enabled = true;
    vi.mocked(createDemoBackend).mockImplementationOnce(() => {
      throw new Error('demo chunk missing');
    });
    window.history.replaceState({}, '', '/?demo=1');
    render(<Root />);

    expect(
      await screen.findByText(/could not load the in-memory demo/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(createDemoBackend).toHaveBeenCalledTimes(2);
  });

  it('opens a saved hosted offline copy when the server is unreachable', async () => {
    window.localStorage.setItem('ularis.hostedCache', 'ready');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<Root />);

    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(createHostedOfflineBackend).toHaveBeenCalledWith(
      expect.objectContaining({ requireInitialSync: false }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to direct hosted HTTP when offline cache setup fails', async () => {
    hostedMode.failInit = true;
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: false }));
    render(<Root />);

    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(createHostedOfflineBackend).toHaveBeenCalledWith(
      expect.objectContaining({ requireInitialSync: true }),
    );
  });

  it('opens browser-local mode directly from ?local=1 without probing the server', async () => {
    window.history.replaceState({}, '', '/?local=1');
    render(<Root />);

    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('ularis.storageMode')).toBe('browser');
    expect(createBrowserLocalBackend).toHaveBeenCalledTimes(1);
  });

  it('uses a saved browser-local preference without probing and clears it with ?local=0', async () => {
    window.localStorage.setItem('ularis.storageMode', 'browser');
    const first = render(<Root />);
    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    first.unmount();

    window.history.replaceState({}, '', '/?local=0');
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok', authRequired: false }));
    render(<Root />);
    expect(await screen.findByText('app-mounted')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('ularis.storageMode')).toBeNull();
  });
});
