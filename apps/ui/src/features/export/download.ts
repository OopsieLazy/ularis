/**
 * Browser/WebView download helper for M3.8 exports.
 *
 * Uses a Blob object URL plus an anchor with `download` (standard in browsers
 * and PWA; works in the desktop WebView too). No native drag-out plugin or
 * filesystem capability is involved.
 */

/** Trigger a file download in the current browser/WebView context. */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const anchor = document.createElement('a');
  anchor.download = filename;
  anchor.style.display = 'none';

  let objectUrl: string | null = null;
  if (typeof URL.createObjectURL === 'function') {
    const blob = new Blob([content], { type: mimeType });
    objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
  } else {
    // Conservative fallback for very old/restricted WebViews.
    anchor.href = `data:${mimeType},${encodeURIComponent(content)}`;
  }

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  if (objectUrl !== null && typeof URL.revokeObjectURL === 'function') {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl as string), 0);
  }
}
