import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as desktopUpdater from '../../data/desktopUpdater';
import UpdateDialog from './UpdateDialog';

afterEach(() => {
  window.localStorage.removeItem(desktopUpdater.UPDATE_AUTO_CHECK_KEY);
  vi.restoreAllMocks();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function expectNoAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(
    results.violations.map((violation) => `${violation.id}: ${violation.help}`),
  ).toEqual([]);
}

describe('UpdateDialog', () => {
  it('checks on open, prompts before install, shows progress, and updates the launch preference', async () => {
    const check = vi.spyOn(desktopUpdater, 'checkDesktopUpdate').mockResolvedValue({
      currentVersion: '1.0.0',
      portable: false,
      available: {
        version: '1.1.0',
        notes: 'Line one\nLine two',
        date: '2026-12-26 12:00:00.0 +00:00:00',
      },
    });
    const install = deferred<void>();
    const installSpy = vi
      .spyOn(desktopUpdater, 'installDesktopUpdate')
      .mockReturnValue(install.promise);
    const listenSpy = vi
      .spyOn(desktopUpdater, 'listenDesktopUpdate')
      .mockImplementation(async (onProgress) => {
        onProgress({ downloaded: 50, total: 100 });
        return () => undefined;
      });
    const saveAuto = vi.spyOn(desktopUpdater, 'saveDesktopAutoCheck').mockImplementation(() => undefined);
    const onClose = vi.fn();

    render(<UpdateDialog onClose={onClose} />);
    expect(screen.getByText(/Checking GitHub Releases/)).toBeTruthy();
    expect(await screen.findByText('1.1.0')).toBeTruthy();
    expect(screen.getByText(/Line one\s+Line two/)).toBeTruthy();
    expect(installSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/Only the signed release manifest/)).toBeTruthy();

    const autoCheck = screen.getByRole('checkbox', {
      name: 'Check GitHub Releases when Ularis starts',
    }) as HTMLInputElement;
    expect(autoCheck.checked).toBe(true);
    fireEvent.click(autoCheck);
    expect(autoCheck.checked).toBe(false);
    expect(saveAuto).toHaveBeenCalledWith(false);

    await expectNoAxeViolations(document.body);

    fireEvent.click(screen.getByRole('button', { name: 'Install update' }));
    await waitFor(() => expect(listenSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Downloading update… 50%')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Update download progress' })).toBeTruthy();
    install.resolve();
    expect(await screen.findByText(/Update installed\. Reopen Ularis/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Install update' })).toBeNull();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('disables automatic install for the portable copy and shows where to download it', async () => {
    vi.spyOn(desktopUpdater, 'checkDesktopUpdate').mockResolvedValue({
      currentVersion: '1.0.0',
      portable: true,
      available: { version: '1.1.0', notes: null, date: null },
    });
    render(<UpdateDialog onClose={() => undefined} />);
    expect(await screen.findByText('1.1.0')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toContain('portable copy');
    expect(screen.getByText('https://github.com/OopsieLazy/ularis/releases')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Install update' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('reports check errors calmly, shows up-to-date state, and retries', async () => {
    const check = vi
      .spyOn(desktopUpdater, 'checkDesktopUpdate')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ currentVersion: '1.0.0', portable: false, available: null });
    render(<UpdateDialog onClose={() => undefined} />);
    expect((await screen.findByRole('alert')).textContent).toContain('offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Ularis 1.0.0 is up to date.')).toBeTruthy();
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('uses a provided startup check result without checking again', async () => {
    const check = vi.spyOn(desktopUpdater, 'checkDesktopUpdate');
    render(
      <UpdateDialog
        onClose={() => undefined}
        initialCheck={{
          currentVersion: '1.0.0',
          portable: false,
          available: { version: '1.1.0', notes: 'Startup prompt', date: null },
        }}
      />,
    );
    expect(await screen.findByText('1.1.0')).toBeTruthy();
    expect(screen.getByText('Startup prompt')).toBeTruthy();
    expect(check).not.toHaveBeenCalled();
  });
});
