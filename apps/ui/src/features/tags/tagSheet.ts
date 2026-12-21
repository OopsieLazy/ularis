import type { DayTag } from '../../data/types';
import { escapeHtml } from '../export/builders';

export const TAG_BASE_URL_KEY = 'ularis.tagBaseUrl';
/** Pre-v0.19 working-name key read once and migrated to `ularis.tagBaseUrl`. */
export const LEGACY_TAG_BASE_URL_KEY = 'tabular.tagBaseUrl';

/** Read the saved printable tag URL base, migrating the legacy key if present. */
export function loadTagBaseUrl(): string {
  try {
    const current = window.localStorage.getItem(TAG_BASE_URL_KEY);
    if (current !== null) {
      return current;
    }
    const legacy = window.localStorage.getItem(LEGACY_TAG_BASE_URL_KEY);
    if (legacy !== null) {
      try {
        window.localStorage.setItem(TAG_BASE_URL_KEY, legacy);
        window.localStorage.removeItem(LEGACY_TAG_BASE_URL_KEY);
      } catch {
        // Still return the legacy value for this call.
      }
      return legacy;
    }
    return '';
  } catch {
    return '';
  }
}

/** Persist the printable tag URL base quietly; storage is a convenience only. */
export function saveTagBaseUrl(value: string): void {
  try {
    window.localStorage.setItem(TAG_BASE_URL_KEY, value);
    window.localStorage.removeItem(LEGACY_TAG_BASE_URL_KEY);
  } catch {
    // Saving the printable base URL is a convenience only.
  }
}

export function urlBaseText(baseUrl: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/`;
}

export function tagUrlFor(baseUrl: string, tagId: string): string {
  return `${urlBaseText(baseUrl)}?tag=${tagId}`;
}

export function buildTagSheetHtml(
  tags: ReadonlyArray<DayTag>,
  qrSvgs: Readonly<Record<string, string>>,
): string {
  const labels = tags
    .map((tag, index) => {
      const name = tag.label || `Tag ${index + 1}`;
      const day = tag.assignedDate ?? 'Unassigned';
      return `<article class="label">
  <div class="qr">${qrSvgs[tag.id] ?? ''}</div>
  <h2>${escapeHtml(name)}</h2>
  <p>${escapeHtml(day)}</p>
  <code>${escapeHtml(tag.id)}</code>
</article>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ularis day tag QR labels</title>
<style>
body{font-family:system-ui,sans-serif;margin:24px;color:#18231c;background:#fff}
h1{font-size:20px;margin:0 0 6px}p{margin:0 0 16px;color:#4c5b50;font-size:12px}
.sheet{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:16px}
.label{border:1px solid #cfdcd2;border-radius:12px;padding:12px;text-align:center;break-inside:avoid}
.qr svg{width:170px;height:170px;display:block;margin:0 auto 8px}
.label h2{font-size:15px;margin:0 0 4px}.label p{margin:0 0 6px;font-size:11px}
.label code{font-size:9px;word-break:break-all;color:#4c5b50}
@media print{body{margin:12mm}p.note{display:none}.label{border-color:#999}}
</style>
</head>
<body>
<h1>Ularis physical day tags</h1>
<p class="note">Print or Save as PDF, cut out the labels, and attach each to a tag/card. Blank tags can also be written with the same tag URL as an NFC NDEF URI (for example with NFC Tools); reassign days in Ularis without rewriting the tag.</p>
<section class="sheet">
${labels}
</section>
</body>
</html>`;
}

export function parseTagScanInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const fromQuery = parsed.searchParams.get('tag')?.trim();
    if (fromQuery && /^[0-9a-f-]{36}$/i.test(fromQuery)) {
      return fromQuery;
    }
  } catch {
    // Fall through: a scanner/helper may submit only the UUID.
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    trimmed,
  )
    ? trimmed
    : null;
}
