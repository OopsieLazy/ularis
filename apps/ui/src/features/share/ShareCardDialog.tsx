/**
 * Share progress card dialog (lazy-loaded from App).
 *
 * Builds a privacy-safe yearly progress card from the existing year export
 * data: original Ularis widget layout (brand, heatmap, totals) with optional
 * display name, tagline, and link. Users can download the SVG (image/social
 * card) or a standalone HTML page that can be hosted on any static site.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import type {
  RoutineHeatmap,
  TaskBackend,
  YearExport,
} from '../../data/types';
import { downloadTextFile } from '../export/download';
import { useModalFocus } from '../a11y/modalFocus';
import {
  buildShareCardHtml,
  buildShareCardSvg,
  shareCardFilename,
  type ShareCardFormat,
  type ShareCardInput,
} from './shareCard';

export default function ShareCardDialog({
  backend,
  year,
  todayIso,
  onClose,
}: {
  backend: TaskBackend;
  year: number;
  todayIso: string;
  onClose: () => void;
}) {
  const [snapshot, setSnapshot] = useState<YearExport | null>(null);
  const [routineHeatmaps, setRoutineHeatmaps] = useState<RoutineHeatmap[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [tagline, setTagline] = useState('');
  const [link, setLink] = useState('');
  const dialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(dialogRef, onClose, { returnFocusSelector: '.settings-toggle' });

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      backend.getYearExport(year),
      backend.listRoutineHeatmaps({ year, today: todayIso }),
    ])
      .then(([exported, routines]) => {
        if (cancelled) {
          return;
        }
        setSnapshot(exported);
        setRoutineHeatmaps(routines);
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (cancelled) {
          return;
        }
        setError(
          toUserMessage(loadError, 'Could not load data for the share card.'),
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [backend, year, todayIso]);

  const cardInput = useMemo<ShareCardInput | null>(
    () =>
      snapshot
        ? {
            year,
            todayIso,
            snapshot,
            routineHeatmaps,
            displayName,
            tagline,
            link,
          }
        : null,
    [snapshot, year, todayIso, routineHeatmaps, displayName, tagline, link],
  );
  const svg = useMemo(
    () => (cardInput ? buildShareCardSvg(cardInput) : ''),
    [cardInput],
  );
  const html = useMemo(
    () => (cardInput ? buildShareCardHtml(cardInput) : ''),
    [cardInput],
  );
  const ready = snapshot !== null && !loading && !error;

  function handleDownload(format: ShareCardFormat) {
    if (!ready) {
      return;
    }
    const content = format === 'svg' ? svg : html;
    downloadTextFile(
      shareCardFilename(year, format),
      content,
      format === 'svg'
        ? 'image/svg+xml;charset=utf-8'
        : 'text/html;charset=utf-8',
    );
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
        className="phone-host-dialog share-card-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-card-title"
      >
        <header className="phone-host-header">
          <h2 id="share-card-title">Share progress card</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close share card dialog"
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
          A shareable card in Ularis&apos;s original widget layout: {year}{' '}
          heatmap, completed tasks, active days, streak, and routine count. Add
          a name, tagline, or link if you want. Task titles and notes are never
          included.
        </p>
        {error ? (
          <p className="sync-error" role="alert">
            {error}
          </p>
        ) : null}
        {loading ? (
          <p className="phone-host-hint">Loading {year} data…</p>
        ) : null}
        {ready ? (
          <>
            <div className="share-card-fields">
              <div>
                <label className="phone-host-token-label" htmlFor="share-card-name">
                  Display name (optional)
                </label>
                <input
                  id="share-card-name"
                  className="sync-input"
                  type="text"
                  maxLength={60}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Your name or handle"
                  data-autofocus
                />
              </div>
              <div>
                <label className="phone-host-token-label" htmlFor="share-card-tagline">
                  Tagline (optional)
                </label>
                <input
                  id="share-card-tagline"
                  className="sync-input"
                  type="text"
                  maxLength={90}
                  value={tagline}
                  onChange={(event) => setTagline(event.target.value)}
                  placeholder="Small wins, one square at a time."
                />
              </div>
              <div>
                <label className="phone-host-token-label" htmlFor="share-card-link">
                  Link (optional)
                </label>
                <input
                  id="share-card-link"
                  className="sync-input"
                  type="text"
                  maxLength={140}
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  placeholder="example.com or https://…"
                />
              </div>
            </div>
            <div className="phone-host-actions share-card-actions">
              <button
                type="button"
                className="phone-host-copy sync-primary"
                onClick={() => handleDownload('svg')}
              >
                Download SVG
              </button>
              <button
                type="button"
                className="phone-host-copy"
                onClick={() => handleDownload('html')}
              >
                Download HTML page
              </button>
              <button
                type="button"
                className="phone-host-close"
                onClick={onClose}
              >
                Close
              </button>
            </div>
            <p className="phone-host-hint share-card-tip">
              Upload the downloaded HTML page to any static site to give people
              a link, or share the SVG as an image.
            </p>
            <div
              className="share-card-preview"
              role="img"
              aria-label="Progress card preview"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </>
        ) : null}
      </section>
    </div>
  );
}
