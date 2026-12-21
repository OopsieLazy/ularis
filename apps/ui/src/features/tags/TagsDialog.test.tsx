import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DayTag } from '../../data/types';
import TagsDialog from './TagsDialog';
import {
  assignDesktopDayTag,
  createDesktopDayTag,
  listDesktopDayTags,
  renderDesktopDayTagQr,
} from '../../data/desktopTags';
import { downloadTextFile } from '../export/download';
import {
  LEGACY_TAG_BASE_URL_KEY,
  TAG_BASE_URL_KEY,
  buildTagSheetHtml,
  loadTagBaseUrl,
  parseTagScanInput,
  saveTagBaseUrl,
  tagUrlFor,
} from './tagSheet';

vi.mock('../../data/desktopTags', () => ({
  listDesktopDayTags: vi.fn(),
  createDesktopDayTag: vi.fn(),
  renameDesktopDayTag: vi.fn(),
  assignDesktopDayTag: vi.fn(),
  deleteDesktopDayTag: vi.fn(),
  renderDesktopDayTagQr: vi.fn(),
}));
vi.mock('../export/download', () => ({ downloadTextFile: vi.fn() }));

const TAG_ID = '0193a5b0-0000-7000-8000-000000000999';
const tag: DayTag = {
  id: TAG_ID,
  label: 'Week 1',
  assignedDate: '2026-12-20',
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
  deletedAt: null,
};

afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.removeItem(TAG_BASE_URL_KEY);
  window.localStorage.removeItem(LEGACY_TAG_BASE_URL_KEY);
});

describe('physical day tag helpers', () => {
  it('parses scanned tag URLs/UUIDs and builds escaped QR sheets', () => {
    expect(parseTagScanInput(`https://apps.example.com/ularis/?tag=${TAG_ID}`)).toBe(TAG_ID);
    expect(parseTagScanInput(` ${TAG_ID} `)).toBe(TAG_ID);
    expect(parseTagScanInput('https://apps.example.com/ularis/')).toBeNull();
    expect(tagUrlFor('https://apps.example.com/ularis/', TAG_ID)).toBe(
      `https://apps.example.com/ularis/?tag=${TAG_ID}`,
    );
    const html = buildTagSheetHtml(
      [{ ...tag, label: '<Week & 1>' }],
      { [TAG_ID]: '<svg id="qr"></svg>' },
    );
    expect(html).toContain('<svg id="qr"></svg>');
    expect(html).toContain('&lt;Week &amp; 1&gt;');
    expect(html).not.toContain('<Week & 1>');
    expect(html).toContain('NFC NDEF URI');
  });

  it('reads and migrates the legacy working-name tag URL base key', () => {
    window.localStorage.setItem(LEGACY_TAG_BASE_URL_KEY, 'https://legacy.example/');
    expect(loadTagBaseUrl()).toBe('https://legacy.example/');
    expect(window.localStorage.getItem(TAG_BASE_URL_KEY)).toBe('https://legacy.example/');
    expect(window.localStorage.getItem(LEGACY_TAG_BASE_URL_KEY)).toBeNull();
    saveTagBaseUrl('https://new.example/');
    expect(loadTagBaseUrl()).toBe('https://new.example/');
  });
});

describe('<TagsDialog />', () => {
  it('lists, creates, assigns, scans, and downloads QR labels', async () => {
    vi.mocked(listDesktopDayTags).mockResolvedValue([tag]);
    vi.mocked(createDesktopDayTag).mockResolvedValue({
      ...tag,
      id: '0193a5b0-0000-7000-8000-000000001000',
      label: 'Week 2',
      assignedDate: null,
    });
    vi.mocked(assignDesktopDayTag).mockResolvedValue({
      ...tag,
      assignedDate: '2026-12-21',
    });
    vi.mocked(renderDesktopDayTagQr).mockResolvedValue('<svg id="qr"></svg>');
    const onClose = vi.fn();
    const onOpenTag = vi.fn();

    render(<TagsDialog onClose={onClose} onOpenTag={onOpenTag} />);
    expect(await screen.findByDisplayValue('Week 1')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/New tag label/), {
      target: { value: 'Week 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    expect(await screen.findByDisplayValue('Week 2')).toBeTruthy();
    expect(createDesktopDayTag).toHaveBeenCalledWith('Week 2', null);

    const dateInputs = screen.getAllByLabelText('Tag day');
    fireEvent.change(dateInputs[0]!, { target: { value: '2026-12-21' } });
    await waitFor(() =>
      expect(assignDesktopDayTag).toHaveBeenCalledWith(TAG_ID, '2026-12-21'),
    );

    fireEvent.change(screen.getByPlaceholderText(/Tag URL base/), {
      target: { value: 'https://apps.example.com/ularis/' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download QR labels' }));
    await waitFor(() => expect(downloadTextFile).toHaveBeenCalled());
    expect(renderDesktopDayTagQr).toHaveBeenCalledWith(
      TAG_ID,
      'https://apps.example.com/ularis/',
    );
    const [filename, html] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(filename).toBe('ularis-day-tags.html');
    expect(String(html)).toContain('<svg id="qr"></svg>');
    expect(window.localStorage.getItem(TAG_BASE_URL_KEY)).toBe(
      'https://apps.example.com/ularis/',
    );

    fireEvent.change(screen.getByPlaceholderText(/Scan QR\/NFC tag URL/), {
      target: { value: `https://apps.example.com/ularis/?tag=${TAG_ID}` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open tag' }));
    expect(onOpenTag).toHaveBeenCalledWith(TAG_ID);

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
