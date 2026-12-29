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

export interface PhoneQrTarget {
  url: string;
  label: string;
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1';
}

/** Tailscale assigns addresses from the 100.64.0.0/10 CGNAT range. */
function isTailscaleHost(hostname: string): boolean {
  const octets = hostname.split('.').map(Number);
  return (
    octets.length === 4 &&
    octets[0] === 100 &&
    octets[1] >= 64 &&
    octets[1] <= 127 &&
    octets.every((octet) => Number.isInteger(octet))
  );
}

/** Label the detected Phone access address for the QR caption. */
export function describePhoneUrl(url: string): string {
  const hostname = new URL(url).hostname;
  if (isLoopbackHost(hostname)) {
    return 'This PC only';
  }
  return isTailscaleHost(hostname) ? 'Tailscale' : 'Wi-Fi / LAN';
}

/**
 * Pick the addresses a phone can actually reach. Loopback URLs stay in the
 * typed URL list but get no QR code because a phone cannot open this PC's
 * localhost.
 */
export function phoneQrTargets(urls: readonly string[]): PhoneQrTarget[] {
  const targets: PhoneQrTarget[] = [];
  for (const url of urls) {
    try {
      const parsed = new URL(url);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        !isLoopbackHost(parsed.hostname)
      ) {
        targets.push({ url, label: describePhoneUrl(url) });
      }
    } catch {
      // Ignore malformed entries; the Rust command validates URLs again.
    }
  }
  return targets;
}

/** Wrap a locally rendered QR SVG in a data URL for a plain <img> preview. */
export function qrSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function renderDesktopPhoneUrlQr(url: string): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<string>('render_phone_url_qr', { url });
}

/** Replace the stored Phone token with a fresh word passphrase (desktop only). */
export async function rotateDesktopPhoneToken(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return await invoke<string>('rotate_phone_host_token');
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
