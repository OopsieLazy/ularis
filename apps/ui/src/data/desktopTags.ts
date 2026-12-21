/**
 * Desktop-only physical day tag management wrappers (ADR 0015).
 *
 * Browser/PWA clients only resolve scanned tag IDs via their backend; physical
 * tag provisioning, QR label generation, and station scanning are desktop
 * shell features and no-op outside Tauri.
 */
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './tauriBackend';
import type { DayTag } from './types';

export async function listDesktopDayTags(): Promise<DayTag[] | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DayTag[]>('list_day_tags');
}

export async function createDesktopDayTag(
  label: string,
  assignedDate: string | null,
): Promise<DayTag | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DayTag>('create_day_tag', { label, assignedDate });
}

export async function renameDesktopDayTag(
  id: string,
  label: string,
): Promise<DayTag | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DayTag>('rename_day_tag', { id, label });
}

export async function assignDesktopDayTag(
  id: string,
  assignedDate: string | null,
): Promise<DayTag | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<DayTag>('assign_day_tag', { id, assignedDate });
}

export async function deleteDesktopDayTag(id: string): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await invoke('delete_day_tag', { id });
}

export async function renderDesktopDayTagQr(
  tagId: string,
  baseUrl: string,
): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<string>('render_day_tag_qr', { tagId, baseUrl });
}
