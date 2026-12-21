/**
 * Layout preferences remembered across relaunches (ADR 0007).
 *
 * The desktop Tauri webview and hosted browser/PWA origin both have their own
 * localStorage, so one tiny JSON entry gives each device/install persistent
 * Large/Compact heatmap size and Today-panel visibility without touching
 * SQLite or the server API. Invalid/corrupt data always falls back to the
 * approved defaults: Large heatmap + Today panel open.
 *
 * Only layout is persisted; the selected year/day, note-editor expansion,
 * selected tasks tab, and transient errors intentionally reset on launch.
 */
import type { HeatmapSize } from '../heatmap/heatmap';

/** Keys are versionless today; unknown fields are ignored when parsing. */
export const LAYOUT_STORAGE_KEY = 'ularis.layout';
/** Pre-v0.19 working-name key read once and migrated to `ularis.layout`. */
export const LEGACY_LAYOUT_STORAGE_KEY = 'tabular.layout';

export interface LayoutPreference {
  heatmapSize: HeatmapSize;
  panelOpen: boolean;
}

export const DEFAULT_LAYOUT_PREFERENCE: LayoutPreference = {
  heatmapSize: 'large',
  panelOpen: true,
};

/**
 * Parse one stored JSON value safely. Missing/wrong-typed fields fall back to
 * their defaults individually so a partially written object never breaks
 * startup.
 */
export function parseLayoutPreference(raw: string | null): LayoutPreference {
  if (!raw) {
    return { ...DEFAULT_LAYOUT_PREFERENCE };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_LAYOUT_PREFERENCE };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ...DEFAULT_LAYOUT_PREFERENCE };
  }

  const record = parsed as Record<string, unknown>;
  const heatmapSize: HeatmapSize =
    record.heatmapSize === 'compact' || record.heatmapSize === 'large'
      ? record.heatmapSize
      : DEFAULT_LAYOUT_PREFERENCE.heatmapSize;
  const panelOpen =
    typeof record.panelOpen === 'boolean'
      ? record.panelOpen
      : DEFAULT_LAYOUT_PREFERENCE.panelOpen;

  return { heatmapSize, panelOpen };
}

/** Read the saved layout, falling back to defaults if storage is unavailable. */
export function loadLayoutPreference(): LayoutPreference {
  try {
    let raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (raw === null) {
      const legacy = window.localStorage.getItem(LEGACY_LAYOUT_STORAGE_KEY);
      if (legacy !== null) {
        raw = legacy;
        // Best-effort one-time migration; storage errors are ignored because
        // layout memory is only a convenience.
        try {
          window.localStorage.setItem(LAYOUT_STORAGE_KEY, legacy);
          window.localStorage.removeItem(LEGACY_LAYOUT_STORAGE_KEY);
        } catch {
          // Keep the in-memory fallback value even if migration cannot persist.
        }
      }
    }
    return parseLayoutPreference(raw);
  } catch {
    return { ...DEFAULT_LAYOUT_PREFERENCE };
  }
}

/** Persist layout quietly; private/hardened browsers may block localStorage. */
export function saveLayoutPreference(preference: LayoutPreference): void {
  try {
    window.localStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        heatmapSize: preference.heatmapSize,
        panelOpen: preference.panelOpen,
      }),
    );
  } catch {
    // Layout memory is a convenience; never block using the app if storage fails.
  }
}
