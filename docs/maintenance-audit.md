# Maintenance audit — human-intervention burden and failure risks

- **Date:** 2026-12-22 (initial audit at v0.24.0; last verified at v1.1.0)
- **Scope:** What a maintainer must do to keep Ularis healthy, what is likely to
  break or drift, and how to streamline recurring human work. No runtime behavior
  is changed by this audit.
- **Overall finding (updated v1.1.0):** product/code hygiene is strong for a
  solo open-source project (single-source version check incl. `Cargo.lock`,
  **224 UI tests + 142 Rust test functions + 3 doctests**, offline first,
  documented release/install/hosting, MIT, manual JSON backup + automatic
  rolling desktop backups, scheduled server JSON backups + corrupt-DB recovery
  guidance, v4/v5/v6/v7/v8 backup fixtures + policy with lossless v4→v5→v6→v7→v8 upgrades,
  bundle-budget/audit/version-bump/release-verify scripts, CSV task export,
  routine schedule editing, "waiting on / delegated to" task metadata
  (schema v5, ADR 0021), desktop Always on top pin (ADR 0022), code-growth
  simplification pass (shared offline helpers, lazy demo transport, dead/internal
  cleanup, v0.35.0), delete/Undo restore feedback + clearer empty hints
  (v0.36.0), hosted offline cache + offline PWA writes (ADR 0023, v0.37.0),
  accessibility quick pass + owner heatmap 2.5.8 decision (ADR 0024, v0.38.0),
  Node 22 LTS toolchain verified/pinned (Node 22.24.0 / npm 10.9.9;
  `engines.node >=22.12.0`; `.nvmrc`/`.node-version`; clean `npm ci` + full
  check + Windows/hosted smokes/artifacts under Node 22, v0.39.0), static app
  hub source/build/check (plain HTML/CSS + `hub/dist` with Ularis at
  `/ularis/`; canonical `apps.nottco.com`; axe 0 desktop/mobile; v0.40.0;
  Cloudflare deployment owner ops), finite recurring routines (optional
  inclusive `endDate` + Repeat presets; Ended read-only history; migration
  0006/schema/sync v6 with lossless v5/v4 upgrades + `backup-v6.json`;
  v0.41.0), projects + one-level subtasks/milestones + finish-to-start
  dependencies + original accessible SVG timeline (v0.42.0; migration
  0007/schema/sync v7 with lossless v6/v5/v4 upgrades + `backup-v7.json`;
  lazy Projects tab + lazy Tasks board), v1.0.0 project scheduling upgrades
  (per-project working weekdays + non-working dates, FS/SS/FF/SF dependencies
  with 0-3650 working-day lag, parent date auto-span, critical path, baselines,
  optional assignee/flat cost/currency, pointer drag move/resize + accessible
  table; migration 0008/schema/sync v8 with lossless v7/v6/v5/v4 upgrades +
  `backup-v8.json`; owner-accepted known issues in `docs/known-issues.md`;
  tag `v1.0.0`), v1.1.0 desktop in-app updater from signed GitHub Releases
  (Rust-only updater commands + lazy update prompt/progress, optional launch
  check, portable stays manual), public tag release workflow
  (`.github/workflows/release.yml` building Windows/Linux artifacts + signed
  `latest.json` and publishing GitHub Releases; optional Windows Authenticode
  secret path), accessibility hardening (skip link, shortcut metadata, modal
  background `inert`, `prefers-contrast: more`, focus/status/error
  descriptions), measured performance/a11y evidence, browser-local IndexedDB static PWA mode with
  validated JSON backup/restore and offline shell, assisted/automated Disability
  accessibility pass fixes — modal focus/Escape/trap/restore, forced-colors
  heat/routine states, 24 px non-heatmap targets). Measured budgets pass for
  startup, bundle, server RSS and toggle latency; **desktop idle memory
  (334.3 MB working set / 187.4 MB private commit) passes the owner-revised
  ≤350 MB / ≤250 MB budget (ADR 0018); the original pre-measurement 120 MB
  budget was not met**; initial JS **97.60 KB Vite / 96.52 KB check**
  (3.48 KB check headroom / 2.40 KB Vite; CSS 11.48/11.35 KB). Other biggest
  remaining risks are **release secrets/tag/certificate owner ops** (the public
  release workflow exists; CI/audit workflows remain local-only), **unverified
  real Linux-desktop/clean-VM packaging**, the `chrono` unmaintained advisory
  warning, hosted-sync/off-device backup decisions, the remaining human **Disability
  accessibility pass** (owner live Narrator/keyboard session deferred to
  daytime + external disabled participants, native screen readers, switch/
  voice, phones; heatmap 10–24 px decision resolved as documented exception +
  alternatives, ADR 0024), browser-local data
  loss if users clear site data, and off-machine/encrypted backups + periodic
  restore-drill discipline. A compact calendar + a few small scripts/policies reduce most of
  the recurring burden.

- **Update 2026-12-22 (v0.25.0):** desktop now writes automatic rolling JSON
  backups on launch (7 daily copies under `<app data>/backups/`) and shows
  status/folder in Settings -> Backup; `npm run clean:debug` trims the build
  artifacts that grew `target/` to ~42 GB during repeated Tauri builds. At that
  point server scheduled backups, schema/backup fixtures, budget/audit scripts,
  Node 22, clean-VM checks, and signing decisions remained open (fixtures/scripts
  addressed in v0.26.0 below).

- **Update 2026-12-22 (v0.26.0):** added the checked-in v4 backup/sync
  compatibility fixture + `docs/backup-compatibility.md` policy,
  `npm run check:bundle` (wired into `check:ui`), `npm run audit:deps`,
  `npm run version:bump`, and `npm run release:verify`; `version:check` also
  covers `Cargo.lock`. Remaining open items: Node 22 LTS, clean-VM/real-Linux
  checks, server scheduled backups/corrupt-DB recovery, dependency/toolchain
  refreshes, signing/auto-update/hosted-sync decisions, and remaining UI
  backlog.

- **Update 2026-12-23 (v0.29.0):** added opt-in scheduled server JSON
  backups (`ULARIS_BACKUP_DIR`, interval hours 1-168 default 24, keep 1-365
  default 7; schema-v4 snapshots at startup + interval, private atomic writes,
  canonical-only pruning, logged retries, no new crates) and wrote corrupt-DB
  recovery guidance for desktop/server in `docs/hosting.md` + a clearer server
  open-database error (ADR 0017, 4 new server tests, runtime server smoke +
  desktop release smoke). Remaining below: off-machine/encrypted backup copies,
  backup status UI, periodic restore drill, Node 22 LTS, clean-VM/real-Linux,
  signing/auto-update, measured performance/a11y, remaining UI backlog.

- **Update 2026-12-23 (v0.32.0):** assisted/automated portion of the
  owner-added Disability accessibility pass (ADR 0020): shared
  `useModalFocus` hook across all dialogs (focus-in, Tab trap, Escape unless
  busy, trigger/fallback restore), forced-colors CSS for heatmap/routine/focus,
  24 px non-heatmap targets, conditional `aria-controls`, TagsDialog row
  labels; **168 UI tests/18 files** (modalFocus 4 + Backup integration 1);
  initial JS **98.92 KB Vite / 97.76 KB check** (2.24 KB check headroom), CSS
  8.31/8.24 KB; Chrome + WebView2 axe 0 violations and forced-colors capture
  `docs/assets/forced-colors-v0.32.png`. Remaining: human disabled-user/native
  screen-reader session, heatmap 10–24 px target-size owner decision, other
  backlog/Linux checks. Evidence `docs/disability-accessibility-pass.md`.

- **Update 2026-12-26 (v1.1.0):** owner asked to continue assistive measures
  and begin signed installers with auto-update (ADR 0029). Added
  `tauri-plugin-updater` 2.14.1 behind Rust `check_for_updates`/`install_update`,
  pinned updater public key + GitHub Releases `latest.json` endpoint, lazy
  `UpdateDialog` prompt/progress/portable notice/optional launch check,
  public `.github/workflows/release.yml` (tag verify/full checks, Windows
  portable/NSIS + updater signature, Linux deb/AppImage + updater signature,
  GitHub Release + `latest.json` + CHANGELOG notes), optional Windows
  Authenticode signing via certificate secrets / `windows-signing.mjs`,
  `release:manifest`/Authenticode verification, and accessibility hardening
  (skip link, `aria-keyshortcuts`, modal background `inert`,
  `prefers-contrast: more`, focus/status/error descriptions). Quality gates:
  `npm run check` exit 0 at 1.1.0 with **224 UI/23 files** + 94 core + 8
  backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests + hub
  build/check; bundle **97.60 KB Vite / 96.52 KB check** JS
  (`index-Ca1dkXN0.js`, 3.48 KB check headroom), CSS **11.48/11.35 KB**
  (`index-Dcs6Onju.css`), HTML 0.49 KB; lazy `UpdateDialog-C58--u-1.js` 1.89 KB.
  Release WebView2 smoke (skip link/aria-keyshortcuts/prefers-contrast, Settings
  -> Check for updates dialog with calm manifest error since no Release exists,
  header/main inert + focus + auto-check persistence + close restore, axe 0 21;
  default axe 0 28; schema v8; zero exceptions). Windows artifacts rebuilt
  (unsigned): portable `Ularis.exe` **19,445,760 bytes** SHA-256
  `9b20fa9f...a770` (26/26), NSIS `Ularis_1.1.0_x64-setup.exe` **7,137,942
  bytes** SHA-256 `c04496c1...b8ad` + updater signature
  `Ularis_1.1.0_x64-setup.exe.sig`; `release:verify` pass; GitHub secrets,
  certificate, v1.1.0 tag/Release and local Linux rebuild remain owner ops/CI.
  Docs `docs/signing.md`, ADR 0029, review
  `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`.

- **Update 2026-12-26 (v1.0.0):** owner-directed fix of v0.42 project limits
  (ADR 0028; research `docs/projects.md`): working calendars (Mon-Sun
  weekdays, every day default, explicit non-working dates <=500), FS/SS/FF/SF
  dependencies with working-day lag 0..3650, parent date auto-span + progress
  roll-up, derived critical path, baseline save/clear + timeline bars,
  optional task assignee/flat cost/currency total, pointer drag move/resize
  with keyboard table alternative, migration 0008 + sync/backup v8 with
  lossless v7/v6/v5/v4 upgrades + `backup-v8.json`. Quality gates: `npm run
  check` exit 0 at 1.0.0 with **215 UI/22 files** + **94 core + 8
  backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**;
  bundle **97.05 KB Vite / 95.95 KB check** JS (`index-C9kDLKge.js`, 4.04 KB
  headroom), CSS **11.17/11.04 KB** (`index-DjITTnNN.css`, 8.96 KB headroom),
  HTML 0.49 KB. Browser (settings/calendar/metadata/baseline/FS+lag/
  critical/pointer drag move+resize/parent auto-span axe 0 30, compact 844,
  360 mobile axe 0 31, local v8/offline axe 0 28), release WebView2 (Tauri
  commands + project settings/baseline/dependency/critical/schema-8 backup axe
  0 31, relaunch persisted), hosted `ularis-server` 1.0.0 (offline/reconnect
  axe 0 28/28, schema 8) smokes passed zero exceptions. Artifacts: portable
  `Ularis.exe` **17,991,680 bytes** SHA-256 `c6b713b0...6463` (25/25), NSIS
  `Ularis_1.0.0_x64-setup.exe` **6,787,602 bytes** SHA-256
  `98ab94db...fd66` (unsigned; old 0.42 removed); `release:verify` pass;
  `clean:debug` freed **10.69 GB**; clean release PID **27684**
  (106,496-byte schema-v8 DB; backups 12-24 89 B + 12-25 617 B + 12-26 879 B).
  Owner-accepted v1.0.0 known issues in `docs/known-issues.md` (Linux v0.24
  artifacts, human live AT sessions deferred, unsigned installers, owner ops,
  off-device/encrypted backups); tag `v1.0.0`; review
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`.

- **Update 2026-12-25 (v0.42.0):** owner-directed Projects + focused Gantt-
  style timeline (ADR 0027; research `docs/projects.md`). Added migration 0007
  `projects`/`project_dependencies` + task `project_id`/`parent_task_id`/
  `end_date`/`is_milestone`; core project CRUD/summary/detail, one-level
  subtasks, milestones, parent completion roll-up, finish-to-start dependency
  cycle/duplicate validation + minimal forward date push, delete detach;
  Tauri/HTTP/browser-local/demo/hosted parity; sync/backup **v7** with lossless
  v6/v5/v4 upgrades + `backup-v7.json`; lazy Projects tab and lazy Tasks
  consistency board; accessible task table + original SVG timeline (Week/Month
  zoom, bars/milestones/arrows/Today line) + Project badges in Today. Full
  `npm run check` exit 0 at 0.42.0: **209 UI/22 files** + **87 core + 7
  backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**;
  bundle **96.83 KB Vite / 95.72 KB check** JS (`index-CpJQwUcH.js`, 4.28 KB
  headroom), CSS **10.54/10.43 KB** (`index-pvD9uEzm.css`), HTML 0.49 KB.
  Browser smoke (demo Project flow axe 0 30, compact 844 tabs fit, 360 mobile
  axe 0 31, local v7/offline, gate), release WebView2 (Tauri project commands
  + lazy ProjectsBoard, project axe 0 29, Project badge, relaunch persistence)
  and hosted `ularis-server` 0.42.0 (offline/reconnect axe 0 28/28, schema 7)
  all zero exceptions. Rebuilt Windows artifacts: portable
  `Ularis.exe` **17,586,688 bytes** SHA-256 `5a066af2…aff8` (25/25), NSIS
  `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256 `38a52e1f…1392`
  (unsigned; old 0.41 removed); `release:verify` pass; `clean:debug` freed
  **7.47 GB**; clean release PID **27276** (106,496-byte schema-v7 DB; backups
  12-24 89 B, 12-25 617 B, 12-26 768 B). Linux v0.42 not rebuilt (v0.24
  manifest 2/2). Review
  `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`.

- **Update 2026-12-25 (v0.41.0):** owner-directed addition after v0.40.0:
  finite recurring tasks like "record a new video every day for a week" plus
  (next) projects + Gantt-style timeline research. Defining answers: optional
  end date + presets; Projects tab; project tasks are normal tasks; one
  subtask level; focused timeline; routines first (v0.41.0), then projects
  (v0.42.0). Implemented finite routines: migration 0006 `routines.end_date`
  (inclusive), Repeat select (Ongoing/1 week/2 weeks/1 month/Custom), ended
  card badge/read-only history, core validation/stats cutoff/reschedule
  rejection, Tauri/HTTP/browser-local/demo parity, sync/backup schema **v6**
  with lossless v4/v5 upgrades + `backup-v6.json`. Components of
  `npm run check` passed at 0.41.0: **200 UI/21 files** + 82 core + 5
  backup-compat + 14 desktop + 24 server lib + 1 server main + 3 doctests; hub
  build/check pass; bundle **99.56 KB Vite / 98.40 KB check** JS (`index-YPbSzEpU.js`,
  1.60 KB headroom), CSS **8.63/8.54 KB** (`index-p6qVX1_P.css`). Browser,
  WebView2 and hosted 0.41.0 smokes axe 0/zero exceptions (schema 6).
  Rebuilt Windows artifacts: portable `Ularis.exe` 17,017,856 bytes SHA-256
  `9fcfaf13…2071` (22/22), NSIS `Ularis_0.41.0_x64-setup.exe` 6,573,492
  bytes SHA-256 `f82c7886…3e78` (unsigned; old 0.40 removed);
  `release:verify` pass; `clean:debug` 9.73 GB freed; clean release PID
  18172 (DB 61,440 bytes; backups 12-24 89 B + 12-25 617 B). Cloudflare
  deployment/DNS and GitHub Releases still owner ops. ADR 0026 + review
  `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`.

- **Update 2026-12-25 (v0.40.0):** owner chose static app hub next after
  "continue as needed", then answered defining questions: canonical
  `https://apps.nottco.com/`, Ularis only now (second app planned; structure
  ready), donations hidden behind config, complete deployable output. Added
  `hub/` plain HTML/CSS + `site.json` + screenshots/favicon, dependency-free
  `scripts/build-hub.mjs`/`check-hub.mjs`/`serve-hub.mjs`, and
  `build:hub`/`preview:hub`/`check:hub`; `npm run check` now builds and checks
  the hub. Hub output: 196,826 B (HTML 10,200 + CSS 11,667 + assets 174,959,
  **0 JS**) + Ularis copy 468,679 B at `/ularis/`. Live Chrome smoke: axe 0
  desktop 1280/mobile 360 (22 passes each), no 360 overflow, non-inline
  controls ≥24/44 px, 0 scripts/0 external requests, images loaded/alts,
  canonical injected, donation hidden, `/ularis/?demo=1` and `?local=1`
  open with expected badges + service worker ready; zero exceptions. Full
  `npm run check` (Node 22.24.0) exit 0 at 0.40.0: 195 UI/21 + same Rust counts
  + hub build/check; bundle unchanged (98.76/97.62 KB JS, CSS 8.54/8.47 KB).
  Static/WebView2/hosted 0.40.0 smokes passed. Rebuilt Windows artifacts:
  portable `Ularis.exe` 17,047,552 bytes SHA-256 `de31e6c0…81dc` (22/22);
  NSIS `Ularis_0.40.0_x64-setup.exe` 6,566,294 bytes SHA-256
  `505479dd…c0f7` (unsigned; old 0.39 removed); `release:verify` pass;
  `clean:debug` freed 9.14 GB; clean release PID 19944. Cloudflare
  deployment/DNS and GitHub Release upload remain owner ops; review
  `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`.

- **Update 2026-12-25 (v0.39.0):** approved maintenance-audit follow-up
  (Node 22 LTS) completed after "continue as needed": moved
  `engines.node`/root lock metadata to **>=22.12.0**, added `.nvmrc` and
  `.node-version` pinned to verified **22.24.0**, installed/switched via
  nvm-windows from EOL Node 20.20.2 to Node 22.24.0 / npm 10.9.9. Clean
  `npm ci` exit 0 (248 packages, 251 audited, 0 vulnerabilities); full
  `npm run check` exit 0 at 0.39.0 (**195 UI/21 files** + 79 core + 4
  backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests;
  identical bundle 98.76 KB Vite / 97.62 KB check, CSS 8.54/8.47 KB, hashes
  `index-qpgwB43A.js`/`index-C7BUn_6A.css`). Static/WebView2/hosted 0.39.0
  smokes passed axe 0/zero exceptions. Rebuilt Windows artifacts under Node
  22.24.0: portable `Ularis.exe` 17,047,552 bytes SHA-256
  `3881cc1c…7d29a` (22/22); NSIS `Ularis_0.39.0_x64-setup.exe` 6,568,483 bytes
  SHA-256 `d6b43ec9…736d` (unsigned; old 0.38 removed); `release:verify` pass;
  `clean:debug` freed 6.72 GB; clean release PID 31176. Review
  `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`.

- **Update 2026-12-25 (v0.38.0):** owner said "Awesome lets rock the
  disability pass, ask defining questions as we go." Asked defining questions;
  owner chose live owner-guided pass (keyboard + Narrator first, safe test
  tasks; center ADHD/cognitive, screen reader, keyboard/motor, low-vision/
  contrast), fix concrete barriers now, built-in Windows tools, and
  **documented exception + alternatives** for heatmap 10–24 px WCAG 2.2 2.5.8
  (ADR 0024). Late-night Narrator check confirmed audio after manual launch
  (Win+Ctrl+Enter did not start it); owner deferred live session to daytime.
  Quick assisted/native pass fixed weekday/Undo/routine-confirm targets,
  completed-title hover/focus contrast, task/routine/modal focus returns
  (`data-autofocus`), gate role=status/autofocus/describedby, Always on top
  `menuitemcheckbox`, Share preview role=img, and quick-add live announcement.
  Tests: new `focusReturn.test.tsx` 5 + modalFocus +1 + Root +1 => **195 UI/21
  files** + same Rust counts; `npm run check` exit 0 at 0.38.0; initial JS
  **98.76 KB Vite / 97.62 KB check** (2.38 KB headroom), CSS 8.54/8.47 KB.
  Live Chrome audit 0 target failures/0 axe violations; static demo/browser-
  local, release WebView2, and real `ularis-server` 0.38.0 hosted smokes
  passed. Portable `Ularis.exe` 17,047,552 bytes SHA-256
  `044e118e…6637` (22/22); NSIS `Ularis_0.38.0_x64-setup.exe` 6,571,227 bytes
  SHA-256 `a5e6c772…f64f` (unsigned; old 0.37 removed); `release:verify` pass;
  `clean:debug` freed 6.72 GB; clean release PID 33852. Owner live session and
  external disabled-user/native assistive-tech testing remain open; review
  `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`.

- **Update 2026-12-24 (v0.37.0):** owner said "continue, move QR pairing
  decision to last." Implemented approved simple-improvement #8 (ADR 0023):
  hosted offline cache in separate IndexedDB `ularis-hosted-cache` using the
  browser snapshot engine; local-first mutations, 350 ms debounced
  `POST /api/v1/sync` merge, in-flight edit/version guard, online/focus/visibility
  retry, offline reopen via `ularis.hostedCache=ready`, direct-HTTP fallback,
  neutral header sync badge + `ularis-hosted-synced` live refresh, online-only
  backup restore with cache reset safety. No dependency/schema/server-route/
  sync-wire change; `ularis-browser` static store stays isolated. Tests: new
  `hostedOfflineBackend.test.ts` 5 + Root +2 + App +1 => **188 UI/20 files** +
  same Rust counts; `npm run check` exit 0 at 0.37.0; initial JS **98.18 KB
  Vite / 97.04 KB check** (2.96 KB headroom), CSS 8.53/8.46 KB; lazy
  hostedOfflineBackend 1.68 KB. Real `ularis-server` 0.37 Chrome smoke:
  online sync, offline write + "Offline · saved here", offline reload restored
  both tasks while server only had online task, reconnect merged offline task
  into server schemaVersion 5 + cleared badge, axe 0 online/offline, zero
  exceptions; static demo/browser-local + release WebView2 smokes passed.
  Portable `Ularis.exe` 17,047,552 bytes SHA-256 `49094d3d…1afe` (22/22), NSIS
  `Ularis_0.37.0_x64-setup.exe` 6,566,008 bytes SHA-256 `e337f651…1e6`
  (unsigned; old 0.36 removed); `release:verify` pass; `clean:debug` freed
  6.73 GB; clean release PID 34480. Owner moved **QR pairing** to last; review
  `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`.

- **Update 2026-12-24 (v0.36.0):** completed approved simple-improvement #4
  (delete/Undo polish + clearer empty hints): successful Undo shows a 4 s
  accessible "Task restored." status; failed restore keeps/restarts the Undo
  bar for retry with the sanitized error alert; Undo disables only while
  restoring; Today/day-detail empty copy explains the next action and green
  grid reward; accent-strong restore bar 7.58:1 + forced-colors border. No
  dependency/schema/sync/backend change. Tests: **180 UI/19 files** (restore
  failure/retry, restored-notice replacement, empty-copy assertions) + same
  Rust counts; `npm run check` exit 0 at 0.36.0; initial JS **97.67 KB Vite /
  96.58 KB check** (3.42 KB headroom), CSS 8.52/8.44 KB. Chrome static +
  release WebView2 smokes passed (empty hint, delete bar axe 0 26 passes,
  restored notice, schemaVersion 5 backup, axe 0 default/menu 28 passes,
  relaunch persistence, zero exceptions); portable `Ularis.exe` 17,043,456
  bytes SHA-256 `33f1ad2e…489a1` (21/21), NSIS `Ularis_0.36.0_x64-setup.exe`
  6,565,019 bytes SHA-256 `862223f7…c7835` (unsigned; old 0.35 removed);
  `release:verify` pass; `clean:debug` freed 8.93 GB; clean release PID 36624.
  Review `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`.

- **Update 2026-12-24 (v0.35.0):** code-growth simplification pass (owner
  request): audited source size/duplication/dead code; kept all approved
  features, consolidated ~410 duplicated offline-backend lines into shared
  `backendHelpers.ts`, lazy-loaded the in-memory demo transport out of the
  initial production bundle, removed dead `Routine::is_daily`, made
  internal-only helpers private, deduplicated Settings menu rows, corrected
  stale schema-v4 comments; no new dependency/schema/sync. **178 UI/19 files**
  (2 new Root lazy-demo tests) + same Rust counts; `npm run check` exit 0 at
  0.35.0; initial JS **97.47 KB Vite / 96.36 KB check** (3.64 KB headroom;
  -2.14 KB check), CSS 8.48/8.40 KB; lazy shared `backendHelpers` 1.10 KB +
  `demoBackend` 1.91 KB included only on demand. Chrome static (`?demo=1`/
  `?local=1`/gate) and release WebView2 smokes (no offline chunks loaded on
  desktop, task/backup/Settings menu, axe 0, relaunch persistence) passed with
  zero exceptions; portable `Ularis.exe` 17,043,456 bytes SHA-256
  `0d4c4a3d…fd29` (21/21), NSIS `Ularis_0.35.0_x64-setup.exe` 6,564,843 bytes
  SHA-256 `ae45033b…0188` (unsigned; old 0.34 removed); `release:verify` pass;
  `clean:debug` freed 8.97 GB; clean release PID 4492. Largest files remain
  `styles.css` 3,488, server `lib.rs` 2,432, `App.tsx` 2,095,
  `App.test.tsx` 2,002; no dead CSS selectors/vars found. Review
  `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`.

- **Update 2026-12-24 (v0.34.0):** added the desktop-only **Always on top**
  Settings pin toggle (ADR 0022): `Off`/`On` menu item with matching accessible
  name, native window pin via two added core window permissions
  (`set-always-on-top`/`is-always-on-top`), WebView2 localStorage
  `ularis.alwaysOnTop` restored on launch and cleared on API refusal; no new
  dependency/schema/network. Tests: `alwaysOnTopPreference.test.ts` 3 + App
  restore/toggle/refusal 2 => **176 UI/19 files**; release WebView2 smoke
  verified OS `is_always_on_top` true/false, relaunch restore, Off cleanup, axe
  0 in Off/On menu states (26 passes each), zero exceptions. Initial JS **99.68
  KB Vite / 98.50 KB check** (1.50 KB headroom), CSS 8.48/8.40 KB; rebuilt
  portable/NSIS + `clean:debug` 6.51 GB; clean app PID 23456. Tray icon, daily
  reminder notifications, and global quick-add hotkey remain future (new
  plugins/owner platform decisions); human Disability pass + heatmap 10–24 px
  decision, Linux/clean-VM, Node 22, signing/hosted sync, browser sync/
  off-device backups, final v1 tag remain.

- **Update 2026-12-23 (v0.33.0):** added the approved **"waiting on /
  delegated to" task metadata** (ADR 0021): optional `waitingOn` field (≤120
  chars, trimmed), inline edit input, open-row chip, `Waiting on others (N)`
  filter, task/day Markdown + Year overview HTML + trailing Tasks CSV
  `waiting_on` column, and migrations/adapters/tests across core/desktop/server/
  demo/browser-local. Schema bumped to **v5** (`tasks.waiting_on`); v4 backups,
  sync snapshots, and saved browser-local stores upgrade losslessly with empty
  `waitingOn`, v3/v6+ reject atomically, and `backup-v5.json` joins the kept v4
  fixture. Tests: **171 UI/18 files** + **79 core + 4 backup-compat + 14 desktop
  + 23 server lib + 1 server main + 3 doctests**; release WebView2 smoke verified
  chip/filter/v5 backup/axe 0 (28/26 passes)/forced colors/zero exceptions;
  initial JS **99.45 KB Vite / 98.28 KB check** (1.73 KB headroom), CSS
  8.48/8.40 KB; rebuilt Windows portable/NSIS + `clean:debug` 9.18 GB; clean app
  PID 13784. Remaining: human Disability accessibility pass + heatmap 10–24 px
  decision, real Linux desktop/clean-VM, Node 22, signing/hosted-sync decisions,
  browser-to-server sync/off-device backup follow-ups, final v1 tag.

- **Update 2026-12-23 (v0.31.0):** added the lazy browser-local IndexedDB
  backend (schema-v4 snapshot in `ularis-browser`, validated import/export,
  serialized queue/rollback, `?local=1`/remembered choice/unreachable-gate
  **Use this browser only**, **Browser only** badge, offline shell smoke; ADR
  0019). Real Chrome static/offline smoke + axe 0 violations; **163 UI tests/17
  files**; initial JS **98.33 KB Vite / 97.15 KB check** (2.85 KB check
  headroom), lazy backend 5.11 KB; portable/NSIS rebuilt (portable
  16,981,504 bytes SHA-256 `0020dda2...d3db`, NSIS 6,553,491 bytes SHA-256
  `573ad729...688b`). New maintenance risk: browser-local data lives only in
  that browser profile/origin (clearing site data erases it unless JSON backups
  are downloaded); no automatic off-device backup/sync yet. Owner also added
  the **Disability accessibility pass** to the roadmap backlog.

- **Update 2026-12-23 (v0.30.0):** M6 measured performance/a11y
  evidence pass on Windows 10 22H2 / Ryzen 5 2600 / 16 GB (release portable):
  cold fresh-profile 625.1 ms, warm median 521.9 ms, JS 97.81 KB Vite / 96.65
  KB check, CSS 8.02/7.94 KB, server idle 10.16 MB, toggle 4.6 ms pass; desktop
  idle memory 334.3 MB working set / 187.4 MB private commit vs 120 MB budget
  **not met; owner revised budget to ≤350 MB working set / ≤250 MB private
  commit (ADR 0018), so measured 334.3 / 187.4 MB now passes**; live axe-core
  audit found and fixed a serious WCAG 2.1 label-in-name violation on 7 desktop
  Settings menu items (0 violations after fix across six states), with a new
  automated menu accessibility test. Details in
  `docs/performance-a11y-evidence.md`.

- **Update 2026-12-22 (v0.28.0):** added recurring routine weekday
  schedule editing (card Edit schedule inline picker; core
  `set_routine_weekdays` + Tauri/HTTP/demo, no schema/sync bump, open-occurrence
  cleanup + today materialization, archived rejected, whole-span stat recalc in
  ADR 0016) and refreshed the portable README Settings/recurring-task notes.
  Remaining below unchanged (server scheduled backups/corrupt-DB recovery,
  Node 22 LTS, clean-VM/real-Linux checks, signing/auto-update, measured
  performance/a11y, remaining UI backlog).

- **Update 2026-12-22 (v0.27.0):** added Tasks CSV export in Settings
  (`ularis-YYYY-tasks.csv` for viewed year's active tasks; lazy builder with
  RFC 4180 quoting + formula guards; scrollable Settings menu). Docs re-verified
  before this feature. Remaining below unchanged (server scheduled backups/
  corrupt-DB, Node 22 LTS, clean-VM/real-Linux, signing/auto-update, remaining
  UI backlog).

## 1. What maintenance exists today

| Surface | Current mechanism | Manual effort / fragility |
| --- | --- | --- |
| Version bump/release | `scripts/check-version.mjs` (`npm run version:check`, incl. Cargo.lock), `scripts/bump-version.mjs` (`npm run version:bump -- <version>`), `scripts/verify-release-artifacts.mjs` (`npm run release:verify`), `CHANGELOG.md`, packaging scripts, docs checklists | Automated manifest/lock/Tauri/Cargo/CHANGELOG updates + release artifact verification (hashes, exe version, shortcut, NSIS, optional Linux manifest); humans still write release notes/docs evidence and rebuild Linux where needed |
| Tests/checks | `npm run check` = version + UI lint/typecheck/Vitest/build + `check:bundle` (100 KB JS / 20 KB CSS gzip guard) + Rust fmt/clippy/tests; manual verification + CDP in handoff | Requires local Node/Rust; no automatic PR/push CI; UI suite takes ~30-55s; time/locale/async races have been fixed in prior chunks |
| Dependency/security updates | Locked `package-lock.json`/`Cargo.lock`; `npm run audit:deps` (npm prod audit + RustSec `cargo audit` when installed; currently 1 allowed warning: chrono unmaintained RUSTSEC-2026-0543); `.github/workflows/` local-only/git-ignored | No Dependabot/Renovate or automatic advisory alerts in the public repo; Rust toolchain/Node/WebView/WebKitGTK updates are manual; RustSec warning not yet addressed |
| Data/storage | SQLite schema migrations 0001-0008; sync/backup snapshot `SYNC_SCHEMA_VERSION = 8` (v4/v5/v6/v7/v8 fixtures + compatibility policy v0.26.0/v0.33.0/v0.41.0/v0.42.0/v1.0.0; v7/v6/v5/v4 snapshots upgrade losslessly with v8 scheduling defaults, empty project/dependency defaults, routine endDate null, waitingOn empty); manual JSON backup/restore (v0.23.0), automatic rolling desktop backups (v0.25.0), scheduled server JSON backups (v0.29.0) and corrupt-DB recovery guidance (`docs/hosting.md` ?7) | Off-machine/encrypted copies, backup status API/UI and periodic restore drills remain manual; server HTTP restore is capped at 4 MiB (raw SQLite fallback documented); backups are plain JSON (not encrypted); schema bumps must follow `docs/backup-compatibility.md` |
| Legacy rename compatibility | Desktop copies legacy `com.tabular.desktop` once; server `TABULAR_*`/`tabular.db` fallbacks; UI `tabular.*` localStorage migration | Compatibility code/tests live indefinitely unless an owner-approved cleanup date is set; old personal data remains in older git history |
| Windows packaging | `npm run package:windows` portable exe + `.cmd` + Desktop `Ularis.lnk` + `SHA256SUMS.txt`; `package:windows:installer` NSIS current-user installer (unsigned) | Local release build + hash/manual verification; NSIS v0.21+ rebuilt but not reinstalled each time; unsigned SmartScreen warning; no MSI/auto-update/signing/clean-VM check |
| Linux packaging | Earlier WSL Ubuntu 24.04 builds produced `.deb`/AppImage v0.20-v0.24; clean Linux `PATH` needed for `linuxdeploy`; launch smoke under Xvfb+openbox. WSL distro was removed after disk cleanup; `release/linux/` holds v0.24.0 artifacts. | Current v0.29.0 has no Linux artifacts built locally; no real Linux desktop compositor/frameless/resize check, no clean-VM `apt install`, no CI runner; WSL setup is machine-specific and not reproducible from repo alone |
| Server/hosting | Rust Axum server, token auth, rate limit, 4 MiB `/sync` and `/backup` routes, static PWA, opt-in scheduled JSON backups (v0.29.0; env interval/retention, private files, canonical-only pruning) + corrupt-DB recovery guide; deploy templates/tutorials | Shared token/no per-device revocation; backups stay on-host/plaintext unless copied off; no backup status UI; global rate limit; HTTP allowed over trusted LAN/VPN; TLS/systemd reverse proxy is owner ops |
| CI/audits | `.github/workflows/` exists only locally and is git-ignored (repo purity decision 2026-12-21) | **No GitHub Actions/checks/security scans run on push.** A contributor cloning the public repo has no workflow files and must run `npm run check` manually; CI comes back only if owner wires local workflow files to a repo/private runner |
| Docs/agent handoff | README, CHANGELOG, docs/development, release, install, hosting, roadmap, HANDOFF, product-research, reviews, ADRs, skill (local-only) | Very high documentation volume; repeated stale facts (PIDs/paths/hashes) previously; every release touches many docs; handoff history is long; public repo has no CONTRIBUTING guide (now added) |
| Bundle budget | Initial JS **95.95 KB gzip / 100 KB** by `check:bundle` (4.04 KB headroom; Vite 97.05 KB / 2.95 KB); CSS **11.04/20 KB** (Vite 11.17, 8.96 KB check headroom); lazy `ProjectsBoard` 10.56, `projectHelpers` 4.18, `browserLocalBackend` 7.14, `demoBackend` 3.44, `hostedOfflineBackend` 1.82, `ConsistencyBoard` 3.63, `schedule` 1.08, `builders` 4.76, dialogs; `check:bundle` fails over budget | Keep new UI lazy; re-measure after each release |
| Build/debug disk growth | Repeated Tauri builds accumulate duplicate hashed `target/*/build` outputs (including ~1 GB `.lib` copies), debug artifacts, PDBs; reached **~42.4 GB** on 2026-12-22; WSL Ubuntu build image used another 21.7 GB | `npm run clean:debug` (`scripts/clean-debug.mjs`) removes `target/debug`, `target/release/build`, incremental cache, PDBs, old `tabular-*` files; preserves `release/`, release executables, and NSIS installer; supports `--dry-run`; run when `target/` grows or after heavy builds/releases. WSL distro was removed after confirming only Ularis build/test data |
| Security posture | CSP/COOP/CORP/security headers, constant-time token check, Origin guard, rate limit, local DB validation; security audit/review docs | Residual risks from security audit (global rate limit, shared token, plain HTTP option, no external scan auto); dependency vulnerabilities rely on manual audits; backup files contain plaintext notes/tasks |
| Repo hygiene | `release/`, `target/`, `node_modules/`, DBs, `.env`, local agent/workflow files ignored; MIT license; GitHub repo public | History still contains earlier personal paths/private IPs (sanitized in HEAD only); local ignored `.opencode`/AGENTS/deepseek not in public repo so future contributors can't read original agent rules; future contributors may add secrets by mistake without pre-commit scans |
| Codebase size / duplication | 49,579 code lines (excluding docs) across 130 files incl. tests; largest: `styles.css` 4,807, server `lib.rs` 3,151, `App.test.tsx` 2,380, `App.tsx` 2,211, `ProjectsBoard.tsx` 2,119, `browserLocalBackend.ts` 2,091, `project_repo.rs` 1,557; v1.0.0 added calendar/types/lag/baseline/critical/resources/drag core+UI+tests | Keep new UI lazy; split large modules only in dedicated tested refactors |

## 2. Problems that may arise (and what to do)

| Risk | What could happen | Current mitigation | Streamlining / next action |
| --- | --- | --- | --- |
| **Schema/backup compatibility drift** (High) | Adding a field/sync schema v8 can break old backups/clients if not converted; silent data loss if restore merges/upgrades wrongly. | `SYNC_SCHEMA_VERSION = 8`; core restore/merge and browser-local load/import accept v8 and upgrade v7 (scheduling defaults), v6 (empty project lists + task defaults), v5 (routine endDate null), v4 (waitingOn empty); older/future versions reject atomically; `backup-v4/v5/v6/v7/v8.json` fixtures + `backup_compat.rs`; duplicate active dependency edges collapse on merge; policy in `docs/backup-compatibility.md`. | Keep fixtures for at least two schema bumps; update policy/converters before next bump; tell users old peers must update both sides |
| **No automatic backups / data loss** (High) | User's database is corrupted/deleted, disk fails, or wrong machine restored; users may never click manual backup. | Manual JSON backup/restore (v0.23.0); desktop rolling backups v0.25.0 (launch refresh, 7 daily copies, Settings -> Backup status/folder, private perms); server scheduled JSON backups v0.29.0 (opt-in env folder/interval/retention, atomic private writes, startup + interval); corrupt-DB recovery guidance + clearer server open error. | Keep desktop/server backup folders private and copy off-machine periodically; periodic restore drill from both JSON and raw SQLite copies; consider optional encryption/backup status UI; schema/backup fixture policy remains. |
| **Public repo has no CI** (High/Medium) | A breaking change or vulnerable dependency lands because no GitHub Actions checks run; contributor has no workflow file; only maintainer local `npm run check` catches issues. | Local `npm run check` + manual audits; workflows exist locally ignored; `audit:deps` and `check:bundle` now part of local gates. | Keep public repo pure per owner, but document the **local gate** in `CONTRIBUTING.md` (done); add optional pre-push hook/script; if automation is desired later, use a separate private CI repo or explicitly re-track a minimal workflow. Never assume GitHub green. |
| **Manual version/release drift** (Medium) | Version mismatch, stale CHANGELOG heading, wrong hash, old NSIS/Linux artifact left in `target/release/bundle`, Desktop shortcut pointing old folder, release notes wrong. | `check-version.mjs` (incl. Cargo.lock), CHANGELOG requirement, package scripts, release checklist, handoff evidence; `version:bump` + `release:verify` added v0.26.0. | Use `npm run version:bump -- <ver>` then fill CHANGELOG; after packaging run `npm run release:verify` (hashes, README version, exe metadata, shortcut, NSIS, Linux manifest if present). Still update docs/evidence manually. |
| **Node/toolchain lifecycle** (Resolved v0.39.0; watch future LTS) | Node 20 was past LTS/EOL (Apr 2026); new Vite/Tauri/Rust may require newer Node/Rust; Windows/WSL versions can diverge. | **Node 22.24.0 LTS / npm 10.9.9 verified (v0.39.0):** `engines.node >=22.12.0` in package/lock, `.nvmrc`/`.node-version` pin 22.24.0, clean `npm ci` 0 vulnerabilities + full check + smokes/artifacts under Node 22; Rust 1.100.1 verified. | Keep Node 22 pin refreshed with security patches; when Node 22 approaches maintenance end (Apr 2027) or dependencies require it, repeat verification on the next active LTS (Node 24 already installed on this PC); keep Rust MSRV synced and run `npm outdated`/`cargo update` periodically. |
| **Dependency/security advisory blind spots** (Medium) | Vulnerable transitive npm/Rust crate or Tauri/WebKit update ships unnoticed; `cargo audit` not run automatically; no Dependabot alerts in repo. | `npm run audit:deps` runs npm production audit + RustSec `cargo audit` when installed; locked dependencies; CSP/headers. | Run `npm run audit:deps` monthly/quarterly with `npm outdated`/`cargo update` in a branch + full check; review advisories manually (current: 0 npm vulns, 1 allowed RustSec warning chrono unmaintained RUSTSEC-2026-0543). |
| **Test/workflow flakiness** (Medium) | UI tests depend on real `new Date()`/local timezone/midnight; async panel refresh races; timestamp-truncation races in core sync tests; current UI suite ~55-75s on a busy machine. | 215 UI/22 files + unit/integration tests; previous flakes fixed (`waitFor`, 3 ms sleep past ms truncation, bounded settings sync key removed setState-effect lint); axe scans; deterministic in-memory demo backend. | Inject a clock/date helper into tests or run with fixed TZ; audit `new Date()` in tests for year boundary/midnight; keep explicit waits around async refreshes; track flake frequency. |
| **Bundle budget exceeded** (Medium) | Next UI change could push initial JS over 100 KB or CSS over 20 KB. | v1.0.0 initial JS 95.95 KB check (4.04 KB headroom; Vite 97.05 KB / 2.95 KB); lazy Projects/tasks boards/dialogs/builders/browser-local/hosted-offline/projectHelpers; `npm run check:bundle` enforced in `check:ui`/`check`. | Keep new UI lazy; `check:bundle` fails over 100 KB initial JS / 20 KB CSS; re-run size/unused-code audit before large features. |
| **Static hub drift/deploy** (Low-Medium) | Canonical URL, links, assets, or image alts drift; Cloudflare Pages/DNS and GitHub Release upload are not live yet; donation/app catalog incomplete. | `hub/site.json` single config + `build-hub.mjs`/dependency-free `check-hub.mjs` wired into `npm run check`; plain HTML/CSS, no scripts/remote assets; `docs/hub.md` deploy steps; live Chrome axe 0 desktop/mobile + demo/local smoke. | Deploy `hub/dist` to Cloudflare Pages, attach `apps.nottco.com`, upload GitHub Release binaries, add the planned second app card, enable donation URL when chosen, refresh screenshots before launch. |
| **Linux/desktop packaging reality gap** (Medium) | Linux `.deb`/AppImage was smoke-tested only under WSL Xvfb/openbox (latest local artifacts v0.24.0); real compositor frameless/transparency/resize, tray/desktop integration, clean VM install, or future WebKitGTK updates may fail; WSL `linuxdeploy` PATH gotcha; AppImage FUSE/exec permission. | v0.24 artifacts/notes retained; docs/install/review document limits; clean PATH note; `release:verify` flags missing current-version Linux artifacts as a note (`--require-linux` to fail). | Reinstall Linux/WSL or use Linux CI to build current artifacts, test a real Linux VM/desktop once (compositor + `apt install ./*.deb`), record result; watch Tauri/WebKitGTK release notes; decide signing/auto-update later. |
| **Windows installer trust/support** (Medium) | Unsigned NSIS triggers SmartScreen; users question warnings; no auto-update means manual upgrades; clean-VM/interactive wizard visual not tested; installer rebuilt each release but only v0.20 was installed/uninstalled. | NSIS currentUser, embedded WebView2 bootstrapper, license page, publisher `Ularis`, silent flow verified v0.20; portable exe provides fallback. | Decide on code signing (cost) or clearly label unsigned in release notes; re-run silent install/upgrade/uninstall on clean VM before v1; document upgrade steps in install/release docs. |
| **Server ops/data risk** (Medium) | Self-hosted server disk/database lost, token leaked, exposed over plain HTTP, or token rotation breaks sync/phone. | Token auth (min 16 chars), rate limit, Origin guard, CSP/headers, sync/backup routes 4 MiB limit, opt-in scheduled schema-v8 JSON backups with pruning/private writes (v0.29.0), corrupt-DB recovery guide, hosting docs/systemd/nginx/Caddy templates. | Copy server backups off-host + periodic restore drill; token rotation + per-device token/per-IP limiter follow-ups; HSTS/reverse proxy checklist; optional backup status endpoint/encryption; use raw SQLite copy for snapshots over the 4 MiB API restore cap. |
| **Docs/handoff drift & volume** (Medium) | Conflicting “current” facts across README/roadmap/HANDOFF/release/reviews; stale PIDs/hashes/old gaps; a new contributor or maintainer can't tell canonical current state from history; heavy editing per release. | HANDOFF/release/roadmap updates, changelog; `CONTRIBUTING.md` now documents public workflow; product-research/maintenance docs. | Keep **one canonical current-state page** (`HANDOFF` or trimmed `README` pointers), archive old handoff rows/reviews out of day-to-day docs, move version-specific hashes to release notes only, add a “last verified” date/evidence table, and use scripted release evidence to avoid manual copy errors. |
| **Single-maintainer / bus factor** (Medium) | Owner unavailable or forgets yearly/quarterly tasks; release/signing keys (future) lost; community contributions have no review guide. | MIT license, thorough docs, skill/rules (local), deterministic checks, tests, simple architecture. | Add public `CONTRIBUTING.md` (done), issue/PR templates, documented maintainer calendar (below), shared/escrowed signing credentials if ever used, keep architecture/ADR decisions up to date; consider a second maintainer/contributor review for security-sensitive changes. |
| **Legacy Tabular compatibility cleanup** (Low/Medium) | Old migration/fallback code/tests linger forever; new contributors confused why `com.tabular.desktop`/`TABULAR_*` exist; security surface (legacy tokens/paths). | Documented v0.19 migration; tests; legacy database untouched; fallbacks only when new names absent. | Set a deprecation/cleanup milestone (e.g., v1.x or after 6–12 months of v0.19+ use) and document criteria; keep a legacy fixture test until removal. |
| **License/compliance/website drift** (Low) | GitHub Pages/Cloudflare site violates hosting terms or misses license/attribution; third-party name/domain concerns. | MIT `LICENSE` + metadata in manifests/Cargo/Tauri; `docs/name-research.md`; GitHub Pages terms researched in `docs/product-research.md`. | Keep donation/open-source hub on Cloudflare Pages if any commercial/SaaS idea appears; keep MIT notice in downloads/website; avoid trademark claims; include license in any hosted static app. |
| **Backup privacy/handling** (Low/Medium) | JSON backups contain plaintext tasks/notes; user shares/leaves them in cloud storage; automatic desktop/server backups copy them on-host; browser-local data lives in IndexedDB and is erased by clearing site data; backups include tombstones but not tokens/settings. | Dialog explains restore and browser-local clearing risk; review documents plain JSON/no tokens; desktop/server auto backups use private Unix permissions (server new folder 0700/files 0600, atomic temp+rename); browser-local has validated JSON export/import + no silent server/local switching; docs warn to keep backups private. | Keep backup folders private (not cloud-synced/uploaded); download browser-local JSON backups before clearing site data; copy off-host yourself; future optional encrypted backup and browser-to-server sync; server keeps newest 7 by default (configurable 1-365), desktop keeps 7 daily, manual files never pruned. |
| **Disk/debug artifact growth** (Medium/High) | Repeated Tauri/Android/Rust builds leave duplicate hashed build-script outputs and debug symbols; `target/` reached 42.4 GB (debug 37 GB, release build caches 5 GB) and WSL 21.7 GB. | `npm run clean:debug` (v0.25.0) trims safe paths, reports reclaim, preserves release deliverables; run after heavy builds/monthly. | Watch free disk; run `npm run clean:debug` when `target/` grows or after release packaging; avoid removing `release/` or `target/release/bundle`; reinstall WSL only temporarily for Linux package builds and remove it afterward. |

## 3. Recurring maintenance calendar (lightweight)

| Cadence | Task | Commands / artifacts |
| --- | --- | --- |
| **Every change** | Run full gate, update CHANGELOG if user-visible, keep new UI lazy; no secrets/local data staged | `npm run check`; `git diff --check`; `git status` |
| **Every release** | Bump versions/locks + CHANGELOG, rebuild portable/NSIS/Linux, verify hashes + Desktop shortcut + runtime smoke, update HANDOFF/release notes/roadmap/review; trim build caches if disk grew | `npm run version:bump -- <version>` + fill CHANGELOG; `npm run version:check`; `npm run check`; `npm run package:windows`; `npm run package:windows:installer`; Linux host/WSL `npm run package:linux`; `npm run release:verify`; smoke test; `npm run clean:debug` after packaging (keeps deliverables) |
| **After heavy builds / monthly** | Trim debug/release build caches and PDBs; check directory size and disk free space | `npm run clean:debug -- --dry-run` then `npm run clean:debug`; verify `release/` and NSIS bundle remain |
| **Monthly** | Dependency/security audit; inspect `npm outdated`/`cargo outdated`-equivalent; check open GitHub issues; verify backup/restore once with a test DB; copy server/desktop backup folders off-machine | `npm run audit:deps`; manual Settings -> Backup roundtrip (desktop/hosted/browser-local) + desktop/server automatic backup folder check + restore drill (`docs/hosting.md` ?7) |
| **Quarterly** | Update Node/Rust/Tauri/WebKitGTK on a branch; run full checks + Windows/Linux artifact smoke; review roadmap; prune stale handoff notes/docs claims; re-run largest-file/unused-code/bundle audit | Branch + `npm run check` + package builds; update `maintenance-audit.md` if process changes |
| **Before v1 / yearly** | Clean-VM Windows install/uninstall/wizard visual; real Linux VM/compositor/package-manager test; restore drill from backup; review license/security/threat model; decide signing/auto-update/hosted sync | Release checklist in `docs/release.md`; record evidence in `docs/HANDOFF.md` + review |

## 4. Streamlining recommendations (priority order)

1. **Backup durability (High, desktop done v0.25.0; server done v0.29.0):**
   desktop writes automatic rolling local backups on launch
   (`<app data>/backups/ularis-auto-YYYY-MM-DD.json`, newest 7 kept, same-day
   refresh, status/folder in Settings -> Backup); server writes opt-in
   scheduled schema-v5 JSON backups (`ULARIS_BACKUP_DIR`, interval/keep env,
   atomic private writes, canonical-only pruning, v0.29.0) and
   `docs/hosting.md` covers corrupt-DB recovery for both. Remaining: periodic
   restore drill, copying backups off-machine, optional encryption/status UI.
2. **Schema/backup compatibility policy (High, done v0.26.0):** implemented in
   `docs/backup-compatibility.md` with checked-in v4/v5 fixtures
   (`backup-v4.json`, `backup-v5.json`) and integration tests
   `crates/core/tests/backup_compat.rs`. The v0.33.0 v4→v5 conversion (default
   `waitingOn` empty + reject v3/v6+) followed it; keep old fixtures convertible
   and add conversion/rejection tests per policy on any future bump.
3. **Local CI/audit helper (High, done v0.26.0 + optional pre-push hook):**
   `npm run audit:deps` (npm prod audit + RustSec `cargo audit`) and
   `npm run check:bundle` (100 KB JS / 20 KB CSS gzip gate in `check:ui`) are
   implemented; public repo stays workflow-free. Optional remaining: git
   pre-push hook calling `npm run check`; never assume GitHub Actions runs.
4. **Release automation (Medium, done v0.26.0):** `scripts/bump-version.mjs`
   (`npm run version:bump -- <version>`) updates manifests/Cargo/Tauri/locks +
   CHANGELOG heading; `scripts/verify-release-artifacts.mjs`
   (`npm run release:verify`) checks hashes/exe metadata/shortcut/NSIS (+Linux
   when present). Humans still fill release notes/docs evidence and build Linux
   when available.
5. **Toolchain currency (done v0.39.0):** `engines.node`/lock moved to
   `>=22.12.0`; `.nvmrc`/`.node-version` pin verified **22.24.0**; clean
   `npm ci` + full check + smokes/artifacts passed under Node 22.24.0 / npm
   10.9.9. Remaining routine: refresh Node 22 patches and schedule dependency
   bumps + full checks; plan the next LTS move when Node 22 approaches EOL.
6. **Test determinism (Medium, small):** inject/freeze “today” in tests and run
   with fixed timezone; replace real sleeps where possible with deterministic
   callbacks or keep the 3 ms truncation margin; review date-boundary tests
   (New Year/midnight/DST) before releases.
7. **Real-platform verification (Medium, medium):** run a clean Windows VM
   NSIS install/upgrade/uninstall + interactive wizard check and a real Linux
   desktop/VM `.deb`+AppImage test; record results; then mark M5 complete.
8. **Docs simplification (Medium, small):** keep README/install/development
   concise and current; archive old detailed handoff rows/reviews into
   `docs/reviews/archive/` or trim when they hinder finding current state;
   keep release hashes in release notes/HANDOFF only; add a tiny “current
   state” index. Continue `CONTRIBUTING.md` as the public maintenance entry
   point.
9. **Server hardening follow-ups (Medium, medium/large):** per-IP rate limit,
   per-device tokens/revocation, off-machine/encrypted backup copy, backup
   status endpoint, log redaction check, HTTPS/Tailscale deployment checklist.
   (Tracked from security audit; built-in scheduled JSON backups done v0.29.0.)
10. **Owner decisions before v1 (Medium):** code signing / auto-update (cost vs
    SmartScreen), hosted sync/SaaS vs free+donations (see
    `docs/product-research.md`), native mobile wrapper vs PWA, domain/hosting
    under nottco/Cloudflare.

## 5. Immediate low-risk checklist for the next work chunks

- [x] Document maintenance calendar/risks (`docs/maintenance-audit.md`) and
  public contributor guide (`CONTRIBUTING.md`).
- [x] Keyboard shortcut sheet + global shortcuts (v0.24.0) with input/dialog
  guards.
- [x] Automated initial-JS gzip budget check + `audit:deps` script (v0.26.0:
  `check:bundle` in `check:ui`, `audit:deps` with npm production audit + RustSec
  when installed).
- [x] Add rolling local desktop backups + backup status in Backup dialog
  (v0.25.0).
- [x] Add server scheduled JSON backups + corrupt-DB recovery guidance
  (v0.29.0: opt-in env scheduler, tests, server runtime smoke, docs/hosting.md
  recovery guide + clearer server open error, ADR 0017).
- [x] Add `npm run clean:debug` and recurring debug-cleanup notes
  (v0.25.0; removed 42.4 GB of accumulated artifacts once and another 6.42 GB
  after the final build; repo back to ~323 MB).
- [x] Add backup/sync schema compatibility fixture + policy (v0.26.0:
  `crates/core/tests/fixtures/backup-v4.json`, `backup_compat.rs`,
  `docs/backup-compatibility.md`; v0.33.0 added `backup-v5.json` + v4→v5 upgrade).
- [x] Add `bump-version` / `verify-release-artifacts` scripts (v0.26.0:
  `npm run version:bump`, `npm run release:verify`); `check:bundle` and
  `audit:deps` also added and documented.
- [x] **"Waiting on / delegated to" chip/filter + schema v5 compatibility**
  (v0.33.0, ADR 0021: optional `waitingOn`, inline editor, chip/filter,
  Markdown/HTML/CSV exports, migration 0005, lossless v4 backup/sync/
  browser-local upgrade, `backup-v5.json`; 171 UI/18 + 79 core + 4
  backup-compat tests, live release WebView2 smoke/axe 0/forced colors).
- [x] Desktop **Always on top** pin toggle (v0.34.0, ADR 0022: Settings
  Off/On item, two core window permissions, `ularis.alwaysOnTop` localStorage
  restored on launch, browser/PWA hidden; 176 UI/19 + release WebView2 smoke
  axe 0/relaunch persistence; tray/reminders/global quick-add hotkey remain
  future pending plugins/owner decisions).
- [x] Code-growth simplification pass (v0.35.0: shared `backendHelpers.ts`
  removing ~410 duplicated offline lines, lazy `demoBackend` chunk out of the
  initial bundle (-2.14 KB check JS), dead/internal helper cleanup, no dead CSS
  found, stale schema-v4 comments fixed; Chrome static + WebView2 smokes; review
  `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`).
- [x] Undo restore feedback + clearer empty/first-run hints (v0.36.0: 4 s
  "Task restored." status, restore-failure retry keeping Undo, clearer
  Today/day-detail empty copy, accent-strong/forced-colors checks; 180 UI/19 +
  Chrome static + WebView2 smokes; review
  `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`).
- [x] Hosted offline cache + offline PWA writes (v0.37.0, ADR 0023: separate
  `ularis-hosted-cache` IndexedDB, local-first mutations, debounced
  `/api/v1/sync` merge with in-flight guard, offline reopen, sync badge/live
  refresh, online restore; 188 UI/20 + real server offline/reconnect Chrome
  smoke + static/WebView2 smokes; review
  `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`; QR pairing
  moved to last by owner).
- [x] Accessibility quick pass + owner heatmap decision (v0.38.0, ADR 0024:
  documented exception + alternatives for 10–24 px heatmap; weekday/Undo/
  routine-confirm targets 24 px, completed-title contrast, inline/routine/
  modal/delete/Undo focus returns, gate status/autofocus/describedby, Always on
  top menuitemcheckbox, Share preview role=img, quick-add live announcement;
  195 UI/21 + live Chrome audit + static/WebView2/hosted smokes; review
  `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`; owner
  live Narrator/keyboard session deferred to daytime and external disabled-user/
  native assistive-tech sessions remain open).
- [x] Node 22 LTS verification + toolchain file (v0.39.0: Node 22.24.0 / npm
  10.9.9, engines >=22.12.0, `.nvmrc`/`.node-version`, clean `npm ci`, full check
  + static/WebView2/hosted smokes + Windows artifacts under Node 22; review
  `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`).
- [x] Static app hub source + deployable build (v0.40.0, ADR 0025: hub/
  plain HTML/CSS + site.json canonical apps.nottco.com/donation slot/apps,
  build:hub -> hub/dist with hub at / + Ularis at /ularis/, check:hub wired
  into check, preview:hub, 196,826 B 0-JS hub output, live Chrome axe 0
  desktop/mobile + demo/local smoke + static/WebView2/hosted 0.40 smokes;
  review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`; Cloudflare
  deployment/DNS + GitHub Release upload remain owner ops).
- [x] Finite recurring routines (v0.41.0, ADR 0026: optional inclusive
  `routines.end_date` migration 0006 + Repeat presets Ongoing/1 week/2 weeks/
  1 month/Custom, Ended read-only cards keeping history, core validation/stats
  cutoff, Tauri/HTTP/browser-local/demo parity, sync/backup schema v6 with
  lossless v4/v5 upgrades + `backup-v6.json`; 200 UI/21 + 82 core + 5
  backup-compat + 24 server tests, browser/WebView2/hosted smokes axe 0,
  artifacts/PID 18172; review
  `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`; end-date
  editing/occurrence count not included).
- [x] Projects + focused accessible timeline (v0.42.0, ADR 0027): migration
  0007 projects/dependencies + task project/parent/end_date/is_milestone;
  one-level subtasks/milestones/parent roll-up, finish-to-start dependencies
  with cycle rejection + forward date push, delete detach, Tauri/HTTP/
  browser-local/demo/hosted parity, lazy Projects tab + lazy Tasks board,
  accessible task table + original SVG timeline, schema/sync v7 with lossless
  v6/v5/v4 upgrades + `backup-v7.json`, research `docs/projects.md`; 209
  UI/22 + 87 core + 7 backup-compat + 25 server tests; browser/WebView2/hosted
  smokes axe 0; artifacts/PID 27276; review
  `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; FS-only/no
  resources/costs/baselines/critical path yet.
- [x] v1.0.0 project scheduling upgrades + final tag (ADR 0028): working
  weekdays + non-working dates, FS/SS/FF/SF + 0-3650 working-day lag, parent
  date auto-span, critical path, baselines, optional assignee/flat cost/
  currency total, pointer drag move/resize + accessible table, migration
  0008 + sync/backup v8 with lossless v7/v6/v5/v4 upgrades + `backup-v8.json`;
  215 UI/22 + 94 core + 8 backup-compat + 25 server tests; browser/WebView2/
  hosted smokes axe 0; Windows artifacts portable SHA `c6b713b0...6463` /
  NSIS `98ab94db...fd66`, `release:verify` pass, clean:debug 10.69 GB, PID
  27684; owner-accepted known issues `docs/known-issues.md`; review
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`; tag
  `v1.0.0`.
- [ ] Clean Windows VM + real Linux desktop/package-manager smoke tests.
- [x] Measure performance budgets + live axe audit + fix label-in-name
  (v0.30.0: evidence in `docs/performance-a11y-evidence.md`; startup, bundle,
  server RSS, toggle pass; live axe 0 violations after Settings menu fix).
- [x] Owner revised desktop idle-memory budget (v0.30.0 follow-up, ADR 0018:
  ≤350 MB summed working set / ≤250 MB private commit on Windows WebView2;
  measured 334.3 / 187.4 MB passes; original 120 MB not met).
- [x] Browser-local IndexedDB static PWA backend + validated backup/offline
  smoke (v0.31.0, ADR 0019; lazy 5.11 KB, 163 UI/17 tests, real Chrome
  static/offline/axe smoke, desktop axe smoke).
- [x] Assisted/automated **Disability accessibility pass** portion (v0.32.0,
  ADR 0020: modal focus/Escape/trap/restore, forced-colors, 24 px non-heatmap
  targets, axe/AX/reflow/reduced-motion evidence in
  `docs/disability-accessibility-pass.md`).
- [ ] Human **Disability accessibility pass** (owner live Narrator/keyboard
  session deferred to daytime + external disabled participants/native screen
  readers/switch/voice/phones; heatmap decision resolved as documented
  exception + alternatives, ADR 0024) + remaining clean-VM/real-Linux checks.
- [x] v1.0.0 tagged with owner-accepted known issues (`docs/known-issues.md`): release signing/auto-update, hosted-sync model/off-device backups, Linux artifacts and human live AT sessions accepted/deferred.
- [x] v1.1.0 desktop updater + release workflow + accessibility hardening
  (ADR 0029): Rust updater commands/pinned key/GitHub Releases latest.json,
  prompt dialog + optional launch check + portable manual notice, public tag
  release workflow + `release:manifest`, optional Windows Authenticode
  scaffold/verification, skip link/shortcut metadata/modal inert/prefers-contrast
  tokens/focus/status/error descriptions; 224 UI/23 + same Rust counts; smoke
  axe 0/zero exceptions; unsigned Windows artifacts portable SHA
  `9b20fa9f...a770` / NSIS `c04496c1...b8ad` + updater signature; review
  `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`; owner ops:
  certificate/GitHub secrets + v1.1.0 tag/Release, local Linux rebuild.
