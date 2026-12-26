/**
 * Desktop update dialog (lazy-loaded, ADR 0029).
 *
 * Shows a startup prompt or manual "Check for updates" result, asks before
 * downloading/installing, and never runs automatically. Accessible modal
 * focus/Escape/backdrop behavior comes from the shared `useModalFocus` hook.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toUserMessage } from '../../data/backend';
import {
  checkDesktopUpdate,
  installDesktopUpdate,
  listenDesktopUpdate,
  loadDesktopAutoCheck,
  saveDesktopAutoCheck,
  type DesktopUpdateCheck,
} from '../../data/desktopUpdater';
import { useModalFocus } from '../a11y/modalFocus';

type UpdatePhase = 'checking' | 'latest' | 'available' | 'error' | 'installed';

interface UpdateDialogProps {
  onClose: () => void;
  /** Reuse a completed startup check so opening the prompt does not re-check. */
  initialCheck?: DesktopUpdateCheck | null;
}

function formatPublished(date: string | null): string {
  if (!date) {
    return '';
  }
  return `Published ${date.replace(' UTC', '').replace(/\+00:00$/, '')}`;
}

export default function UpdateDialog({ onClose, initialCheck = null }: UpdateDialogProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const [check, setCheck] = useState<DesktopUpdateCheck | null>(initialCheck);
  const [phase, setPhase] = useState<UpdatePhase>(
    initialCheck?.available ? 'available' : initialCheck ? 'latest' : 'checking',
  );
  const [error, setError] = useState('');
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<{ downloaded: number; total: number | null } | null>(
    null,
  );
  const [installingStep, setInstallingStep] = useState(false);
  const [autoCheck, setAutoCheck] = useState(loadDesktopAutoCheck);

  useModalFocus(dialogRef, onClose, {
    closeDisabled: installing,
    returnFocusSelector: '.settings-toggle',
  });

  const runCheck = useCallback(async () => {
    setPhase('checking');
    setError('');
    try {
      const result = await checkDesktopUpdate();
      if (!result) {
        setError('Updates are only available in the Ularis desktop app.');
        setPhase('error');
        return;
      }
      setCheck(result);
      setPhase(result.available ? 'available' : 'latest');
    } catch (checkError: unknown) {
      setError(
        toUserMessage(
          checkError,
          'Could not check for updates. Check your internet connection and try again.',
        ),
      );
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    if (initialCheck?.available) {
      return;
    }
    let cancelled = false;
    checkDesktopUpdate()
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (!result) {
          setError('Updates are only available in the Ularis desktop app.');
          setPhase('error');
          return;
        }
        setCheck(result);
        setPhase(result.available ? 'available' : 'latest');
      })
      .catch((checkError: unknown) => {
        if (cancelled) {
          return;
        }
        setError(
          toUserMessage(
            checkError,
            'Could not check for updates. Check your internet connection and try again.',
          ),
        );
        setPhase('error');
      });
    return () => {
      cancelled = true;
    };
  }, [initialCheck]);

  async function handleInstall(): Promise<void> {
    if (installing) {
      return;
    }
    setInstalling(true);
    setInstallingStep(false);
    setProgress(null);
    setError('');
    let stopListening: () => void = () => undefined;
    try {
      stopListening = await listenDesktopUpdate(
        (next) => {
          setProgress(next);
        },
        () => {
          setInstallingStep(true);
        },
      );
      await installDesktopUpdate();
      setPhase('installed');
    } catch (installError: unknown) {
      setError(
        toUserMessage(
          installError,
          'Could not download or install the update. Your current Ularis data is unchanged.',
        ),
      );
      setPhase('available');
    } finally {
      stopListening();
      setInstalling(false);
    }
  }

  const available = check?.available ?? null;
  const portable = Boolean(check?.portable);
  const percent =
    progress?.total && progress.total > 0
      ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100))
      : null;

  return (
    <div
      className="phone-host-backdrop"
      role="presentation"
      onClick={(event) => {
        if (!installing && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="phone-host-dialog update-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-title"
      >
        <header className="phone-host-header">
          <h2 id="update-title">Ularis updates</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            disabled={installing}
            aria-label="Close update dialog"
            title="Close"
            data-autofocus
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

        {phase === 'checking' ? (
          <p className="phone-host-copy" role="status">
            Checking GitHub Releases for updates…
          </p>
        ) : null}

        {phase === 'latest' && check ? (
          <p className="phone-host-copy" role="status">
            Ularis {check.currentVersion} is up to date.
          </p>
        ) : null}

        {phase === 'available' && check && available ? (
          <>
            <p className="phone-host-copy">
              Ularis {check.currentVersion} is installed. Version{' '}
              <strong>{available.version}</strong> is available from GitHub
              Releases.
            </p>
            {available.notes ? (
              <p className="update-notes">{available.notes}</p>
            ) : null}
            {available.date ? (
              <p className="phone-host-hint">{formatPublished(available.date)}</p>
            ) : null}
            {portable ? (
              <p className="phone-host-hint" role="note">
                This is the portable copy. Automatic installation applies to the
                installed Ularis desktop app; download the latest portable build
                from GitHub Releases. Release page:{' '}
                <code>https://github.com/OopsieLazy/ularis/releases</code>
              </p>
            ) : null}
            {installing ? (
              <p className="sync-status" role="status" aria-live="polite">
                {installingStep
                  ? 'Installing update… Ularis will close when the installer starts.'
                  : percent !== null
                    ? `Downloading update… ${percent}%`
                    : 'Starting download…'}
              </p>
            ) : null}
            {installing ? (
              <progress
                className="update-progress"
                max={progress?.total ?? undefined}
                value={progress?.downloaded ?? undefined}
                aria-label="Update download progress"
              />
            ) : null}
          </>
        ) : null}

        {phase === 'installed' ? (
          <p className="phone-host-copy" role="status">
            Update installed. Reopen Ularis to use the new version.
          </p>
        ) : null}

        {error ? (
          <p className="sync-error" role="alert">
            {error}
          </p>
        ) : null}

        <label className="project-check-label update-auto-check">
          <input
            type="checkbox"
            checked={autoCheck}
            disabled={installing}
            onChange={(event) => {
              const next = event.target.checked;
              setAutoCheck(next);
              saveDesktopAutoCheck(next);
            }}
          />
          <span>Check GitHub Releases when Ularis starts</span>
        </label>
        <p className="phone-host-hint">
          Only the signed release manifest is requested; your tasks and notes
          never leave this device. Updates are installed only when you choose.
        </p>

        <div className="phone-host-actions">
          {phase === 'error' ? (
            <button
              type="button"
              className="phone-host-copy"
              onClick={() => {
                void runCheck();
              }}
              disabled={installing}
            >
              Try again
            </button>
          ) : null}
          {phase === 'available' && available ? (
            <button
              type="button"
              className="phone-host-copy"
              onClick={() => {
                void handleInstall();
              }}
              disabled={installing || portable}
            >
              {installing ? 'Installing…' : 'Install update'}
            </button>
          ) : null}
          <button
            type="button"
            className="phone-host-close"
            onClick={onClose}
            disabled={installing}
          >
            {phase === 'available' ? 'Later' : 'Close'}
          </button>
        </div>
      </section>
    </div>
  );
}
