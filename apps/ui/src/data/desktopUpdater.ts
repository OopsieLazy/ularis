/**
 * Thin desktop-only wrappers for in-app updates (GitHub Releases + Tauri
 * updater plugin, ADR 0029).
 *
 * The Tauri shell owns the endpoint, public key, download and signature
 * verification. The UI only asks for metadata and triggers install, so no
 * update URLs or permissions are exposed to the webview. Outside the desktop
 * shell every function is a harmless no-op / rejected promise.
 */
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { isTauriRuntime } from './tauriBackend';

export interface DesktopUpdateInfo {
  version: string;
  notes: string | null;
  date: string | null;
}

export interface DesktopUpdateCheck {
  currentVersion: string;
  portable: boolean;
  available: DesktopUpdateInfo | null;
}

export interface DesktopUpdateProgress {
  downloaded: number;
  total: number | null;
}

/** Remember whether the desktop app checks GitHub Releases on launch. */
export const UPDATE_AUTO_CHECK_KEY = 'ularis.updates.autoCheck';

export function loadDesktopAutoCheck(): boolean {
  try {
    return window.localStorage.getItem(UPDATE_AUTO_CHECK_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function saveDesktopAutoCheck(enabled: boolean): void {
  try {
    window.localStorage.setItem(UPDATE_AUTO_CHECK_KEY, enabled ? 'true' : 'false');
  } catch {
    // Local storage may be unavailable/private; the default (on) still works.
  }
}

export async function checkDesktopUpdate(): Promise<DesktopUpdateCheck | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DesktopUpdateCheck>('check_for_updates');
}

export async function installDesktopUpdate(): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error('Updates are only available in the Ularis desktop app.');
  }
  await invoke<void>('install_update');
}

/**
 * Listen for download progress while an update is being installed.
 */
export async function listenDesktopUpdate(
  onProgress: (progress: DesktopUpdateProgress) => void,
  onInstalling: () => void,
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => undefined;
  }
  const unlistenProgress = await listen<DesktopUpdateProgress>(
    'updater-progress',
    (event) => onProgress(event.payload),
  );
  const unlistenInstalling = await listen('updater-installing', () => onInstalling());
  return () => {
    unlistenProgress();
    unlistenInstalling();
  };
}
