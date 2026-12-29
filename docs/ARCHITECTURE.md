# Architecture

> **Status:** Current through **v1.1.0 desktop updater + release workflow + accessibility hardening (ADR
> 0029: tauri-plugin-updater Rust commands check_for_updates/install_update,
> signed GitHub Releases latest.json + prompt dialog + optional launch check,
> public .github/workflows/release.yml with GitHub Release + latest.json,
> optional Windows Authenticode signing hook + release:manifest, skip link/
> shortcut metadata/modal background inert/prefers-contrast tokens/focus and
> error descriptions; 224 UI/23, 94 core + 8 backup-compat + 14 desktop + 25
> server lib + 1 server main tests; initial JS 97.60 KB Vite / 96.52 KB check,
> CSS 11.48/11.35 KB; WebView2 updater+hardening smoke axe 0/zero exceptions;
> schema remains v8; owner-accepted known issues in docs/known-issues.md;
> 2026-12-26)**; earlier status: **v1.0.0 project scheduling + final tag (ADR
> 0028: migration 0008 working calendar/currency/baseline + task assignee/
> cost/baseline + dependency type/lag; FS/SS/FF/SF + 0-3650 working-day lag;
> parent date auto-span + progress roll-up; critical path; baselines; pointer
> drag move/resize with table keyboard alternative; schema/sync v8 with
> lossless v7/v6/v5/v4 upgrades + `backup-v8.json`; 215 UI/22, 94 core + 8
> backup-compat + 14 desktop + 25 server lib + 1 server main tests; initial JS
> 97.05 KB Vite / 95.95 KB check, CSS 11.17/11.04 KB; live browser/WebView2/
> hosted smokes axe 0; owner-accepted known issues in `docs/known-issues.md`;
> 2026-12-26)** and **v0.42.0 Projects + focused timeline (ADR
> 0027: migration 0007 projects/dependencies + task project/parent/end_date/
> milestone fields, one-level subtasks with completion roll-up, finish-to-start
> dependencies with cycle rejection + minimal forward push, lazy Projects tab
> and lazy Tasks board, task table + original SVG timeline; schema/sync v7 with
> lossless v6/v5/v4 upgrades + `backup-v7.json`; 209 UI/22, 87 core + 7
> backup-compat + 14 desktop + 25 server lib + 1 server main tests; initial JS
> 96.83 KB Vite / 95.72 KB check; live browser/WebView2/hosted smokes axe 0;
> 2026-12-25)** and **v0.41.0 finite recurring tasks (ADR 0026:
> optional inclusive `routines.end_date` with quick presets, Ended cards keep
> history, schema/sync v6 with lossless v5/v4 upgrades; 200 UI/21, 82 core +
> 5 backup-compat + 14 desktop + 24 server lib + 1 server main tests; initial
> JS 99.56 KB Vite / 98.40 KB check; live browser/WebView2/hosted smokes axe 0;
> 2026-12-25)** and **v0.40.0 static app hub (ADR 0025:
> `hub/` plain HTML/CSS, `npm run build:hub` -> `hub/dist/` hub at `/` +
> Ularis at `/ularis/`, canonical `apps.nottco.com`, donations hidden,
> Cloudflare deployment owner ops; live Chrome axe 0 desktop/mobile; no app
> change; 2026-12-25)** and **v0.39.0 Node 22 LTS toolchain verification
> (Node 22.24.0 / npm 10.9.9 verified; `engines.node >=22.12.0`;
> `.nvmrc`/`.node-version` 22.24.0; full check + Windows/hosted smokes passed;
> identical bundle hashes; no app behavior change; 2026-12-25)** and
> **v0.38.0 accessibility quick pass (ADR 0024: owner heatmap 2.5.8 documented
> exception + alternatives; 24 px targets, inline/modal/routine focus return,
> completed-title contrast, gate status/focus, Always on top
> `menuitemcheckbox`, Share preview role, quick-add live announcement; 195 UI
> tests / 21 files; initial JS 98.76 KB Vite / 97.62 KB check; 2026-12-25)**
> and **v0.37.0 hosted offline cache + offline PWA
> writes (ADR 0023: separate `ularis-hosted-cache` IndexedDB, local-first
> mutations, debounced `POST /api/v1/sync` merge, offline reopen, status badge;
> 2026-12-24)** and
> **v0.36.0 Undo restore feedback + clearer empty hints (2026-12-24)** and
> **v0.35.0 code-growth simplification pass (shared offline backend helpers,
> lazy in-memory demo transport, dead/internal cleanup; 2026-12-24)** and
> **v0.34.0 desktop Always on top pin toggle
> (ADR 0022: desktop-only `Settings -> Always on top`, two core window
> permissions, localStorage `ularis.alwaysOnTop` restored on launch, no new
> dependency; 2026-12-24)** and
> **v0.33.0 "waiting on / delegated to" task metadata
> (ADR 0021: optional `waitingOn` field, chip/filter, exports, schema v5 with
> lossless v4 backup/sync/browser-local upgrade; 2026-12-23)** and
> **v0.32.0 assisted/automated Disability accessibility pass (ADR 0020: shared
> modal focus/Escape/trap/restore, forced-colors heatmap/routine states, 24 px
> non-heatmap targets, conditional aria-controls; human/native screen-reader
> session remains open; 2026-12-23)** and
> **v0.31.0 browser-local IndexedDB static PWA mode (ADR 0019: lazy `browser`
> backend, schema snapshot store upgrading v4,
> `?local=1` / "Use this browser only" selection, Browser only badge, real
> Chrome offline/static smoke; 2026-12-23)** and **v0.30.0 M6
> performance/accessibility evidence + Settings menu label-in-name fix,
> owner-revised desktop idle-memory budget (ADR 0018; 2026-12-23)** and
> **v0.29.0 server scheduled JSON backups + corrupt-DB recovery guidance
> (opt-in `ULARIS_BACKUP_DIR` scheduler, schema snapshots, `docs/hosting.md`
> recovery; 2026-12-23)** and
> **v0.28.0 recurring routine schedule editing
> (Edit schedule inline Mon-Sun weekday picker, core `set_routine_weekdays`,
> Tauri/HTTP/demo parity, stale open-occurrence cleanup, no schema bump,
> 2026-12-22)** and **v0.27.0 Tasks CSV export (Settings -> Tasks CSV, lazy
> export builder with escaping/formula guards; 2026-12-22)** and
> **v0.26.0 maintenance hardening (v4 backup/sync
> compatibility fixture + policy, bundle-budget/dependency/version/release
> verification scripts, 2026-12-22)**, **v0.25.0 automatic rolling desktop
> backups + `npm run clean:debug` cleanup (2026-12-22)**, **v0.24.0 global
> keyboard shortcuts + lazy shortcut sheet and maintenance audit/contributing
> guide (2026-12-22)** and **v0.23.0 portable JSON backup & restore
> (`Settings -> Backup`; core restore, `/api/v1/backup`, desktop commands,
> lazy dialog; 2026-12-22)** and
> **v0.22.0 task notes editor + lazy-loaded export
> builders (initial JS 96.46 KB gzip, 2026-12-22)** and
> **v0.21.0 privacy-safe Share progress card
> (Settings -> Share card; original widget-layout SVG + standalone HTML,
> optional name/tagline/link; lazy 3.86 KB gzip chunk, 2026-12-21)**,
> **v0.20.0 MIT license + completed NSIS installer
> config/verification + GitHub remote/CI first green run (2026-12-21)** and
> **v0.19.0 Ularis rename (2026-12-21): app,
> packages, crates, binary, UI/PWA, identifier `com.ularis.desktop`, release/
> CI/deploy names, and docs renamed from working name Tabular, with safe legacy
> data-folder copy, `ULARIS_*`/`ularis.db` env/DB fallbacks, and
> `ularis.*` localStorage migration; repository folder refactor recorded in
> `docs/rename-plan.md`)** on top of v0.18 release engineering (single-source
> version 0.19.0 + `version:check`, changelog, release checklist, SHA-256
> portable manifest, NSIS installer script, Linux `.deb`/AppImage script, CI
> dependency audits + tag release workflow config; hardware remaining under
> M4.5 deferred pending owner funds), M4.5 phase 1 + one-off task transfer
> (reusable opaque QR/NFC tag IDs, sync schema v4 now extended to v5, `?tag=` deep links, past-day
> completion, lazy Tags dialog + printable QR labels, lazy Move task dialog,
> 2026-12-20, ADR 0015)** on top of M4 Sync complete (merge engine + `POST /api/v1/sync` + desktop Rust
> reqwest client/settings/Sync UI/manual+auto sync/schema guard/live refresh,
> ADR 0014), M3.9 built-in desktop Phone host + standalone host script (ADR
> 0013), M3.8 click exports + printable HTML year overview, unique-path HTTPS
> hosting support (ADR 0011), and Windows portable folder packaging + embedded
> `web/` assets (ADR 0012), including M3.7
> day-specific scheduling + accessible schedule markers, M3.6 layout-state
> persistence + custom desktop widget frame, M3.5 auto-fit Large heatmap +
> Large/Compact toggle, M2.5 adaptive heat/per-task consistency, and Milestone 3
> hosted web/PWA (2026-12-18); architecture accepted in
> [`decisions/0001-architecture.md`](decisions/0001-architecture.md), M1 layout in
> [`decisions/0002-m1-task-panel-layout.md`](decisions/0002-m1-task-panel-layout.md),
> M2 day-panel/notes/accessibility decisions in
> [`decisions/0003-m2-day-panel-notes-accessibility.md`](decisions/0003-m2-day-panel-notes-accessibility.md),
> adaptive heat/routine consistency in
> [`decisions/0004-adaptive-heat-and-routine-consistency.md`](decisions/0004-adaptive-heat-and-routine-consistency.md),
> server API/auth/PWA in
> [`decisions/0005-m3-server-api-auth-pwa.md`](decisions/0005-m3-server-api-auth-pwa.md),
> heatmap auto-fit/size toggle in
> [`decisions/0006-heatmap-auto-fit-size-toggle.md`](decisions/0006-heatmap-auto-fit-size-toggle.md),
> layout persistence in
> [`decisions/0007-layout-state-persistence.md`](decisions/0007-layout-state-persistence.md),
> the custom desktop widget frame in
> [`decisions/0008-custom-desktop-widget-frame.md`](decisions/0008-custom-desktop-widget-frame.md),
> day-specific scheduling/heatmap markers in
> [`decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md`](decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md),
> and click-to-export + printable year overview in
> [`decisions/0010-task-day-export-and-year-overview.md`](decisions/0010-task-day-export-and-year-overview.md).
> Parts marked **Planned** are not implemented yet; their milestone is noted
> (M4.5 remaining station helper/NFC writing/physical hardware tests are
> deferred until owner funds are available; remaining M5 Linux/CI runs +
> installer clean-profile verification, M6 hardening/v1).
> M4's sync ADR is **0014** (implemented); M4.5 physical day tags ADR **0015**
> (phase 1 + one-off task transfer implemented 2026-12-20). Security
> audit/fixes recorded in `docs/reviews/2026-12-20-security-audit.md`.

## 1. What we are building

Ularis is a local-first daily task tracker wrapped around a GitHub-style
contribution heatmap. Each completed task makes that day's square greener. It is
designed to be left open all day, stay out of the way, and make consistency feel
rewarding — especially for people with ADHD.

**Hard constraints**

- Small, fast to start, minimal UI where the heatmap is the hero.
- Works offline; logging a task never waits on a network request.
- Runs as a standalone **Windows/Linux desktop app** (Tauri), **not** just a
  browser tab.
- Has a **phone-friendly web/PWA** served by a small self-hosted
  **Linux/Windows server**.
- Data stays on hardware the owner controls. No accounts, telemetry, or
  third-party analytics.

**Non-goals for v1**

- Team collaboration, shared boards, or social feeds.
- GitHub syncing of commits/issues.
- Cloud-hosted accounts or subscriptions.
- Punishing streak mechanics. Empty days are shown neutrally, never shamed.

## 2. System at a glance

```
                        ┌──────────────────────────────────────────────┐
                        │  apps/ui  — shared React + TypeScript UI     │
                        │  (heatmap, quick-add, tasks, notes, Tasks)   │
                        └───────────────┬──────────────────────────────┘
                                        │ built once into apps/ui/dist
                 ┌──────────────────────┴───────────────────────┐
                 │                                              │
   ┌─────────────▼───────────────┐              ┌───────────────▼──────────────────┐
   │ apps/desktop (Tauri 2)      │              │ crates/server (Axum)             │
   │ Windows / Linux standalone  │              │ Self-hosted on Linux / Windows   │
   │                             │              │                                  │
   │ UI embedded in the binary   │              │ Serves apps/ui/dist + PWA assets │
   │ tauriBackend → IPC commands │              │ httpBackend → /api/v1/* JSON API │
   │            │                │              │ Bearer token + Origin/Host guard │
   │            ▼                │              │            │                     │
   │   crates/core (shared)      │              │            ▼                     │
   │            │                │              │   crates/core (shared)           │
   │            ▼                │              │            │                     │
   │   SQLite (local file)       │              │   SQLite (server file, Mutex)    │
   └─────────────────────────────┘              └──────────────────────────────────┘
                 ▲                                              ▲
                 │          Milestone 4: sync client          │
                 └──────────── HTTPS/JSON, opt-in ─────────────┘
```

Two ways to use Ularis, sharing one UI and one rulebook:

1. **Desktop (primary):** a standalone Tauri window with a frameless,
   transparent rounded widget frame (ADR 0008, amended): a 12 px transparent
   shadow margin around a rounded 22 px paper card with an inset hairline/ring,
   soft CSS drop shadow and **no separate title rail or notch cutouts**. The
   existing app header is the draggable title row; window controls
   (Minimize / Maximize↔Restore / Close) sit in a matching header pill on the
   same line as the tabs/year/Large-Compact/Today buttons. Logical window size
   is 1164 × 444 with the Day panel open (launch default), 844 × 328 with the
   panel hidden or heatmap Compact, min 384 × 324 — the card (1140 × 420 /
   820 × 304) equals the approved working geometry. Large/Compact and Today
   panel state persist in localStorage and restore on launch (ADR 0007);
   Compact uses the fixed 10 px grid, Large restores prior panel/window state
   and auto-fits square cells to the card (ADR 0006). It uses a local SQLite
   file and needs no server.
2. **Phone / browser:** the self-hosted server hosts the same built UI (with PWA
   manifest/service worker/offline shell) and the `/api/v1/*` JSON API. From an
   HTTPS origin (or localhost) the phone can install it to the home screen and
   enter the server access token once when the server requires auth. The owner
   confirmed this installable-PWA approach on 2026-12-18 (no native wrapper for
   v1).
3. **Static browser/PWA (browser-local, v0.31.0, ADR 0019):** the same built
   UI hosted on any static site with no API server. The browser keeps tasks,
   notes, routines/schedules, summaries, day tags, and backup snapshots in
   IndexedDB (`ularis-browser` -> `kv` -> `snapshot`, schema-v8 JSON; saved v7/v6/v5/v4
   stores upgrade on load/write). The
   app selects it via `?local=1` or the explicit **Use this browser only**
   choice when no server answers, shows a **Browser only** badge, and supports
   `Settings -> Backup` JSON export/import. No browser-to-server sync yet.

A desktop app and a server sync through the shared full-snapshot merge engine
(Milestone 4, implemented 2026-12-20; ADR 0014). Core/server provide the
deterministic symmetric merge and authenticated `POST /api/v1/sync`; the
desktop adds an owner-approved Rust `reqwest` client behind thin Tauri commands
with local `sync-settings.json` (server URL + reused server access token +
device name), manual Sync now, automatic pending/retry sync, offline/error
status, and live UI refresh after pull. Sync is an enhancement; the desktop
never depends on it, and each shell keeps its own SQLite database (the
desktop's built-in Phone host shares its local DB only while running). The
phone PWA remains an online client of the server (no local offline write
queue).

## 3. Components

### 3.1 `apps/ui` — shared interface

| Item | Value |
| --- | --- |
| Stack | React 19, TypeScript 6, Vite 8, Node 22 LTS (`engines.node >=22.12.0`; `.nvmrc`/`.node-version` 22.24.0), plain CSS (no UI framework) |
| Tests | Vitest + Testing Library + jsdom |
| Output | `apps/ui/dist` (embedded in Tauri; served by Axum with PWA assets) |
| Size (v1.1.0 build) | Initial **97.60 KB gzipped JS** (`index-Ca1dkXN0.js`; 96.52 KB by `check:bundle` zlib level-9 metric; 3.48 KB check headroom / 2.40 KB Vite) + lazy `ProjectsBoard` 10.72 KB (`ProjectsBoard-CVFOaMqV.js`), shared `projectHelpers` 4.20 KB (`projectHelpers-CEXWrPj2.js`), `browserLocalBackend` 7.17 KB (`browserLocalBackend-BdAommjX.js`), `demoBackend` 3.48 KB (`demoBackend-DbRMeuA-.js`), `hostedOfflineBackend` 1.82 KB (`hostedOfflineBackend-BCuIWbVb.js`), `ConsistencyBoard` 3.63 KB (`ConsistencyBoard-rHp8Invq.js`), `schedule` 1.08 KB (`schedule-DN0VmKzD.js`), `builders` 4.76 KB (`builders-D0LJU21m.js`), `ShareCardDialog` 3.94 KB (`ShareCardDialog-cVgfugAQ.js`), `TagsDialog` 3.28 KB (`TagsDialog-BorwuGM1.js`), `BackupDialog` 1.86 KB (`BackupDialog-R-9eLExZ.js`), `MoveTaskDialog` 1.09 KB (`MoveTaskDialog-D1s2ErK1.js`), `UpdateDialog` 1.89 KB (`UpdateDialog-C58--u-1.js`), `ShortcutsDialog` 0.88 KB (`ShortcutsDialog-CrpxPFcv.js`); CSS **11.48 KB** raw gzip (`index-Dcs6Onju.css`; 11.35 KB check), HTML 0.49 KB. |

Responsibilities (M2.5 + M3 + M3.5 + M3.6 + M3.7 + M3.8):

- Render the compact shell: header (brand mark + single-line Ularis title centered beside it, ARIA Overview/Tasks/Projects tablist, optional
  demo badge, year switcher, **Large/Compact** heatmap-size toggle and
  Today-panel toggle on Overview only), heatmap card with footer, and the
  hideable right-hand **Day panel** (Today view or selected-day detail) with its
  collapsible daily note editor (ADR 0002/0003/0006).
- **Day-specific scheduling + schedule markers (ADR 0009):** recurring tasks
  can be created with selected ISO weekdays (default all seven = daily; core
  materializes/stats only scheduled occurrences); Today's quick-add includes a
  `Day` date field (default today, follows midnight, min today) to schedule
  one-off tasks for future dates through existing `task_date`; Today shows only
  tasks for today. Overview loads routine heatmap data on both tabs and derives
  per-day scheduled/completed routine counts (today from live tasks) for the
  heatmap's secondary teal-blue centered-dot marker (`data-schedule` solid/half/
  hollow/faint-upcoming; v1.2.0 centers the singleton dot and leaves room to lay
  out multiple markers together if ever added) plus tooltip line, aria labels,
  footer `Scheduled` legend and caption; green adaptive count scale stays primary.
- **Heatmap auto-fit (ADR 0006):** in Large mode, measure the card stage via
  layout effect + ResizeObserver, solve the largest square cells that fill the
  card width (`fitHeatmapMetrics`; 10–24 px cap, 2–6 px gap targeting 22% of
  cell, 10 px minimum + scroll fallback), and apply `--cell`/`--gap` inline;
  Compact mode keeps CSS-root 10 px / 3 px. The size toggle hides the panel and
  requests the compact window in Compact, restores remembered panel/window in
  Large; Today and selecting a day exit Compact when the panel needs to show.
- **Layout persistence (ADR 0007):** `layoutPreference.ts` reads/writes one
  validated localStorage entry (`ularis.layout` = `{heatmapSize, panelOpen}`)
  with defaults Large + panel open and safe fallbacks when storage is blocked or
  data corrupt. `App` initializes from it, saves on change, and requests the
  compact desktop window once on launch when the stored layout is Compact or
  panel-hidden; Large + panel-open makes no extra resize IPC. Selected year/day,
  note editor, and active tab still reset on launch.
- **Desktop-only widget frame (ADR 0008, amended):** when `backend.mode ===
  'local'`, `App` wraps content in `.desktop-stage` > `.app.app--desktop`,
  renders `DesktopWindowControls` at the end of `.header-actions` (a bordered
  pill group matching `.year-nav` with circular 26 px Minimize /
  Maximize↔Restore / Close buttons matching `.icon-button`), marks the normal
  `<header class="app-header">` with `data-tauri-drag-region="deep"` (brand/empty
  area drags and double-click maximizes; Tauri's built-in clickable guard keeps
  buttons working) and 8 decorative pointer-only `DesktopResizeHandles` (4 px
  edges / 8 px corners), tracks maximized state via
  `subscribeDesktopWindowMaximized`, and adds `html.desktop-shell` (also
  synchronously in `main.tsx`) so CSS makes the window body transparent, draws
  the rounded card/inset ring/hairline/drop-shadow, and switches maximized mode
  edge-to-edge. There is no separate title rail, grip, mask or notch cutout.
  Browser/PWA/demo never render these wrappers or classes.
- **Exports (ADR 0010):** pure builders in `features/export/builders.ts` produce
  task Markdown, day Markdown (tasks + task notes + daily note), a
  self-contained printable HTML year overview (annual stats, inline SVG heatmap
  with schedule dots, routine cards/mini-grids, chronological day log; all user
  text HTML-escaped, safe filenames), and a **Tasks CSV** export of active
  tasks for the viewed year (v0.27.0: RFC 4180 quoting, spreadsheet
  formula-injection guards, deterministic ordering). `features/export/download.ts` triggers
  Blob/anchor downloads; App wires task-row export, day-header export (flushes
  note draft), Settings -> Year overview (fetches `getYearExport(year)` +
  `listRoutineHeatmaps`), and Settings -> Tasks CSV (`getYearExport(year)`).
  Since v0.22.0 the builders module is loaded on demand
  via dynamic `import('./features/export/builders')` (shared lazy chunk
  `builders-*.js`, also used by `features/share/shareCard.ts`), keeping its
  templates out of the initial JS bundle. No drag-out plugin or bundled PDF
  dependency; HTML overview prints/Saves as PDF.
- **Global keyboard shortcuts (v0.24.0, lazy sheet):** App registers one
  `document` keydown listener that ignores modifier/repeat keys, input/
  textarea/select/contentEditable targets, open dialogs, and the open Settings
  menu. `N` switches to Overview, resets to Today, opens the panel when hidden,
  and focuses `.quick-add-input`; `T` returns to Today; `1`/`2` switch
  Overview/Tasks; `?` opens `features/help/ShortcutsDialog` (lazy 0.80 KB
  chunk); `Esc` closes that sheet. Settings -> Shortcuts also opens it.
- **Disability accessibility pass — assisted/automated portion (v0.32.0, ADR 0020):**
  `features/a11y/modalFocus.ts` (`useModalFocus`) gives all modal dialogs
  (Backup, Move task, Share card, Shortcuts, Tags, Phone host, Sync) focus-in
  via `data-autofocus` (not React `autoFocus`, so the real trigger is captured
  before focus moves), Tab/Shift+Tab trapping, Escape-close (ignored while
  busy), and trigger/fallback focus restore. v0.38.0 (ADR 0024) fixes inline
  task/routine focus return, delete → Undo → restored task focus, completed
  title contrast, gate `role="status"`/Try-again autofocus/token description,
  Always on top `menuitemcheckbox`, Share preview `role="img"`, quick-add
  polite announcement, and 24 px weekday/Undo/routine-confirm targets.
  `@media (forced-colors: active)` CSS keeps heat levels 0–4
  (Canvas/CanvasText mixes 0/24/46/70/100%), schedule markers and routine
  states distinct with `Highlight` focus outlines. Non-heatmap targets meet
  24 px; heatmap cells remain dense 10–24 px as an owner-approved documented
  WCAG 2.2 2.5.8 exception with keyboard/day-detail/Day-field alternatives.
  Conditional `aria-controls` avoids dangling IDREFs; TagsDialog row labels
  include tag names. Evidence: `docs/disability-accessibility-pass.md` +
  `docs/assets/forced-colors-v0.32.png`; owner live Narrator/keyboard session
  (deferred to daytime) and external/native screen-reader sessions remain open.
- **Settings menu accessible names (v0.30.0):** desktop header Settings
  menu items include visible label + metadata in their accessible names
  (`Phone access Off`, `Day tags QR / NFC`, `Sync Off`, `Year overview HTML
  ? print to PDF`, `Tasks CSV Spreadsheet`, `Share card SVG / HTML`,
  `Backup JSON`; `Keyboard shortcuts` unchanged). Visible spans have explicit
  whitespace text nodes (`{' '}`) so axe's visible-text tokenizer and assistive
  tech read label and meta separately; unconfigured Sync menu meta is `Off`
  instead of repeating `Sync`. Covered by `a11y.test.tsx` and live axe audit
  (0 violations); evidence/budget status is in
  `docs/performance-a11y-evidence.md`.
- **Hosted offline cache + snapshot sync (v0.37.0, ADR 0023, lazy):**
  `src/data/hostedOfflineBackend.ts` wraps the durable browser snapshot engine
  in a separate IndexedDB database `ularis-hosted-cache` (never mixed with
  static `ularis-browser`). Hosted mutations save locally first, return
  immediately, and schedule a 350 ms debounced `POST /api/v1/sync` with the
  stored Bearer token; the server's canonical schema-v8 LWW merge response is
  imported back into the local snapshot. A lock + version guard skips stale
  responses when a local edit landed mid-request and re-merges; failures keep
  local data and retry on online/focus/visibility/next edit. `Root.tsx` opens
  it after health/token checks (falling back to direct HTTP if IndexedDB/sync is
  unavailable) and reopens a saved copy when the server is unreachable via
  `ularis.hostedCache=ready`. `App` shows `Syncing…` / `Offline · saved here` /
  `Sync error` in a neutral badge while unsynced and refreshes live views on
  the `ularis-hosted-synced` event after remote merges. Backup export reads
  the local snapshot; restore requires connectivity and uses the existing
  `PUT /api/v1/backup` exact replace.
- **Browser-local IndexedDB backend (v0.31.0, ADR 0019, lazy; schema v8 since v1.0.0):**
  `src/data/browserLocalBackend.ts` implements mode `browser`: a serialized
  mutation queue works on a draft canonical schema-v8 snapshot and persists
  one JSON record into IndexedDB database `ularis-browser`, store `kv`, key
  `snapshot` (atomic `readwrite` transaction; failed writes leave in-memory
  state unchanged). It mirrors core/demo task, daily-note clear/revive,
  routine materialization/schedule editing/archive stats and year export
  behaviour; `importBackup`/startup accepts schemaVersion 8 (and upgrades
  v7/v6/v5/v4 by defaulting v8 scheduling metadata, empty projects/dependencies
  + null/false task project fields, routine `endDate` null, and `waitingOn`
  empty), validates UUID/date/timestamp/weekday/duplicate/baseline/cost/lag
  rules, title/notes/waiting-on/project/body limits
  and active-note rules before replacing all data, and `resolveDayTag` can
  resolve imported tags
  for `?tag=` links. `Root.tsx` lazy-imports it only when browser-local mode
  is chosen (`?local=1`, saved `ularis.storageMode=browser`, or the
  "Use this browser only" button on the unreachable-server gate);
  `?local=0` clears the preference. Tauri ignores the browser pref; `?demo=1`
  stays the in-memory demo. Browser-local data is per browser profile/origin
  (clearing site data erases it unless backed up), has no automatic backup
  status, no browser-to-server sync yet, and no desktop tag-provisioning UI.
- **Backup/sync compatibility fixtures & policy (v0.26.0, updated v0.33.0/
  v0.41.0/v0.42.0/v1.0.0):** the portable snapshot format
  (`SYNC_SCHEMA_VERSION = 8`) keeps checked-in `backup-v4.json`,
  `backup-v5.json`, `backup-v6.json`, `backup-v7.json`, and `backup-v8.json`
  fixtures under `crates/core/tests/fixtures/`, all exercised by
  `crates/core/tests/backup_compat.rs` (v4/v5/v6/v7→v8 upgrades, exact v8
  restore round-trip, active/tombstone/project/dependency/milestone/calendar/
  metadata/baseline coverage, atomic rejection, and duplicate active dependency
  edge collapse). Older snapshots upgrade losslessly: v7 adds v8 scheduling
  defaults (keeps project rows), v6 adds empty projects/dependencies +
  null/false task project fields, v5 also defaults routine `endDate` null, v4
  also defaults `waitingOn` empty. `docs/backup-compatibility.md` records required
  migration/rejection tests, conversions, sync-peer update warnings and
  deprecation rules before any future schema bump.
- **Automatic rolling local backups (v0.25.0, desktop):** after `Database::open`
  succeeds in Tauri `setup`, `create_rolling_backup` writes/refreshes
  `<app data>/backups/ularis-auto-YYYY-MM-DD.json` using
  `Database::export_sync_snapshot` (same schema v8 as manual backup, v7/v6/v5/v4
  auto backups upgrade). It uses
  `write_private_file` (0600 Unix), logs failures without blocking startup, and
  prunes only canonical automatic files to the newest 7 days; manual/unrelated
  files are never touched. `get_backup_status` scans metadata for
  `TaskBackend.getBackupStatus` (HTTP/demo/browser return `null`); `BackupDialog`
  shows latest date/count/folder and can restore an automatic file via the
  existing file picker. A non-canonical date is rejected.
- **Portable JSON backup & restore (v0.23.0, lazy):** `features/backup/BackupDialog.tsx`
  uses `TaskBackend.exportBackup`/`importBackup` to download/restore the core
  `SyncSnapshot` JSON (schemaVersion 8, v7/v6/v5/v4 accepted/upgraded: tasks
  incl. project/parent/end/milestone/assignee/cost/baseline/notes/waiting-on/
  tombstones, daily notes, routines, day tags, projects incl. working calendar/
  currency/baseline timestamp, typed/lagged project dependencies). Core
  `Database::restore_sync_snapshot` validates rows + schema version then
  atomically replaces all snapshot tables (invalid/mismatched backups leave data
  untouched). Server exposes protected `GET`/`PUT /api/v1/backup` (Bearer auth
  + 4 MiB limit); desktop Tauri exposes `export_backup`/`import_backup`;
  browser-local uses its own validated schema-v8 snapshot store + backup dialog
  copy; demo only hides/rejects it.
  After restore App refreshes today's tasks/heatmap, routines, past day, and
  the day note. Backups are plain JSON user data (no tokens/sync settings).
- **Share progress card (v0.21.0, lazy):** `features/share/shareCard.ts` builds
  a privacy-safe SVG and standalone HTML page in Ularis's rounded widget layout
  (brand, year heatmap with schedule dots, completed tasks, active days,
  longest streak, routine count; optional escaped display name/tagline/link;
  no task titles/notes/routine names; http/https links only).
  `ShareCardDialog.tsx` is lazy-loaded from `App.tsx` via the Settings menu
  (`Settings -> Share card` in desktop + browser/PWA), fetches the year export
  + routine heatmaps, previews the SVG, and downloads `ularis-YYYY-progress-card.svg`
  or `.html` through `downloadTextFile`.
- **Built-in desktop Phone host (ADR 0013, Tauri only):** desktop header has a
  desktop-only **Phone** pill (disabled while busy, `aria-pressed`) that starts
  an embedded token-protected Axum PWA/API server (`ularis-server` router) on
  the first free port 4173–4182 bound to `0.0.0.0` using a separate SQLite
  connection to the same DB and `web/` PWA assets beside the executable (dev
  fallback `apps/ui/dist`). A persistent token lives in app data
  (`phone-host-token.txt`): new files get a v1.3.0 7-word lowercase passphrase
  from a fixed 256-word list (56 bits, OS UUIDv4 bytes; `passphrase.rs`), while
  existing tokens (including legacy 64-hex) stay valid until explicit
  `rotate_phone_host_token` / **New passphrase**; URLs probe Tailscale route
  then LAN, then localhost. The modal dialog shows locally rendered QR codes
  for phone-reachable URLs (v1.2.0 `render_phone_url_qr`; address only, no
  query/fragment/userinfo so the token never enters the QR), URLs/token
  (select-all + Copy + **New passphrase**), Stop phone access (graceful
  shutdown/port close), and Close. The phone token gate normalizes all-letter
  multi-word input to lowercase hyphen-separated passphrases, leaves
  hex/opaque tokens unchanged, and offers Show/Hide. Browser/PWA never renders Phone access/Day tags/Sync menu items or the
  Phone/Tags/Sync dialogs (its Settings menu offers Year overview and Share
  card); standalone
  `npm run host:pwa` builds UI + release server and hosts on Windows/Linux with
  the same paths.
- **Relative-base hosting (ADR 0011):** Vite `base:'./'`, relative
  index/manifest links/icons, scope-relative service worker (`ularis-shell-v2`,
  scoped API exclusion), relative SW registration, and
  `apiBaseForBaseUri(document.baseURI)` let one production build run at `/`,
  `/ularis/` behind a stripping proxy, or in Tauri; deploy templates in
  `deploy/`.
- **Tasks tab:** per-routine consistency cards (schedule label
  `Daily/Weekdays/Weekends/Mon, Wed, Fri`, all-time %, Last 30 days,
  Current/Best streak of consecutive scheduled occurrences, full-year binary
  mini heatmap, inline rename, two-step archive confirmation, add-recurring-task
  input with compact 7-button weekday picker defaulting to daily, and an
  **Edit schedule** inline weekday picker on active cards since v0.28.0
  (ADR 0016: core `set_routine_weekdays`, stale open occurrences removed,
  today's occurrence materialized when newly due, completed history kept, no
  schema bump)) backed by routine data keyed by year/today (ADR 0004/0009).
  Overview also uses the
  routine day flags for schedule markers; toggling a routine occurrence
  refreshes the board.
- Keyboard-accessible heatmap: 365+ day buttons with roving tabindex, arrow /
  Home / End navigation, one custom hover/focus tooltip, screen-reader
  instructions and today/selected markers. Adaptive levels relative to the
  year's peak (floor 8).
- Track the local day with `useToday` so midnight rollover refreshes Today's
  tasks, note, and heatmap highlight without losing focus.
- Keep all rendering logic for desktop and web in one place.
- Talk to the core only through `TaskBackend` (`src/data/types.ts`). Runtime
  selection lives in `src/data/backend.ts` for synchronous transports (Tauri,
  hosted HTTP) and lazy-loads offline transports in `Root.tsx`:
  - Tauri window → `tauriBackend.ts` (`invoke` commands in Rust);
  - Vite dev or `?demo=1` → lazy-loaded `demoBackend.ts` (via
    `shouldUseDemoBackend`), a clearly badged in-memory "Demo · not saved"
    transport (mirrors tasks, notes, routines, adaptive summaries);
  - production browser/PWA with a server → lazy `hostedOfflineBackend.ts`
    wrapping the local snapshot engine and syncing via `httpBackend.ts`
    (same-origin `/api/v1` fetch with bearer token header when stored), gated
    by `Root.tsx`'s token/unreachable screen (`health` probe → `auth/check` →
    initial merge → mount app; stale tokens validated and cleared). Direct
    `httpBackend.ts` remains the fallback if offline storage/sync setup is
    unavailable;
  - static browser-local mode → lazy-imported `browserLocalBackend.ts`
    (IndexedDB schema-v8 snapshot upgrading v7/v6/v5/v4; selected by `?local=1`, saved
    `ularis.storageMode=browser`, or explicit **Use this browser only**
    choice; badged **Browser only**; JSON backup/restore available).
- Components never run SQL and never call `invoke`/`fetch` directly.
- Register `/sw.js` in production non-Tauri builds only; the service worker
  caches the app shell/static assets and never caches `/api/*` (see §3.4).

Key files:

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Layout, Overview/Tasks tabs, follow-today / picked-date / year / persisted `heatmapSize`+`panelOpen` state, adaptive peak merge; composes heatmap + Day panel or ConsistencyBoard; desktop frame/header drag region/window-controls/resize-handle integration; asks shell for open/compact sizes |
| `src/Root.tsx` | Runtime entry: Tauri immediate mount; production browser HTTP token gate (health probe, token entry/validation, stale-token clearing, unreachable retry + explicit **Use this browser only** choice; v0.38.0 live status copy, error Try-again autofocus, token description ids); lazy loading for demo (`?demo=1`/Vite dev, `opening-demo`/retryable `demo-error`), hosted offline cache (`opening-hosted`, cached reopen `opening-offline`, direct-HTTP fallback), and browser-local IndexedDB mode (`?local=1`/stored preference), then `<App backend={...} />` |
| `src/main.tsx` | React mount, synchronous Tauri `desktop-shell` class + production browser-only service-worker registration |
| `src/features/layout/layoutPreference.ts` | Validated localStorage `ularis.layout` load/save/parse helpers (Large+panel default/fallback) |
| `src/data/desktopWindow.ts` | Tauri-only window API wrappers (minimize, toggle maximize+isMaximized, close, startResizeDragging, onResized subscription, setAlwaysOnTop+isAlwaysOnTop); safe no-ops/null outside Tauri |
| `src/features/window/alwaysOnTopPreference.ts` | Validated WebView2 localStorage `ularis.alwaysOnTop` load/save helpers (default Off, blocked-storage safe) for the desktop pin toggle (v0.34.0, ADR 0022) |
| `src/data/desktopHost.ts` | Tauri-only embedded Phone host command wrappers (`get_phone_host_status`, `start_phone_host`, `stop_phone_host`, `render_phone_url_qr`) plus pure reachable-URL/QR helpers; no-ops outside Tauri (ADR 0013, v1.2.0) |
| `src/data/desktopSync.ts` | Tauri-only desktop sync command wrappers (`get_sync_info`, `save_sync_settings`, `sync_now`, `auto_sync`); no-ops outside Tauri; Sync settings item lives in desktop header Settings menu (browser/PWA hidden) (ADR 0014) |
| `src/data/desktopTags.ts` | Tauri-only physical day tag management/QR wrappers (`list_day_tags`, `create_day_tag`, `rename_day_tag`, `assign_day_tag`, `delete_day_tag`, `render_day_tag_qr`); no-ops outside Tauri; Day tags item lives in desktop header Settings menu (browser/PWA hidden) (ADR 0015) |
| `src/features/tags/TagsDialog.tsx`, `tagSheet.ts` | Lazy-loaded desktop day-tag provisioning dialog (create/rename/assign/delete, scan/open field, base URL, printable escaped QR/NFC sheet) and tag scan/URL/QR sheet helpers (ADR 0015) |
| `src/features/window/DesktopFrame.tsx` | `DesktopWindowControls` (header pill group: Minimize / Maximize↔Restore / Close) and `DesktopResizeHandles` presentational components |
| `src/features/heatmap/ContributionHeatmap.tsx` | Memoised keyboard heatmap, delegated events, roving tabindex, custom tooltip, `size` prop + fitted `--cell`/`--gap` via layout effect/ResizeObserver |
| `src/features/heatmap/heatmap.ts` | Pure adaptive scoring (`heatScale`, `levelForCompleted`, `buildHeatmapWeeks(..., yearPeak)`), auto-fit geometry (`fitHeatmapMetrics`, `HeatmapSize`)/calendar helpers, weekday names, day arithmetic |
| `src/features/routines/ConsistencyBoard.tsx` | Tasks board: add input + 24 px weekday picker, schedule meta cards, inline rename, v0.28 inline Edit schedule weekday picker (Save/Cancel/Escape, zero-day guard), two-step archive confirm; v0.38.0 focus returns to rename/schedule/archive actions and focuses Cancel on confirm / archived heading after archive |
| `src/features/routines/RoutineHeatmap.tsx` | Non-interactive per-routine year grid (`role="img"` summary + per-cell titles; responsive fit) |
| `src/features/routines/schedule.ts` | Pure ISO weekday helpers: options, toggle, schedule labels (`Daily`/`Weekdays`/`Weekends`/list), accessible names |
| `src/features/export/builders.ts`, `download.ts` | Pure task/day Markdown + self-contained printable HTML year overview + Tasks CSV builders (escaping/safe filenames/CSV formula guards; lazy-loaded chunk since v0.22.0) and Blob/anchor download helper (ADR 0010) |
| `src/features/share/shareCard.ts`, `ShareCardDialog.tsx` | v0.21.0 lazy share progress card: privacy-safe SVG/standalone HTML builder in original widget layout (optional name/tagline/link, http/https link sanitization) and Settings → Share card dialog |
| `src/features/backup/BackupDialog.tsx` | v0.23.0 lazy portable JSON backup/restore dialog (`Settings -> Backup`); downloads full backup, reads/validates selected JSON file, explicit restore confirmation, error/status messaging; hidden in demo. v0.25.0 calls `getBackupStatus` and shows automatic backup folder/latest/count when desktop |
| `src/features/help/ShortcutsDialog.tsx` | v0.24.0 lazy **Keyboard shortcuts** sheet opened by `?` or Settings -> Shortcuts; lists global keys + heatmap grid keys; Escape/backdrop/Close closes |
| `apps/desktop/src-tauri/src/lib.rs` automatic backup helpers | v0.25.0 `create_rolling_backup`/`backup_status`/`get_backup_status` (7 daily JSON copies, same safe snapshot schema, canonical-name pruning, 0600 Unix permissions, launch best-effort); local scripts `clean-debug.mjs`, `check-bundle-budget.mjs`, `audit-deps.mjs`, `bump-version.mjs`, `verify-release-artifacts.mjs` preserve release deliverables and enforce maintenance gates (v0.25.0-v0.26.0) |
| `src/features/routines/useRoutineData.ts` | Keyed routine board loading (used on both tabs; `enabled` guard kept) + create (weekdays)/rename/archive/updateSchedule (v0.28, passes caller today)/reload/refresh |
| `src/features/tasks/DayPanel.tsx` | Today view (quick-add + `Day` future-date row, task rows, inline **title + optional task notes** edit form v0.22.0, delete + Undo, restored "Task restored." status v0.36.0, Move arrow for one-off tasks, routine `Routine` badge without per-copy edit/delete) and day detail (past completion checkboxes + Move arrow for one-off tasks; future read-only); `autoFocusQuickAdd` control; clearer empty guidance; v0.38.0 focus return for edit/delete/Undo/restore and polite quick-add announcement |
| `src/features/tasks/MoveTaskDialog.tsx` | Lazy-loaded **Move task** modal (M4.5 phase 2): new-day date input `min=today`, defaults today for past/tomorrow for today/today for future, inline validation/errors, busy guard, preserves title/notes/completion |
| `src/features/tasks/useTaskData.ts` | Today's tasks + summaries, optimistic mutations, rollback, Undo timer, restore notice timer/retry guard (v0.36.0), merge-on-refresh, `addTask(title, taskDate)` only inserts into today's list when `taskDate === today`, `refreshTasks` after routine changes |
| `src/features/tasks/usePastDayTasks.ts` | Keyed read-only task fetch for a selected non-today day |
| `src/features/tasks/useDayNote.ts` | Note load/autosave (500 ms debounce), serialized saves, flush/retry/clear |
| `src/features/notes/DayNoteEditor.tsx` | Collapsible "Daily note" row, textarea, status/retry, collapsed preview |
| `src/features/time/dayRollover.ts`, `useToday.ts` | DST-safe midnight helpers and focus/visibility-aware day tracking |
| `src/data/types.ts` | `Task`, `DaySummary`, `DayNote`, `Routine` (incl. `weekdays` ISO 1–7), `RoutineDay`, `RoutineStats`, `RoutineHeatmap`, `YearExport`, `HostedSyncInfo`, `TaskBackend` (incl. `getYearExport`, `transferTask`, day-tag resolution, optional hosted sync hooks), `DAY_NOTE_MAX_CHARS`, `TASK_NOTES_MAX_CHARS` |
| `src/data/tauriBackend.ts` | Desktop IPC adapter (tasks incl. `transferTask`, summaries, notes, routines, panel toggle) + runtime detection |
| `src/data/httpBackend.ts` | Hosted HTTP adapter (relative API prefix via `apiBaseForBaseUri`, `/api/v1` at root or `/ularis/api/v1` at a subpath), token localStorage helpers, auth probe/check, error normalisation |
| `src/data/hostedOfflineBackend.ts` | Lazy hosted offline cache wrapper (mode `http`): separate `ularis-hosted-cache` IndexedDB snapshot, local-first mutations, debounced `POST /api/v1/sync` merge, in-flight edit guard, offline reopen/online-focus retry, status subscription, online-only backup restore (v0.37.0, ADR 0023) |
| `src/data/demoBackend.ts` | Lazy-loaded in-memory browser-demo/test adapter (loaded on demand by `Root`): tasks, notes clear/revive, weekday-aware routine materialization/consistency, adaptive summaries; shares `backendHelpers.ts` + `sortTasks` |
| `src/data/browserLocalBackend.ts` | Lazy browser-local IndexedDB `TaskBackend` (mode `browser`): schema-v8 snapshot store/validation/backup (v7/v6/v5/v4 upgrade), serialized mutation queue, task/note/waiting-on/routine/project/settings/baseline/dependency/summary/year-export/day-tag-resolve behaviour; shares `backendHelpers.ts` + `projectHelpers.ts` |
| `src/data/projectHelpers.ts` | Lazy shared pure project rules for demo/browser-local: working-day calendar, typed dependency solver, parent date/progress roll-up, critical path, metadata validation |
| `src/data/browserMode.ts` | Browser-local preference helpers, `?demo` detection, and `ularis.hostedCache=ready` marker for hosted offline-copy reopening: `?local=1`/`?local=0` precedence + remembered `ularis.storageMode=browser` (safe when storage blocked) |
| `src/features/a11y/modalFocus.ts` | Shared modal focus hook (data-autofocus focus-in, Tab trap, Escape unless busy, trigger captured before focus moves + fallback restore) used by every dialog (v0.32.0/v0.38.0, ADR 0020/0024) |
| `src/data/backend.ts` | Synchronous transport selection (Tauri/HTTP), `hasDemoRequest`/`shouldUseDemoBackend` detection, shared error/type exports |
| `src/data/backendHelpers.ts` | Shared pure helpers for offline transports: validation, ISO weekday scheduling, routine consistency formulas, `toDayNote`/`toRoutine` projectors (v0.35.0) |
| `src/data/errors.ts` | `BackendError` + user-safe error normalisation |
| `src/styles.css` | Design tokens, layout, desktop widget card frame/header drag/window-control pill/resize handles/maximized, size toggle, tabs/consistency board, tooltip, note editor, token gate, touch/coarse-pointer + phone rules |
| `public/manifest.webmanifest`, `sw.js`, `offline.html`, `icons/` | PWA manifest, app-shell service worker, offline fallback page, 192/512 PNG icons |
| `src/**/*.test.ts(x)`, `src/a11y.test.tsx` | **232 tests across 24 files** (helpers incl. fit metrics/layout preference/legacy-key migration/always-on-top preference/export builders incl. CSV/download/base path/waiting-on, hooks, heatmap component sizing + schedule marker, backend HTTP/demo/browser-local incl. IndexedDB snapshot persistence/v4→v5 fixture upgrade/v5 validation/rollback/concurrency/routine schedule + browser mode preference, Root token gate + passphrase spaces/case + Show/Hide + lazy demo load/retry + hosted offline cache/fallback + browser-local choice/lazy selection, hostedOfflineBackend tests (initial pull, offline write/reconnect, failure retry, in-flight edit protection, backup restore), modal focus contract (`modalFocus.test.tsx`: focus/trap/restore/fallback/busy Escape/data-autofocus), inline/routine focus & quick-add announcement (`focusReturn.test.tsx`), DesktopFrame, desktopHost Phone QR helpers, App flows incl. size/layout persistence/desktop shell/browser-only badge/Always on top restore+toggle/refusal/phone access QR/loopback hint/passphrase rotation/weekday picker/schedule edit/future task date/waiting-on edit/chip/filter/export downloads/CSV/backup/share/shortcuts/scanned tag deep link & past-day completion/one-off task move/delete-Undo restore notice + failure retry/empty hints, SyncControls manual/validation/auto-sync, tag sheet/dialog/QR/legacy-key tests, 5 axe scans incl. desktop Settings menu accessible-name/label-in-name + Backup modal focus/Escape test) |

The M0 preview fixture (`src/data/preview.ts`) and its "Preview data" badge
were removed in M1; no placeholder data ships in the app.

> **Filename warning:** the grid component is `ContributionHeatmap.tsx`, not
> `Heatmap.tsx`. A file called `Heatmap.tsx` next to `heatmap.ts` differs only in
> case and breaks TypeScript on Windows/macOS. Keep filenames unique ignoring
> case.

### 3.2 `apps/desktop` — standalone Tauri shell

| Item | Value |
| --- | --- |
| Stack | Tauri 2.13 (Rust), WebView2 on Windows, WebKitGTK on Linux |
| Window | Frameless transparent rounded widget window (`decorations:false`, `transparent:true`, `shadow:false`): **1164 × 444** logical default with Day panel open; **844 × 328** when panel hidden or heatmap Compact; min **384 × 324**, resizable. Card is 1140×420 / 820×304 with a 12 px transparent margin only (header is the drag row with integrated window controls; no title rail/notches). |
| Local data | `ularis.db` in the OS app-data folder for `com.ularis.desktop`; layout preference in WebView2 localStorage (`ularis.layout`) |
| UI permissions | `core:default` plus exactly seven core window actions: `allow-start-dragging`, `allow-start-resize-dragging`, `allow-minimize`, `allow-toggle-maximize`, `allow-close` for the custom frame, and `allow-set-always-on-top`/`allow-is-always-on-top` for the Settings Always on top pin toggle (v0.34.0, ADR 0022). No fs/shell/network/plugin permissions. |

Current startup flow (M3.6):

1. Tauri creates the frameless transparent main window (1164 × 444 logical
   default, `decorations:false`, `transparent:true`, `shadow:false`) and loads
   the embedded `apps/ui/dist`.
2. `setup` resolves the app-data directory, creates it, and opens
   `ularis.db` through `ularis_core::Database::open`, which runs migrations.
3. The connection is stored in Tauri managed state as `AppState { db:
   Mutex<Database> }` and lives for the whole app session. If opening or
   migrating fails, startup stops before a broken window is shown.
4. `main.tsx` adds `html.desktop-shell` before React paints; `App` reads
   `ularis.layout`; if stored layout is Compact or panel-hidden it asks
   `set_task_panel_open(false)` once to restore the 844 × 328 window; Large +
   panel-open uses the launch default directly.

Commands exposed to the UI (all thin wrappers over `ularis_core::Database`):

| Command (JS arg names) | Core call | Notes |
| --- | --- | --- |
| `list_tasks({ date })` | `list_tasks(NaiveDate)` | Active tasks for a local day, oldest first |
| `create_task({ title, notes, taskDate })` | `create_task` | Returns the new task with UUIDv7 + timestamps |
| `update_task({ id, title, notes, waitingOn })` | `update_task` | `notes: null` / omitted `waitingOn` preserve existing values; `waitingOn: ""` clears waiting-on |
| `toggle_task({ id })` | `toggle_task` | Returns task with new `completedAt` |
| `transfer_task({ id, taskDate })` | `transfer_task(NaiveDate)` | Moves a one-off task to another local day (M4.5 phase 2); same-date no-op; routine occurrences rejected validation; preserves notes/completion/created and bumps `updated_at` |
| `delete_task({ id })` | `delete_task` | Soft delete (tombstone kept) |
| `restore_task({ id })` | `restore_task` | Undo a soft delete |
| `list_day_summaries({ year })` | `list_day_summaries(i32)` | Grouped completed counts + adaptive heat levels |
| `get_day_note({ date })` | `get_day_note(NaiveDate)` | Active note for the day, or `null` |
| `save_day_note({ date, body })` | `save_day_note(NaiveDate, &str)` | Upsert (or clear/wipe when blank); returns the stored note or `null` |
| `list_routine_heatmaps({ year, today })` | `list_routine_heatmaps` | Per-routine year grids + consistency stats |
| `create_routine({ title, startDate, weekdays? })` | `create_routine_with_weekdays` / `create_routine` | Creates recurring routine on optional ISO weekdays (omit = daily) + materializes start day if scheduled |
| `get_year_export({ year })` | `get_year_export` | Read-only active tasks + daily notes for the year, chronological (M3.8; no new permission) |
| `get_phone_host_status()` / `start_phone_host()` / `stop_phone_host()` / `rotate_phone_host_token()` | embedded `ularis-server` router + `passphrase.rs` | Phone host status/start (free port 4173–4182, token auth, Tailscale/LAN/localhost URLs) / graceful stop / v1.3.0 rotate to a fresh 7-word passphrase + stop running host (M3.9 ADR 0013; no new JS capability permission) |
| `render_phone_url_qr({ url })` | `tags.rs` local `qrcode` SVG | v1.2.0 desktop Phone access QR: plain http(s) address only (no userinfo/query/fragment; token never in QR), rendered locally for `data:` image preview |
| `get_sync_info()` / `save_sync_settings({ serverUrl, token, deviceName })` / `sync_now()` / `auto_sync()` | `sync.rs` + `ularis_core` merge + Rust `reqwest` `POST {server}/api/v1/sync` | Desktop-only sync settings/status; auto/manual both always POST+merge so remote-only phone additions are pulled (ADR 0014 amendment) (`sync-settings.json`, URL/token/device validation, pending fingerprint), full-snapshot merge with Bearer token/20 s rustls timeout/no redirects, calm offline/error outcomes; no new JS capability permission (M4 ADR 0014) |
| `check_for_updates()` / `install_update()` | `tauri-plugin-updater` Rust API + signed GitHub Releases `latest.json` | Desktop-only v1.1.0 (ADR 0029): returns only version/notes/date + portable flag; install verifies Tauri update signature and never runs without user confirmation; no direct plugin permission in capabilities |
| `list_day_tags()` / `get_day_tag({ id })` / `create_day_tag({ label, assignedDate })` / `rename_day_tag` / `assign_day_tag` / `delete_day_tag` / `render_day_tag_qr({ tagId, baseUrl })` | `ularis_core` day tag repo + `tags.rs` local `qrcode` SVG | Desktop physical day tag provisioning/resolve (`?tag=` deep link uses backend `resolveDayTag`; local QR SVG from validated URL; no task/token/date in tag payload); desktop-only management, resolution works via local backend/HTTP route after auth (M4.5 ADR 0015) |
| `rename_routine({ id, title })` | `rename_routine` | Updates routine + active occurrences |
| `update_routine_schedule({ id, weekdays, today })` | `set_routine_weekdays` | Replaces routine weekdays (validates, rejects archived, syncs open occurrences/today; no schema change; v0.28.0) |
| `archive_routine({ id, onDate })` | `archive_routine` | Permanently stops schedule from `onDate` |
| `set_task_panel_open({ open })` | window API | Resizes to 1164 × 444 (open) or 844 × 328 (closed) outer logical widget window |

`list_tasks` uses `Database::list_day_tasks(date)` so listing a day
materializes that day's routine occurrences before returning active tasks; the
Tasks tab asks the shell to widen while open and restores the panel-derived
width on return.

`CommandError { code, message }` is returned to JS on failure. Validation and
not-found messages are user-facing; database/corruption/migration errors are
logged to stderr and replaced with one generic "not saved" message so internal
paths or SQL details never reach the UI. `parse_date` / `parse_task_id` reject
malformed transport values before calling core.

> Window sizes are defined in two places that must stay in sync:
> `WINDOW_COMPACT = (844.0, 328.0)` / `WINDOW_WITH_PANEL = (1164.0, 444.0)` in
> `apps/desktop/src-tauri/src/lib.rs` and the default `width`/`height` (plus
> min sizes) in `tauri.conf.json`, together with the CSS widget margin (12 px)
> and card padding/gap in `styles.css`. Browser/PWA layout is unaffected.

Security posture:

- `capabilities/default.json` grants `core:default` plus seven narrow core
  window permissions: `start-dragging`, `start-resize-dragging`, `minimize`,
  `toggle-maximize`, `close` for the header window controls/resize handles and
  `set-always-on-top`, `is-always-on-top` for the desktop Always on top pin
  toggle (v0.34.0, ADR 0022), all scoped to the `main` window. No filesystem,
  shell, network, or plugin permissions; desktop
  sync networking lives in Rust `reqwest` behind thin Tauri commands
  (`sync.rs`, owner-approved ADR 0014), and QR generation lives in local Rust
  `qrcode` (`tags.rs`, ADR 0015), not in JS capabilities. Window wrappers
  in `desktopWindow.ts` no-op outside Tauri and catch failures. Add permissions
  only when a feature truly needs them (ADR 0008).
- Production CSP (`app.security.csp`) allows only self-hosted assets, Tauri IPC
  (`ipc:` / `http://ipc.localhost`), and inline styles (needed for grid
  positioning). `devCsp` is looser because Vite injects an inline React Refresh
  script during development; it is not used in release builds.
- Icons are generated from `apps/desktop/app-icon.svg` with `tauri icon`.

The window toggle is cosmetic: if `set_task_panel_open` fails, the panel still
opens/closes in the current window (documented in ADR 0002). URL/file access
stays out of the UI's reach; adding desktop features never means widening the
capability list unless an ADR justifies it.

### 3.3 `crates/core` — shared domain + storage

Everything that must behave identically on desktop and server lives here.

| Module | Responsibility |
| --- | --- |
| `domain::Task` | Task shape: UUID, title, notes, local `taskDate`, optional project/parent/end date/milestone fields, project assignee/cost/baseline fields, UTC timestamps |
| `domain::DaySummary` | One heatmap square: date, completed count, heat level |
| `domain::DayNote` | One local date's note: `date`, `body`, UTC timestamps |
| `domain::Routine`, `RoutineDay`, `RoutineStats`, `RoutineHeatmap` | Recurring task definition with `weekdays` ISO 1–7 + mask helpers, per-day scheduled/completed flags, consistency stats, year grid + routine |
| `domain::DayTag` | Physical day tag shape: opaque UUIDv7 ID, optional label, optional assigned local day, timestamps/tombstone (ADR 0015) |
| `domain::Project`, `ProjectDependency`, `DependencyType`, `ProjectSummary`, `ProjectDetail`, `WorkCalendar` | Project record (working weekdays/non-working dates/currency/baseline timestamp), typed/lagged dependency, progress summary/detail with critical IDs, working-day calendar helpers and derived critical path (ADR 0027 + 0028) |
| `domain::{SyncTask, SyncNote, SyncRoutine, SyncDayTag, SyncProject, SyncProjectDependency, SyncSnapshot}` | M4 full-row sync wire types incl. `deleted_at` tombstones, `schemaVersion` (`SYNC_SCHEMA_VERSION = 8`, accepts/upgrades v7/v6/v5/v4), task `waitingOn` + project/parent/end/milestone/assignee/cost/baseline fields, projects incl. working calendar/currency/baseline timestamp, typed/lagged dependencies, canonical sorted ordering, camelCase JSON (ADR 0014 + 0015 + 0021 + 0027 + 0028) |
| `heatmap` | Adaptive scoring `heat_scale(year_peak) = max(peak, 8)` and `heat_level_for(completed, year_peak)` → 0..4 |
| `validation` | `validate_title`/`validate_project_title` (trim, 1–200), `validate_notes` (≤4000), `validate_waiting_on` (≤120), `validate_assignee` (≤80), `validate_currency` (≤12), `validate_cost_cents` (0..1e12), `validate_lag_days` (0..3650), `validate_day_note_body` (≤10,000 preserved) |
| `storage::Database` | Opens SQLite, enables foreign keys/busy timeout, migrates |
| `storage::migrations` | Forward-only embedded SQL migrations via `PRAGMA user_version` (0001 tasks/notes, 0002 routines/`tasks.routine_id`, 0003 `routines.weekdays_mask` default 127, 0004 `day_tags`, 0005 `tasks.waiting_on`, 0006 `routines.end_date`, 0007 `projects`/`project_dependencies` + task `project_id`/`parent_task_id`/`end_date`/`is_milestone`, 0008 project working calendar/currency/baseline + task assignee/cost/baseline + dependency type/lag) |
| `storage::codec` | Shared SQLite date (`YYYY-MM-DD`) and UTC timestamp (ms RFC 3339) encoding |
| `storage::task_repo` | Task CRUD, soft delete/restore, toggle, one-off transfer between dates (routine occurrences rejected; project tasks rejected), project-task parent roll-up/toggle/delete-detach, yearly adaptive summaries |
| `storage::day_note_repo` | `get_day_note`, `save_day_note` upsert + soft-delete clear/revive |
| `storage::routine_repo` | Routine create/rename/archive/list, weekday-aware idempotent materialization, `list_day_tasks`, per-routine heatmaps/stats (scheduled-occurrence streaks) |
| `storage::sync_repo` | M4 sync snapshot export (`export_sync_snapshot`) + deterministic symmetric LWW merge (`merge_sync_snapshot`, pure `merge_snapshots`), schema-version mismatch rejection, v4/v5/v6→v7 upgrades, validation/normalization, atomic table replacement, cross-device routine-occurrence collapse, duplicate active dependency-edge collapse, day-tag mappings/tombstones |
| `storage::project_repo` | Project CRUD/summary/detail, typed/lagged dependency validation/cycle rejection, working-calendar topological forward shift, parent completion/date roll-up, baseline save/clear, project/parent delete detach (ADR 0027 + 0028) |
| `storage::day_tag_repo` | Physical day tag CRUD (UUIDv7 opaque IDs, optional label ≤80/control-free, optional assigned date, rename/assign/unassign/soft-delete tombstones) (ADR 0015) |
| `error::CoreError` | Typed errors: database, migration, schema, validation, not-found, corrupt data |

Design rules:

- **SQLite is bundled** through `rusqlite` (`bundled` feature), so Windows and
  Linux builds do not depend on a system SQLite library.
- **Migrations are embedded** with `include_str!` and run in a transaction
  together with the version bump. A failed migration rolls back completely.
- **Newer databases are refused.** If `user_version` is higher than this build
  knows, `UnsupportedSchema` is returned rather than risking silent misreads.
- **All SQL stays in core.** Shells call `Database` methods and never receive a
  raw `rusqlite::Connection`.
- **Soft deletes** (`deleted_at`) and **client-generated UUIDv7 IDs** exist from
  day one so later sync can distinguish "deleted here" from "never existed" and
  create rows offline without ID collisions. `restore_task` clears `deleted_at`
  for the UI's Undo action.
- **Timestamps are millisecond-truncated before returning.** SQLite stores
  RFC 3339 strings with millisecond precision; truncating `Utc::now()` to match
  means the in-memory returned `Task` equals what is read back later.
- **Stable list order:** `list_tasks` orders by `created_at ASC, id ASC`.
  Completing a task never reorders it, so rows don't jump under the user's
  cursor. `update_task(id, title, None, None)` preserves notes and waiting-on.
- **Year summaries count by owning day:** `list_day_summaries(year)` groups
  completed, non-deleted tasks by `task_date`; quiet days are omitted (UI fills
  zero-squares). Each day's `heatLevel` uses the year's peak with the 8-task
  floor (ADR 0004). Corrupt stored dates surface as `CoreError::CorruptData`
  rather than being dropped.
- **Routines materialize lazily:** `materialize_routine_tasks(date)` inserts one
  open task row per routine scheduled that day (`start_date <= date <
  archived_on`, `archived_on IS NULL` = active) inside a transaction using
  `INSERT OR IGNORE` against the partial unique index. `list_day_tasks(date)` =
  materialize + `list_tasks(date)`; the raw `list_tasks` stays pure. Archiving
  sets `archived_on` (exclusive), soft-deletes open occurrences on/after that
  date, keeps completed history, and is permanent. Stats (all-time %, current
  streak with today grace, best streak, rolling 30-day window) and 365/366-day
  grids are computed in core. `set_routine_weekdays(id, weekdays, today)`
  (v0.28.0, ADR 0016) validates non-empty weekdays, rejects archived routines,
  updates the existing `weekdays_mask` for the whole span, soft-deletes open
  occurrences not matching the new mask, keeps completed history, and
  materializes today when newly scheduled.
- **One active daily note per date:** `day_notes.date` is the primary key.
  `save_day_note` validates length (≤ 10,000 chars), preserves non-empty text
  exactly, and runs in a transaction. An empty/whitespace-only body **clears**
  the note: its row keeps a `deleted_at` tombstone and bumped `updated_at`, but
  `body` is wiped to `''` so cleared text does not linger in SQLite. Saving again
  revives that row (keeping `created_at`) with one
  `INSERT … ON CONFLICT(date) DO UPDATE … RETURNING` statement. Clearing a day
  with no note is a no-op and creates no row.

### 3.4 `crates/server` — self-hosted API + web/PWA host

| Item | Value |
| --- | --- |
| Stack | Axum 0.8, Tokio, tower-http, tracing, chrono, uuid (workspace crates) |
| Default bind | `127.0.0.1:4173` (loopback only without a token; non-loopback refuses to start unless `ULARIS_AUTH_TOKEN` is set) |
| Routes | `/api/v1/health` (public), `/auth/check`, `/tasks` GET/POST, `/tasks/{id}` PATCH/DELETE, `/tasks/{id}/toggle`, `/tasks/{id}/transfer`, `/tasks/{id}/restore`, `/days?year=`, `/notes/{date}` GET/PUT, `/routines` GET/POST (optional `weekdays`), `/routines/{id}` PATCH, `/routines/{id}/archive` POST, `/routines/{id}/schedule` PATCH (`{weekdays, today}`, v0.28.0), `/projects` GET/POST, `/projects/{id}` GET/PATCH/DELETE, `/projects/{id}/settings` PATCH, `/projects/{id}/baseline` POST/DELETE, `/projects/{id}/tasks` POST, `/projects/{id}/tasks/{task_id}` PATCH, `/projects/{id}/dependencies` POST, `/projects/{id}/dependencies/{dependency_id}` DELETE (v0.42-v1.0), `/export?year=` GET (year tasks+notes snapshot), `/day-tags` GET/POST, `/day-tags/{id}` GET resolve/PATCH/DELETE (M4.5 authenticated tag mapping), `/sync` POST (M4 schemaVersion 8 full-snapshot merge incl. tasks/project/scheduling/baseline fields, notes/waitingOn, routines, dayTags, projects incl. calendar/currency/baseline, typed/lagged projectDependencies, accepts/upgrades v7/v6/v5/v4), `/backup` GET/PUT (schemaVersion 8 snapshot, v7/v6/v5/v4 accepted/upgraded, 4 MiB limit); static UI/PWA hosting with SPA fallback; JSON 404 for unknown `/api/*` |
| Environment | `ULARIS_BIND`, `ULARIS_DB_PATH`, `ULARIS_WEB_DIR`, `ULARIS_AUTH_TOKEN`, `ULARIS_BACKUP_DIR`, `ULARIS_BACKUP_INTERVAL_HOURS` (default 24, 1-168), `ULARIS_BACKUP_KEEP` (default 7, 1-365), `RUST_LOG` |
| State / DB | `AppState { db: Arc<Mutex<Database>>, auth: AuthState }`; DB closures run in `tokio::task::spawn_blocking`; single serialized SQLite connection (no pool/WAL in M3; ADR 0005); optional background backup scheduler (`backup.rs`) clones the DB handle for blocking snapshot exports |
| Tests | 25 lib tests: integration tests (`tower::ServiceExt::oneshot`) covering auth, rate limit, Origin/Host guard, headers (CSP object-src/COOP/CORP), errors, body limit, tasks/notes/routines incl. weekday schedules + v0.28 rescheduling/archived rejection, one-off transfer (routine-occurrence rejection), project CRUD/settings/baseline/tasks/subtasks/milestones/typed dependencies/delete routes, year export snapshot, backup route auth/export/restore/validation, day-tag route CRUD/resolve/validation, sync snapshot merge/auth/large-body/validation/schema-mismatch; plus v0.29 server backup tests (config defaults/overrides/invalid, canonical filename parser, schema/private/permission/prune/refresh/zero-retention, scheduler startup + periodic writes) |

Request handling order and middleware:

1. `/api` is a nested router with `DefaultBodyLimit` 128 KiB on ordinary CRUD
   routes (the M4 `POST /api/v1/sync` subrouter carries its own 4 MiB limit),
   the `reject_cross_origin` Origin/Host guard (cross-site browser requests get
   JSON 403 `forbidden`; no-Origin CLI clients allowed), and `require_auth`
   (public `GET /api/v1/health`; every other API route requires
   `Authorization: Bearer <token>` when a token is configured; failure counter
   rate-limits to 429 after 10 failures per 60 s window, reset on success).
   Unknown API paths return JSON 404 `{code:"notFound",message:...}` so clients
   never parse HTML.
2. Everything else is served from `ULARIS_WEB_DIR` by `ServeDir`.
3. Missing files fall back to `index.html` with HTTP 200 so SPA routes survive
   refresh. `index.html`, `manifest.webmanifest`, `sw.js`, `offline.html`, and
   icons are served as static files.
4. `security_headers` middleware wraps all responses: strict CSP (self scripts,
   inline styles allowed for grid positioning, self connect/img/font/manifest/
   worker, `object-src 'none'`, `frame-ancestors 'none'`), nosniff, no-referrer,
   `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`,
   `Cross-Origin-Resource-Policy: same-origin`, Permissions-Policy, and
   `Cache-Control: no-store` on `/api`.

Server startup opens and migrates the database (an open/migration failure prints
the DB path + error + `docs/hosting.md (Backups and restore)` and exits 2),
refuses non-loopback binding without a token (exit code 2), validates token length (≥16 trimmed chars), then
binds and serves. Errors are always JSON `{code,message}` (malformed JSON,
missing/invalid query params, bad ids/dates, media type, oversized body 413,
unauthorized 401, rateLimited 429, forbidden 403, notFound 404, sanitized
internal 500). Secrets/tokens are never logged and CORS headers are never sent.
When `ULARIS_BACKUP_DIR` is set, startup validates `ULARIS_BACKUP_INTERVAL_HOURS`
/ `ULARIS_BACKUP_KEEP` (invalid values fail exit 2) and `start_backup_scheduler`
writes a complete schema-v8 JSON snapshot (`Database::export_sync_snapshot`)
immediately and every interval to `ularis-server-<UTC>.json` using private
temp+rename writes, canonical-only pruning and logged retries (failures never
stop the API; ADR 0017). See `docs/hosting.md` for systemd/Task Scheduler/
reverse proxy/VPN/backup/recovery operations and ADR 0005 for the security
decision record.

### 3.5 PWA assets and offline behaviour

- `apps/ui/public/manifest.webmanifest` (standalone, theme/background
  `#f2f5f1`, 192/512 icons incl. maskable) and `index.html` manifest/theme/
  apple-touch-icon links.
- `sw.js` is registered by `main.tsx` only when `import.meta.env.PROD` and not
  in Tauri. It pre-caches the shell/offline page, serves navigations
  network-first with cached `/index.html` fallback (then `offline.html` on a
  never-loaded device), caches same-origin static GET assets cache-first, and
  **never caches `/api/*`, non-GET, or cross-origin requests**.
- Offline reload shows the cached app shell and `Root`'s honest server-
  unreachable screen; task/note writes require connectivity. Phone PWA remains
  online-only (no local offline write queue); desktop sync handles offline
  desktop logging + retry through full snapshots.
- PWA install/service worker require HTTPS or localhost (`docs/hosting.md`).

### 3.6 Static app hub (`hub/`, v0.40.0, ADR 0025)

- **Canonical site:** `https://apps.nottco.com/`; Ularis at `/ularis/`.
- **Source:** `hub/index.html` (template with `{{SITE_URL}}`, `{{SITE_HOST}}`,
  `{{DONATION_BLOCK}}`), `hub/styles.css` (plain CSS), `hub/assets/`
  (favicon + screenshots), and `hub/site.json` (single config for canonical
  URL, optional donation URL, and app build outputs).
- **Build:** `scripts/build-hub.mjs` validates config, injects canonical/OG/
  donation markup, rejects unresolved tokens, clears `hub/dist/`, copies hub
  assets, and copies each configured app build into `hub/dist/<path>/`
  (currently `apps/ui/dist` -> `hub/dist/ularis/`). `hub/dist` is ignored by
  git. `npm run check` runs `node scripts/build-hub.mjs` + `npm run check:hub`.
- **Checks/runtime:** `scripts/check-hub.mjs` verifies canonical injection,
  local links/assets, app outputs, image alt/dimensions, one h1/landmarks,
  no scripts/inline handlers/remote assets, and the donation slot state.
  `scripts/serve-hub.mjs` is a loopback preview server (`npm run preview:hub`).
  The hub page ships **zero JavaScript**, no cookies/analytics/external fonts,
  and links to `./ularis/?local=1` / `./ularis/?demo=1`, docs, source, and
  GitHub Releases. Cloudflare Pages steps live in `docs/hub.md`.

### 3.7 Projects & focused timeline (`features/projects/`, v0.42.0-v1.0.0, ADR 0027 + 0028)

- **Lazy UI:** `ProjectsBoard.tsx` + pure `projects.ts` are a lazy chunk behind
  the third header tab (the Tasks `ConsistencyBoard` is lazy too); the
  timeline is original inline SVG geometry (no dependency) with role=img
  summary, bars/progress, milestone diamonds, typed dependency arrows,
  baseline bars, critical highlights, drag move/resize handles, Today line,
  month header/grid, and Week/Month zoom. A keyed `ProjectSettingsPanel` edits
  working weekdays, non-working dates, and currency without background detail
  refreshes clobbering drafts; Save/Update/Clear baseline controls live in the
  header.
- **Rules:** `storage/project_repo.rs` owns project CRUD/summary/detail,
  one-level subtasks, milestone validation, parent completion roll-up,
  FS/SS/FF/SF validation with 0-3650 working-day lag, cycle/duplicate/parent
  rejection, topological minimal forward shifting on the project working
  calendar, parent date auto-span, baseline save/clear, and derived critical
  paths. `task_repo` integrates parent date/completion roll-up on child
  toggle/create/delete/restore, detaches subtasks/dependencies on delete, and
  rejects transferring project tasks. `projectHelpers.ts` mirrors these rules
  for the lazy demo/browser-local backends.
- **Transport:** Tauri commands + Bearer HTTP routes `/api/v1/projects` (list/
  create), `/projects/{id}` (detail/rename/delete), `/projects/{id}/tasks`
  (create), `/projects/{id}/tasks/{task_id}` (edit),
  `/projects/{id}/dependencies` (add), `/projects/{id}/dependencies/{dependency_id}`
  (remove), `/projects/{id}/settings` (PATCH working calendar/currency),
  `/projects/{id}/baseline` (POST/DELETE); existing task toggle/delete/restore
  apply to project tasks. Sync/backup v8 adds scheduling/calendar/baseline/
  metadata fields, accepts/upgrades v7/v6/v5/v4, and collapses duplicate active
  dependency edges on merge.
- **Daily behavior:** project task rows appear on `task_date` in Today/day
  detail with a **Project** badge, hide the Move arrow, remain editable for
  title/notes/waiting-on, and count toward the same heatmap summaries.

### 3.8 Desktop updates, release automation, and accessibility hardening (v1.1.0, ADR 0029)

- **Updater architecture:** `apps/desktop/src-tauri` registers
  `tauri-plugin-updater 2.14.1` in `lib.rs` and exposes two Rust-only Tauri
  commands: `check_for_updates` (returns `{ currentVersion, portable, available:
  { version, notes, date } | null }`) and `install_update` (re-checks, downloads,
  verifies the pinned updater signature and installs after UI confirmation).
  The public key and endpoint
  `https://github.com/OopsieLazy/ularis/releases/latest/download/latest.json`
  live in `tauri.conf.json` (`bundle.createUpdaterArtifacts: true` +
  `plugins.updater`). No URLs/signatures reach the webview and no
  `updater:default` capability is granted. The updater never watches git
  commits; a `v*` tag workflow publishes the signed manifest per release.
- **UI updater:** `data/desktopUpdater.ts` wraps invoke/events;
  `features/updates/UpdateDialog.tsx` is a lazy chunk (1.89 KB gzip) with
  checking/up-to-date/available/error/progress/installed states, `role=status`
  and `role=alert`, native labelled progress, **Install update**/**Later**
  confirmation, portable-copy warning (disabled auto-install for `Ularis.exe`),
  and `Check GitHub Releases when Ularis starts` stored in
  `ularis.updates.autoCheck` (default on). Desktop Settings shows **Check for
  updates**; the startup effect is quiet offline and only opens the prompt when
  a newer release exists (never auto-downloads).
- **Release automation + signing:** public `.github/workflows/release.yml`
  verifies tag/version + full checks, builds Windows portable/NSIS and Linux
  `.deb`/AppImage + updater signatures, optionally imports a Windows PFX
  certificate secret, verifies artifacts (`--require-signed` when certificate
  present), generates `latest.json` + CHANGELOG release notes
  (`scripts/generate-updater-manifest.mjs`), and publishes the GitHub Release.
  `scripts/windows-signing.mjs` passes `certificateThumbprint` or
  `signCommand` config to Tauri; builds stay unsigned without a certificate.
  `verify-release-artifacts.mjs` reports Authenticode status and checks the NSIS
  updater signature.
- **Accessibility hardening:** `App` has a focusable skip link to `<main
  id="main-content" tabIndex={-1}>`; tabs/quick-add expose `aria-keyshortcuts`;
  `useModalFocus` sets sibling `inert` while modals are open; CSS adds
  `prefers-contrast: more` tokens; ProjectsBoard manages post-create/delete
  focus + timeline hint `aria-describedby`; loading messages use
  `role="status"`; token-gate errors set `aria-invalid` + describedby. See
  `docs/ux.md`, `docs/disability-accessibility-pass.md`, and
  `docs/signing.md`.

## 4. Data model (migrations 0001–0008 — schema v8)

```
tasks
  id            TEXT PK            UUIDv7 generated on the device
  title         TEXT NOT NULL      trimmed length 1..200 (CHECK)
  notes         TEXT NOT NULL      default '', optional detail
  waiting_on    TEXT NOT NULL      migration 0005: optional "waiting on" text, default '', CHECK ≤120 chars
  task_date     TEXT NOT NULL      local day 'YYYY-MM-DD' (CHECK glob)
  completed_at  TEXT NULL          UTC ISO-8601 when completed; NULL = open
  created_at    TEXT NOT NULL      UTC ISO-8601
  updated_at    TEXT NOT NULL      UTC ISO-8601, bumped on every change
  deleted_at    TEXT NULL          soft-delete tombstone for future sync
  routine_id    TEXT NULL          migration 0002: owning routine for scheduled occurrences (NULL = one-off task); task_date can be future for scheduled one-offs
  project_id    TEXT NULL          migration 0007: optional owning project (NULL = ordinary task)
  parent_task_id TEXT NULL         migration 0007: optional one-level parent task in same project
  end_date      TEXT NULL          migration 0007: optional inclusive project bar end date (NULL = single day)
  is_milestone  INTEGER NOT NULL   migration 0007: 0/1 milestone marker (single day; no end date)
  assignee      TEXT NOT NULL      migration 0008: optional project-only assignee (empty default)
  cost_cents    INTEGER NULL       migration 0008: optional flat cost in minor units (0..1e12)
  baseline_start_date TEXT NULL    migration 0008: baseline snapshot start date
  baseline_end_date   TEXT NULL    migration 0008: baseline snapshot inclusive end date

day_notes
  date          TEXT PK            local day 'YYYY-MM-DD'
  body          TEXT NOT NULL      free-form note for that day
  created_at    TEXT NOT NULL
  updated_at    TEXT NOT NULL
  deleted_at    TEXT NULL

routines                                   -- migration 0002 + 0003 + 0006
  id            TEXT PK            UUIDv7 generated on the device
  title         TEXT NOT NULL      trimmed length 1..200 (CHECK)
  start_date    TEXT NOT NULL      first scheduled local day (inclusive)
  archived_on   TEXT NULL          first unscheduled day (exclusive); NULL = active
  end_date      TEXT NULL          migration 0006: optional inclusive last scheduled day; NULL = ongoing
  weekdays_mask INTEGER NOT NULL   migration 0003: 7-bit ISO mask bit0=Mon..bit6=Sun, default 127 (daily), CHECK 1..127
  created_at    TEXT NOT NULL      UTC ISO-8601
  updated_at    TEXT NOT NULL      UTC ISO-8601
  deleted_at    TEXT NULL          soft-delete tombstone (reserved; archive is the UI path)

day_tags                                   -- migration 0004 (ADR 0015)
  id            TEXT PK            opaque UUIDv7 physical tag ID (QR/NFC ?tag= payload)
  label         TEXT NOT NULL      optional printable label, default '', CHECK length ≤ 80
  assigned_date TEXT NULL          linked local day 'YYYY-MM-DD' (NULL = unassigned; tags reusable)
  created_at    TEXT NOT NULL      UTC ISO-8601
  updated_at    TEXT NOT NULL      UTC ISO-8601
  deleted_at    TEXT NULL          soft-delete tombstone for sync

projects                                   -- migration 0007 (ADR 0027)
  id            TEXT PK            UUIDv7 generated on the device
  title         TEXT NOT NULL      trimmed length 1..200 (CHECK)
  created_at    TEXT NOT NULL      UTC ISO-8601
  updated_at    TEXT NOT NULL      UTC ISO-8601
  deleted_at    TEXT NULL          soft-delete tombstone
  work_weekdays_mask INTEGER NOT NULL default 127  migration 0008: working ISO weekdays bits
  non_working_dates  TEXT NOT NULL default '[]'   migration 0008: JSON date array (<=500)
  currency           TEXT NOT NULL default ''     migration 0008: plain label <=12 chars
  baseline_saved_at  TEXT NULL                     migration 0008: UTC baseline snapshot time

project_dependencies                       -- migration 0007 (ADR 0027)
  id                  TEXT PK      UUIDv7
  project_id          TEXT NOT NULL
  predecessor_task_id TEXT NOT NULL
  successor_task_id   TEXT NOT NULL
  created_at          TEXT NOT NULL
  updated_at          TEXT NOT NULL
  deleted_at          TEXT NULL    soft-delete tombstone
  dependency_type     TEXT NOT NULL default 'FS' CHECK (FS/SS/FF/SF)  migration 0008
  lag_days            INTEGER NOT NULL default 0 CHECK (0..3650)       migration 0008
  unique active edge: (project_id, predecessor_task_id, successor_task_id) WHERE deleted_at IS NULL

indexes
  idx_tasks_active_date ON tasks(task_date) WHERE deleted_at IS NULL
  idx_projects_updated_at ON projects(updated_at) WHERE deleted_at IS NULL
  idx_tasks_project ON tasks(project_id) WHERE project_id IS NOT NULL AND deleted_at IS NULL
  idx_tasks_parent ON tasks(parent_task_id) WHERE parent_task_id IS NOT NULL AND deleted_at IS NULL
  idx_project_dependencies_project ON project_dependencies(project_id) WHERE deleted_at IS NULL
  idx_project_dependencies_active_pair UNIQUE ON project_dependencies(project_id, predecessor_task_id, successor_task_id) WHERE deleted_at IS NULL
  idx_tasks_updated_at  ON tasks(updated_at)
  idx_tasks_routine_date ON tasks(routine_id, task_date) WHERE routine_id IS NOT NULL AND deleted_at IS NULL
  idx_tasks_routine_day_unique UNIQUE ON tasks(routine_id, task_date) WHERE routine_id IS NOT NULL AND deleted_at IS NULL
  idx_routines_updated_at ON routines(updated_at)
```

Migration 0002 adds the nullable `routine_id` column in place so every existing
one-off task keeps `routine_id = NULL` and all earlier queries continue to work.
Migration 0004 adds the `day_tags` table + assigned-date index for physical QR/
NFC day tags (metadata only; no task content in tags). Migration 0005 adds
`tasks.waiting_on` (default `''`, CHECK ≤120) for the delegation-lite chip/
filter; v4 rows upgrade losslessly and v4 JSON snapshots default `waitingOn` to
empty. Migration 0003 adds `routines.weekdays_mask` with default 127 so every
existing routine stays daily and keeps identical history/stats; new routines
may select any non-empty subset of ISO weekdays. Migration 0006 adds
`routines.end_date` (inclusive; NULL = ongoing) for finite plans such as
"every day for a week"; ended routines stop materializing/being scheduled after
that day, hide edit/archive actions, have current streak 0, and keep history.
Migration 0007 adds `projects`, `project_dependencies`, and task columns
`project_id`/`parent_task_id`/`end_date`/`is_milestone`; migration 0008 adds
project working calendar/currency/baseline fields, task assignee/cost/baseline
fields, and dependency type/lag. Project tasks remain normal task rows
(Today/day details/heatmap/exports/sync); one subtask level; parent completion
and dates roll up from direct children; milestones are single days without
subtasks; FS/SS/FF/SF dependencies with working-day lag reject cycles/parent
endpoints and push successors forward minimally in topological order
(working-day duration preserved, never pulled earlier). Deleting a project
detaches active tasks and clears project-only fields; deleting a parent
detaches active subtasks and removes touching dependencies. Baselines snapshot
active dates; critical path is derived on leaf tasks. The same migration chain
covers desktop and server databases.

**Date and time invariants**

- A day's square is tied to the **local calendar date** stored in `task_date`
  (`YYYY-MM-DD`). It never depends on when a UTC timestamp happens to cross
  midnight.
- `heat_level_for` counts completed, non-deleted tasks whose `task_date` is that
  day. `completed_at` records the exact UTC moment for audit/sync.
- UI code must derive "today" from local date parts (`toLocalIsoDate`), never
  `new Date().toISOString().slice(0, 10)` (which is UTC and wrong after local
  evening in western time zones).

**Heat scoring (adaptive, mirrored in Rust and TypeScript — ADR 0004)**

`scale = max(yearPeak, 8)`, where `yearPeak` is the busiest day's completed count
in the displayed calendar year and 8 is the low-volume floor:

| Completed tasks that day | Level |
| --- | --- |
| 0 | 0 |
| > 0 and < 25% of scale | 1 |
| ≥ 25% and < 50% of scale | 2 |
| ≥ 50% and < 75% of scale | 3 |
| ≥ 75% of scale (always the peak day) | 4 |

With peak ≤ 8 this reproduces the original fixed thresholds (1→1, 2–3→2, 4–5→3,
6+→4). As the year's peak rises above 8, earlier smaller days lighten (5 tasks
is level 3 at peak 10 and level 2 at peak 20). Ratios use integer
cross-multiplication. Rust (`crates/core/src/heatmap.rs`: `heat_scale`,
`heat_level_for`) is authoritative; `list_day_summaries(year)` computes the
year's peak and bakes `heatLevel` into `DaySummary`. The TypeScript mirror in
`heatmap.ts` is used by the browser demo/test backend and by the App to merge
today's live task count into the year's peak for optimistic recolouring;
`buildHeatmapWeeks(year, days, yearPeak)` recomputes levels with that explicit
peak so adaptive colours are what the grid renders (both copies unit-tested).

**Per-routine consistency grid (binary, ADR 0004)**

Each recurring routine card shows a full-year mini grid: green = completed, pale
green-grey = scheduled and missed, outlined pale = future scheduled, ink-ring =
today still open, transparent = unscheduled. Stats come from core
`scheduledDays/completedDays/consistencyPercent/currentStreak/bestStreak/
last30ScheduledDays/last30CompletedDays`; there is no per-task intensity scale.

## 5. Folder map

```
.
├── apps/
│   ├── desktop/                 Tauri 2 shell
│   │   ├── app-icon.svg         Icon source for `tauri icon`
│   │   └── src-tauri/
│   │       ├── capabilities/    Tauri v2 permissions (core:default + 7 core window actions incl. always-on-top)
│   │       ├── icons/           Generated platform icons (committed)
│   │       ├── src/             main.rs launcher + lib.rs (state + task commands)
│   │       ├── tauri.conf.json  Window, CSP, build hooks, bundle metadata
│   │       └── Cargo.toml
│   └── ui/                      Shared React UI (desktop + web/PWA)
│       ├── public/              favicon.svg, manifest.webmanifest, sw.js, offline.html, icons/ (192/512)
│       ├── src/
│       │   ├── App.tsx          Shell, tabs, follow-today/year/panel/layout state, heatmap + Day panel/board, desktop frame integration
│       │   ├── Root.tsx         HTTP token gate + unreachable retry before App mounts
│       │   ├── main.tsx         React mount + Tauri desktop-shell class + production browser SW registration
│       │   ├── data/            TaskBackend contracts/adapters, desktopWindow.ts Tauri window wrappers, errors
│       │   ├── features/heatmap/  Keyboard grid + tooltip + pure adaptive/calendar/fit-metrics helpers
│       │   ├── features/layout/   layoutPreference.ts localStorage load/save/parse for Large/Compact+panel
│       │   ├── features/window/   DesktopFrame.tsx header window-control pill + resize handles
│       │   ├── features/routines/ ConsistencyBoard (lazy), RoutineHeatmap, useRoutineData, schedule.ts
│       │   ├── features/projects/ ProjectsBoard (lazy; settings/table/timeline/drag), projects.ts pure geometry/cost/weekday helpers
│       │   ├── features/tasks/    DayPanel, task hooks, useDayNote, past-day task loader
│       │   ├── features/notes/    Collapsible DayNoteEditor
│       │   ├── features/share/    ShareCardDialog + privacy-safe progress card SVG/HTML builder
│       │   ├── features/backup/   BackupDialog (lazy JSON backup/restore)
│       │   ├── features/help/     ShortcutsDialog (lazy keyboard shortcut sheet)
│       │   ├── features/time/     Midnight rollover helpers + useToday
│       │   └── styles.css       Design tokens + layout, desktop widget card frame/header controls, tabs/board, token gate, phone rules
│       ├── index.html
│       └── vite.config.ts       Vite + Vitest config (port 1420 for Tauri)
├── crates/
│   ├── core/                    Domain + SQLite
│   │   ├── migrations/          0001 tasks/notes, 0002 routines/tasks.routine_id, 0003 routine weekdays_mask, 0004 day_tags, 0005 task waiting_on, 0006 routine `end_date`, 0007 projects/dependencies/task project fields, 0008 working calendar/currency/baseline/assignee/cost/dependency type/lag (forward-only)
│   │   └── src/                 domain, heatmap (adaptive), validation, storage (task/note/routine/day_tag/project/sync), error
│   └── server/                  Axum API (/api/v1 tasks/notes/days/routines/projects/project tasks+dependencies/day-tags/sync/backup/export + auth) + static/PWA host
├── hub/                         Static app hub source (HTML/CSS/site.json/assets); build output hub/dist git-ignored
├── scripts/                     Portable Windows packaging (+ SHA256SUMS), hub build/check/preview, version check, standalone PWA host
├── deploy/                      Caddy/nginx unique-URL HTTPS templates + HSTS examples
├── docs/                        Architecture, roadmap, ADRs, UX, hosting, development, release, name research, handoff, reviews
├── Cargo.toml                   Rust workspace + shared dependency versions
├── package.json                 npm workspaces + root commands
└── README.md
```

## 6. Runtime flows

### Milestone 1 — desktop task loop (implemented)

```
Page load
  └─ createBackend(): Tauri window → tauriBackend; production browser → httpBackend; Vite dev/?demo → Root lazy-loads demoBackend
       │
       ├─ listTasks(today) ────────────▶ tasks + panel (oldest first)
       └─ listDaySummaries(viewedYear) ─▶ heatmap cells from core heatLevel
                                          (today's square merged with live task state)

Add:    quick-add ──createTask({ title, taskDate: today })──▶ core INSERT
                 ◀── Task (UUIDv7, timestamps) ── appended to list; draft cleared only on success

Toggle: checkbox ──optimistic completedAt update──▶ square + footer recolour immediately
                 └─ toggleTask(id) ──▶ core UPDATE ──▶ replace with authoritative Task
                      on failure: roll back to pre-click snapshot + error banner

Edit:   click title ──inline input──▶ Enter / Save ──updateTask(id, title, notes)──▶ core UPDATE
                                    Escape cancels; blank titles are rejected and input stays open

Delete: trash ──optimistic removal──▶ deleteTask(id) (soft delete) ──▶ 6 s "Task deleted · Undo"
        Undo ──restoreTask(id)──▶ original id + completion state restored ──▶ 4 s "Task restored."
             └─ failure: keep/restart Undo bar + sanitized error alert (retry)

Panel:  header Today toggle / panel close ──setTaskPanelOpen(open)──▶ window 1140×420 ↔ 820×304
```

- The quick-add input is never disabled: disabling a focused input blurs it.
  The Add button disables only during the short write. Tasks created while an
  initial/day-rollover list request is still pending are merged with that
  response instead of being overwritten.
- Loaded data is tagged with its key (backend + year, backend + day), so a slow
  response from a previous year/day can never overwrite the current one.
- **Rapid double-toggles are ignored** while a task's toggle is in flight.
- Delete is optimistic, but the Undo bar only appears after the soft delete is
  confirmed, avoiding an undo/delete race. The bar sits in normal flow between
  the list and the note section (it never covers the editor). Undo success
  replaces it with a 4 s `role="status"` "Task restored." notice; a failed
  restore keeps the Undo bar available for retry.
- `useTaskData` keeps today's mutations in one hook; `DayPanel` is presentational.

### Milestone 2 — notes, day detail, keyboard heatmap (implemented)

```
Heatmap day button (click / Enter / Space)
  └─ onSelectDay(date) ── App pickedDate = null (Today) or explicit date
       ├─ open panel if hidden
       ├─ flush current day's note first
       └─ activeDate drives: DayPanel view, DayNoteEditor, useDayNote, usePastDayTasks

Day detail (activeDate !== todayIso)
  └─ usePastDayTasks.listTasks(activeDate) ──▶ read-only task rows + count
       Back to today ── pickedDate = null; flush note; Today view returns

Daily note (useDayNote keyed by { backend, date })
  load getDayNote(date) ──▶ draft / savedBody
  typing ──▶ changeBody; 500 ms debounce ──▶ enqueue saveDayNote(date, body)
  single promise chain (ordered saves) ──▶ Saved / save-error + Retry
  blur, collapse, day switch, hide panel, year change ──▶ flush()
  empty or whitespace body ──▶ core clears (tombstone + wiped body) ──▶ null

Midnight (useToday)
  timeout at next local midnight + 250 ms; resync on focus/visibilitychange
  todayIso changes ──▶ Today view follows (pickedDate null, viewedYear null)
       tasks + summaries refetch keyed by todayIso; note hook loads new day
       and flushes any pending draft for the old day; quick-add keeps focus

Keyboard heatmap (ContributionHeatmap)
  one tab stop (activeDate) · arrows ±1/±7 days · Home Jan 1 · End Dec 31
  delegated handlers on the week group · DayCell memoised
  focus/hover ──▶ single positioned tooltip; hidden on blur/leave/scroll/click
  ResizeObserver / active change ──▶ active cell scrolled into view
```

- Window sizing, focus rules, note semantics, and keyboard model are recorded in
  ADR 0003. The phone layout stacks the panel at ≤ 920 px; coarse pointers get
  larger targets and 16 px input text. Fresh 360 px loads initialize the
  heatmap scroller near today.

### M2.5 — adaptive heatmap and routine consistency (implemented)

```
listDaySummaries(year) ──▶ [{date, completed, heatLevel}]   (core peak + floor 8)
App merges live today's completed count ──▶ yearPeak
  └─ buildHeatmapWeeks(year, days, yearPeak) ──▶ adaptive cells (old days lighten as peak rises)

Tasks tab + Overview schedule markers (useRoutineData keyed by {backend, year, today})
  listRoutineHeatmaps({year, today}) ──▶ cards (stats + 365/366 day flags) + per-day schedule flags
  add (title, weekdays) / rename / archive ──▶ core mutation ──▶ reload board ──▶ refreshTasks()
       └─ archiving soft-deletes open occurrences from onDate; history stays
  toggling a routine occurrence ──▶ refresh routine board (live markers/stats)

GET /tasks?date= (desktop list_tasks command + HTTP) ──▶ list_day_tasks(date)
  └─ materialize routine occurrences scheduled on that date's weekday (idempotent INSERT OR IGNORE) ──▶ active tasks
```

### M3.7 — day-specific scheduling & schedule markers (implemented)

```
Routine JSON weekdays: [1..7] ISO Mon..Sun (all 7 = Daily); core stores weekdays_mask 1..127
create_routine_with_weekdays(title, start_date, weekdays) -> validate mask -> insert + materialize_on(start_date)
is_scheduled_on(date) = date in [start_date, archived_on) && weekday in mask
materialize_on(date) -> only matching weekday routines; archive soft-deletes open occurrences >= onDate
stats: scheduled days count selected weekdays; current/best streak walk scheduled occurrences
       (today grace only when today scheduled & open); last30 + heatmap days use same rule

Today quick-add (Day date input, default today via null state, min today)
  onAddTask(title, taskDate) -> backend.createTask({taskDate})
    taskDate === today ? insert optimistically into Today list : leave off Today
  future date -> read-only day detail until that date becomes Today

Overview schedule markers
  routineData.items (RoutineHeatmap[].days scheduled/completed) + live Today tasks
    -> Map<date, {scheduled, completed}> (today from live tasks)
  ContributionHeatmap: green level unchanged; cell data-schedule = done/partial/missed/open/upcoming
    -> centered dot pseudo-element + tooltip line + aria label + footer "Scheduled" legend
```

### M3.5 — auto-fit Large heatmap + Large/Compact toggle (implemented)

```
ContributionHeatmap (size = 'large' | 'compact')
  large: layout effect measures .heatmap-stage width (ResizeObserver follows window/panel changes)
           └─ fitHeatmapMetrics(width, weeks.length) ──▶ { cell, gap }
                reserved = 24 weekday + 8 gap = 32 px; gaps 2..6 px; 22% gap/cell target
                cell ∈ [10, 24] px, floored to 0.01 px; below fitted min → 10 px / 3 px scroll
           └─ inline style on <figure>: --cell, --gap (square via CSS width=height); data-size="large"
  compact: no inline vars → CSS-root 10 px / 3 px; data-size="compact"

App state
  heatmapSize: 'large' (default) | 'compact'
  panelVisible = panelOpen && heatmapSize === 'large'
  Large header toggle:   name "Large"    aria-pressed={large}  → resize window to panelOpen (true/false)
  Compact header toggle: name "Compact"  aria-pressed={compact}→ flush note, pickedDate=null,
                                                                  keep panelOpen memory, resize(false)
  Today toggle: aria-pressed={panelVisible}; from Compact opens panel via Large + resize(true)
  select day while Compact/hidden → openPanel() → Large + panel + resize(true)
  Tasks tab → resize(true); return Overview → resize(compact ? false : panelOpen)
```

### M3.6 — layout persistence + custom desktop widget frame (implemented)

```
Layout preference (shared UI, browser/PWA + Tauri WebView2 profile)
  localStorage['ularis.layout'] = {"heatmapSize":"large"|"compact","panelOpen":bool}
  App lazy init ──▶ parse/validate per field; missing/corrupt/blocked → {large, true}
  state change  ──▶ saveLayoutPreference
  launch        ──▶ if stored compact || !panelOpen → backend.setTaskPanelOpen(false) once
                    (Large + panel-open uses Tauri launch default; no resize IPC)
  not persisted: selected year/day, note editor expansion, active tab

Desktop frame (only backend.mode === 'local'; browser/PWA untouched)
  main.tsx: isTauriRuntime() → html.desktop-shell (synchronous before React paints)
  App
    isDesktopShell ──▶ html.desktop-shell toggle + subscribeDesktopWindowMaximized
    render .desktop-stage > .app.app--desktop
      ├─ DesktopResizeHandles: 8 aria-hidden divs (4 px edges/8 px corners) unless maximized
      ├─ header.app-header[data-tauri-drag-region="deep"]
      │    brand (grab cursor; drag / double-click maximize via built-in Tauri handler)
      │    actions: tabs · year · Large/Compact · Today · DesktopWindowControls pill
      │      └─ Window controls group: Minimize / Maximize↔Restore / Close buttons
      │           └─ desktopWindow.ts → @tauri-apps/api/window (permissions: 7 core window actions incl. always-on-top)
      └─ app-main (unchanged browser shell content)
  toggle maximize ──▶ window maximize/unmaximize + onResized/isMaximized
    data-maximized=true ──▶ stage margin/shadow off; card radius/inset ring/hairline off; handles removed
```

### Milestone 3 — hosted web/PWA (implemented)

```
Build: npm run build:ui → apps/ui/dist (index.html, hashed JS/CSS, manifest, sw.js, offline.html, icons)
Server: ULARIS_BIND / ULARIS_DB_PATH / ULARIS_WEB_DIR / ULARIS_AUTH_TOKEN
  startup: open+migrate DB; refuse non-loopback bind without token; validate token length
  request: security_headers → static ServeDir/SPA fallback  OR  /api nested router
             ├─ DefaultBodyLimit 128 KiB
             ├─ reject_cross_origin (Origin host must match Host; else 403 forbidden)
             ├─ require_auth (public health; Bearer token on all other routes; 10 failures/60 s → 429)
             └─ handler → with_db (spawn_blocking + Mutex<Database>) → ularis-core → SQLite
  errors: JSON {code, message}; storage errors logged + sanitized internal 500
```

Browser/PWA startup (production browser build):

```
main.tsx registers /sw.js (production + non-Tauri)
Root
  |- Tauri desktop: local SQLite via IPC (immediate)
  |- ?demo=1 / Vite dev: lazy dynamic import demoBackend -> "Demo · not saved" (opening-demo / retryable demo-error)
  |- ?local=1 or stored ularis.storageMode=browser (or ?local=0 clears):
  |    - dynamic import browserLocalBackend -> open IndexedDB ularis-browser
  |    - load/validate schema-v8 snapshot (upgrade v4-v7); "Browser only" badge; Backup dialog
  |    - fail -> gate with Retry / Use a Ularis server instead
  |- production hosted HTTP path:
  |    fetchServerAuthInfo() -> GET /api/v1/health {authRequired}
  |      health unreachable + ularis.hostedCache=ready -> lazy hostedOfflineBackend (offline copy, retries online/focus)
  |      health unreachable + no cache -> gate: Retry + "Use this browser only" (remember pref)
  |      !authRequired -> lazy hostedOfflineBackend + initial POST /api/v1/sync -> mount App (fallback direct HTTP on setup failure)
  |      authRequired, no saved token -> token gate
  |      authRequired, saved token -> checkToken(saved) -> valid: hosted cache + initial sync -> mount App
  |           invalid/401: clear saved token, show gate with explanation
  |- App backend = hostedOfflineBackend: local ularis-hosted-cache IndexedDB snapshot; mutations local-first;
  |    debounced POST /api/v1/sync (Bearer token) merges LWW schema-v8 snapshot; status badge + live refresh event
  |    - 401 clears stored token + asks to reload/re-enter; offline/sync failures keep local edits and retry
  |- App backend = httpBackend fallback: same-origin /api/v1 fetch, Authorization: Bearer <token> when stored
  |- App backend = browserLocalBackend: IndexedDB ularis-browser only, no network calls; JSON backup/restore works offline
```

Service worker (`sw.js`):

```
fetch:
  non-GET or cross-origin or /api/* → not intercepted (live server, honest errors)
  navigate → network-first; cache successful /index.html; on failure cached shell else offline.html
  static same-origin GET → cache-first; on miss fetch and cache successful same-origin copies
install/activate: pre-cache shell+offline assets; skipWaiting + clients.claim; old SHELL_CACHE deleted
```

Offline reload with a cached shell works fully in browser-local mode (shell +
IndexedDB data). A hosted-server client offline shows the cached app shell
plus Root's server-unreachable screen and can explicitly switch to browser
storage (separate local store); back online reloads normally. PWA
install/service worker need HTTPS or localhost; see `docs/hosting.md` for
reverse proxy/VPN and ops. The UI selects transport at runtime: Tauri
`invoke`; Vite dev or `?demo=1` in-memory demo (badged); production browser
`/api/v1` fetch or lazy browser-local IndexedDB mode (ADR 0019).

### Milestone 4 — sync (implemented 2026-12-20, ADR 0014)

- Both sides store UUIDv7 IDs, UTC `updated_at`, and `deleted_at`. Core adds
  full-row sync wire types (`schemaVersion`/`SyncTask`/`SyncNote`/`SyncRoutine`/
  `SyncDayTag`/`SyncSnapshot` incl. tombstones), `SYNC_SCHEMA_VERSION = 8`
  validation (v7/v6/v5/v4 snapshots upgrade with scheduling/project/routine/
  waiting-on defaults; other versions reject atomically),
  `export_sync_snapshot`/`merge_sync_snapshot`, and authenticated `POST
  /api/v1/sync` (4 MiB route cap) returning the canonical v8 merged snapshot.
- Conflict resolution is a deterministic symmetric last-write-wins union across
  the union of both sides: total row order starts at `updated_at` (fixed field
  tiebreak), incoming rows are validated/normalized first, tables are replaced
  atomically in one transaction, same-id task tombstones win only when newer,
  and active routine occurrences with the same `(routine_id, task_date)` but
  different ids collapse to the greater row so the winner id propagates
  symmetrically. Clock-skew caveat, unbounded tombstones, and 4 MiB snapshot cap
  are documented in ADR 0014; no cursors/incremental protocol in v1.
- Desktop client (`apps/desktop/src-tauri/src/sync.rs`, ADR 0014 phase 2):
  owner-approved Rust `reqwest` 0.13.5 (`json` + `rustls`, 20 s timeout) behind
  thin async commands `get_sync_info`/`save_sync_settings`/`sync_now`/
  `auto_sync`, no new JS capabilities/plugin. `sync-settings.json` in app data
  stores validated server URL, reused server access token, device name,
  lastSyncedAt, and FNV-1a last-synced fingerprint (Unix mode 600; token never
  logged/bundled). Manual sync posts full snapshot with Bearer token, merges
  response into local DB, and records fingerprint; auto sync skips unchanged
  snapshots and runs after UI data changes settle, focus/online, and 30 s retry.
  Offline/unreachable and auth/413/429/bad-JSON errors return calm statuses
  without blocking local logging. Desktop-only header Settings menu → Sync item + accessible
  dialog show unconfigured/pending/syncing/synced/offline/error and refresh
  tasks/heatmap/routines/past-day/unedited note after successful pull.
- Local-first remains true: offline desktop edits stay in local SQLite and are
  sent on the next successful full-snapshot sync. Phone PWA remains online-only
  (no local offline write queue) and converges via server state pulled by
  desktop sync; sync limits/no physical second-device test documented in ADR
  0014/review. Sync client disables redirects (Bearer token only sent to the
  configured server URL — security audit).

### Milestone 4.5 — physical day tags & scan station (phase 1 + one-off task transfer implemented 2026-12-20, ADR 0015)

- `day_tags` maps opaque UUIDv7 tag IDs to optional label/assigned date;
  included in sync schemaVersion 5 with tombstones (v4 snapshots upgrade). Authenticated server routes
  and desktop commands provision/resolve tags; App resolves `?tag=` URLs after
  normal auth and opens Overview/Large + Day panel (unassigned/unknown shows a
  calm error). Past-day detail rows allow completion toggles (future stays
  read-only) and refresh heatmap/routine stats.
- One-off task transfer (phase 2): Today and past day detail rows show a
  compact arrow button (`Move "<title>" to another day`) for tasks with
  `routineId === null`; clicking opens a lazy `MoveTaskDialog` chunk (`New day`
  date input min today, defaults past→today / today→tomorrow / future→today,
  inline validation/errors, busy guard, `Move task`/`Close`). App calls backend
  `transferTask` (Tauri `transfer_task`, HTTP `POST /api/v1/tasks/{id}/transfer`,
  demo parity), then refreshes Today tasks, past day detail, and heatmap
  summaries. Core `Database::transfer_task` preserves title/notes/completion/
  created, bumps `updated_at` for sync, treats same-date as no-op, and rejects
  routine occurrences with a validation error (their date is owned by the
  routine schedule and could collide with another materialized occurrence);
  server route validates UUID/date and returns 400 validation. Moving a
  completed task keeps its completion timestamp while changing the heatmap day.
- Desktop header **Settings → Day tags** opens a lazy-loaded dialog (`TagsDialog` chunk) to
  create/rename/assign/delete tags, save tag URL base locally, test/open a
  scanned URL/ID, and download printable QR labels (locally rendered Rust
  `qrcode` SVG + same URLs/NFC NDEF notes). QR/NFC payload is only
  `{base}/?tag={uuid}`; no task content/date/token. Browser/PWA hides Tags.
- Recommended hardware path (deferred until owner funds are available):
  NTAG213/215 NFC NDEF tags + printed QR labels; phone camera QR/NFC tap into
  hosted HTTPS Tailscale PWA; PC USB 2D QR/NFC keyboard-wedge reader emitting
  URL+Enter into the Tags scan field; always-open station helper/OS deep link +
  optional NFC writer will be added with hardware validation. No global
  keyboard hook by default. Phase 1 + task transfer remain usable now.

## 7. How to extend safely

- **Add a table/column:** create `crates/core/migrations/000N_name.sql`, append
  it to `MIGRATIONS` in `storage/migrations.rs`, update migration tests. Never
  edit an already-released migration.
- **Add a rule (e.g., title validation):** put it in `crates/core`, test it
  there, and have both shells call it. Do not duplicate it in React.
- **Add a Tauri command:** keep it thin — parse/validate input, call core, map
  errors. Register it with `invoke_handler`. Do not add permissions/plugins
  unless required.
- **Add a UI feature:** pure helpers go in the feature folder with colocated
  tests; use design tokens in `styles.css`; keep the compact content layout
  (browser 820 × 304 working geometry; desktop widget window 844 × 328) and the
  heatmap's priority, and keep desktop-only frame code scoped to
  `html.desktop-shell` / `backend.mode === 'local'` so browser/PWA stays
  unchanged.
- **Add an endpoint:** nest under `/api/v1`; validate input; return JSON errors;
  add an integration test; document auth requirements.

## 8. Architecture decisions status / open items

| Topic | Current position | Next |
| --- | --- | --- |
| Phone delivery | Installable PWA from self-hosted server — **confirmed + implemented** (ADR 0005); no native wrapper planned for v1 | Physical phone install pass in M6 |
| Roadmap status | Approved v0.20; **M0–M3 + owner-directed M2.5/M3.5/M3.6/M3.7/M3.8/M3.9 Done; M4 Sync Done; M4.5 physical day tags In progress (phase 1 + one-off task transfer done 2026-12-20; remaining hardware items deferred pending owner funds)**; M5 In progress (Windows portable + NSIS config/install-upgrade-uninstall verified v0.20.0 + versioning + Linux `.deb`/AppImage built/launch-smoke verified in WSL Ubuntu 24.04 v0.20.0 + `docs/install.md` 2026-12-21; real Linux compositor/clean-VM + install-guide sign-off remaining); M6 hardening/v1 (MIT license adopted v0.20.0) | M4.5 hardware deferred until funds (recommended NTAG213/215 QR/NFC + scanner/station helper/NFC write/physical tests); remaining M5 real-display/clean-VM checks + release tag/publish; M6 hardening/v1 |
| M1/M2 layout | Right-hand Day panel: Today + read-only day detail + collapsible daily note; Overview/Tasks tabs (Tasks uses full width); desktop widget window 1164×444 open / 844×328 compact/panel-hidden preserving 1140×420/820×304 content geometry | **Implemented** (ADR 0002/0003/0004/0008) |
| Heatmap sizing + layout memory | Large auto-fits square cells to card width (10–24 px, scroll fallback below fitted min); Compact uses fixed 10 px and hides panel/remembers `panelOpen`; Large/Compact + Today panel persist in localStorage `ularis.layout` across launches | **Implemented** (ADR 0006/0007); height-fill/zoom and cross-device layout sync deferred |
| Desktop window chrome | Frameless transparent rounded card widget: header is the draggable title row with integrated pill of accessible min/max/restore/close buttons matching year-nav/icon-button styling, 8 pointer resize handles, inset ring/hairline, drop shadow, no separate title rail/notches; desktop-only; seven core window permissions including the v0.34.0 Settings **Always on top** pin (`ularis.alwaysOnTop` localStorage, restored on launch, no new dependency); frame commits separately revertible | **Implemented** (ADR 0008 amended, ADR 0022); Linux frameless/transparency and native drag/resize playtest pending |
| Adaptive heat + routines | Year-peak adaptive scale with floor 8; recurring tasks can run daily or selected ISO weekdays (migration 0003, default daily), materialized as ordinary tasks + Tasks consistency grids; weekday schedule editing via card Edit schedule inline picker/core `set_routine_weekdays` (v0.28.0, ADR 0016, no schema bump); future one-off tasks via existing `task_date` + Today date row; accessible secondary teal-blue schedule markers/legend/tooltip/aria on main heatmap; archive permanent | **Implemented** (ADR 0004/0009/0016); routine occurrence moving, future-task row actions, future one-off heatmap pre-indication, and custom cadences deferred |
| Export / year overview | Implemented: click-accessible task/day Markdown downloads + self-contained printable HTML year overview (inline SVG heatmap, stats, consistency, chronological tasks/notes) from core/desktop/server/HTTP/demo `get_year_export` snapshot; escaping/safe filenames; real Tauri download verified; no drag-out plugin/PDF dependency | **Done** (M3.8, ADR 0010) |
| Multi-app HTTPS URL / portable folder | UI relative-base + scope-relative PWA/API supports unique subdomain or stripped `/ularis/` path with Caddy/nginx templates (`deploy/`, verified via prefix proxy). `npm run package:windows` builds git-ignored `release/Ularis/Ularis.exe` + `web/` + README + shortcut helper + `SHA256SUMS.txt` and creates Desktop `Ularis.lnk`; `package:windows:installer` builds NSIS installer; v0.18 version 0.18.0 + release workflow config. Owner Linux server DNS/TLS deploy itself is remote ops | **Implemented/verified** (ADR 0011/0012); M5 remains In progress: Linux `.deb`/AppImage + CI run + installer clean-profile verification |
| Desktop Phone host / standalone host script | Desktop-only **Phone** pill starts embedded token-protected `ularis-server` host on first free port 4173–4182 all interfaces with persistent 64-hex token, Tailscale/LAN/localhost URL detection, accessible URL/token/Copy/Stop/Close dialog; `npm run host:pwa` builds UI+server and hosts on Windows/Linux; verified via real Tailscale IP HTTP/CDP/npm script. Built-in HTTP protected by token/tailnet; PWA install over HTTPS still via reverse proxy | **Implemented/verified** (ADR 0013, M3.9); phone hardware remote/Tailscale mesh playtest pending |
| Server auth model | Shared `ULARIS_AUTH_TOKEN` bearer auth; loopback without token allowed; non-loopback refuses to start without token; Origin/Host guard, rate limit, strict headers (ADR 0005) | **Implemented**; optional per-IP limiter/pairing later if exposure grows |
| Server backups | Opt-in built-in scheduler (v0.29.0, ADR 0017): `ULARIS_BACKUP_DIR` writes schema-v8 JSON snapshots at startup + every interval with retention, private atomic writes, canonical-only pruning, logged retries; corrupt-DB recovery documented in `docs/hosting.md` ?7 | **Implemented**; off-machine/encrypted copies, backup status UI, restore-drill automation future |
| Finite recurring tasks | v0.41.0 (ADR 0026): optional inclusive `routines.end_date` (migration 0006, schema/sync v6 with v5/v4 upgrades and `backup-v6.json`); Tasks tab Repeat presets (Ongoing/1 week/2 weeks/1 month/Custom), Ended badge/read-only history, core schedule validation + stats cutoff + resync rejection; all backends + browser-local v6; live browser/WebView2/hosted smokes axe 0 | **Implemented**; end-date editing/occurrence counts future if requested |
| Projects + focused timeline | v0.42.0 (ADR 0027) + v1.0.0 (ADR 0028): migration 0007/0008 projects/dependencies + task project/calendar/currency/baseline/assignee/cost fields; one-level subtasks/milestones, parent date/progress roll-up, FS/SS/FF/SF + working-day lag, working calendar/non-working dates, critical path, baselines, lightweight assignee/flat cost, pointer drag move/resize + table keyboard editor, lazy Projects/Tasks, schema/sync v8 with v7/v6/v5/v4 upgrades + backup-v8 fixture; browser/WebView2/hosted smokes axe 0 | **Implemented (v1.0.0)**; accepted limits in `docs/known-issues.md` |
| Static app hub | v0.40.0 (ADR 0025): plain HTML/CSS hub source + config-driven `hub/dist` assembly (hub at `/`, Ularis static PWA at `/ularis/`, canonical `apps.nottco.com`, hidden donation slot, no scripts/deps/remote assets); `build:hub`/`preview:hub`/`check:hub` wired into `npm run check`; Chrome axe 0 desktop/mobile + demo/local link smoke | **Implemented locally**; Cloudflare Pages deployment/DNS + GitHub Release upload remain owner ops; second app not listed yet |
| Web client transport | `httpBackend` + `Root` token gate in production browser/PWA; hosted mode lazy-loads `hostedOfflineBackend` (separate `ularis-hosted-cache` IndexedDB, local-first writes, debounced `/api/v1/sync` merge, offline reopen, status badge, ADR 0023 v0.37.0) with direct-HTTP fallback; Tauri IPC and badged dev/demo paths preserved; static browser-local mode lazy-loads `browserLocalBackend` (IndexedDB `ularis-browser` schema-v8 snapshot upgrading v7/v6/v5/v4, `?local=1`/remembered choice, **Browser only** badge, validated JSON backup/restore, offline shell) | **Implemented** (ADR 0005, ADR 0019 v0.31.0, ADR 0023 v0.37.0; schema v5 v0.33.0, schema v8 v1.0.0); static browser-local arbitrary-server sync and automatic off-device/encrypted backup still future; QR pairing moved last by owner |
| Server DB concurrency | One serialized `Mutex<Database>` + `spawn_blocking`; no pool/WAL in M3 | Revisit in M6 if profiling shows read contention |
| Sync conflict policy + client | Implemented (ADR 0014): full-snapshot schema-versioned deterministic symmetric LWW union across tasks/notes/routines/day tags incl. tombstones, validation + atomic replace, routine-occurrence collapse, authenticated `POST /api/v1/sync` (4 MiB route cap); desktop owner-approved Rust `reqwest` client with local settings/token, manual+auto sync, FNV-1a pending skip, calm offline/error status, live UI refresh, no redirect following. No new JS capabilities/plugin. Limits: LWW clock skew, token reuse/no per-device revocation, 4 MiB cap, tombstones never purged, phone PWA online-only (no offline phone write queue) | **M4 Done** (2026-12-20); no physical second-device remote sync run; future cursor/incremental or per-device tokens if needed |
| Physical day tags / scan station | **Implemented phase 1 + task transfer (ADR 0015, M4.5):** reusable opaque UUIDv7 QR/NFC tags linked to days (`day_tags` migration 0004 / sync v5), authenticated resolve + desktop provisioning commands, `?tag=` deep links after auth, past-day completion toggles + heatmap/routine refresh, lazy desktop Tags dialog/printable local QR SVG labels, recommended NTAG NDEF/phone camera + keyboard-wedge PC workflow; **one-off task transfer** (Move arrow + lazy `MoveTaskDialog`, core/server/desktop/HTTP/demo `transferTask`, routine occurrences rejected/hidden, lists + heatmap refresh) | **Phase 1 + transfer done**; recommended remaining hardware work (physical NFC/QR tags/scanner station helper, optional in-app NFC write, hardware tests) **deferred until owner funds are available**; initial JS headroom ~0.5 KB |
| Project license | Owner confirmed open source on 2026-12-18; specific SPDX license (MIT recommended) and LICENSE file still pending | Before public release |
