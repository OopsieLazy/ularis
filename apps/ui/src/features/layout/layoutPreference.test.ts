import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LAYOUT_PREFERENCE,
  LAYOUT_STORAGE_KEY,
  LEGACY_LAYOUT_STORAGE_KEY,
  loadLayoutPreference,
  parseLayoutPreference,
  saveLayoutPreference,
} from './layoutPreference';

afterEach(() => {
  window.localStorage.removeItem(LAYOUT_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_LAYOUT_STORAGE_KEY);
  vi.restoreAllMocks();
});

describe('layout preference persistence', () => {
  it('parses valid saved layouts and falls back on missing, corrupt, or partial data', () => {
    expect(parseLayoutPreference(null)).toEqual(DEFAULT_LAYOUT_PREFERENCE);
    expect(parseLayoutPreference('not json')).toEqual(DEFAULT_LAYOUT_PREFERENCE);
    expect(parseLayoutPreference('[]')).toEqual(DEFAULT_LAYOUT_PREFERENCE);
    expect(parseLayoutPreference('{"heatmapSize":"huge","panelOpen":"yes"}')).toEqual(
      DEFAULT_LAYOUT_PREFERENCE,
    );
    // Valid fields survive even if a sibling field is wrong.
    expect(parseLayoutPreference('{"heatmapSize":"compact","panelOpen":"yes"}')).toEqual({
      heatmapSize: 'compact',
      panelOpen: true,
    });
    expect(parseLayoutPreference('{"heatmapSize":"large","panelOpen":false}')).toEqual({
      heatmapSize: 'large',
      panelOpen: false,
    });
  });

  it('round-trips compact + hidden panel and large + open panel through localStorage', () => {
    saveLayoutPreference({ heatmapSize: 'compact', panelOpen: true });
    expect(loadLayoutPreference()).toEqual({ heatmapSize: 'compact', panelOpen: true });

    saveLayoutPreference({ heatmapSize: 'large', panelOpen: false });
    expect(loadLayoutPreference()).toEqual({ heatmapSize: 'large', panelOpen: false });
    expect(JSON.parse(window.localStorage.getItem(LAYOUT_STORAGE_KEY) ?? 'null')).toEqual({
      heatmapSize: 'large',
      panelOpen: false,
    });
  });

  it('reads and migrates the legacy working-name localStorage key', () => {
    window.localStorage.setItem(
      LEGACY_LAYOUT_STORAGE_KEY,
      '{"heatmapSize":"compact","panelOpen":false}',
    );
    expect(loadLayoutPreference()).toEqual({ heatmapSize: 'compact', panelOpen: false });
    expect(window.localStorage.getItem(LAYOUT_STORAGE_KEY)).toBe(
      '{"heatmapSize":"compact","panelOpen":false}',
    );
    expect(window.localStorage.getItem(LEGACY_LAYOUT_STORAGE_KEY)).toBeNull();
  });

  it('falls back to defaults and stays quiet when localStorage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    expect(loadLayoutPreference()).toEqual(DEFAULT_LAYOUT_PREFERENCE);
    expect(() =>
      saveLayoutPreference({ heatmapSize: 'compact', panelOpen: false }),
    ).not.toThrow();
  });
});
