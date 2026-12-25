/**
 * Physical day tag provisioning dialog (desktop-only, ADR 0015).
 *
 * Manages opaque tag IDs linked to calendar days, opens scanned tag URLs/IDs,
 * and downloads a printable QR label sheet (plus the same URLs for writing to
 * NFC NTAG cards). Lazy-loaded from App so these controls stay out of the
 * initial PWA bundle.
 */
import { useEffect, useRef, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import {
  assignDesktopDayTag,
  createDesktopDayTag,
  deleteDesktopDayTag,
  listDesktopDayTags,
  renameDesktopDayTag,
  renderDesktopDayTagQr,
} from '../../data/desktopTags';
import type { DayTag } from '../../data/types';
import { downloadTextFile } from '../export/download';
import { useModalFocus } from '../a11y/modalFocus';
import {
  buildTagSheetHtml,
  loadTagBaseUrl,
  parseTagScanInput,
  saveTagBaseUrl,
} from './tagSheet';

export default function TagsDialog({
  onClose,
  onOpenTag,
}: {
  onClose: () => void;
  onOpenTag: (tagId: string) => void;
}) {
  const [tags, setTags] = useState<DayTag[] | null>(null);
  const [label, setLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState(() => loadTagBaseUrl());
  const [scanValue, setScanValue] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(dialogRef, onClose, {
    closeDisabled: busy,
    returnFocusSelector: '.settings-toggle',
  });

  useEffect(() => {
    let cancelled = false;
    void listDesktopDayTags()
      .then((loaded) => {
        if (!cancelled) {
          if (loaded) {
            setTags(loaded);
          } else {
            setTags([]);
      setError('Day tags are available in the packaged desktop app.');
          }
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setTags([]);
          setError(toUserMessage(loadError, 'Could not load day tags.'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateBaseUrl(value: string) {
    setBaseUrl(value);
    saveTagBaseUrl(value);
  }

  function replaceTag(updated: DayTag) {
    setTags((previous) =>
      (previous ?? []).map((tag) => (tag.id === updated.id ? updated : tag)),
    );
  }

  async function handleCreate() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const nextLabel = label.trim() || `Tag ${(tags?.length ?? 0) + 1}`;
      const created = await createDesktopDayTag(nextLabel, null);
      if (created) {
        setTags((previous) => [...(previous ?? []), created]);
        setLabel('');
        setMessage(`Created ${created.label}. Assign it to a day or include it in QR labels.`);
      }
    } catch (createError: unknown) {
      setError(toUserMessage(createError, 'Could not create that day tag.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRename(tag: DayTag, nextLabel: string) {
    const trimmed = nextLabel.trim();
    if (tag.id && trimmed === tag.label) {
      return;
    }
    try {
      const updated = await renameDesktopDayTag(tag.id, trimmed);
      if (updated) {
        replaceTag(updated);
      }
    } catch (renameError: unknown) {
      setError(toUserMessage(renameError, 'Could not rename that day tag.'));
    }
  }

  async function handleAssign(tag: DayTag, value: string) {
    setError('');
    setMessage('');
    try {
      const updated = await assignDesktopDayTag(tag.id, value || null);
      if (updated) {
        replaceTag(updated);
      }
    } catch (assignError: unknown) {
      setError(toUserMessage(assignError, 'Could not assign that day tag.'));
    }
  }

  async function handleDelete(tag: DayTag) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await deleteDesktopDayTag(tag.id);
      setTags((previous) => (previous ?? []).filter((item) => item.id !== tag.id));
    } catch (deleteError: unknown) {
      setError(toUserMessage(deleteError, 'Could not delete that day tag.'));
    } finally {
      setBusy(false);
    }
  }

  function handleOpenScan() {
    const tagId = parseTagScanInput(scanValue);
    if (!tagId) {
      setError('Scan a day tag URL containing ?tag= or paste its tag ID.');
      return;
    }
    setError('');
    onOpenTag(tagId);
  }

  async function handleDownloadQr() {
    if (busy) {
      return;
    }
    const current = tags ?? [];
    if (current.length === 0) {
      setError('Create at least one day tag first.');
      return;
    }
    if (!baseUrl.trim()) {
      setError('Enter the Phone/tag URL base (for example https://apps.example.com/ularis/ or your Tailscale URL).');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const pairs = await Promise.all(
        current.map(async (tag) => [
          tag.id,
          await renderDesktopDayTagQr(tag.id, baseUrl),
        ] as const),
      );
      const svgs: Record<string, string> = {};
      for (const [id, svg] of pairs) {
        if (!svg) {
          throw new Error('QR labels are available in the packaged desktop app.');
        }
        svgs[id] = svg;
      }
      downloadTextFile(
        'ularis-day-tags.html',
        buildTagSheetHtml(current, svgs),
        'text/html;charset=utf-8',
      );
      setMessage('Downloaded QR label sheet (open it and print or Save as PDF).');
    } catch (qrError: unknown) {
      setError(toUserMessage(qrError, 'Could not create the QR labels.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="phone-host-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="phone-host-dialog tags-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tags-title"
      >
        <header className="phone-host-header">
          <h2 id="tags-title">Day tags</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close day tags dialog"
            title="Close"
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
              <path
                d="m4 4 8 8M12 4l-8 8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <p className="phone-host-copy">
          Link reusable QR/NFC tags to days. Tags store only an opaque unique ID;
          scan a tag to open its linked day and complete tasks.
        </p>
        <div className="tag-scan-row">
          <label className="sr-only" htmlFor="tag-scan-input">
            Scan or open tag
          </label>
          <input
            id="tag-scan-input"
            className="sync-input"
            type="text"
            value={scanValue}
            onChange={(event) => setScanValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleOpenScan();
              }
            }}
            placeholder="Scan QR/NFC tag URL or paste tag ID"
            autoComplete="off"
            spellCheck={false}
            data-autofocus
          />
          <button type="button" className="phone-host-copy sync-primary" onClick={handleOpenScan}>
            Open tag
          </button>
        </div>
        <div className="tag-scan-row">
          <label className="sr-only" htmlFor="tag-base-url">
            Tag URL base
          </label>
          <input
            id="tag-base-url"
            className="sync-input"
            type="url"
            value={baseUrl}
            onChange={(event) => updateBaseUrl(event.target.value)}
            placeholder="Tag URL base, e.g. https://apps.example.com/ularis/"
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="phone-host-copy"
            disabled={busy}
            onClick={() => {
              void handleDownloadQr();
            }}
          >
            Download QR labels
          </button>
        </div>
        <div className="tag-scan-row">
          <label className="sr-only" htmlFor="tag-new-label">
            New tag label
          </label>
          <input
            id="tag-new-label"
            className="sync-input"
            type="text"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="New tag label (e.g. Week 1, Mon)"
            maxLength={80}
            autoComplete="off"
          />
          <button
            type="button"
            className="phone-host-copy"
            disabled={busy}
            onClick={() => {
              void handleCreate();
            }}
          >
            Add tag
          </button>
        </div>
        {message ? (
          <p className="sync-status" role="status" aria-live="polite">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="sync-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="tag-list" role="group" aria-label="Registered day tags">
          {tags === null ? <p className="phone-host-hint">Loading tags…</p> : null}
          {tags && tags.length === 0 ? (
            <p className="phone-host-hint">No tags yet. Add one to get started.</p>
          ) : null}
          {(tags ?? []).map((tag) => (
            <div className="tag-row" key={tag.id} data-tag-id={tag.id}>
              <input
                className="sync-input"
                type="text"
                defaultValue={tag.label}
                key={`${tag.id}-${tag.updatedAt}`}
                aria-label={`Tag label for ${tag.label || 'unnamed tag'}`}
                maxLength={80}
                placeholder="Tag label"
                onBlur={(event) => {
                  const nextLabel = event.target.value;
                  void handleRename(tag, nextLabel);
                }}
              />
              <input
                className="sync-input tag-date-input"
                type="date"
                value={tag.assignedDate ?? ''}
                aria-label="Tag day"
                onChange={(event) => {
                  void handleAssign(tag, event.target.value);
                }}
              />
              <button
                type="button"
                className="icon-button"
                disabled={busy}
                onClick={() => {
                  void handleDelete(tag);
                }}
                aria-label={`Delete tag ${tag.label || 'unnamed tag'}`}
                title="Delete tag"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="phone-host-actions">
          <span className="phone-host-hint">
            Store tags with QR printed and/or the same URL written to NFC NDEF.
          </span>
          <button type="button" className="phone-host-close" onClick={onClose}>
            Close
          </button>
        </div>
      </section>
    </div>
  );
}
