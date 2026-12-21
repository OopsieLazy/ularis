/**
 * Thin wrappers around the desktop shell's embedded Phone PWA host (ADR 0014).
 *
 * Outside Tauri (browser/PWA) these functions no-op so the shared UI never
 * shows or calls the local server controls.
 */
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './tauriBackend';

export interface PhoneHostInfo {
  running: boolean;
  port: number;
  urls: string[];
  token: string;
}

export async function getDesktopPhoneHostStatus(): Promise<PhoneHostInfo | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  try {
    return await invoke<PhoneHostInfo | null>('get_phone_host_status');
  } catch {
    return null;
  }
}

export async function startDesktopPhoneHost(): Promise<PhoneHostInfo | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<PhoneHostInfo>('start_phone_host');
}

export async function stopDesktopPhoneHost(): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  try {
    await invoke('stop_phone_host');
  } catch {
    // Closing the app also stops the server; stopping is best-effort in UI.
  }
}
