import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import type { TaskBackend } from './data/backend';
import { createDemoBackend } from './data/demoBackend';
import {
  autoSyncDesktop,
  getDesktopSyncInfo,
  saveDesktopSyncSettings,
  syncNowDesktop,
} from './data/desktopSync';
import { LAYOUT_STORAGE_KEY } from './features/layout/layoutPreference';

vi.mock('./data/desktopSync', () => ({
  getDesktopSyncInfo: vi.fn(),
  saveDesktopSyncSettings: vi.fn(),
  syncNowDesktop: vi.fn(),
  autoSyncDesktop: vi.fn(),
}));

afterEach(() => {
  window.localStorage.removeItem(LAYOUT_STORAGE_KEY);
  vi.clearAllMocks();
});

function localBackend(): TaskBackend {
  return { ...createDemoBackend(), mode: 'local' };
}

describe('desktop sync controls', () => {
  it('shows sync settings/status in the desktop footer and runs a manual sync', async () => {
    vi.mocked(getDesktopSyncInfo).mockResolvedValue({
      configured: false,
      serverUrl: '',
      token: '',
      deviceName: 'This PC',
      lastSyncedAt: null,
      pending: false,
    });
    vi.mocked(saveDesktopSyncSettings).mockResolvedValue({
      configured: true,
      serverUrl: 'http://127.0.0.1:4173',
      token: '0123456789abcdef',
      deviceName: 'Work PC',
      lastSyncedAt: null,
      pending: true,
    });
    vi.mocked(syncNowDesktop).mockResolvedValue({
      status: 'synced',
      message: 'Synced with the server.',
      lastSyncedAt: '2026-12-20T12:00:00.000Z',
      pending: false,
      tasks: 2,
      notes: 1,
      routines: 1,
    });
    vi.mocked(autoSyncDesktop).mockResolvedValue(null);

    render(<App backend={localBackend()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Sync settings: Sync' }),
    );

    const dialog = screen.getByRole('dialog', { name: 'Sync' });
    fireEvent.change(within(dialog).getByLabelText('Server URL'), {
      target: { value: 'http://127.0.0.1:4173/' },
    });
    fireEvent.change(within(dialog).getByLabelText('Access token'), {
      target: { value: '0123456789abcdef' },
    });
    fireEvent.change(within(dialog).getByLabelText('Device name'), {
      target: { value: 'Work PC' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sync now' }));

    await waitFor(() =>
      expect(syncNowDesktop).toHaveBeenCalledTimes(1),
    );
    expect(saveDesktopSyncSettings).toHaveBeenCalledWith({
      serverUrl: 'http://127.0.0.1:4173/',
      token: '0123456789abcdef',
      deviceName: 'Work PC',
    });
    expect(within(dialog).getByText(/Synced with the server/)).toBeTruthy();
    expect(within(dialog).getByText(/Last synced/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(
      await screen.findByRole('menuitem', { name: 'Sync settings: Synced' }),
    ).toBeTruthy();
  });

  it('shows inline validation/auth errors and hides sync controls in browser mode', async () => {
    vi.mocked(getDesktopSyncInfo).mockResolvedValue({
      configured: true,
      serverUrl: 'http://127.0.0.1:4173',
      token: '0123456789abcdef',
      deviceName: 'This PC',
      lastSyncedAt: null,
      pending: true,
    });
    vi.mocked(saveDesktopSyncSettings).mockRejectedValue({
      code: 'validation',
      message: 'Enter a server URL starting with http:// or https://.',
    });
    vi.mocked(autoSyncDesktop).mockResolvedValue(null);

    const desktop = render(<App backend={localBackend()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Sync settings: Pending' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Sync' });
    fireEvent.change(within(dialog).getByLabelText('Server URL'), {
      target: { value: 'not a url' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        within(dialog).getByText(
          'Enter a server URL starting with http:// or https://.',
        ),
      ).toBeTruthy(),
    );
    desktop.unmount();

    render(<App backend={createDemoBackend()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.queryByRole('menuitem', { name: /Sync settings/ })).toBeNull();
  });

  it('auto-syncs configured desktop data after local changes settle', async () => {
    vi.mocked(getDesktopSyncInfo).mockResolvedValue({
      configured: true,
      serverUrl: 'http://127.0.0.1:4173',
      token: '0123456789abcdef',
      deviceName: 'This PC',
      lastSyncedAt: null,
      pending: true,
    });
    vi.mocked(autoSyncDesktop).mockResolvedValue({
      status: 'synced',
      message: 'Synced with the server.',
      lastSyncedAt: '2026-12-20T12:00:00.000Z',
      pending: false,
      tasks: 0,
      notes: 0,
      routines: 0,
    });

    render(<App backend={localBackend()} />);
    await waitFor(() => expect(autoSyncDesktop).toHaveBeenCalled(), {
      timeout: 4000,
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(
      await screen.findByRole('menuitem', { name: 'Sync settings: Synced' }),
    ).toBeTruthy();
  });
});
