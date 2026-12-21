/**
 * Thin wrappers around the desktop shell's sync commands (ADR 0014 phase 2).
 *
 * Sync settings/status live in the Tauri shell only; browser/PWA clients talk
 * directly to their server and never render these controls. Outside Tauri
 * these functions return `null` so shared UI tests/browser builds stay inert.
 */
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './tauriBackend';

export interface DesktopSyncInfo {
  configured: boolean;
  serverUrl: string;
  token: string;
  deviceName: string;
  lastSyncedAt: string | null;
  pending: boolean;
}

export interface DesktopSyncOutcome {
  status: 'synced' | 'offline' | 'error';
  message: string;
  lastSyncedAt: string | null;
  pending: boolean;
  tasks: number;
  notes: number;
  routines: number;
}

export async function getDesktopSyncInfo(): Promise<DesktopSyncInfo | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  try {
    return await invoke<DesktopSyncInfo>('get_sync_info');
  } catch {
    return null;
  }
}

export async function saveDesktopSyncSettings(settings: {
  serverUrl: string;
  token: string;
  deviceName: string;
}): Promise<DesktopSyncInfo | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DesktopSyncInfo>('save_sync_settings', settings);
}

export async function syncNowDesktop(): Promise<DesktopSyncOutcome | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DesktopSyncOutcome>('sync_now');
}

export async function autoSyncDesktop(): Promise<DesktopSyncOutcome | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DesktopSyncOutcome>('auto_sync');
}
