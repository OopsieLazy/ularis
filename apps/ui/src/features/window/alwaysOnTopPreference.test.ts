import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALWAYS_ON_TOP_STORAGE_KEY,
  loadAlwaysOnTopPreference,
  saveAlwaysOnTopPreference,
} from './alwaysOnTopPreference';

afterEach(() => {
  window.localStorage.removeItem(ALWAYS_ON_TOP_STORAGE_KEY);
  vi.restoreAllMocks();
});

describe('always-on-top preference persistence', () => {
  it('defaults to Off and only accepts an explicit true', () => {
    expect(loadAlwaysOnTopPreference()).toBe(false);
    window.localStorage.setItem(ALWAYS_ON_TOP_STORAGE_KEY, 'yes');
    expect(loadAlwaysOnTopPreference()).toBe(false);
    window.localStorage.setItem(ALWAYS_ON_TOP_STORAGE_KEY, 'true');
    expect(loadAlwaysOnTopPreference()).toBe(true);
  });

  it('round-trips On and Off through localStorage', () => {
    saveAlwaysOnTopPreference(true);
    expect(loadAlwaysOnTopPreference()).toBe(true);
    expect(window.localStorage.getItem(ALWAYS_ON_TOP_STORAGE_KEY)).toBe('true');

    saveAlwaysOnTopPreference(false);
    expect(loadAlwaysOnTopPreference()).toBe(false);
    expect(window.localStorage.getItem(ALWAYS_ON_TOP_STORAGE_KEY)).toBe('false');
  });

  it('stays quiet when localStorage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    expect(loadAlwaysOnTopPreference()).toBe(false);
    expect(() => saveAlwaysOnTopPreference(true)).not.toThrow();
  });
});
