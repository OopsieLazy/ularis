# Senior-developer review — v0.37.0 hosted offline cache + offline PWA writes

- **Date:** 2026-12-24
- **Scope:** approved simple-improvement #8 (offline phone writes / local-first
  PWA) after the owner moved QR pairing to last. Adds a separate hosted
  IndexedDB cache, local-first writes, snapshot sync through existing
  `POST /api/v1/sync`, offline copy reopening, status badge, and live refresh;
  no new dependency, server route, schema, or sync wire change.
- **Related:** ADR 0023, `docs/HANDOFF.md`, `docs/ux.md`,
  `docs/product-research.md`, `docs/backup-compatibility.md`
- **Verdict:** **Accepted.** Hosted phone/PWA writes and reloads work offline
  against a real Ularis server, reconnect merges through the existing schema-v5
  LWW snapshot endpoint, static browser-local mode remains isolated, and
  desktop/static/release smokes pass.

## Findings / resolutions

| Area | Risk / considered issue | Resolution |
| --- | --- | --- |
| Data separation | Hosted cache could mix with static browser-local data (`ularis-browser`), silently crossing server and browser-only stores. | Hosted cache uses a separate IndexedDB database `ularis-hosted-cache`; `createBrowserLocalBackend` accepts an optional database name (default unchanged). Static `?local=1` mode and its backup dialog remain unchanged. |
| Local-first correctness | A mutation landing while a snapshot sync request is in flight could be overwritten by the server response; failed sync could block local writes. | Writes always persist to IndexedDB first and return without waiting. An exclusive local lock + `localVersion` guard skips stale responses and triggers another merge; failures keep local data and retry on online/focus/visibility/next edit. Unit tests cover offline write/reconnect, failure retry, and an edit landing during an in-flight sync with both local and server rows preserved. |
| Offline reload / auth | Hosted PWA previously showed only the unreachable gate if the server was down; opening an empty local store silently would look like data loss. | Root only reopens the cached wrapper when a prior successful sync left `ularis.hostedCache=ready`. If cache setup/sync is unavailable on a fresh online open, Root falls back to the direct HTTP backend. No silent switch to the static Browser-only store. |
| Sync contract / schema | New server endpoint or schema would break older peers/clients. | Reuses existing authenticated `POST /api/v1/sync`, schema-v5 snapshot and LWW merge; server/core/Rust untouched. Full-snapshot 4 MiB/LWW limits are inherited and documented in ADR 0023. |
| Backup restore safety | Restoring a backup offline or losing a response mid-restore could re-upload old cache rows later. | `exportBackup` uses the local snapshot (including pending edits); `importBackup` requires online, validates locally, calls existing `PUT /api/v1/backup`, then replaces local cache. Ambiguous network failure empties local cache so the next sync pulls server state; validation failures restore/keep previous snapshot. |
| Accessibility / UX | A silent offline mode or hidden pending state would be confusing; inactive listeners/timers could leak. | Header badge uses existing calm neutral pill styles (`Syncing…`, `Offline · saved here`, `Sync error`; hidden when synced) with `role=status` and title explanation; axe 0 on online/offline hosted states (28 passes each). Listener attachment uses an AbortSignal aborted on failed initial setup; failed init throws when no cache and Root falls back. |
| Bundle / performance | New offline module could breach the 100 KB JS / 20 KB CSS budgets. | Wrapper is a lazy 4.19 KB raw / 1.68 KB gzip chunk (`hostedOfflineBackend-DVEWhzI5.js`); initial JS 98.18 KB Vite / 97.04 KB `check:bundle` (2.96 KB check headroom), CSS 8.53/8.46 KB (11.54 KB headroom). No polling when synced; 350 ms debounce coalesces writes. |
| Tests / coverage | Offline cache and sync races are high risk without focused tests. | New `hostedOfflineBackend.test.ts` (5: initial pull/persist, offline write/reconnect, failure retry, in-flight edit protection, backup restore online/offline); Root tests +2 (saved-copy reopen, setup fallback); App test +1 (badge + hosted sync refresh) => **188 UI tests / 20 files**. Full `npm run check` exit 0. |
| Docs / roadmap | Owner-directed QR pairing ordering and new offline architecture must be visible. | QR pairing moved to last in `docs/product-research.md` and roadmap/approval notes; ADR 0023 records hosted cache design/limits; README/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/HANDOFF updated. |

## Verification evidence

- **Full gate (`npm run check`, 2026-12-24, Windows):** exit 0 at **0.37.0**;
  version/Cargo.lock check clean; lint/typecheck/fmt/clippy clean; **188 UI
  tests / 20 files**, **79 core unit + 4 core `backup_compat` + 14 desktop + 23
  server lib + 1 server main + 3 doctests**.
- **Bundle:** initial JS **98.18 KB Vite / 97.04 KB check** (326.71 KB raw,
  `index-B2FRALnv.js`; 2.96 KB check headroom); CSS **8.53 KB Vite / 8.46 KB
  check** (`index-BPtgMTDS.css`; 11.54 KB headroom), HTML 0.50 KB. Lazy chunks:
  `hostedOfflineBackend-DVEWhzI5.js` 1.68 KB, shared
  `backendHelpers-BzXWKqCM.js` 1.10 KB, `demoBackend-B_2KCoTa.js` 1.93 KB,
  `browserLocalBackend-oNsH3LDp.js` 4.58 KB, `builders-BP-3iizj.js` 4.74 KB,
  `ShareCardDialog-SotEHoYu.js` 3.94 KB, `TagsDialog-DmE5Wkru.js` 3.27 KB,
  `BackupDialog-CUMNzKHu.js` 1.86 KB, `MoveTaskDialog--RkaZyfW.js` 1.09 KB,
  `ShortcutsDialog-tNZL_D3A.js` 0.87 KB.
- **Real `ularis-server` 0.37.0 hosted Chrome smoke** (fresh temp DB/token;
  `ULARIS_WEB_DIR=apps/ui/dist`): token gate -> hosted app mounted with no sync
  badge; created `Online task v037`, server `GET /api/v1/backup` confirmed it;
  axe 0 online (28 passes). Emulated offline:
  `navigator.onLine=false`, created `Offline task v037`, offline badge
  **“Offline · saved here”** shown, axe 0 offline (28 passes); offline reload
  via service worker reopened the saved copy and restored both tasks from
  IndexedDB; server snapshot still contained only `Online task v037`. Back
  online/online event merged `Offline task v037` into the server
  (`schemaVersion: 5`, both titles present) and cleared the badge; zero
  exceptions/errors.
- **Static demo/browser-local Chrome smoke:** unchanged `?demo=1`/`?local=1`
  lazy chunks, empty hint, delete/Undo restored notice, browser-local v5 backup,
  offline reload, axe 0 (28 passes each), unreachable gate intact; zero
  exceptions/errors.
- **Release Windows WebView2 smoke (portable 0.37.0, appdata/local profile
  backed up/restored):** hashed entry only/no demo or offline hosted chunks on
  desktop; empty hint; delete/Undo restored notice and axe 0 delete bar
  (26 passes); Tauri `export_backup` schemaVersion 5; Settings menu
  `Always on top Off` intact; axe 0 default/menu (28 passes each); relaunch
  persisted task; zero exceptions.
- **Artifacts rebuilt:** portable `release/Ularis/Ularis.exe` **17,047,552
  bytes** SHA-256
  `49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe`
  (`SHA256SUMS.txt` 22/22 verified; FileVersion/ProductVersion 0.37.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008 bytes**
  SHA-256
  `e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6`
  (unsigned; old 0.36 installer removed); `release:verify` passed; Linux v0.37
  not rebuilt (WSL removed; `release/linux/` v0.24 manifest 2/2 expected note).
  `npm run clean:debug` freed **6.73 GB** after checks/packaging.
- **Clean final release:** launched without CDP and left running as **PID
  34480** (`Ularis`, responding; 61,440-byte schema-v5 DB; 89-byte auto backup
  2026-12-24; legacy `com.tabular.desktop` untouched; Always on top default Off
  restored).

## Limits / follow-ups

- Hosted offline cache is per browser profile/origin; clearing site data erases
  it unless exported. Cache encryption, automatic off-device copies, and
  per-device tokens remain future.
- Inherits ADR 0014 limits: full-snapshot LWW (clock skew), 4 MiB sync cap,
  tombstones never purged, shared access token. Restore requires connectivity.
- Static browser-local mode (`?local=1`) still has no arbitrary-server sync;
  same-origin hosted mode is the offline-sync path. The service worker remains
  shell-only (API data is the local cache, never cached HTTP responses).
- Owner moved **QR pairing for Sync/Phone** to last; it still needs an explicit
  opt-in/short-lived token design when revisited. Human Disability
  accessibility pass + heatmap target-size decision, tray/reminders/global
  hotkey (new Tauri plugins/owner decisions), real Linux/clean-VM checks, Node
  22 LTS, signing/hosted-sync decisions, native mobile vs PWA, and final v1.0.0
  checklist/tag remain open.
