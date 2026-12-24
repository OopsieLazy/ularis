import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  forgetBrowserLocal,
  hasDemoRequest,
  rememberBrowserLocal,
  shouldUseBrowserLocal,
} from './browserMode';

const STORAGE_KEY = 'ularis.storageMode';

beforeEach(() => {
  window.localStorage.removeItem(STORAGE_KEY);
});

afterEach(() => {
  window.localStorage.removeItem(STORAGE_KEY);
});

describe('browser-local preference', () => {
  it('uses the query override first and otherwise remembers the stored choice', () => {
    expect(hasDemoRequest('?demo=1')).toBe(true);
    expect(hasDemoRequest('?local=1')).toBe(false);

    expect(shouldUseBrowserLocal('')).toBe(false);
    expect(shouldUseBrowserLocal('?local=1')).toBe(true);
    rememberBrowserLocal();
    expect(shouldUseBrowserLocal('')).toBe(true);
    expect(shouldUseBrowserLocal('?local=0')).toBe(false);
    forgetBrowserLocal();
    expect(shouldUseBrowserLocal('')).toBe(false);
  });
});
