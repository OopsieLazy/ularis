/**
 * App — the compact Ularis shell (Milestone 2).
 *
 * Layout (ADR 0002/0003): header with brand, year switcher, and Today-panel
 * toggle; below it the heatmap card (always visible, hero) and — when open —
 * the right-hand Day panel. The panel shows Today's interactive task list and
 * daily note by default, or a read-only task list + note for any day selected
 * from the heatmap. The desktop window is 1140 × 420 while the panel is open
 * and returns to the compact 820 × 304 heatmap-only size when hidden.
 *
 * Date state:
 * - `useToday` tracks the local calendar day and rolls over at midnight.
 * - `pickedDate === null` means "follow Today"; a non-null value is an
 *   explicitly selected day. That means midnight rollover automatically moves
 *   the Today view (and its tasks, note, and heatmap highlight) to the new day,
 *   while an explicitly opened past day stays put.
 * - `viewedYear === null` follows the current year; arrow navigation pins an
 *   explicit year.
 */
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { toUserMessage, type TaskBackend } from './data/backend';
import type { HostedSyncInfo, Task } from './data/types';
import { downloadTextFile } from './features/export/download';
import { useModalFocus } from './features/a11y/modalFocus';
import {
  closeDesktopWindow,
  minimizeDesktopWindow,
  setDesktopAlwaysOnTop,
  startDesktopWindowResize,
  subscribeDesktopWindowMaximized,
  toggleDesktopWindowMaximize,
  type DesktopResizeDirection,
} from './data/desktopWindow';
import {
  loadAlwaysOnTopPreference,
  saveAlwaysOnTopPreference,
} from './features/window/alwaysOnTopPreference';
import {
  // NOTE: the component file is deliberately not named `Heatmap.tsx`. Next to
  // `heatmap.ts` that differs only in casing, which breaks on Windows/macOS.
  ContributionHeatmap,
} from './features/heatmap/ContributionHeatmap';
import {
  HEAT_LEVELS,
  buildHeatmapWeeks,
  countActiveDays,
  countCompleted,
  levelForCompleted,
  type HeatmapDay,
  type HeatmapSize,
  type ScheduleDayInfo,
} from './features/heatmap/heatmap';
import {
  loadLayoutPreference,
  saveLayoutPreference,
} from './features/layout/layoutPreference';
import { useRoutineData } from './features/routines/useRoutineData';
import { DayPanel } from './features/tasks/DayPanel';
import { useDayNote } from './features/tasks/useDayNote';
import { usePastDayTasks } from './features/tasks/usePastDayTasks';
import { useTaskData } from './features/tasks/useTaskData';
import { useToday } from './features/time/useToday';
import {
  getDesktopPhoneHostStatus,
  phoneQrTargets,
  qrSvgDataUrl,
  renderDesktopPhoneUrlQr,
  rotateDesktopPhoneToken,
  startDesktopPhoneHost,
  stopDesktopPhoneHost,
  type PhoneHostInfo,
  type PhoneQrTarget,
} from './data/desktopHost';
import {
  autoSyncDesktop,
  getDesktopSyncInfo,
  saveDesktopSyncSettings,
  syncNowDesktop,
  type DesktopSyncInfo,
  type DesktopSyncOutcome,
} from './data/desktopSync';
import {
  checkDesktopUpdate,
  loadDesktopAutoCheck,
  type DesktopUpdateCheck,
} from './data/desktopUpdater';
import {
  DesktopResizeHandles,
  DesktopWindowControls,
} from './features/window/DesktopFrame';

/** Reasonable navigation range for the heatmap; real limits come with sync. */
const EARLIEST_YEAR = 2000;
const LATEST_YEAR = 2100;

const TagsDialog = lazy(() => import('./features/tags/TagsDialog'));
const ConsistencyBoard = lazy(() =>
  import('./features/routines/ConsistencyBoard').then((module) => ({
    default: module.ConsistencyBoard,
  })),
);
const MoveTaskDialog = lazy(() => import('./features/tasks/MoveTaskDialog'));
const ProjectsBoard = lazy(() => import('./features/projects/ProjectsBoard'));
const ShareCardDialog = lazy(() => import('./features/share/ShareCardDialog'));
const BackupDialog = lazy(() => import('./features/backup/BackupDialog'));
const ShortcutsDialog = lazy(() => import('./features/help/ShortcutsDialog'));
const UpdateDialog = lazy(() => import('./features/updates/UpdateDialog'));

/**
 * Brand mark: a tiny 3×3 contribution grid using the same green palette as
 * the heatmap. Decorative, so assistive tech ignores it and reads the heading.
 */
function BrandMark() {
  const cells: ReadonlyArray<{ x: number; y: number; level: number }> = [
    { x: 1, y: 1, level: 2 },
    { x: 10.25, y: 1, level: 4 },
    { x: 19.5, y: 1, level: 1 },
    { x: 1, y: 10.25, level: 3 },
    { x: 10.25, y: 10.25, level: 0 },
    { x: 19.5, y: 10.25, level: 2 },
    { x: 1, y: 19.5, level: 1 },
    { x: 10.25, y: 19.5, level: 3 },
    { x: 19.5, y: 19.5, level: 4 },
  ];

  return (
    <svg
      className="brand-mark"
      viewBox="0 0 28 28"
      width="28"
      height="28"
      aria-hidden="true"
      focusable="false"
    >
      {cells.map(({ x, y, level }) => (
        <rect
          key={`${x}-${y}`}
          data-level={level}
          x={x}
          y={y}
          width="7.5"
          height="7.5"
          rx="2"
        />
      ))}
    </svg>
  );
}

/** Small chevron used by the year navigation buttons. */
function Chevron({ direction }: { direction: 'left' | 'right' }) {
  const path =
    direction === 'left' ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5';

  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bullet-list glyph for the Today panel toggle. */
function ListIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="15"
      height="15"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5.5 4.25h7M5.5 8h7M5.5 11.75h7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="2.9" cy="4.25" r="1" fill="currentColor" />
      <circle cx="2.9" cy="8" r="1" fill="currentColor" />
      <circle cx="2.9" cy="11.75" r="1" fill="currentColor" />
    </svg>
  );
}

/** Sliders glyph for the header Settings menu. */
function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2.5 4.2h11M2.5 8h11M2.5 11.8h11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="5.8" cy="4.2" r="1.4" fill="currentColor" />
      <circle cx="10.2" cy="8" r="1.4" fill="currentColor" />
      <circle cx="7" cy="11.8" r="1.4" fill="currentColor" />
    </svg>
  );
}

type SyncUiStatus = 'unconfigured' | 'pending' | 'syncing' | 'synced' | 'offline' | 'error';

const SYNC_LABELS: Record<SyncUiStatus, string> = {
  unconfigured: 'Sync',
  pending: 'Pending',
  syncing: 'Syncing…',
  synced: 'Synced',
  offline: 'Offline',
  error: 'Error',
};

interface SettingsMenuItemProps {
  /** Visible label; the accessible name is label + meta unless overridden. */
  label: string;
  /** Right-aligned secondary text that is part of the visible label. */
  meta: string;
  /** Optional custom accessible name (used when it intentionally differs). */
  accessibleName?: string;
  title?: string;
  disabled?: boolean;
  ariaDisabled?: boolean;
  /** Present for toggle rows; switches the role to menuitemcheckbox. */
  checked?: boolean;
  onSelect: () => void;
}

/** One consistent header Settings menu row (visible label + meta). */
function SettingsMenuItem({
  label,
  meta,
  accessibleName,
  title,
  disabled,
  ariaDisabled,
  checked,
  onSelect,
}: SettingsMenuItemProps) {
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={checked}
      className="settings-menu-item"
      aria-label={accessibleName ?? `${label} ${meta}`}
      aria-disabled={ariaDisabled || undefined}
      title={title}
      disabled={disabled}
      onClick={onSelect}
    >
      <span>{label}</span>{' '}
      <span className="settings-menu-meta">{meta}</span>
    </button>
  );
}

/** Header Settings menu meta text: "Off" reads better than repeating "Sync". */
function menuSyncStatusLabel(status: SyncUiStatus): string {
  return status === 'unconfigured' ? 'Off' : SYNC_LABELS[status];
}

/** Header Settings menu meta text for the desktop Phone host state. */
function menuPhoneStatusLabel(host: PhoneHostInfo | null, busy: boolean): string {
  if (host) {
    return 'On — open link';
  }
  return busy ? 'Starting…' : 'Off';
}

interface AppProps {
  /** Transport chosen once by `Root.tsx` (or injected by tests). */
  backend: TaskBackend;
}

export default function App({ backend }: AppProps) {
  // Only the real Tauri shell uses the custom rounded desktop frame/titlebar
  // (ADR 0008); browser dev, hosted PWA, token gate, and tests keep the plain
  // page layout.
  const isDesktopShell = backend.mode === 'local';
  // Hosted offline-cache sync status (present only for the hosted wrapper).
  const [hostedSync, setHostedSync] = useState<HostedSyncInfo | null>(
    () => backend.getHostedSyncInfo?.() ?? null,
  );
  useEffect(() => {
    const subscribe = backend.subscribeHostedSync;
    if (!subscribe) {
      return;
    }
    return subscribe((info) => setHostedSync(info));
  }, [backend]);
  const [windowMaximized, setWindowMaximized] = useState(false);
  // Desktop-only "Always on top" pin (remembered in localStorage).
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [alwaysOnTopBusy, setAlwaysOnTopBusy] = useState(false);
  // Local calendar day, rolled over automatically at midnight (see useToday).
  const { todayIso, currentYear } = useToday();

  // `null` = follow Today; a string = an explicitly selected day.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  // `null` = follow the current year; a number = user navigated to a year.
  const [viewedYear, setViewedYear] = useState<number | null>(null);
  // Layout (Large/Compact + Today panel) is remembered across relaunches
  // (ADR 0007); selected year/day, note editor, and tab reset on launch.
  const [initialLayout] = useState(loadLayoutPreference);
  const [panelOpen, setPanelOpen] = useState(initialLayout.panelOpen);
  /**
   * Heatmap sizing (ADR 0006). Large auto-fits square cells to the card;
   * Compact uses the small 10 px grid and shrinks the desktop window to the
   * heatmap-only 820 × 304 size. `panelOpen` still remembers the Today panel
   * preference so returning to Large restores the prior panel/window layout.
   */
  const [heatmapSize, setHeatmapSize] = useState<HeatmapSize>(
    initialLayout.heatmapSize,
  );
  // On desktop relaunch the native window starts at its default with-panel
  // size, so restore a remembered compact/panel-hidden footprint once.
  const restoreCompactWindowOnLaunch =
    initialLayout.heatmapSize === 'compact' || !initialLayout.panelOpen;
  /** Header tab: overall heatmap + day panel, consistency cards, or projects. */
  const [activeTab, setActiveTab] = useState<'overview' | 'tasks' | 'projects'>(
    'overview',
  );
  // Quick-add takes focus on launch and when the day panel is opened, but not
  // when returning from the Tasks tab or changing heatmap size (keyboard focus
  // stays on the control that was activated).
  const [autoFocusQuickAdd, setAutoFocusQuickAdd] = useState(true);
  // Desktop-only embedded PWA/API server for phone access (ADR 0013).
  const [phoneHost, setPhoneHost] = useState<PhoneHostInfo | null>(null);
  const [phoneHostOpen, setPhoneHostOpen] = useState(false);
  const [phoneHostBusy, setPhoneHostBusy] = useState(false);
  const [phoneTokenCopied, setPhoneTokenCopied] = useState(false);
  const [phoneTokenNotice, setPhoneTokenNotice] = useState('');
  const [phoneQrCodes, setPhoneQrCodes] = useState<Record<string, string>>({});
  // Desktop-only sync settings/status (ADR 0014 phase 2).
  const [syncInfo, setSyncInfo] = useState<DesktopSyncInfo | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncUiStatus>('unconfigured');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncFormError, setSyncFormError] = useState('');
  const [syncServerUrl, setSyncServerUrl] = useState('');
  const [syncToken, setSyncToken] = useState('');
  // Desktop-only in-app updates (GitHub Releases; ADR 0029). The startup
  // check is best-effort, respects the user's launch preference, and only
  // opens a prompt when a newer signed release is available.
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const [initialUpdateCheck, setInitialUpdateCheck] = useState<DesktopUpdateCheck | null>(
    null,
  );
  // Desktop launch check: only request the small signed GitHub release
  // manifest, never auto-download, and stay quiet when offline. Manual
  // "Check for updates" in Settings reports errors instead.
  useEffect(() => {
    if (!isDesktopShell || !loadDesktopAutoCheck()) {
      return;
    }
    let cancelled = false;
    checkDesktopUpdate()
      .then((result) => {
        if (!cancelled && result?.available) {
          setInitialUpdateCheck(result);
          setUpdateDialogOpen(true);
        }
      })
      .catch(() => {
        // Offline or GitHub unavailable: startup remains quiet; manual check
        // shows a friendly error and retry.
      });
    return () => {
      cancelled = true;
    };
  }, [isDesktopShell]);
  const [syncDeviceName, setSyncDeviceName] = useState('');
  const syncInFlight = useRef(false);
  const phoneHostDialogRef = useRef<HTMLElement | null>(null);
  const syncDialogRef = useRef<HTMLElement | null>(null);
  useModalFocus(phoneHostDialogRef, () => setPhoneHostOpen(false), {
    active: phoneHost !== null && phoneHostOpen,
    closeDisabled: phoneHostBusy,
    returnFocusSelector: '.settings-toggle',
  });
  useModalFocus(syncDialogRef, () => setSyncDialogOpen(false), {
    active: isDesktopShell && syncDialogOpen,
    closeDisabled: syncBusy,
    returnFocusSelector: '.settings-toggle',
  });
  // Header Settings menu (Phone/Tags/Sync on desktop; year overview and
  // share card in both desktop and browser/PWA).
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const isBackupAvailable = backend.mode !== 'demo';
  // Desktop-only physical day tag provisioning + scan/tag deep-link state.
  const [tagsOpen, setTagsOpen] = useState(false);
  // One-off task transfer dialog (M4.5 phase 2; works in desktop + browser/PWA).
  const [movingTask, setMovingTask] = useState<Task | null>(null);
  const [pendingTagId, setPendingTagId] = useState<string | null>(() => {
    if (typeof window === 'undefined') {
      return null;
    }
    return new URLSearchParams(window.location.search).get('tag')?.trim() || null;
  });


  const activeDate = pickedDate ?? todayIso;
  const year = viewedYear ?? currentYear;
  const panelVisible = panelOpen && heatmapSize === 'large';

  const {
    tasks,
    tasksLoaded,
    summaries,
    error,
    pendingIds,
    undoTarget,
    undoBusy,
    restoreNotice,
    dismissError,
    reportError,
    addTask,
    toggleTask,
    updateTaskDetails,
    deleteTask,
    undoDelete,
    refreshTasks,
    refreshSummaries,
  } = useTaskData(backend, todayIso, year);

  const pastDay = usePastDayTasks(backend, activeDate, todayIso, reportError);
  const {
    refresh: refreshPastDay,
    pendingIds: pastPendingIds,
    toggleTask: togglePastTask,
  } = pastDay;
  const note = useDayNote(backend, activeDate);
  const { flush: flushNote, isDirty: noteDirty, retryLoad: reloadNote } = note;

  // Loaded for both tabs now: Overview uses the per-day scheduled/completed
  // routine flags for the secondary schedule marker in the main heatmap.
  const routineData = useRoutineData(backend, year, todayIso, true, reportError);
  const {
    addRoutine,
    renameRoutine,
    archiveRoutine,
    updateSchedule,
    refresh: refreshRoutineData,
  } = routineData;

  // Toggling a routine occurrence changes its consistency stats; refresh the
  // board data that also feeds the Overview schedule markers.
  const handleToggleTask = useCallback(
    async (task: Task) => {
      await toggleTask(task);
      if (task.routineId !== null) {
        await refreshRoutineData();
      }
    },
    [refreshRoutineData, toggleTask],
  );

  useEffect(() => {
    if (!isDesktopShell) {
      return;
    }
    let cancelled = false;
    void getDesktopPhoneHostStatus().then((info) => {
      if (!cancelled && info) {
        setPhoneHost(info);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isDesktopShell]);

  const phoneQrUrlTargets = useMemo<PhoneQrTarget[]>(
    () => phoneQrTargets(phoneHost?.urls ?? []),
    [phoneHost],
  );

  // Render the Phone access QR codes locally in Rust while the dialog is open.
  // Only the reachable URL is encoded; the access token stays out of the QR.
  useEffect(() => {
    if (!phoneHost || !phoneHostOpen || phoneQrUrlTargets.length === 0) {
      return;
    }
    let cancelled = false;
    void Promise.all(
      phoneQrUrlTargets.map(async (target) => {
        try {
          const svg = await renderDesktopPhoneUrlQr(target.url);
          return svg ? ([target.url, qrSvgDataUrl(svg)] as const) : null;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (cancelled) {
        return;
      }
      const next: Record<string, string> = {};
      for (const entry of entries) {
        if (entry) {
          next[entry[0]] = entry[1];
        }
      }
      setPhoneQrCodes(next);
    });
    return () => {
      cancelled = true;
    };
  }, [phoneHost, phoneHostOpen, phoneQrUrlTargets]);

  useEffect(() => {
    if (!isDesktopShell) {
      return;
    }
    let cancelled = false;
    void getDesktopSyncInfo().then((info) => {
      if (cancelled || !info) {
        return;
      }
      setSyncInfo(info);
      setSyncStatus(!info.configured ? 'unconfigured' : info.pending ? 'pending' : 'synced');
    });
    return () => {
      cancelled = true;
    };
  }, [isDesktopShell]);

  const handlePhoneButton = useCallback(async () => {
    if (!isDesktopShell || phoneHostBusy) {
      return;
    }
    if (phoneHost) {
      setPhoneHostOpen(true);
      return;
    }
    setPhoneHostBusy(true);
    try {
      const info = await startDesktopPhoneHost();
      if (info) {
        setPhoneHost(info);
        setPhoneTokenCopied(false);
        setPhoneTokenNotice('');
        setPhoneQrCodes({});
        setPhoneHostOpen(true);
      }
    } catch (hostError: unknown) {
      reportError(
        toUserMessage(
          hostError,
          'Could not start the phone server. Check that ports 4173–4182 are free and rebuild the packaged folder if needed.',
        ),
      );
    } finally {
      setPhoneHostBusy(false);
    }
  }, [isDesktopShell, phoneHost, phoneHostBusy, reportError]);

  const handleStopPhoneHost = useCallback(async () => {
    if (phoneHostBusy) {
      return;
    }
    setPhoneHostBusy(true);
    try {
      await stopDesktopPhoneHost();
      setPhoneHost(null);
      setPhoneHostOpen(false);
      setPhoneTokenNotice('');
      setPhoneQrCodes({});
    } catch (hostError: unknown) {
      reportError(toUserMessage(hostError, 'Could not stop the phone server.'));
    } finally {
      setPhoneHostBusy(false);
    }
  }, [phoneHostBusy, reportError]);

  const handleCopyPhoneToken = useCallback(async () => {
    if (!phoneHost) {
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(phoneHost.token);
        setPhoneTokenCopied(true);
      }
    } catch {
      // Clipboard may be blocked; the token input can still be selected/copied.
    }
  }, [phoneHost]);

  const handleRotatePhoneToken = useCallback(async () => {
    if (!isDesktopShell || phoneHostBusy) {
      return;
    }
    setPhoneHostBusy(true);
    try {
      await stopDesktopPhoneHost();
      const token = await rotateDesktopPhoneToken();
      if (!token) {
        return;
      }
      const info = await startDesktopPhoneHost();
      if (info) {
        setPhoneHost(info);
        setPhoneTokenCopied(false);
        setPhoneTokenNotice('New passphrase created. Enter it on your phone once.');
        setPhoneQrCodes({});
        setPhoneHostOpen(true);
      }
    } catch (hostError: unknown) {
      reportError(
        toUserMessage(hostError, 'Could not create a new phone passphrase.'),
      );
    } finally {
      setPhoneHostBusy(false);
    }
  }, [isDesktopShell, phoneHostBusy, reportError]);

  const applySyncOutcome = useCallback((outcome: DesktopSyncOutcome) => {
    setSyncStatus(outcome.status);
    setSyncMessage(outcome.message);
    setSyncInfo((previous) =>
      previous
        ? { ...previous, lastSyncedAt: outcome.lastSyncedAt, pending: outcome.pending }
        : previous,
    );
    if (outcome.status === 'synced') {
      // Pull merged server rows into the live UI without restarting.
      void refreshTasks();
      refreshSummaries();
      void refreshRoutineData();
      refreshPastDay();
      if (!noteDirty) {
        reloadNote();
      }
    }
  }, [
    noteDirty,
    refreshPastDay,
    refreshRoutineData,
    refreshSummaries,
    refreshTasks,
    reloadNote,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || !backend.getHostedSyncInfo) {
      return;
    }
    const handleSynced = () => {
      // A hosted merge brought in changes from another device or an initial
      // pull; refresh the live views without restarting the app.
      void refreshTasks();
      refreshSummaries();
      void refreshRoutineData();
      refreshPastDay();
      if (!noteDirty) {
        reloadNote();
      }
    };
    window.addEventListener('ularis-hosted-synced', handleSynced);
    return () => window.removeEventListener('ularis-hosted-synced', handleSynced);
  }, [
    backend,
    noteDirty,
    refreshPastDay,
    refreshRoutineData,
    refreshSummaries,
    refreshTasks,
    reloadNote,
  ]);

  const runAutoSync = useCallback(async () => {
    if (!isDesktopShell || syncInFlight.current) {
      return;
    }
    syncInFlight.current = true;
    try {
      const outcome = await autoSyncDesktop();
      if (outcome?.message) {
        applySyncOutcome(outcome);
      }
    } catch (syncError: unknown) {
      setSyncStatus('error');
      setSyncMessage(toUserMessage(syncError, 'Could not sync with the server.'));
    } finally {
      syncInFlight.current = false;
    }
  }, [applySyncOutcome, isDesktopShell]);

  const syncConfigured = syncInfo?.configured === true;
  const noteUiStatus = note.uiStatus;
  useEffect(() => {
    if (!isDesktopShell || !syncConfigured) {
      return;
    }
    const timer = window.setTimeout(() => {
      void runAutoSync();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isDesktopShell, syncConfigured, runAutoSync, tasks, noteUiStatus, routineData.items]);

  useEffect(() => {
    if (!isDesktopShell || !syncConfigured) {
      return;
    }
    const retry = () => {
      void runAutoSync();
    };
    const interval = window.setInterval(retry, 30000);
    window.addEventListener('online', retry);
    window.addEventListener('focus', retry);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', retry);
    };
  }, [isDesktopShell, syncConfigured, runAutoSync]);

  const openSyncDialog = useCallback(() => {
    setSyncServerUrl(syncInfo?.serverUrl ?? '');
    setSyncToken(syncInfo?.token ?? '');
    setSyncDeviceName(syncInfo?.deviceName ?? '');
    setSyncFormError('');
    setSyncDialogOpen(true);
  }, [syncInfo]);

  const handleSaveSyncSettings = useCallback(async () => {
    if (syncBusy) {
      return;
    }
    if (syncInFlight.current) {
      setSyncFormError('A sync is already running. Try again in a moment.');
      return;
    }
    setSyncFormError('');
    syncInFlight.current = true;
    setSyncBusy(true);
    try {
      const saved = await saveDesktopSyncSettings({
        serverUrl: syncServerUrl,
        token: syncToken,
        deviceName: syncDeviceName,
      });
      if (saved) {
        setSyncInfo(saved);
        setSyncServerUrl(saved.serverUrl);
        setSyncToken(saved.token);
        setSyncDeviceName(saved.deviceName);
        setSyncStatus('pending');
        setSyncMessage('Settings saved. Click Sync now to sync.');
      }
    } catch (saveError: unknown) {
      setSyncFormError(toUserMessage(saveError, 'Could not save sync settings.'));
    } finally {
      syncInFlight.current = false;
      setSyncBusy(false);
    }
  }, [syncBusy, syncDeviceName, syncServerUrl, syncToken]);

  const handleSyncNow = useCallback(
    async (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      if (syncBusy) {
        return;
      }
      if (syncInFlight.current) {
        setSyncFormError('A sync is already running. Try again in a moment.');
        return;
      }
      setSyncFormError('');
      const previousStatus = syncStatus;
      syncInFlight.current = true;
      setSyncBusy(true);
      setSyncStatus('syncing');
      try {
        const saved = await saveDesktopSyncSettings({
          serverUrl: syncServerUrl,
          token: syncToken,
          deviceName: syncDeviceName,
        });
        if (!saved) {
          setSyncStatus(previousStatus);
          return;
        }
        setSyncInfo(saved);
        setSyncServerUrl(saved.serverUrl);
        setSyncToken(saved.token);
        setSyncDeviceName(saved.deviceName);
        const outcome = await syncNowDesktop();
        if (outcome) {
          applySyncOutcome(outcome);
        } else {
          setSyncStatus(previousStatus);
        }
      } catch (syncError: unknown) {
        setSyncStatus(previousStatus);
        setSyncFormError(toUserMessage(syncError, 'Could not sync with the server.'));
      } finally {
        syncInFlight.current = false;
        setSyncBusy(false);
      }
    },
    [
      applySyncOutcome,
      syncBusy,
      syncDeviceName,
      syncServerUrl,
      syncStatus,
      syncToken,
    ],
  );

  const handleBackupRestored = useCallback(() => {
    // A restore replaces every row: reload today's tasks/heatmap, routines,
    // the selected day, and the day note editor from the restored snapshot.
    void refreshTasks();
    refreshSummaries();
    void refreshRoutineData();
    refreshPastDay();
    reloadNote();
  }, [
    refreshPastDay,
    refreshRoutineData,
    refreshSummaries,
    refreshTasks,
    reloadNote,
  ]);

  const handleExportTask = useCallback((task: Task) => {
    void (async () => {
      try {
        // Lazy-load all export builders so their templates stay out of the
        // initial JS bundle; downloads still work in desktop and browser.
        const { buildTaskExport, taskFilename } = await import(
          './features/export/builders'
        );
        downloadTextFile(
          taskFilename(task),
          buildTaskExport(task),
          'text/markdown;charset=utf-8',
        );
      } catch (exportError: unknown) {
        reportError(toUserMessage(exportError, 'Could not export that task.'));
      }
    })();
  }, [reportError]);

  const handleExportDay = useCallback(async () => {
    try {
      // Flush any debounced note draft before building the Markdown snapshot;
      // the local `note.body` already holds the latest draft text.
      await flushNote();
      const { buildDayExport, dayFilename } = await import(
        './features/export/builders'
      );
      const dayTasks = activeDate === todayIso ? tasks : pastDay.tasks;
      downloadTextFile(
        dayFilename(activeDate),
        buildDayExport({ date: activeDate, tasks: dayTasks, noteBody: note.body }),
        'text/markdown;charset=utf-8',
      );
    } catch (exportError: unknown) {
      reportError(toUserMessage(exportError, 'Could not export that day.'));
    }
  }, [activeDate, flushNote, note.body, pastDay.tasks, reportError, tasks, todayIso]);

  const handleExportYear = useCallback(async () => {
    try {
      const [snapshot, heatmaps] = await Promise.all([
        backend.getYearExport(year),
        backend.listRoutineHeatmaps({ year, today: todayIso }),
      ]);
      const { buildYearOverviewHtml, yearFilename } = await import(
        './features/export/builders'
      );
      const html = buildYearOverviewHtml({
        year,
        todayIso,
        generatedOn: todayIso,
        snapshot,
        routineHeatmaps: heatmaps,
      });
      downloadTextFile(yearFilename(year), html, 'text/html;charset=utf-8');
    } catch (exportError: unknown) {
      reportError(
        toUserMessage(exportError, 'Could not export the year overview.'),
      );
    }
  }, [backend, reportError, todayIso, year]);

  const handleExportTasksCsv = useCallback(async () => {
    try {
      const snapshot = await backend.getYearExport(year);
      const { buildTasksCsv, tasksCsvFilename } = await import(
        './features/export/builders'
      );
      downloadTextFile(
        tasksCsvFilename(year),
        buildTasksCsv(snapshot.tasks),
        'text/csv;charset=utf-8',
      );
    } catch (exportError: unknown) {
      reportError(
        toUserMessage(exportError, 'Could not export tasks as CSV.'),
      );
    }
  }, [backend, reportError, year]);

  const handleTogglePastTask = useCallback(
    async (task: Task) => {
      const ok = await togglePastTask(task);
      if (ok) {
        refreshSummaries();
        if (task.routineId !== null) {
          await refreshRoutineData();
        }
      }
    },
    [refreshRoutineData, refreshSummaries, togglePastTask],
  );

  const handleMoveTaskDate = useCallback(
    async (newDate: string) => {
      if (!movingTask) {
        return;
      }
      await backend.transferTask({ id: movingTask.id, taskDate: newDate });
      await refreshTasks();
      refreshSummaries();
      refreshPastDay();
    },
    [backend, movingTask, refreshPastDay, refreshSummaries, refreshTasks],
  );

  // Routine changes can add/rename/remove occurrences in Today's task list.
  const handleAddRoutine = useCallback(
    async (
      title: string,
      weekdays: readonly number[],
      endDate?: string,
    ): Promise<boolean> => {
      const ok = await addRoutine(title, weekdays, endDate);
      if (ok) {
        await refreshTasks();
      }
      return ok;
    },
    [addRoutine, refreshTasks],
  );

  const handleRenameRoutine = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      const ok = await renameRoutine(id, title);
      if (ok) {
        await refreshTasks();
      }
      return ok;
    },
    [refreshTasks, renameRoutine],
  );

  const handleArchiveRoutine = useCallback(
    async (id: string): Promise<boolean> => {
      const ok = await archiveRoutine(id);
      if (ok) {
        await refreshTasks();
      }
      return ok;
    },
    [archiveRoutine, refreshTasks],
  );

  const handleUpdateRoutineSchedule = useCallback(
    async (id: string, weekdays: readonly number[]): Promise<boolean> => {
      const ok = await updateSchedule(id, weekdays);
      if (ok) {
        await refreshTasks();
      }
      return ok;
    },
    [refreshTasks, updateSchedule],
  );

  // Convert loaded day counts into heatmap cells. Levels are adaptive: every
  // day is scored relative to the year's peak (with the 8-task floor), so when
  // today's live count creates a new peak, older days lighten immediately.
  const { heatmapDays, yearPeak } = useMemo<{
    heatmapDays: HeatmapDay[];
    yearPeak: number;
  }>(() => {
    const completedByDate = new Map<string, number>();
    for (const summary of summaries ?? []) {
      completedByDate.set(summary.date, summary.completed);
    }

    if (year === currentYear && tasksLoaded) {
      completedByDate.set(
        todayIso,
        tasks.filter((task) => task.completedAt !== null).length,
      );
    }

    if (completedByDate.size === 0) {
      return { heatmapDays: [], yearPeak: 0 };
    }

    const peak = Math.max(0, ...completedByDate.values());
    const days: HeatmapDay[] = [];
    for (const [date, completed] of completedByDate.entries()) {
      if (completed > 0) {
        days.push({
          date,
          completed,
          level: levelForCompleted(completed, peak),
        });
      }
    }
    return { heatmapDays: days, yearPeak: peak };
  }, [summaries, year, currentYear, tasksLoaded, tasks, todayIso]);

  const weeks = useMemo(
    () => buildHeatmapWeeks(year, heatmapDays, yearPeak),
    [year, heatmapDays, yearPeak],
  );
  const totalCompleted = useMemo(() => countCompleted(weeks), [weeks]);
  const activeDays = useMemo(() => countActiveDays(weeks), [weeks]);

  // Secondary schedule marker data for the main heatmap (ADR 0009): how many
  // recurring-task occurrences are scheduled/completed on each day. Today's
  // counts come from the live task list so toggling updates the marker at once.
  const scheduleByDate = useMemo(() => {
    const map = new Map<string, ScheduleDayInfo>();
    for (const heatmap of routineData.items ?? []) {
      for (const day of heatmap.days) {
        if (!day.scheduled && !day.completed) {
          continue;
        }
        const entry = map.get(day.date) ?? { scheduled: 0, completed: 0 };
        if (day.scheduled) {
          entry.scheduled += 1;
        }
        if (day.completed) {
          entry.completed += 1;
        }
        map.set(day.date, entry);
      }
    }
    if (year === currentYear && tasksLoaded) {
      const routineTasks = tasks.filter((task) => task.routineId !== null);
      map.set(todayIso, {
        scheduled: routineTasks.length,
        completed: routineTasks.filter((task) => task.completedAt !== null)
          .length,
      });
    }
    return map;
  }, [routineData.items, year, currentYear, tasksLoaded, tasks, todayIso]);

  const completedToday = tasks.filter(
    (task) => task.completedAt !== null,
  ).length;

  // Save layout changes for the next launch (desktop webview + browser/PWA
  // each keep their own localStorage).
  useEffect(() => {
    saveLayoutPreference({ heatmapSize, panelOpen });
  }, [heatmapSize, panelOpen]);

  // Restore the saved compact/panel-hidden desktop window size once on launch.
  // Window sizing is cosmetic: failures never block the UI.
  useEffect(() => {
    if (!restoreCompactWindowOnLaunch) {
      return;
    }
    void backend.setTaskPanelOpen(false).catch(() => undefined);
  }, [backend, restoreCompactWindowOnLaunch]);

  // Mark the document for the desktop-only frameless transparent window styles
  // and track maximize/restore state so the rounded frame/notches/handles adapt.
  useEffect(() => {
    document.documentElement.classList.toggle('desktop-shell', isDesktopShell);
    return () => {
      document.documentElement.classList.remove('desktop-shell');
    };
  }, [isDesktopShell]);

  useEffect(() => {
    if (!isDesktopShell) {
      return;
    }
    let cancelled = false;
    let dispose: () => void = () => undefined;
    void subscribeDesktopWindowMaximized((maximized) => {
      if (!cancelled) {
        setWindowMaximized(maximized);
      }
    }).then((cleanup) => {
      if (cancelled) {
        cleanup();
      } else {
        dispose = cleanup;
      }
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, [isDesktopShell]);

  // Restore the saved desktop "Always on top" pin once on launch. The native
  // window starts unpinned, so only an explicit saved true needs an API call;
  // failures fall back to Off without disturbing the app.
  useEffect(() => {
    if (!isDesktopShell || !loadAlwaysOnTopPreference()) {
      return;
    }
    let cancelled = false;
    void setDesktopAlwaysOnTop(true).then((applied) => {
      if (cancelled) {
        return;
      }
      if (applied === true) {
        setAlwaysOnTop(true);
      } else {
        setAlwaysOnTop(false);
        saveAlwaysOnTopPreference(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isDesktopShell]);

  const handleWindowMinimize = useCallback(() => {
    void minimizeDesktopWindow();
  }, []);

  const handleToggleAlwaysOnTop = useCallback(async () => {
    if (alwaysOnTopBusy) {
      return;
    }
    const next = !alwaysOnTop;
    setAlwaysOnTopBusy(true);
    const applied = await setDesktopAlwaysOnTop(next);
    setAlwaysOnTopBusy(false);
    // `null` means the window API is unavailable/refused; keep the old state
    // and do not persist a claim that the window is pinned.
    if (applied !== null) {
      setAlwaysOnTop(applied);
      saveAlwaysOnTopPreference(applied);
    }
  }, [alwaysOnTop, alwaysOnTopBusy]);

  const handleWindowToggleMaximize = useCallback(() => {
    void toggleDesktopWindowMaximize().then((maximized) => {
      if (maximized !== null) {
        setWindowMaximized(maximized);
      }
    });
  }, []);

  const handleWindowClose = useCallback(() => {
    void closeDesktopWindow();
  }, []);

  const handleWindowResizeStart = useCallback(
    (direction: DesktopResizeDirection) => {
      void startDesktopWindowResize(direction);
    },
    [],
  );

  /** Open the panel (if needed), leaving Compact mode so it can show. Window resizing is cosmetic (ADR 0002). */
  const openPanel = useCallback(() => {
    setAutoFocusQuickAdd(true);
    setHeatmapSize('large');
    setPanelOpen(true);
    void backend.setTaskPanelOpen(true).catch(() => undefined);
  }, [backend]);

  /**
   * Hide the panel, persist any unsaved note, and return the panel to its
   * Today view so reopening always starts from today.
   */
  const closePanel = useCallback(() => {
    void flushNote();
    setPickedDate(null);
    setPanelOpen(false);
    void backend.setTaskPanelOpen(false).catch(() => undefined);
  }, [backend, flushNote]);

  const handleTogglePanel = useCallback(() => {
    if (panelVisible) {
      closePanel();
    } else {
      openPanel();
    }
  }, [closePanel, openPanel, panelVisible]);

  /**
   * Switch between the Large auto-fit heatmap and the Compact small-heatmap +
   * compact-window layout. Compact behaves like hiding the panel without
   * erasing the remembered `panelOpen` preference, so choosing Large again
   * restores the same panel/window state the user had before Compact.
   */
  const handleHeatmapSizeChange = useCallback(
    (next: HeatmapSize) => {
      if (next === heatmapSize) {
        return;
      }
      // Keep keyboard focus on the header size toggle through the transition.
      setAutoFocusQuickAdd(false);
      if (next === 'compact') {
        void flushNote();
        setPickedDate(null);
        setHeatmapSize('compact');
        void backend.setTaskPanelOpen(false).catch(() => undefined);
      } else {
        setHeatmapSize('large');
        void backend.setTaskPanelOpen(panelOpen).catch(() => undefined);
      }
    },
    [backend, flushNote, heatmapSize, panelOpen],
  );

  useEffect(() => {
    if (!settingsOpen) {
      return;
    }
    const menu = settingsRef.current?.querySelector<HTMLElement>('[role="menu"]');
    const menuItems = () =>
      Array.from(
        menu?.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)',
        ) ?? [],
      );
    menuItems()[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!settingsRef.current?.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSettingsOpen(false);
        settingsRef.current
          ?.querySelector<HTMLButtonElement>('.settings-toggle')
          ?.focus();
        return;
      }
      if (
        event.key !== 'ArrowDown' &&
        event.key !== 'ArrowUp' &&
        event.key !== 'Home' &&
        event.key !== 'End'
      ) {
        return;
      }
      const items = menuItems();
      if (items.length === 0) {
        return;
      }
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLElement);
      let nextIndex = 0;
      if (event.key === 'ArrowDown') {
        nextIndex = (current + 1) % items.length;
      } else if (event.key === 'ArrowUp') {
        nextIndex = (current - 1 + items.length) % items.length;
      } else if (event.key === 'End') {
        nextIndex = items.length - 1;
      }
      items[nextIndex]?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!pendingTagId) {
      return;
    }
    let cancelled = false;
    void backend
      .resolveDayTag(pendingTagId)
      .then((tag) => {
        if (cancelled) {
          return;
        }
        if (!tag || !tag.assignedDate) {
          reportError('This day tag is not linked to a day yet.');
          return;
        }
        const nextPicked = tag.assignedDate === todayIso ? null : tag.assignedDate;
        if (nextPicked !== pickedDate) {
          void flushNote();
          setPickedDate(nextPicked);
        }
        if (activeTab !== 'overview') {
          setAutoFocusQuickAdd(false);
          setActiveTab('overview');
        }
        if (!panelVisible) {
          openPanel();
        } else if (activeTab !== 'overview') {
          void backend.setTaskPanelOpen(true).catch(() => undefined);
        }
      })
      .catch((tagError: unknown) => {
        if (!cancelled) {
          reportError(toUserMessage(tagError, 'Could not open that day tag.'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPendingTagId(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    backend,
    flushNote,
    openPanel,
    panelVisible,
    pickedDate,
    pendingTagId,
    reportError,
    todayIso,
  ]);

  /** Open the day panel for a clicked/activated heatmap day. */
  const handleSelectDay = useCallback(
    (date: string) => {
      const nextPicked = date === todayIso ? null : date;
      if (nextPicked !== pickedDate) {
        // Persist the note for the day we are leaving before switching keys.
        void flushNote();
        setPickedDate(nextPicked);
      }
      if (!panelVisible) {
        openPanel();
      }
    },
    [flushNote, openPanel, panelVisible, pickedDate, todayIso],
  );

  const handleBackToToday = useCallback(() => {
    if (pickedDate !== null) {
      void flushNote();
      setPickedDate(null);
    }
  }, [flushNote, pickedDate]);

  const handleShiftYear = useCallback(
    (delta: number) => {
      const nextYear = Math.min(
        LATEST_YEAR,
        Math.max(EARLIEST_YEAR, year + delta),
      );
      if (nextYear === year) {
        return;
      }
      if (pickedDate !== null) {
        void flushNote();
        setPickedDate(null);
      }
      // Returning to the current year restores "follow today's year" so a
      // midnight rollover across New Year still advances the heatmap.
      setViewedYear(nextYear === currentYear ? null : nextYear);
    },
    [currentYear, flushNote, pickedDate, year],
  );

  // Projects refresh Today/day detail/heatmap after project task changes.
  const handleProjectDataChanged = useCallback(async () => {
    await refreshTasks();
    refreshSummaries();
    refreshPastDay();
  }, [refreshPastDay, refreshSummaries, refreshTasks]);

  /**
   * Switch between Overview (heatmap + Day panel), Tasks (consistency board),
   * and Projects (lazy timeline workspace). Tasks/Projects use the full
   * 1140 px width, so the shell is asked to widen while on them; returning to
   * Overview restores whichever width the panel state implies. In a
   * browser/demo tab `setTaskPanelOpen` is a harmless no-op.
   */
  const handleTabChange = useCallback(
    (next: 'overview' | 'tasks' | 'projects') => {
      if (next === activeTab) {
        return;
      }
      if (next === 'tasks' || next === 'projects') {
        void flushNote();
        void backend.setTaskPanelOpen(true).catch(() => undefined);
        setActiveTab(next);
      } else {
        // Returning via the tab keeps focus on the tab instead of jumping into
        // a freshly mounted quick-add input.
        setAutoFocusQuickAdd(false);
        setActiveTab('overview');
        const nextWindowOpen = heatmapSize !== 'compact' && panelOpen;
        void backend.setTaskPanelOpen(nextWindowOpen).catch(() => undefined);
      }
    },
    [activeTab, backend, flushNote, heatmapSize, panelOpen],
  );

  // Global single-key shortcuts (ignored while typing or when a dialog/menu is
  // open). N opens Today + focuses quick-add; T returns to Today; 1/2/3 switch
  // tabs (Overview/Tasks/Projects); ? opens the lazy shortcut sheet.
  useEffect(() => {
    function onShortcutKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]') || settingsOpen) {
        return;
      }
      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
      } else if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        handleTabChange('overview');
        handleBackToToday();
        if (!panelVisible) {
          openPanel();
        }
        window.setTimeout(() => {
          document.querySelector<HTMLInputElement>('.quick-add-input')?.focus();
        }, 0);
      } else if (event.key === 't' || event.key === 'T') {
        event.preventDefault();
        handleTabChange('overview');
        handleBackToToday();
        if (!panelVisible) {
          openPanel();
        }
      } else if (event.key === '1') {
        event.preventDefault();
        handleTabChange('overview');
      } else if (event.key === '2') {
        event.preventDefault();
        handleTabChange('tasks');
      } else if (event.key === '3') {
        event.preventDefault();
        handleTabChange('projects');
      }
    }
    document.addEventListener('keydown', onShortcutKeyDown);
    return () => document.removeEventListener('keydown', onShortcutKeyDown);
  }, [
    handleBackToToday,
    handleTabChange,
    openPanel,
    panelVisible,
    settingsOpen,
  ]);

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    event.preventDefault();
    const order: Array<'overview' | 'tasks' | 'projects'> = [
      'overview',
      'tasks',
      'projects',
    ];
    let next: 'overview' | 'tasks' | 'projects';
    if (event.key === 'Home') {
      next = 'overview';
    } else if (event.key === 'End') {
      next = 'projects';
    } else {
      const current = order.indexOf(activeTab);
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      next = order[(current + offset + order.length) % order.length]!;
    }
    handleTabChange(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const isFirstYear = year <= EARLIEST_YEAR;
  const isLastYear = year >= LATEST_YEAR;
  const phoneMenuMeta = menuPhoneStatusLabel(phoneHost, phoneHostBusy);
  const syncMenuMeta = menuSyncStatusLabel(syncStatus);

  let todayStat;
  if (year !== currentYear) {
    todayStat = (
      <>
        {year}: <strong>{totalCompleted} {totalCompleted === 1 ? 'task' : 'tasks'}</strong>{' '}
        across {activeDays} {activeDays === 1 ? 'active day' : 'active days'}
      </>
    );
  } else if (!tasksLoaded) {
    todayStat = (
      <>
        Today: <strong>loading…</strong>
      </>
    );
  } else if (tasks.length === 0) {
    todayStat = (
      <>
        Today: <strong>no tasks yet</strong>
      </>
    );
  } else {
    const noun = tasks.length === 1 ? 'task' : 'tasks';
    todayStat =
      completedToday === tasks.length ? (
        <>
          Today: <strong>all {tasks.length} {noun} done</strong>
        </>
      ) : (
        <>
          Today:{' '}
          <strong>
            {completedToday} of {tasks.length} {noun} done
          </strong>
        </>
      );
  }

  const content = (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to main content
      </a>
      <header
        className="app-header"
        data-tauri-drag-region={isDesktopShell ? 'deep' : undefined}
      >
        <div className="brand">
          <BrandMark />
          <h1>Ularis</h1>
        </div>

        <div className="header-actions">
          <div className="view-tabs" role="tablist" aria-label="View">
            <button
              type="button"
              role="tab"
              id="tab-overview"
              className="view-tab"
              aria-keyshortcuts="1"
              aria-selected={activeTab === 'overview'}
              aria-controls={activeTab === 'overview' ? 'overview-panel' : undefined}
              tabIndex={activeTab === 'overview' ? 0 : -1}
              onClick={() => handleTabChange('overview')}
              onKeyDown={handleTabKeyDown}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              id="tab-tasks"
              className="view-tab"
              aria-keyshortcuts="2"
              aria-selected={activeTab === 'tasks'}
              aria-controls={activeTab === 'tasks' ? 'tasks-panel' : undefined}
              tabIndex={activeTab === 'tasks' ? 0 : -1}
              onClick={() => handleTabChange('tasks')}
              onKeyDown={handleTabKeyDown}
            >
              Tasks
            </button>
            <button
              type="button"
              role="tab"
              id="tab-projects"
              className="view-tab"
              aria-keyshortcuts="3"
              aria-selected={activeTab === 'projects'}
              aria-controls={activeTab === 'projects' ? 'projects-panel' : undefined}
              tabIndex={activeTab === 'projects' ? 0 : -1}
              onClick={() => handleTabChange('projects')}
              onKeyDown={handleTabKeyDown}
            >
              Projects
            </button>
          </div>

          {backend.mode === 'demo' ? (
            <span
              className="mode-badge"
              title="Browser demo: tasks and notes live only in this tab and are not saved. Run the desktop app for real local storage."
            >
              Demo · not saved
            </span>
          ) : backend.mode === 'browser' ? (
            <span
              className="mode-badge"
              title="Saved only in this browser's local storage. Download a JSON backup in Settings -> Backup before clearing site data."
            >
              Browser only
            </span>
          ) : null}

          {hostedSync && hostedSync.state !== 'synced' ? (
            <span
              className="mode-badge mode-badge--sync"
              role="status"
              title="Changes are saved in this browser and will sync with the server when it is reachable."
            >
              {hostedSync.state === 'syncing'
                ? 'Syncing…'
                : hostedSync.state === 'offline'
                  ? 'Offline · saved here'
                  : 'Sync error'}
            </span>
          ) : null}

          <div className="year-nav" role="group" aria-label="Choose year">
            <button
              type="button"
              className="icon-button"
              onClick={() => handleShiftYear(-1)}
              disabled={isFirstYear}
              aria-label="Previous year"
            >
              <Chevron direction="left" />
            </button>
            <span className="year-label" aria-live="polite">
              {year}
            </span>
            <button
              type="button"
              className="icon-button"
              onClick={() => handleShiftYear(1)}
              disabled={isLastYear}
              aria-label="Next year"
            >
              <Chevron direction="right" />
            </button>
          </div>

          {activeTab === 'overview' ? (
            <>
              <div className="size-toggle" role="group" aria-label="Heatmap size">
                <button
                  type="button"
                  className="size-toggle-button"
                  aria-pressed={heatmapSize === 'large'}
                  onClick={() => handleHeatmapSizeChange('large')}
                  title="Scale the heatmap to fill the card"
                >
                  Large
                </button>
                <button
                  type="button"
                  className="size-toggle-button"
                  aria-pressed={heatmapSize === 'compact'}
                  onClick={() => handleHeatmapSizeChange('compact')}
                  title="Small heatmap in the compact 820 × 304 window"
                >
                  Compact
                </button>
              </div>
              <button
                type="button"
                className="panel-toggle"
                aria-pressed={panelVisible}
                aria-controls={panelVisible ? 'today-panel' : undefined}
                onClick={handleTogglePanel}
                title={panelVisible ? 'Hide the day panel' : 'Show today and notes'}
              >
                <ListIcon />
                <span>Today</span>
              </button>
            </>
          ) : null}

          <div className="settings-menu" ref={settingsRef}>
            <button
              type="button"
              className="settings-toggle"
              aria-haspopup="menu"
              aria-expanded={settingsOpen}
              aria-controls={settingsOpen ? 'settings-menu' : undefined}
              aria-label="Settings"
              title="Settings and secondary actions"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <SettingsIcon />
              <span>Settings</span>
            </button>
            {settingsOpen ? (
              <div
                id="settings-menu"
                className="settings-menu-panel"
                role="menu"
                aria-label="Settings"
              >
                {isDesktopShell ? (
                  <>
                    <SettingsMenuItem
                      label="Phone access"
                      meta={phoneMenuMeta}
                      disabled={phoneHostBusy}
                      onSelect={() => {
                        setSettingsOpen(false);
                        void handlePhoneButton();
                      }}
                    />
                    <SettingsMenuItem
                      label="Day tags"
                      meta="QR / NFC"
                      onSelect={() => {
                        setSettingsOpen(false);
                        setTagsOpen(true);
                      }}
                    />
                    <SettingsMenuItem
                      label="Sync"
                      meta={syncMenuMeta}
                      title={syncMessage || 'Sync settings'}
                      onSelect={() => {
                        setSettingsOpen(false);
                        openSyncDialog();
                      }}
                    />
                    <SettingsMenuItem
                      label="Always on top"
                      meta={alwaysOnTop ? 'On' : 'Off'}
                      title="Keep the Ularis window above other windows"
                      ariaDisabled={alwaysOnTopBusy}
                      checked={alwaysOnTop}
                      onSelect={() => {
                        // Keep the menu open so focus stays on the toggle and
                        // the updated On/Off meta is immediately visible.
                        void handleToggleAlwaysOnTop();
                      }}
                    />
                    <SettingsMenuItem
                      label="Check for updates"
                      meta="GitHub"
                      title="Check GitHub Releases for a newer signed desktop update"
                      onSelect={() => {
                        setSettingsOpen(false);
                        setInitialUpdateCheck(null);
                        setUpdateDialogOpen(true);
                      }}
                    />
                    <div className="settings-menu-separator" role="separator" />
                  </>
                ) : null}
                <SettingsMenuItem
                  label="Year overview"
                  meta="HTML · print to PDF"
                  title="Download a printable year overview (HTML; print to PDF)"
                  onSelect={() => {
                    setSettingsOpen(false);
                    void handleExportYear();
                  }}
                />
                <SettingsMenuItem
                  label="Tasks CSV"
                  meta="Spreadsheet"
                  title="Download this year's active tasks as a CSV spreadsheet"
                  onSelect={() => {
                    setSettingsOpen(false);
                    void handleExportTasksCsv();
                  }}
                />
                <SettingsMenuItem
                  label="Share card"
                  meta="SVG / HTML"
                  title="Create a shareable progress card (SVG or standalone HTML)"
                  onSelect={() => {
                    setSettingsOpen(false);
                    setShareCardOpen(true);
                  }}
                />
                {isBackupAvailable ? (
                  <SettingsMenuItem
                    label="Backup"
                    meta="JSON"
                    title="Download a full JSON backup or restore a backup file"
                    onSelect={() => {
                      setSettingsOpen(false);
                      setBackupOpen(true);
                    }}
                  />
                ) : null}
                <SettingsMenuItem
                  label="Shortcuts"
                  meta="?"
                  accessibleName="Keyboard shortcuts"
                  title="Show keyboard shortcuts"
                  onSelect={() => {
                    setSettingsOpen(false);
                    setShortcutsOpen(true);
                  }}
                />
              </div>
            ) : null}
          </div>

          {isDesktopShell ? (
            <DesktopWindowControls
              maximized={windowMaximized}
              onMinimize={handleWindowMinimize}
              onToggleMaximize={handleWindowToggleMaximize}
              onClose={handleWindowClose}
            />
          ) : null}
        </div>
      </header>

      <main id="main-content" className="app-main" tabIndex={-1}>
        {error ? (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="error-dismiss"
              onClick={dismissError}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <div
          className="tab-panel"
          id={`${activeTab}-panel`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
        >
          {activeTab === 'overview' ? (
            <div
              className={`workspace${panelVisible ? ' workspace--panel-open' : ''}`}
            >
          <section
            className="heatmap-card"
            aria-label={`Consistency for ${year}`}
          >
            <ContributionHeatmap
              year={year}
              weeks={weeks}
              highlightDate={year === currentYear ? todayIso : undefined}
              selectedDate={activeDate}
              size={heatmapSize}
              scheduleDays={scheduleByDate}
              onSelectDay={handleSelectDay}
            />

            <footer className="heatmap-footer">
              <p className="today-stat">
                <span className="today-dot" aria-hidden="true" />
                <span>{todayStat}</span>
              </p>

              <div className="heatmap-footer-legends">
                <div
                  className="heatmap-legend"
                  role="img"
                  aria-label="Legend: lighter to darker green means fewer to more completed tasks"
                >
                  <span className="legend-label" aria-hidden="true">
                    Less
                  </span>
                  {HEAT_LEVELS.map((level) => (
                    <span
                      key={level}
                      className="legend-cell"
                      data-level={level}
                      aria-hidden="true"
                    />
                  ))}
                  <span className="legend-label" aria-hidden="true">
                    More
                  </span>
                </div>
                <div
                  className="heatmap-legend heatmap-legend--schedule"
                  role="img"
                  aria-label="Legend: a dot marks days with scheduled recurring tasks; filled means all done, half means some done, hollow means missed or open, dashed means upcoming"
                >
                  <span
                    className="legend-schedule-mark"
                    aria-hidden="true"
                  />
                  <span className="legend-label" aria-hidden="true">
                    Scheduled
                  </span>
                </div>
              </div>
            </footer>
          </section>

          {panelVisible ? (
            <DayPanel
              todayIso={todayIso}
              activeDate={activeDate}
              tasks={tasks}
              tasksLoaded={tasksLoaded}
              pendingIds={pendingIds}
              undoTarget={undoTarget}
              undoBusy={undoBusy}
              restoreNotice={restoreNotice}
              onAddTask={addTask}
              onToggleTask={(task) => {
                void handleToggleTask(task);
              }}
              onUpdateTask={updateTaskDetails}
              onDeleteTask={(task) => {
                void deleteTask(task);
              }}
              onMoveTask={setMovingTask}
              onUndoDelete={() => {
                void undoDelete();
              }}
              onExportTask={handleExportTask}
              onExportDay={() => {
                void handleExportDay();
              }}
              pastTasks={pastDay.tasks}
              pastTasksLoaded={pastDay.loaded}
              pastPendingIds={pastPendingIds}
              onTogglePastTask={(task) => {
                void handleTogglePastTask(task);
              }}
              note={note}
              autoFocusQuickAdd={autoFocusQuickAdd}
              onBackToToday={handleBackToToday}
              onHide={closePanel}
            />
          ) : null}
            </div>
          ) : activeTab === 'tasks' ? (
            <Suspense fallback={<p className="board-loading" role="status">Loading recurring tasks…</p>}>
              <ConsistencyBoard
                todayIso={todayIso}
                heatmaps={routineData.items}
                onAddRoutine={handleAddRoutine}
                onRenameRoutine={handleRenameRoutine}
                onArchiveRoutine={handleArchiveRoutine}
                onUpdateSchedule={handleUpdateRoutineSchedule}
              />
            </Suspense>
          ) : (
            <Suspense fallback={<p className="board-loading" role="status">Loading projects…</p>}>
              <ProjectsBoard
                backend={backend}
                todayIso={todayIso}
                onDataChanged={handleProjectDataChanged}
              />
            </Suspense>
          )}
        </div>
      </main>

      {phoneHost && phoneHostOpen ? (
        <div
          className="phone-host-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setPhoneHostOpen(false);
            }
          }}
        >
          <section
            ref={phoneHostDialogRef}
            tabIndex={-1}
            className="phone-host-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-host-title"
          >
            <header className="phone-host-header">
              <h2 id="phone-host-title">Phone access</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setPhoneHostOpen(false)}
                aria-label="Close phone access dialog"
                title="Close"
                data-autofocus
              >
                <svg
                  viewBox="0 0 16 16"
                  width="13"
                  height="13"
                  aria-hidden="true"
                  focusable="false"
                >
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
              The local phone server is running on this PC. On your phone
              (connected through Tailscale or the same Wi-Fi), scan a QR code
              with the camera or open one of these addresses, then enter the
              access token:
            </p>
            {phoneQrUrlTargets.length > 0 ? (
              <>
                <div
                  className="phone-host-qr-list"
                  role="group"
                  aria-label="Phone access QR codes"
                >
                  {phoneQrUrlTargets.map((target) => {
                    const dataUrl = phoneQrCodes[target.url];
                    return (
                      <figure className="phone-host-qr" key={target.url}>
                        {dataUrl ? (
                          <img
                            className="phone-host-qr-image"
                            src={dataUrl}
                            width={132}
                            height={132}
                            alt={`QR code for the ${target.label} phone address`}
                          />
                        ) : (
                          <div
                            className="phone-host-qr-placeholder"
                            role="status"
                          >
                            Creating QR…
                          </div>
                        )}
                        <figcaption>
                          <span className="phone-host-qr-kind">{target.label}</span>
                          <code>{target.url}</code>
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
                <p className="phone-host-hint">
                  Scan with your phone camera. The QR code contains the address
                  only — never the access token.
                </p>
              </>
            ) : (
              <p className="phone-host-hint">
                No phone-reachable address was found. Connect this PC to
                Tailscale or the same Wi-Fi, then restart Phone access.
              </p>
            )}
            <ul className="phone-host-urls" aria-label="Phone access addresses">
              {phoneHost.urls.map((url) => (
                <li key={url}>
                  <code>{url}</code>
                </li>
              ))}
            </ul>
            <label className="phone-host-token-label" htmlFor="phone-host-token">
              Access token or passphrase
            </label>
            <div className="phone-host-token-row">
              <input
                id="phone-host-token"
                className="phone-host-token"
                type="text"
                readOnly
                value={phoneHost.token}
                aria-describedby="phone-host-token-hint"
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                className="phone-host-copy"
                onClick={() => {
                  void handleCopyPhoneToken();
                }}
              >
                {phoneTokenCopied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                className="phone-host-copy"
                disabled={phoneHostBusy}
                title="Replace the access code with a new 7-word passphrase; phones need it once"
                onClick={() => {
                  void handleRotatePhoneToken();
                }}
              >
                New passphrase
              </button>
            </div>
            {phoneTokenNotice ? (
              <p className="phone-host-hint" role="status">
                {phoneTokenNotice}
              </p>
            ) : null}
            <p className="phone-host-hint" id="phone-host-token-hint">
              On the phone, enter the words with spaces or hyphens; capitalization
              does not matter. New passphrases use 7 simple words instead of a
              long code.
            </p>
            <p className="phone-host-hint">
              Keep Ularis open while using your phone. The server uses this
              PC’s local data and stops when you click Stop phone access or close
              Ularis.
            </p>
            <div className="phone-host-actions">
              <button
                type="button"
                className="phone-host-stop"
                disabled={phoneHostBusy}
                onClick={() => {
                  void handleStopPhoneHost();
                }}
              >
                Stop phone access
              </button>
              <button
                type="button"
                className="phone-host-close"
                onClick={() => setPhoneHostOpen(false)}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {movingTask ? (
        <Suspense fallback={null}>
          <MoveTaskDialog
            task={movingTask}
            todayIso={todayIso}
            onClose={() => setMovingTask(null)}
            onMove={handleMoveTaskDate}
          />
        </Suspense>
      ) : null}

      {shareCardOpen ? (
        <Suspense fallback={null}>
          <ShareCardDialog
            backend={backend}
            year={year}
            todayIso={todayIso}
            onClose={() => setShareCardOpen(false)}
          />
        </Suspense>
      ) : null}

      {backupOpen ? (
        <Suspense fallback={null}>
          <BackupDialog
            backend={backend}
            todayIso={todayIso}
            onClose={() => setBackupOpen(false)}
            onRestored={handleBackupRestored}
          />
        </Suspense>
      ) : null}

      {shortcutsOpen ? (
        <Suspense fallback={null}>
          <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      ) : null}

      {isDesktopShell && updateDialogOpen ? (
        <Suspense fallback={null}>
          <UpdateDialog
            initialCheck={initialUpdateCheck}
            onClose={() => {
              setUpdateDialogOpen(false);
              setInitialUpdateCheck(null);
            }}
          />
        </Suspense>
      ) : null}

      {isDesktopShell && tagsOpen ? (
        <Suspense fallback={null}>
          <TagsDialog
            onClose={() => setTagsOpen(false)}
            onOpenTag={(tagId) => {
              setTagsOpen(false);
              setPendingTagId(tagId);
            }}
          />
        </Suspense>
      ) : null}

      {isDesktopShell && syncDialogOpen ? (
        <div
          className="phone-host-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSyncDialogOpen(false);
            }
          }}
        >
          <section
            ref={syncDialogRef}
            tabIndex={-1}
            className="phone-host-dialog sync-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sync-title"
          >
            <header className="phone-host-header">
              <h2 id="sync-title">Sync</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSyncDialogOpen(false)}
                aria-label="Close sync dialog"
                title="Close"
              >
                <svg
                  viewBox="0 0 16 16"
                  width="13"
                  height="13"
                  aria-hidden="true"
                  focusable="false"
                >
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
              Sync this desktop with your Ularis server. Local changes are saved
              first; the server merges changes last-write-wins.
            </p>
            <p className="sync-status" role="status" aria-live="polite">
              <strong>{SYNC_LABELS[syncStatus]}</strong>
              {syncInfo?.lastSyncedAt
                ? ` · Last synced ${new Date(syncInfo.lastSyncedAt).toLocaleString()}`
                : ''}
              {syncMessage
                ? ` — ${syncMessage}`
                : syncStatus === 'unconfigured'
                  ? ' — Not set up yet.'
                  : ''}
            </p>
            {syncFormError ? (
              <p className="sync-error" role="alert">
                {syncFormError}
              </p>
            ) : null}
            <form
              onSubmit={(event) => {
                void handleSyncNow(event);
              }}
            >
              <label className="phone-host-token-label" htmlFor="sync-server-url">
                Server URL
              </label>
              <input
                id="sync-server-url"
                className="sync-input"
                type="url"
                value={syncServerUrl}
                onChange={(event) => setSyncServerUrl(event.target.value)}
                placeholder="https://apps.example.com/ularis/"
                autoComplete="off"
                spellCheck={false}
                data-autofocus
              />
              <label className="phone-host-token-label" htmlFor="sync-token">
                Access token
              </label>
              <input
                id="sync-token"
                className="sync-input"
                type="password"
                value={syncToken}
                onChange={(event) => setSyncToken(event.target.value)}
                placeholder="Server access token (16+ characters)"
                autoComplete="off"
              />
              <label className="phone-host-token-label" htmlFor="sync-device-name">
                Device name
              </label>
              <input
                id="sync-device-name"
                className="sync-input"
                type="text"
                value={syncDeviceName}
                onChange={(event) => setSyncDeviceName(event.target.value)}
                placeholder="This PC"
                maxLength={80}
              />
              <div className="phone-host-actions">
                <button
                  type="submit"
                  className="phone-host-copy sync-primary"
                  disabled={syncBusy}
                >
                  {syncBusy ? 'Syncing…' : 'Sync now'}
                </button>
                <button
                  type="button"
                  className="phone-host-copy"
                  disabled={syncBusy}
                  onClick={() => {
                    void handleSaveSyncSettings();
                  }}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="phone-host-close"
                  onClick={() => setSyncDialogOpen(false)}
                >
                  Close
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );

  if (isDesktopShell) {
    return (
      <div
        className="desktop-stage"
        data-maximized={windowMaximized ? 'true' : undefined}
      >
        <div
          className="app app--desktop"
          data-desktop-shell="true"
          data-maximized={windowMaximized ? 'true' : undefined}
        >
          <DesktopResizeHandles
            disabled={windowMaximized}
            onResizeStart={handleWindowResizeStart}
          />
          {content}
        </div>
      </div>
    );
  }

  return <div className="app">{content}</div>;
}
