/**
 * Portable JSON backup and restore dialog (lazy-loaded from App).
 *
 * Export downloads a complete sync-snapshot JSON (tasks, task notes, daily
 * notes, routines, day tags, including tombstones). Restore reads a JSON file,
 * asks for explicit confirmation, and replaces all data via the backend's
 * validated `importBackup`; App refreshes every live hook afterwards.
 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BackendError, toUserMessage } from '../../data/backend';
import type { BackupStatus, TaskBackend } from '../../data/types';
import { downloadTextFile } from '../export/download';
import { useModalFocus } from '../a11y/modalFocus';

function backupFilename(todayIso: string): string {
  return `ularis-backup-${todayIso || 'unknown-date'}.json`;
}

export default function BackupDialog({
  backend,
  todayIso,
  onClose,
  onRestored,
}: {
  backend: TaskBackend;
  todayIso: string;
  onClose: () => void;
  onRestored: () => void;
}) {
  const [busy, setBusy] = useState<'export' | 'restore' | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [autoStatus, setAutoStatus] = useState<BackupStatus | null>(null);
  const isBrowserLocal = backend.mode === 'browser';
  const dialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(dialogRef, onClose, {
    closeDisabled: busy !== null,
    returnFocusSelector: '.settings-toggle',
    initialFocus: 'dialog',
  });
  const [pending, setPending] = useState<{
    fileName: string;
    snapshot: unknown;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void backend
      .getBackupStatus()
      .then((status) => {
        if (!cancelled) {
          setAutoStatus(status);
        }
      })
      .catch(() => {
        // Status is informational; backup/restore still work if it fails.
        if (!cancelled) {
          setAutoStatus(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [backend]);

  async function handleExport() {
    if (busy) {
      return;
    }
    setBusy('export');
    setError('');
    setMessage('');
    try {
      const snapshot = await backend.exportBackup();
      downloadTextFile(
        backupFilename(todayIso),
        JSON.stringify(snapshot, null, 2),
        'application/json;charset=utf-8',
      );
      setMessage('Backup downloaded.');
    } catch (exportError: unknown) {
      setError(toUserMessage(exportError, 'Could not export a backup.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setError('');
    setMessage('');
    setPending(null);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new BackendError('validation', 'That file is not valid JSON.');
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new BackendError(
          'validation',
          'That file is not a Ularis backup.',
        );
      }
      setPending({ fileName: file.name || 'backup.json', snapshot: parsed });
      setMessage('Review the selected backup and confirm to restore.');
    } catch (readError: unknown) {
      setError(
        toUserMessage(readError, 'Could not read that backup file.'),
      );
    }
  }

  async function handleRestore() {
    if (!pending || busy) {
      return;
    }
    setBusy('restore');
    setError('');
    setMessage('');
    try {
      await backend.importBackup(pending.snapshot);
      setPending(null);
      setMessage('Backup restored. Data reloaded from the backup.');
      onRestored();
    } catch (restoreError: unknown) {
      setError(
        toUserMessage(
          restoreError,
          'Could not restore that backup. Your current data was not changed.',
        ),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="phone-host-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="phone-host-dialog backup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-title"
      >
        <header className="phone-host-header">
          <h2 id="backup-title">Backup &amp; restore</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            disabled={busy !== null}
            aria-label="Close backup dialog"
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
          {isBrowserLocal
            ? 'Download a complete JSON backup of all tasks, task notes, daily notes, routines, and day tags, or restore a backup file. Restoring replaces all current data saved in this browser and cannot be undone. Clearing this browser\'s site data can erase browser-local tasks, so keep JSON backups.'
            : 'Download a complete JSON backup of all tasks, task notes, daily notes, routines, and day tags, or restore a backup file. Restoring replaces all current data on this device/server and cannot be undone.'}
        </p>
        {autoStatus ? (
          <div className="backup-auto-status">
            <p className="phone-host-hint">
              {autoStatus.lastAutoBackupDate
                ? `Automatic backups: ${autoStatus.autoBackupCount} of ${autoStatus.autoBackupRetention} daily copies saved (latest ${autoStatus.lastAutoBackupDate}).`
                : `Automatic backups: none saved yet (up to ${autoStatus.autoBackupRetention} daily copies kept when Ularis starts).`}{' '}
              To restore one, choose its JSON file from the folder below.
            </p>
            <p className="phone-host-hint backup-auto-path">
              {autoStatus.backupDirectory}
            </p>
          </div>
        ) : null}
        {error ? (
          <p className="sync-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="phone-host-hint" role="status">
            {message}
          </p>
        ) : null}
        <div className="backup-section">
          <button
            type="button"
            className="phone-host-copy sync-primary"
            disabled={busy !== null}
            onClick={() => {
              void handleExport();
            }}
          >
            {busy === 'export' ? 'Preparing backup…' : 'Download backup JSON'}
          </button>
        </div>
        <div className="backup-section">
          <label className="phone-host-token-label" htmlFor="backup-file">
            Restore from a backup file
          </label>
          <input
            id="backup-file"
            type="file"
            className="backup-file-input"
            accept="application/json,.json"
            aria-label="Choose backup file"
            disabled={busy !== null}
            onChange={(event) => {
              void handleFile(event);
            }}
          />
          {pending ? (
            <div className="backup-confirm">
              <p className="phone-host-copy">
                Restore <strong>{pending.fileName}</strong>? This replaces ALL
                current data. Download a backup first if you are unsure.
              </p>
              <div className="phone-host-actions backup-actions">
                <button
                  type="button"
                  className="phone-host-stop"
                  disabled={busy !== null}
                  onClick={() => {
                    void handleRestore();
                  }}
                >
                  {busy === 'restore' ? 'Restoring…' : 'Restore backup'}
                </button>
                <button
                  type="button"
                  className="phone-host-close"
                  disabled={busy !== null}
                  onClick={() => {
                    setPending(null);
                    setMessage('');
                  }}
                >
                  Cancel restore
                </button>
              </div>
            </div>
          ) : null}
        </div>
        <div className="phone-host-actions backup-actions">
          <button
            type="button"
            className="phone-host-close"
            disabled={busy !== null}
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </section>
    </div>
  );
}
