# Changelog

All notable changes to Ularis (formerly developed under the working name
Tabular) are recorded here. Releases use semantic-style milestone versions;
the single source of truth is the root `package.json`, verified against the
other manifests by `npm run version:check`. Dates are local development dates
(UTC offsets may differ on release).

## [1.3.0] - 2026-12-29

### Added

- **Human-friendly Phone access passphrase (desktop Phone host):**
  - New phone-host tokens are generated locally in Rust as 7 easy lowercase
    words joined by hyphens (for example
    `amber-cabin-drift-ember-frost-grove-honey`), using uniform bytes from the
    existing OS-backed UUIDv4 generator and a fixed 256-word list (56 bits;
    still far beyond the server's failed-attempt rate limit). No new runtime
    dependency.
  - The Phone access dialog keeps existing tokens working (including older
    64-hex codes, so already-paired phones are not locked out) and adds a
    **New passphrase** button that rotates the token and restarts the embedded
    host; phones enter the new passphrase once.
  - The hosted/phone token gate now accepts passphrase words typed with spaces
    or hyphens and in any capitalization (`Amber cabin drift...` normalizes to
    `amber-cabin-drift...`), leaves opaque/hex tokens unchanged, and adds a
    **Show/Hide** button plus mobile-friendly autocorrect/autocapitalize-off
    attributes so the passphrase is easy to check while typing.
  - Dialog labels/hints clarify "Access token or passphrase", that QR codes
    never contain the token, and that new passphrases use 7 simple words.

### Changed

- Version bumped to **1.3.0**; schema/storage/sync remain **v8** with no
  migration or backup format change. Includes the v1.2.0 Phone access QR codes
  and centered scheduled heatmap dot in the same local release refresh.

### Notes

- Existing `phone-host-token.txt` contents are preserved until the owner clicks
  **New passphrase** in Settings -> Phone access; rotating requires entering
  the new passphrase once on each paired phone (and updating Desktop Sync if it
  reused the old phone-host token). Uniform 56-bit passphrases are intended for
  the rate-limited local/Tailscale phone host, not as a replacement for
  high-entropy tokens on a public server.
- Verified with full `npm run check`, release smoke checks, rebuilt Windows
  portable + signed updater NSIS artifacts at 1.3.0, and Desktop shortcut
  verification; evidence is in `docs/release.md`,
  `docs/reviews/2026-12-29-phone-passphrase-v1.3.0-review.md`, and
  `docs/HANDOFF.md`. GitHub tag publishing remains a separate owner step.

## [1.2.0] - 2026-12-29

### Added

- **Phone access QR codes (desktop Phone host, ADR 0013 amendment):**
  - The Phone access dialog now renders local QR codes for every reachable
    Tailscale and Wi-Fi/LAN address (`render_phone_url_qr` Tauri command reuses
    the existing Rust `qrcode` crate; no new dependency, no server route, no
    schema/sync change). Scan with the phone camera instead of typing an IP.
  - QR codes encode the plain `http://<ip>:<port>/` address only. User info,
    query strings, and fragments are rejected, and the 64-character access
    token is never placed in the URL or QR payload; the token is still entered
    once on the phone.
  - Loopback-only (`127.0.0.1`/`localhost`) setups get a calm hint instead of a
    useless QR code; each QR card is labelled Tailscale or Wi-Fi / LAN with the
    address below it and an accessible image name.
  - UI helpers (`apps/ui/src/data/desktopHost.ts`) classify reachable addresses
    and convert the locally rendered SVG into a CSP-safe `data:` image; unit
    tests cover labels/filtering/data URL and App tests cover QR rendering and
    the loopback fallback.

### Changed

- **Scheduled heatmap dot centered:** the single teal-blue schedule marker is
  now centered in its day cell instead of sitting in the bottom-right corner
  (CSS comment notes that any future additional markers in one cell should be
  laid out together rather than overlapped).
- Version bumped to **1.2.0**; schema/storage/sync remain **v8** with no
  migration or backup format change.

### Notes

- Verified with full `npm run check`, release smoke checks, rebuilt local
  Windows portable + signed updater NSIS artifacts, and re-verified the Desktop
  shortcut points at `release\Ularis\Ularis.exe`. Evidence is recorded in
  `docs/release.md`, `docs/reviews/2026-12-29-phone-qr-schedule-dot-v1.2.0-review.md`,
  and `docs/HANDOFF.md`. GitHub tag publishing is a separate owner step.

## [1.1.0] - 2026-12-26

### Added

- **Desktop in-app updates from GitHub Releases (ADR 0029):**
  - `tauri-plugin-updater` 2.14.1 is wired through Rust-only Tauri commands
    (`check_for_updates`, `install_update`); the UI never receives update URLs,
    signatures, or direct plugin permissions. The public updater key is pinned
    in `tauri.conf.json` and endpoints read
    `https://github.com/OopsieLazy/ularis/releases/latest/download/latest.json`.
  - Desktop Settings adds **Check for updates** (lazy `UpdateDialog` chunk)
    with checking/up-to-date/available/error/progress/installed states,
    release notes, and explicit **Install update** confirmation (never installs
    automatically). Progress/install events update an accessible live status and
    native progress bar.
  - Optional launch check (default On, preference
    `ularis.updates.autoCheck`) opens the prompt only when a newer signed
    release is found; offline/launch failures stay quiet. The dialog explains
    that portable copies (`Ularis.exe`) update manually from GitHub Releases
    while automatic installation applies to the installed NSIS desktop app.
  - Builds emit Tauri updater artifacts/signatures when
    `TAURI_SIGNING_PRIVATE_KEY` is present. `npm run release:manifest` /
    `scripts/generate-updater-manifest.mjs` creates `latest.json` and extracts
    matching CHANGELOG release notes from the signed artifacts, validating the
    tag/version and signature files.
- **Release workflow published (owner-approved GitHub Actions on tags):**
  `.github/workflows/release.yml` (plus manual `workflow_dispatch` dry-run
  builds that skip publishing) verifies version/checks, builds Windows
  portable + NSIS + signed updater artifact and Linux `.deb`/AppImage + signed
  updater artifact, runs `verify-release-artifacts`, and publishes a GitHub
  Release with `latest.json` via `gh`. Repository secrets carry the updater
  private key and optional Windows Authenticode certificate.
- **Optional Windows Authenticode signing scaffold:** `scripts/windows-signing.mjs`,
  `scripts/package-windows-installer.mjs`, `verify-release-artifacts`
  Authenticode reporting (`--require-signed` to enforce), and `docs/signing.md`
  with current certificate costs/options. Builds remain unsigned until the
  owner supplies a certificate or custom sign command; no secrets are stored in
  the repo.
- **Accessibility hardening:** skip link to the focused main landmark,
  `aria-keyshortcuts` metadata for tab/quick-add shortcuts, background `inert`
  isolation while any modal is open, stronger `prefers-contrast: more` tokens,
  stable focus after project/task create/delete, timeline `aria-describedby`
  hint, loading status announcements, and token-gate `aria-invalid`/error
  description.

### Changed

- Version bumped to **1.1.0**; schema/storage/sync remain **v8** (no migration
  or backup format change). Initial UI bundle stays within budget with the
  update dialog lazy-loaded.
- Release documentation now covers GitHub Actions release publishing, required
  secrets, signed updater manifest generation, and Windows signing steps.

### Notes

- The free Tauri updater private key was backed locally outside the repo and
  added to GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY` using the
  existing repository credential. Dry-run workflow run
  `52022612375` (Windows + Linux builds, publish skipped) and tag release run
  `52024140503` both succeeded; annotated tag `v1.1.0` and the GitHub Release
  https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 were published with
  Windows portable/NSIS + updater signature and Linux `.deb`/AppImage +
  updater signature plus `latest.json` and `CHANGELOG.md` notes.
- **Certificate decision (2026-12-26):** the owner backburnered the Windows
  Authenticode certificate because they do not want a recurring subscription;
  all published v1.1.0 Windows builds remain **unsigned** (SmartScreen may
  warn). Update integrity uses the Tauri updater signature (pinned public key)
  plus GitHub HTTPS and the published `SHA256SUMS-windows/linux.txt`
  manifests; SHA-256 checks are for manual download verification and do not
  replace SmartScreen publisher trust. A future certificate or free SignPath
  Foundation approval can be added via secrets without code changes.
- **Real upgrade test (2026-12-26):** built a temporary signed v1.0.9 test
  installer from the updater code (version bump restored afterward; not
  published), installed it, let its update dialog prompt v1.1.0 from the live
  GitHub Release `latest.json`, clicked **Install update**; Tauri verified the
  signed manifest, downloaded the published CI installer and upgraded the
  installed app from 1.0.9 -> 1.1.0 (restarted), preserving the 106,496-byte
  schema-v8 DB. The temporary install was uninstalled and the portable release
  restored.
- Existing v1.0.0 builds are unsigned and have no updater, so the first
  auto-updatable release must still be installed manually once; later tagged
  releases update the NSIS-installed app (portable copies and `.deb` installs
  remain manual).

## [1.0.0] - 2026-12-26

### Added

- **Advanced project scheduling, baselines, critical path, drag editing, and
  lightweight resources/costs (ADR 0028; research updated in
  `docs/projects.md`):**
  - **Working calendars:** each project has working ISO weekdays (Mon-Sun
    checkboxes; default every day so existing projects keep dates), explicit
    non-working dates (up to 500), and a plain optional currency label
    (default empty). Working days drive dependency shifts, task durations, and
    critical-path float; changing settings normalizes dates forward only.
  - **Dependency types + lag:** FS (finish-to-start), SS (start-to-start), FF
    (finish-to-finish), and SF (start-to-finish) with non-negative working-day
    lag 0..3650; minimal forward date push preserves working-day duration.
    Duplicate/self/cross-project/cycle links and dependencies touching parent
    summary tasks are rejected.
  - **Parent auto-span:** parent task dates automatically span their active
    direct subtasks (single day -> no end date); parent date fields are derived
    and read-only in the edit form, while parent completion/progress roll-up is
    unchanged. Deleting/restoring/moving a child re-derives parent dates.
  - **Critical path:** zero-float leaf tasks and tight critical dependency links
    are computed in core (`ProjectDetail.criticalTaskIds` /
    `criticalDependencyIds`) and mirrored in lazy demo/browser-local helpers;
    Projects shows **Critical** badges (non-color-only), highlights timeline
    bars/arrows, and reports the critical task count.
  - **Baselines:** Save/Update/Clear baseline snapshots active task start/end
    dates (`project.baselineSavedAt`); timeline draws baseline bars beneath
    current bars and the table shows baseline date ranges; moving dates or
    editing metadata never alters the saved baseline.
  - **Lightweight assignee + flat cost:** optional task assignee (<=80 chars)
    and flat cost in minor units (`costCents`, >=0 <=1e12) plus project currency;
    project header shows total cost when any cost is set. No rates, time
    entries, or accounting.
  - **Drag editing:** in the SVG timeline, drag a task bar to move dates or drag
    bar edges to resize start/end (milestones move; single-day tasks can grow
    from their end); parent summary rows are not draggable. Updates use the
    normal project task API and re-run dependency/parent normalization. The
    accessible task table remains the keyboard editor (drag is a pointer
    enhancement only) and a live region announces drag previews.
  - **Schema/migration 0008 + sync/backup v8:** new project columns
    (`work_weekdays_mask`, `non_working_dates`, `currency`, `baseline_saved_at`),
    task columns (`assignee`, `cost_cents`, `baseline_start_date`,
    `baseline_end_date`), and dependency columns (`dependency_type`,
    `lag_days`). Sync/backup schema bumps to **v8** with lossless upgrades from
    v7/v6/v5/v4 (v8 defaults shown above; v7 keeps projects/dependencies/task
    project fields), new checked-in `backup-v8.json` fixture, merge/sanitize
    validation, and duplicate active dependency-edge collapse retained.
  - **Transport surfaces:** new HTTP routes `PATCH /api/v1/projects/{id}/settings`,
    `POST/DELETE /api/v1/projects/{id}/baseline`, extended project task create/
    edit bodies (`assignee`, `costCents`) and dependency create body
    (`dependencyType`, `lagDays`), plus Tauri commands
    `update_project_settings`, `save_project_baseline`,
    `clear_project_baseline` and extended `create_project_task`/
    `update_project_task`/`add_project_dependency` arguments; HTTP/Tauri/demo/
    browser-local/hosted-offline all implement the new `TaskBackend` methods.

### Changed

- Version bumped to **1.0.0** and tagged **v1.0.0** with owner-accepted known
  issues recorded in `docs/known-issues.md` (`M6` exit criteria; Linux
  artifacts remain v0.24.0, human live assistive-tech sessions and external
  audits deferred, unsigned installers, owner ops unchanged).
- Project settings panel is a keyed `ProjectSettingsPanel` component so
  background detail refreshes cannot clobber unsaved working-day/currency edits.
- UI tests **215 / 22 files** (+ project calendar/metadata/baseline/typed
  dependency UI workflow, demo/browser-local/HTTP parity tests, v8 fixture
  import, pure timeline baseline/critical/cost/weekday tests); core **94** unit
  tests (+ working calendar/type/lag/FF/SF/critical path tests); **8**
  backup-compat tests; 14 desktop; 25 server lib; 1 server main; 3 doctests;
  `npm run check` exit 0 at 1.0.0 (including hub build/check).
- Bundle: initial JS **95.95 KB check / 97.05 KB Vite gzip**
  (`index-C9kDLKge.js`; 4.04 KB check / 2.95 KB Vite headroom), CSS **11.04 /
  11.17 KB** (`index-DjITTnNN.css`; 8.96 KB check headroom at 20 KB), HTML
  0.49 KB. Lazy chunks: `ProjectsBoard` 10.56 KB
  (`ProjectsBoard-CrZT5CMO.js`), shared `projectHelpers` 4.18 KB
  (`projectHelpers-BRbpwNX4.js`), `browserLocalBackend` 7.14 KB
  (`browserLocalBackend-D7Jsywf5.js`), `demoBackend` 3.44 KB
  (`demoBackend-CatqF0B6.js`), `hostedOfflineBackend` 1.82 KB
  (`hostedOfflineBackend-CwbDEKSh.js`), `ConsistencyBoard` 3.63 KB
  (`ConsistencyBoard-JUrLEFfe.js`), `schedule` 1.08 KB
  (`schedule-CcPIIXyz.js`), `builders` 4.76 KB (`builders-D2JJolfr.js`),
  `ShareCardDialog` 3.94 KB, `TagsDialog` 3.27 KB, `BackupDialog` 1.86 KB,
  `MoveTaskDialog` 1.09 KB, `ShortcutsDialog` 0.88 KB.
- Live smokes: browser Chrome (`smoke-v100-browser.mjs`: demo lazy chunks/empty
  hint/restore/axe 0 28; Projects settings/working calendar, assignee/cost,
  baseline bars, FS+lag dependency, critical badges, real pointer drag move +
  resize, parent auto-span/roll-up/axe 0 30; compact 844 header and 360 mobile
  reflow/axe 0 31; browser-local v8 backup/offline reload/axe 0 28; unreachable
  gate; zero exceptions/errors), release WebView2 (`smoke-v100-desktop.mjs`:
  hashed entry only, Tauri project settings/tasks/baseline/dependency/critical
  commands, schema-v8 backup with project, Project badge in Today, axe 0
  26/31/28/28, relaunch persisted task + project/task; zero exceptions/errors),
  and hosted `ularis-server` 1.0.0 (`smoke-v100-hosted.mjs`: token gate,
  online/offline/reconnect merge, axe 0 28/28, schemaVersion 8; zero
  exceptions/errors).
- Rebuilt Windows artifacts under Node 22.24.0: portable
  `release/Ularis/Ularis.exe` **17,991,680 bytes** SHA-256
  `c6b713b0aafc054a4bb90be242f7ed2ad95e9ed1032ae774edb9e3aaf3ef6463`
  (`SHA256SUMS.txt` **25/25 verified**, FileVersion/ProductVersion 1.0.0);
  NSIS `Ularis_1.0.0_x64-setup.exe` **6,787,602 bytes** SHA-256
  `98ab94db2f096e152a89194eb489480f7114bf0458989a0a2ac56e447dbefd66`
  (unsigned; old 0.42 removed); `release:verify` passed; `clean:debug` freed
  **10.69 GB** and `release:verify` re-passed; clean release left running PID
  **27684** (106,496-byte schema-v8 DB; backups 2026-12-24 89 B + 2026-12-25
  617 B + 2026-12-26 879 B; legacy untouched). Linux v1.0.0 not rebuilt (WSL
  removed; accepted known issue; v0.24 manifest 2/2). Review
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`; ADR 0028;
  `docs/known-issues.md`; `docs/projects.md`; new local skills
  `project-scheduling` and `release-tag`.

## [0.42.0] - 2026-12-25

### Added

- **Projects with one-level subtasks and a focused accessible timeline
  (ADR 0027; research in `docs/projects.md`):**
  - New **Projects** tab (lazy-loaded) with project cards, project workspace,
    inline rename/delete confirmation, task/subtask/milestone creation, inline
    task editing (dates/milestone, Escape cancels), two-step delete, and
    finish-to-start dependency form/list.
  - Project tasks remain ordinary tasks: they appear in Today/day details on
    their start date, count on the heatmap, show a **Project** badge, hide the
    Move arrow (dates live in Projects), and support title/notes/waiting-on
    edits plus completion.
  - Parent completion rolls up from direct children (toggling a parent toggles
    its direct subtasks together); parent progress shows `done/total`.
  - Milestones are single-day diamond markers; subtasks are limited to one
    level under a same-project non-milestone parent.
  - Finish-to-start dependencies reject self/cross-project/missing/duplicate
    links and cycles; adding a link or editing dates pushes successors forward
    minimally (preserving multi-day duration); removing a link leaves dates.
  - Original inline SVG timeline with bars/progress fills, milestone diamonds,
    month header/grid, dependency elbow arrows, Today dashed line when in
    range, Week (24 px/day, min 2 weeks) and Month (9 px/day, min 45 days) zoom,
    horizontal scroll region, `role="img"` summary/tooltips, and an accessible
    task table/list as the keyboard editor.
  - Deleting a project detaches its active tasks as ordinary tasks and removes
    dependencies; deleting a parent task detaches active subtasks as top-level
    tasks and removes dependencies touching it.
  - Migration 0007 adds `projects`, `project_dependencies`, and task
    `project_id`/`parent_task_id`/`end_date`/`is_milestone`; sync/backup schema
    bumps to **v7** with lossless v4/v5/v6 upgrades (new fields default
    empty/null/false), duplicate active dependency-edge collapse on merge, and
    checked-in `backup-v7.json` fixture. HTTP/Tauri/browser-local/hosted/demo
    backend parity.
  - Tasks consistency board is now lazy-loaded alongside Projects, keeping the
    shell responsive and increasing initial-JS headroom.

### Changed

- Version bumped to **0.42.0**. UI tests **209 / 22 files** (+ new Projects
  lazy-tab workflow, demo/browser-local/HTTP project tests, 4 pure
  project/timeline helper tests), core **87** unit tests (+ project
  CRUD/rollup/dependency/migration tests), **7** backup-compat tests (+ v7
  fixture + project sync/merge), 14 desktop, 25 server lib (+ project HTTP
  route test), 1 server main, 3 doctests; `npm run check` exit 0 at 0.42.0.
- Bundle: initial JS **95.72 KB check / 96.83 KB Vite gzip** (`index-CpJQwUcH.js`;
  4.28 KB check / 3.17 KB Vite headroom), CSS **10.43/10.54 KB gzip**
  (`index-pvD9uEzm.css`; 9.57 KB headroom at 20 KB), HTML 0.49 KB. Lazy chunks:
  `ProjectsBoard` 7.00 KB, `ConsistencyBoard` 3.63 KB, `projectHelpers`
  2.36 KB, `schedule` 1.08 KB, `browserLocalBackend` 6.21 KB, `demoBackend`
  2.93 KB, `hostedOfflineBackend` 1.78 KB, `builders` 4.76 KB, plus existing
  dialogs.
- Live smokes: browser Chrome (demo project/subtask/dependency/timeline flow
  axe 0 30 passes; compact 844 header fits three tabs; 360 mobile Projects
  reflows with internal timeline scroll axe 0 31 passes; browser-local v7
  backup/offline reload; unreachable gate still offers browser-local; zero
  exceptions/errors), release WebView2 (Tauri project commands + lazy
  ProjectsBoard chunk, project timeline + Project badge, axe 0 29 passes;
  delete bar 26/default 28/menu 28; relaunch persisted task + project task),
  hosted `ularis-server` 0.42.0 offline/reconnect (axe 0 28/28, sync schema 7)
  — all zero exceptions/errors.
- Rebuilt Windows artifacts under Node 22.24.0: portable
  `release/Ularis/Ularis.exe` **17,586,688 bytes** SHA-256
  `5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8`
  (`SHA256SUMS.txt` 25/25 verified, FileVersion/ProductVersion 0.42.0);
  NSIS `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256
  `38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392`
  (unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed
  **7.47 GB**; clean release left running PID **27276** (106,496-byte
  schema-v7 DB; backups 2026-12-24 89 B + 2026-12-25 617 B + 2026-12-26 768 B;
  legacy untouched). Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2
  expected). Review
  `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`.

## [0.41.0] - 2026-12-25

### Added

- **Finite recurring tasks (ADR 0026):**
  - Routines gain an optional inclusive **end date** (`routines.end_date`,
    migration 0006, schema v6; JSON `endDate`). `1 week` = 7 inclusive calendar
    days from today, `2 weeks`, `1 month`, or a custom end date; existing
    ongoing routines stay unchanged (`endDate = null`).
  - Tasks-tab quick-add adds a compact **Repeat** picker (`Ongoing`, `1 week`,
    `2 weeks`, `1 month`, `Custom end date…`) plus a date input for Custom;
    Add is disabled for missing/past dates or a finite window with no selected
    weekday. Empty-card guidance mentions short plans.
  - Ended routines show a muted **ENDED** badge, `· ended <date>` meta, hide
    rename/schedule/archive actions, and show `—` for current streak; history,
    consistency percentage, best streak, and completed occurrences stay
    intact. Days after the end date are unscheduled in the routine grid and
    main-heatmap schedule markers.
  - Core `create_routine_with_schedule` validates end >= start and at least
    one selected weekday in the window; materialization/stats respect the
    inclusive end date; rescheduling an ended routine is rejected. Tauri
    `create_routine`, HTTP `POST /api/v1/routines`, and all UI backends accept
    optional `endDate`.
  - Sync/backup schema bumps to **v6** with lossless **v4/v5** upgrades
    (finite fields default to null); added `backup-v6.json` fixture and
    active/tombstone coverage. Browser-local stores load v4/v5 and write v6.

### Changed

- Version bumped to **0.41.0**. UI tests **200 / 21 files** (new finite routine
  quick-add/ended-card, demo, browser-local v6/finite tests, HTTP endDate
  request), core **82** unit tests (+3 finite routine/migration), **5**
  backup-compat tests (+1 v6 fixture), 14 desktop, 24 server lib (+1 finite
  HTTP test), 1 server main, 3 doctests; `cargo fmt --check`, clippy
  `-D warnings`, and all tests pass. Initial JS **99.56 KB Vite / 98.40 KB
  check** (`index-YPbSzEpU.js`; 1.60 KB check headroom), CSS **8.63/8.54 KB**
  (`index-p6qVX1_P.css`), HTML 0.50 KB.
- Live smokes: browser demo/browser-local/gate (v6 backup, offline reload, axe
  0 28/28), release WebView2 (Undo/focus, backup schemaVersion 6, axe 0
  26/28/28, relaunch), real `ularis-server` 0.41.0 hosted offline/reconnect
  (axe 0 28/28, schema 6) — all zero exceptions/errors.
- Rebuilt Windows artifacts under Node 22.24.0: portable
  `release/Ularis/Ularis.exe` **17,017,856 bytes** SHA-256
  `9fcfaf1344d130e79c4d43260c0fb3f6d4f2b6242c4829acdf548aa135082071`
  (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.41.0);
  NSIS `Ularis_0.41.0_x64-setup.exe` **6,573,492 bytes** SHA-256
  `f82c7886f987cc1e70c5879667fd17922c6b97c2d7f56cff5cf112f99d993e78`
  (unsigned; old 0.40 removed); `release:verify` passed; `clean:debug` freed
  **9.73 GB**; clean release left running PID **18172** (61,440-byte schema-v6
  DB; backups 2026-12-24 89 B + 2026-12-25 617 B). Linux v0.41 not rebuilt (WSL
  removed; v0.24 manifest 2/2 expected). Review
  `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`.

## [0.40.0] - 2026-12-25

### Added

- **Static app hub at `apps.nottco.com` (ADR 0025):**
  - Added a plain HTML/CSS landing page under `hub/` with a calm paper/green
    design matching Ularis, responsive desktop/mobile layout, accessible
    landmarks/skip link/visible focus/forced-colors/reduced-motion rules, and
    no runtime scripts, analytics, cookies, external fonts, or remote assets.
  - `hub/site.json` is the single config for canonical
    `https://apps.nottco.com/`, optional `donationUrl` (`null` = hidden), and
    app build outputs. The hub launches with one Ularis card (structure ready
    for the planned second app) linking to `?local=1` Browser-only mode,
    `?demo=1` in-memory Demo · not saved, docs, source, and GitHub Releases.
  - `npm run build:hub` builds the Ularis UI and assembles `hub/dist/` (hub at
    `/`, Ularis production PWA at `/ularis/`; git-ignored). `npm run
    preview:hub` serves it on loopback; `npm run check:hub` validates canonical
    injection, local links/assets/app outputs, image alt/dimensions, one h1/
    landmarks, no scripts/remote assets, and donation state. `npm run check`
    now runs hub build + check after UI/bundle checks.
  - Added `docs/hub.md` with Cloudflare Pages setup (connect
    `OopsieLazy/ularis` main, build command `npm run build:hub`, output
    `hub/dist`, `NODE_VERSION=22.24.0`, custom domain
    `apps.nottco.com`); deployment/DNS and GitHub Releases upload remain owner
    ops. Downloads link to GitHub Releases; binaries are never stored in the
    repo or hub.
  - No app UI code, bundle, schema, server, runtime dependency, or existing
    offline/sync behavior changed; app bundle hashes remain identical.

### Changed

- Version bumped to **0.40.0**; full `npm run check` exit 0 under Node 22.24.0:
  **195 UI tests / 21 files** + 79 core + 4 backup-compat + 14 desktop + 23
  server lib + 1 server main + 3 doctests; hub build + check PASS; bundle
  unchanged (initial JS **98.76 KB Vite / 97.62 KB check**, `index-qpgwB43A.js`;
  CSS **8.54/8.47 KB**, `index-C7BUn_6A.css`; HTML 0.49 KB).
- Hub output: `index.html` 10,200 B, `styles.css` 11,667 B, assets 174,959 B
  (3 screenshots + SVG favicon) = **196,826 B** hub output (0 JS); Ularis copy
  468,679 B at `hub/dist/ularis/`. Live Chrome smoke: axe-core 0 violations
  desktop 1280 and mobile 360 (22 passes each), no horizontal overflow at 360,
  non-inline controls ≥24 px (primary ≥44 px), 0 external requests, no
  scripts, no donation link with `null` config; `/ularis/?demo=1` opened Demo ·
  not saved, `/ularis/?local=1` opened Browser only with service worker ready.
- Rebuilt Windows artifacts under Node 22.24.0: portable
  `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
  `de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc`
  (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.40.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.40.0_x64-setup.exe` **6,566,294 bytes**
  SHA-256
  `505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7`
  (unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed
  **9.14 GB**; clean release left running **PID 19944** (DB 61,440 bytes;
  backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.40 not rebuilt
  (WSL removed; v0.24 manifest 2/2 expected note). Static browser, Windows
  WebView2 (focus/Undo/Always on top checkbox, axe 0 26/28/28, relaunch), and
  real `ularis-server` 0.40.0 hosted offline/reconnect (axe 0 28/28) smokes
  passed with zero exceptions. Review
  `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`.

## [0.39.0] - 2026-12-25

### Changed

- **Node 22 LTS toolchain verified and pinned (maintenance-audit follow-up /
  approved backlog item):**
  - `package.json` and `package-lock.json` now require **Node ≥ 22.12.0** (Node
    20 reached end-of-life in April 2026); added `.nvmrc` and `.node-version`
    pinned to the verified **22.24.0** LTS release.
  - Verified locally with nvm-windows on **Node v22.24.0 / npm 10.9.9**: clean
    `npm ci` exit 0 (248 packages, 251 audited, 0 vulnerabilities, no engine
    warnings) and full `npm run check` exit 0 at **0.39.0** — **195 UI tests /
    21 files**, 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1
    server main + 3 doctests; lint/typecheck/fmt/clippy clean.
  - Bundle is unchanged from v0.38.0: initial JS **98.76 KB Vite / 97.62 KB
    check** (`index-qpgwB43A.js`; 2.38 KB headroom), CSS **8.54/8.47 KB**
    (`index-C7BUn_6A.css`; 11.53 KB headroom), HTML 0.49 KB; identical asset
    hashes confirm no app drift.
  - Static demo/browser-local smoke, release Windows WebView2 smoke (delete/
    Undo focus, Always on top `menuitemcheckbox`, axe 0 26/28/28, relaunch) and
    real `ularis-server` 0.39.0 hosted offline/reconnect smoke (axe 0 28/28)
    passed with zero exceptions.
  - Rebuilt Windows artifacts under Node 22.24.0: portable
    `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
    `3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a`
    (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.39.0);
    Desktop `Ularis.lnk` verified; NSIS `Ularis_0.39.0_x64-setup.exe`
    **6,568,483 bytes** SHA-256
    `d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d`
    (unsigned; old 0.38 removed); `release:verify` passed; `clean:debug` freed
    **6.72 GB**; clean release left running **PID 31176** (DB 61,440 bytes;
    backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.39 not rebuilt
    (WSL removed; v0.24 manifest 2/2 expected note). No app behavior, schema,
    server route, runtime dependency, or UX change.
- Docs updated: README/CONTRIBUTING/development/release prerequisites now Node
  ≥ 22.12 (Node 22 LTS; `.nvmrc`/`.node-version`), maintenance audit risk/
  recommendation/checklist marks Node 22 done, performance evidence notes the
  historical Node 20 run plus Node 22 verification, and roadmap/HANDOFF/
  install/ARCHITECTURE/product-research/UX updated. Review
  `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`.

## [0.38.0] - 2026-12-25

### Added

- **Accessibility quick pass + owner heatmap target-size decision (ADR 0024):**
  - Owner chose the **documented exception + alternatives** path for the
    dense 10–24 px heatmap (keep the hero calendar; rely on 24 px controls,
    keyboard roving focus, day detail, and quick-add Day field; record WCAG
    2.2 2.5.8 as a known limit; no strict conformance claim).
  - Owner chose a live owner-guided pass (keyboard + Narrator, safe test
    tasks, centered on ADHD/cognitive load, screen reader, keyboard/motor and
    low-vision/contrast). The task-by-task session was deferred to daytime
    after the late-night check confirmed Narrator audio once launched
    manually; the human/live/external assistive-tech portion remains open.

### Fixed

- **Target sizes (WCAG 2.2 2.5.8):** new-routine weekday buttons widened from
  20 × 26 px to **24 × 26 px**; Undo button, routine schedule/archive
  confirmation buttons get **min-height 24 px**. The 7 serious axe
  `target-size` violations on the Tasks tab are gone.
- **Keyboard focus return:** task inline edit save/cancel now returns focus to
  the task title button; delete hands focus to Undo when focus was dropped;
  Undo/restore returns focus to the restored task title (or back to Undo on
  failure); routine rename/schedule return to their action button; archive
  confirmation opens on Cancel and returns to Archive on cancel, or to the
  archived card heading after archive; quick-add keeps focus in the input.
- **Modal trigger capture:** dialogs use `data-autofocus` instead of React
  `autoFocus` so `useModalFocus` captures the real trigger before focusing
  inside; Move-task Escape returns to the task Move button (fallback quick-add
  if moved) and `?` returns to the origin instead of always Settings.
- **Contrast:** completed task titles use `--muted` (5.77:1 white, 5.38:1 on
  hover/focus tint) instead of `--faint` (4.26:1 on `#f4f8f4`); hover uses
  `--ink`.
- **Gate + live feedback:** loading/token gate copy has `role="status"`,
  unreachable/browser/demo-error **Try again** buttons autofocus, token input
  references copy + hint via `aria-describedby`; quick-add announces
  `Task added: <title>` in a polite sr-only live region while focus stays in
  the input.
- **Semantics:** Settings → Always on top is now a `menuitemcheckbox` with
  `aria-checked` (visible `Always on top On/Off` name; arrow navigation
  includes checkboxes); Share progress card preview container is
  `role="img"` (axe incomplete `aria-prohibited-attr` gone).

### Changed

- Version bumped to **0.38.0**; full `npm run check` exit 0 on Windows:
  **195 UI tests / 21 files** (new `focusReturn.test.tsx` 5 + modalFocus +1 +
  Root +1), **79 core unit + 4 `backup_compat` + 14 desktop + 23 server lib +
  1 server main + 3 doctests**; lint/typecheck/fmt/clippy clean.
- Bundle budgets pass: initial JS **98.76 KB Vite / 97.62 KB `check:bundle`**
  (`index-qpgwB43A.js`; 2.38 KB check headroom), CSS **8.54 / 8.47 KB**
  (`index-C7BUn_6A.css`; 11.53 KB headroom), HTML 0.49 KB. Lazy chunks:
  `hostedOfflineBackend-CPl9CSyr.js` 1.67, `backendHelpers-CVOTVXdo.js` 1.10,
  `demoBackend-Ce5OR-J8.js` 1.93, `browserLocalBackend-BfrEEOsA.js` 4.58,
  `builders-CcXu4KjH.js` 4.74, `ShareCardDialog-nLb8H8no.js` 3.95,
  `TagsDialog-BhumyoZk.js` 3.28, `BackupDialog-DpvQWcO_.js` 1.86,
  `MoveTaskDialog-CpaGSgWV.js` 1.09, `ShortcutsDialog-CcVoZoEp.js` 0.87 KB.
- Live Chrome audit (static local profile): 0 non-heatmap target failures
  across all views/dialogs/routine states/mobile 390/gate; axe 0 violations on
  all audited states; 392 interactive AX nodes with 0 empty names; 320/390 px
  no horizontal overflow; forced colors/reduced motion intact; contrast
  waiting chip 6.87:1, filter/sync badge 5.77:1, restored bar 7.58:1.
- Smokes passed: static demo/browser-local (lazy chunks, empty hint,
  delete/Undo restored notice, schema-v5 backup, offline reload, axe 0 28/28,
  unreachable gate); release Windows WebView2 (hashed entry/no offline chunks,
  empty hint, delete/Undo focus return, restored notice, schema-v5 export,
  Always on top `menuitemcheckbox` aria-checked false, axe 0 26/28/28,
  relaunch persistence); real `ularis-server` 0.38.0 hosted offline/reconnect
  (token gate, online sync, offline write/badge/reload, merge schema 5,
  axe 0 28/28).
- Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **17,047,552 bytes** SHA-256
  `044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637`
  (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.38.0),
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.38.0_x64-setup.exe`
  **6,571,227 bytes** SHA-256
  `a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f`
  (unsigned; old 0.37 removed); `release:verify` passed; `clean:debug` freed
  **6.72 GB**; clean release left running **PID 33852** (DB 61,440 bytes;
  backups 12-24 + 12-25; legacy untouched); Linux v0.38 not rebuilt (WSL
  removed; v0.24 manifest 2/2 expected note). No dependency/schema/server-
  route/sync-wire change. ADR 0024 + review
  `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`.

## [0.37.0] - 2026-12-24

### Added

- **Hosted offline cache + offline PWA writes (ADR 0023, approved
  simple-improvement #8):**
  - Hosted browser/phone mode now keeps a separate schema-v5 sync snapshot in
    IndexedDB database `ularis-hosted-cache` and runs every TaskBackend
    operation against it locally, so task, note, routine, schedule, and tag
    edits save instantly and survive connection loss.
  - A lazy `hostedOfflineBackend` wrapper pushes/pulls through the existing
    authenticated `POST /api/v1/sync` full-snapshot LWW merge with a 350 ms
    debounce. Local edits landing during an in-flight sync are never
    overwritten (version/lock guard triggers another merge); failures keep
    local data and retry on online/focus/visibility or the next edit.
  - `Root` initializes the hosted cache after the health/token checks and falls
    back to direct HTTP if IndexedDB or initial sync is unavailable. If the
    server is unreachable later, a saved `ularis.hostedCache=ready` marker
    reopens the offline copy instead of only showing the gate.
  - Header shows a neutral status badge while not synced (`Syncing…`,
    `Offline · saved here`, `Sync error`); a sync that merges remote changes
    dispatches `ularis-hosted-synced` so live views refresh.
  - Backup export uses the local snapshot; restore requires connectivity,
    validates locally, calls existing `PUT /api/v1/backup`, updates the local
    cache, and empties the cache on an ambiguous network failure so stale rows
    are never pushed back later.
- No new dependency, server route, schema, or sync wire change; static
  `?local=1` Browser-only mode and its `ularis-browser` database stay isolated.
  Owner moved **QR pairing for Sync/Phone** to last in the backlog (not
  implemented; future design must keep token-in-QR opt-in/short-lived).

### Changed

- Version bumped to **0.37.0**; full `npm run check` exit 0 on Windows:
  **188 UI tests / 20 files** (new `hostedOfflineBackend.test.ts` 5 tests,
  Root +2 online-cache/offline-copy tests, App +1 sync badge/live refresh test),
  **79 core unit + 4 core `backup_compat` + 14 desktop + 23 server lib + 1
  server main + 3 doctests**; lint/typecheck/fmt/clippy clean.
- Bundle budgets still pass: initial JS **98.18 KB Vite / 97.04 KB
  check:bundle** (2.96 KB check headroom; `index-B2FRALnv.js`), CSS **8.53 KB
  Vite / 8.46 KB check** (`index-BPtgMTDS.css`; 11.54 KB headroom), HTML
  0.50 KB; new lazy `hostedOfflineBackend-DVEWhzI5.js` 1.68 KB gzip, shared
  `backendHelpers-BzXWKqCM.js` 1.10 KB, `demoBackend-B_2KCoTa.js` 1.93 KB,
  `browserLocalBackend-oNsH3LDp.js` 4.58 KB, `builders-BP-3iizj.js` 4.74 KB,
  `ShareCardDialog-SotEHoYu.js` 3.94 KB, `TagsDialog-DmE5Wkru.js` 3.27 KB,
  `BackupDialog-CUMNzKHu.js` 1.86 KB, `MoveTaskDialog--RkaZyfW.js` 1.09 KB,
  `ShortcutsDialog-tNZL_D3A.js` 0.87 KB.
- Verification: real `ularis-server` 0.37.0 Chrome smoke (token gate, online
  task sync, offline task saved with "Offline · saved here" badge, offline
  reload restored both tasks from IndexedDB while server still had only the
  online task, reconnect merged offline task into server schemaVersion 5 and
  cleared badge; axe 0 online/offline; zero exceptions), static demo/browser-
  local smoke, and release Windows WebView2 smoke all passed. Rebuilt Windows
  artifacts: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
  `49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe`
  (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.37.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008
  bytes** SHA-256
  `e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6`
  (unsigned; old 0.36 removed); `release:verify` passed; `clean:debug` freed
  **6.73 GB**; clean v0.37.0 release left running **PID 34480** (61,440-byte
  schema-v5 DB + 89-byte auto backup 2026-12-24; legacy folder untouched);
  Linux v0.37 not rebuilt (WSL removed). ADR 0023 + review
  `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`.
- Remaining limits unchanged: human Disability accessibility pass + heatmap
  10-24 px target-size decision, tray/reminders/global quick-add hotkey, QR
  pairing (moved last by owner), static browser-local arbitrary-server sync,
  real Linux/clean-VM checks, Node 22 LTS, signing/auto-update/hosted-sync
  decisions, browser-local off-device backups, native mobile vs PWA decision,
  final known-issues list and v1.0.0 tag.

## [0.36.0] - 2026-12-24

### Added

- **Clearer delete/Undo feedback (approved simple-improvement #4):**
  - A successful Undo now shows an accessible `role="status"` "Task restored."
    confirmation in the same in-flow status slot for 4 s; the restored task
    keeps its original ID and completion state.
  - If restore fails, the sanitized error appears in the alert banner and the
    Undo bar stays available with a fresh 6 s window so the user can retry;
    Undo is guarded against double clicks and disables only while restoring.
  - The restored bar uses `--accent-strong` (7.58:1 contrast), and forced-colors
    gives the status bar and Undo button a visible border.
- **Clearer empty/first-run hints:** Today empty state now reads "Nothing here
  yet. Add one small thing above to start the day. Completed tasks turn the
  grid green."; day-detail empty state reads "No tasks on this day. Pick another
  date on the grid, or leave a note below."

### Changed

- No schema, sync, backend-contract, or dependency change.
- Version bumped to **0.36.0**; full `npm run check` exit 0 on Windows:
  **180 UI tests / 19 files** (new restore-failure/retry, restored-notice
  replacement, and empty-copy assertions), **79 core unit + 4 core
  `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests**;
  lint/typecheck/fmt/clippy clean.
- Bundle budgets still pass: initial JS **97.67 KB Vite / 96.58 KB
  check:bundle** (3.42 KB check headroom; `index-BIIy2FDQ.js`), CSS **8.52 KB
  Vite / 8.44 KB check** (`index-MwVOWHwC.css`; 11.56 KB headroom), HTML
  0.50 KB; lazy `backendHelpers-Di58b5An.js` 1.10 KB,
  `demoBackend-DIiuhMcp.js` 1.92 KB, `browserLocalBackend-jNCyzhAf.js`
  4.57 KB, `builders-BS6iZkHf.js` 4.73 KB, `ShareCardDialog-BudBM3Ez.js`
  3.93 KB, `TagsDialog-CvU2EcFg.js` 3.27 KB, `BackupDialog-71vWRvm8.js`
  1.86 KB, `MoveTaskDialog-DayxUdJa.js` 1.09 KB, and
  `ShortcutsDialog-BfpUaKle.js` 0.87 KB.
- Verification: production static Chrome smoke (`?demo=1`/`?local=1` lazy
  chunks, empty hints, delete/Undo "Task restored." notice, persistence,
  schemaVersion 5 backup, offline reload, axe 0, unreachable gate; zero
  exceptions) and release WebView2 smoke (fresh profile loads hashed entry only,
  no offline chunks; empty hint; delete bar axe 0 26 passes; "Task restored."
  notice; task + `export_backup` schemaVersion 5; Settings menu; axe 0
  default/menu 28 passes; relaunch persistence; zero exceptions). Rebuilt
  Windows artifacts: portable `release/Ularis/Ularis.exe` **17,043,456 bytes**
  SHA-256 `33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1`
  (`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.36.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019
  bytes** SHA-256
  `862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835`
  (unsigned; old 0.35 removed); `release:verify` passed; `clean:debug` freed
  **8.93 GB**; clean v0.36.0 release left running **PID 36624** (61,440-byte
  schema-v5 DB + 89-byte auto backup 2026-12-24; legacy folder untouched);
  Linux v0.36 not rebuilt (WSL removed). Review
  `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`.
- Remaining limits unchanged: human Disability accessibility pass + heatmap
  10-24 px target-size decision, tray/reminders/global quick-add hotkey, real
  Linux desktop/clean-VM checks, Node 22 LTS, signing/auto-update/hosted-sync
  decisions, browser-to-server sync/off-device backups, native mobile vs PWA
  decision, final known-issues list and v1.0.0 tag.

## [0.35.0] - 2026-12-24

### Changed

- **Code-growth simplification pass (no new feature, dependency, schema, or
  sync change):**
  - Shared offline transport helpers in
    `apps/ui/src/data/backendHelpers.ts` (validation, weekday scheduling,
    routine consistency formulas, note/routine projectors) replace duplicated
    code in `demoBackend.ts` and `browserLocalBackend.ts`; demo reuses the UI
    `sortTasks` helper and now also validates note length like core.
  - The in-memory demo backend is lazy-loaded by `Root.tsx` for Vite dev /
    `?demo=1` with an explicit loading/retry gate, keeping it and its shared
    helper chunk out of the initial production bundle; `App` receives its
    backend from `Root` or tests instead of a module-level default. Desktop
    and hosted HTTP startup are unchanged.
  - Removed dead `Routine::is_daily` in core, made internal-only helpers
    private in TypeScript and Rust, collapsed repeated header Settings menu
    rows into `SettingsMenuItem`, and corrected stale schema-v4 comments to v5.
- Version bumped to **0.35.0**; full `npm run check` exit 0 on Windows:
  **178 UI tests / 19 files** (2 new Root lazy-demo/retry tests),
  **79 core unit + 4 core `backup_compat` + 14 desktop + 23 server lib + 1
  server main + 3 doctests**; lint/typecheck/fmt/clippy clean.
- Bundle budgets improved: initial JS **97.47 KB Vite / 96.36 KB check:bundle**
  (3.64 KB check headroom; `index-CRUefY2d.js`; -2.14 KB check vs v0.34.0),
  CSS unchanged **8.48/8.40 KB** (`index-CEFr42z3.css`; 11.60 KB headroom),
  HTML ~0.50 KB. Lazy chunks: shared `backendHelpers-DY67DlCx.js` 1.10 KB
  gzip, `demoBackend-D3TNJ4jj.js` 1.91 KB, `browserLocalBackend-DOBnquxS.js`
  4.57 KB, `builders-BHTLhmIl.js` 4.73 KB, `ShareCardDialog-RvcqLB0M.js`
  3.93 KB, `TagsDialog-Dav_koAb.js` 3.27 KB, `BackupDialog-XeqyGFxS.js`
  1.86 KB, `MoveTaskDialog-Cw9wJmv-.js` 1.08 KB, and
  `ShortcutsDialog-amt4rHW0.js` 0.87 KB.
- Verification evidence: production static Chrome smoke (`?demo=1` lazy
  chunks/badge/task/axe 0; `?local=1` lazy chunks/persistence/v5 backup/
  offline reload/axe 0; unreachable gate intact; zero exceptions) and release
  WebView2 smoke (fresh profile loads hashed entry only, no offline chunks;
  task + `export_backup` schemaVersion 5; `Always on top Off` menu item
  intact; axe 0 default + Settings menu; graceful relaunch persists task).
  Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **17,043,456 bytes** SHA-256
  `0d4c4a3dd95cbaf0ac55e0fd2f6c85c3c0070e35e71a0171d514a5921c59fd29`
  (`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.35.0),
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.35.0_x64-setup.exe`
  **6,564,843 bytes** SHA-256
  `ae45033b3a7f591f3971540dddb4c643f6119951e79154aab298a16907450188`
  (unsigned; old 0.34 removed); `release:verify` passed; `clean:debug` freed
  **8.97 GB**; clean v0.35.0 release left running **PID 4492** (61,440-byte
  schema-v5 DB + 89-byte auto backups 2026-12-22/23/24; legacy folder
  untouched); Linux v0.35 not rebuilt (WSL removed). Review
  `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`.
- Remaining limits unchanged: human Disability accessibility pass + heatmap
  10-24 px target-size owner decision, tray/reminders/global quick-add
  hotkey, real Linux desktop/clean-VM checks, Node 22 LTS, signing/auto-update/
  hosted-sync decisions, browser-to-server sync/off-device backups, native
  mobile vs PWA decision, final known-issues list and v1.0.0 tag.

## [0.34.0] - 2026-12-24

### Added

- **Desktop "Always on top" pin toggle (ADR 0022):** first slice of the
  approved reminders/tray/always-on-top/quick-add-hotkey backlog. The desktop
  shell's Settings menu gains **Always on top** with `Off`/`On` meta and a
  matching accessible name (`Always on top Off`/`Always on top On`); choosing it
  pins/unpins the frameless widget above ordinary windows while keeping the menu
  open so focus and state stay visible. Browser/PWA builds hide the item.
- Preference remembered in WebView2 localStorage (`ularis.alwaysOnTop`,
  default Off) and reapplied on launch only when saved true; refused/unavailable
  window APIs leave the state Off and clear the saved claim.
- Two minimal Tauri core window permissions added:
  `core:window:allow-set-always-on-top` and `core:window:allow-is-always-on-top`
  (no new crates/plugins/network/schema/data changes).

### Changed

- Version bumped to **0.34.0**; full `npm run check` exit 0 on Windows:
  **176 UI tests / 19 files** (new `alwaysOnTopPreference.test.ts` 3 + App
  always-on-top restore/toggle/refusal tests 2 + updated shell/a11y menu
  assertions), **79 core unit + 4 core `backup_compat` integration + 14 desktop
  + 23 server lib + 1 server main + 3 doctests**; lint/typecheck/fmt/clippy
  clean.
- Bundle budgets still pass: initial JS **99.68 KB Vite / 98.50 KB
  check:bundle** (1.50 KB headroom; entry `index-CRzEsJZV.js`), CSS unchanged
  **8.48/8.40 KB** (`index-CEFr42z3.css`; 11.60 KB headroom), HTML 0.50 KB.
- Release WebView2 CDP smoke (both appdata and local appdata backed up/
  restored): fresh Settings menu showed `Always on top Off` with OS
  `is_always_on_top` false; toggle -> `On`, `ularis.alwaysOnTop="true"`, OS pin
  true; off -> false; graceful close + relaunch restored saved `On` and OS pin
  true; cleanup off; axe-core 0 violations in both Off/On menu states (26
  passes each), zero exceptions.
- Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,043,456
  bytes** SHA-256
  `6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea`
  (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.34.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes**
  SHA-256
  `e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e`
  (unsigned; old 0.33 removed); `release:verify` passed; `clean:debug` freed
  **6.51 GB**; Linux v0.34 not rebuilt (WSL removed; v0.24 manifest 2/2 with
  expected note). Clean v0.34.0 release left running as **PID 23456**
  (schema-v5 DB + 89-byte auto backups 2026-12-22/23/24). New ADR 0022 + review
  `docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`;
  README/ARCHITECTURE/UX/install/development/release/maintenance-audit/
  product-research/roadmap/HANDOFF/portable README updated.
- **Still remaining from the reminder/tray/hotkey backlog item:** daily local
  notification/reminder, system tray/minimize-to-tray, and global quick-add
  hotkey (require new Tauri plugins/features and owner platform/UX decisions).
  Human Disability accessibility pass + heatmap 10–24 px target-size decision,
  real Linux/clean-VM checks, browser-to-server sync/off-device backups, Node
  22 LTS, native mobile decision, final known-issues list and v1.0.0 tag remain
  open.

## [0.33.0] - 2026-12-23

### Added

- **"Waiting on / delegated to" task metadata (ADR 0021):**
  - Optional free-text `waitingOn` task field (trimmed, max 120 characters;
    empty means not waiting). The inline task edit form now includes a
    **Waiting on** input (Escape cancels, Enter/form save with title and
    notes), and browser-local/demo/HTTP/Tauri adapters all round-trip it.
  - Open task rows show a compact **Waiting on …** chip (ellipsized with a
    full-value tooltip); a **Waiting on others (N)** filter toggle shows open
    waiting tasks only, resets when switching days, and clears completed tasks
    from the chip/filter view while keeping the saved text.
  - Exports include the field: task Markdown (`- Waiting on: …`), day Markdown
    (`(Waiting on: …)`), printable Year overview HTML (escaped tag), and Tasks
    CSV (new trailing `waiting_on` column with formula-injection guarding).
- **Schema v5 + lossless v4 compatibility:** forward migration 0005 adds
  `tasks.waiting_on TEXT NOT NULL DEFAULT '' CHECK (length(waiting_on) <= 120)`;
  `SYNC_SCHEMA_VERSION` is now **5** with `waitingOn` on `SyncTask`. Existing
  schema-v4 backups and sync snapshots restore/merge/import cleanly by
  defaulting `waitingOn` to empty (core, HTTP/desktop backup, browser-local
  IndexedDB load/import); v3/v6+ are rejected atomically with a clear error.
  Checked-in v4 fixture stays unchanged; new `backup-v5.json` fixture covers
  active/tombstone waiting-on rows.
- **Forced-colors/a11y styling** for the waiting chip, edit input and pressed
  filter state (Canvas/CanvasText/Highlight), keeping the 24 px target size.

### Changed

- Version bumped to **0.33.0**; full `npm run check` exit 0 on Windows:
  **171 UI tests / 18 files** (browser-local v4→v5 load/upgrade + v5 fixture
  validation, App waiting-on edit/chip/filter/complete flow, export CSV/HTML/
  Markdown assertions, HTTP payload test), **79 core unit + 4 core
  `backup_compat` integration + 14 desktop + 23 server lib + 1 server main +
  3 doctests**; lint/typecheck/fmt/clippy clean.
- Bundle budgets still pass: initial JS **99.45 KB Vite / 98.28 KB
  check:bundle** (1.73 KB headroom; entry `index-B4cgoZ4u.js`), CSS
  **8.48/8.40 KB** (`index-CEFr42z3.css`; 11.60 KB headroom), HTML 0.49 KB;
  lazy `browserLocalBackend-De2p6922.js` 5.25 KB,
  `builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB,
  `TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB,
  `MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB.
- **Sync-peer note:** exported/returned snapshots are v5; v0.32 peers (schema
  v4) reject a v5 sync response clearly and must be updated together. New
  v0.33 clients/servers still accept v4 snapshots on restore/merge.
- Rebuilt v0.33.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **17,038,848 bytes** SHA-256
  `18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0`
  (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.33.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes**
  SHA-256
  `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212`
  (unsigned; old 0.32 removed). `release:verify` passed; `clean:debug` freed
  **9.18 GB**; Linux v0.33 not rebuilt (WSL removed; v0.24 manifest 2/2 with
  expected note).
- Runtime CDP smoke on release WebView2 0.33.0: added two tasks, edited
  waiting text to `Alex`, showed chip + filter, exported v5 JSON backup with
  `waitingOn: "Alex"`, filtered to the waiting task, axe-core 0 violations on
  active/empty filter states, forced-colors pressed filter Highlight styles,
  completing removed chip/count to 0, zero exceptions. Clean release left
  running as **PID 13784** (61,440-byte migrated schema-v5 DB + 89-byte auto
  backups). New ADR 0021 + review
  `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`;
  README/ARCHITECTURE/UX/install/development/release/maintenance-audit/
  product-research/roadmap/HANDOFF/backup-compatibility updated.
- Remaining: **human Disability accessibility pass** (disabled participants/
  native screen readers/switch/voice/phones) + heatmap 10–24 px target-size
  owner decision, real Linux desktop/clean-VM checks, browser-to-server sync/
  off-device backup follow-ups, native mobile vs PWA decision, final
  known-issues list and v1.0.0 tag.

## [0.32.0] - 2026-12-23

### Fixed

- **Disability accessibility pass (assisted/automated portion, ADR 0020):**
  - **Modal focus contract:** all dialogs (Backup, Move task, Share card,
    Shortcuts, Tags, Phone host, Sync) now use shared `useModalFocus`: focus
    moves inside on open, Tab/Shift+Tab stay trapped, Escape closes unless the
    dialog is busy, and focus returns to the trigger (or Settings/quick-add
    fallback when the trigger was removed). Baseline live audit found Backup
    opened with focus on `BODY`, Escape did not close it, and Tab escaped to
    the page behind.
  - **Forced-colors / high-contrast support:** `@media (forced-colors: active)`
    uses system `Highlight` focus outlines, `Canvas`/`CanvasText` heat levels
    0-4 at 0/24/46/70/100%, distinct schedule markers, and border/fill
    differences for routine states. WebView2 legend now reports five distinct
    grayscale backgrounds; screenshot `docs/assets/forced-colors-v0.32.png`.
  - **24 px motor targets (non-heatmap):** quick-add date height 23 -> 24 px,
    task title min-height 24 px, and visual 16 px task checkbox centered in a
    24x24 label hit target. Heatmap cells remain a documented 10-24 px dense
    grid limitation (keyboard/day-detail alternatives exist; strict WCAG 2.2
    2.5.8 conformance is an owner decision).
  - **ARIA/labels:** `aria-controls` only emitted when the referenced
    menu/panel exists (clears axe `aria-valid-attr-value` incomplete);
    TagsDialog tag list gets `role="group"` and row controls include the tag
    label in their accessible names.

### Changed

- Version bumped to **0.32.0**; full `npm run check` exit 0 on Windows:
  **168 UI tests / 18 files** (new `modalFocus.test.tsx` 4 tests +
  `a11y.test.tsx` Backup dialog focus/Escape integration test), 77 core unit
  + 2 core `backup_compat` integration + 14 desktop + 23 server lib + 1
  server main + 3 doctests; lint/typecheck/fmt/clippy clean.
- Bundle budgets still pass: initial JS **98.92 KB Vite / 97.76 KB
  check:bundle** (2.24 KB headroom; entry `index-DLi5b3AK.js`), CSS
  **8.31/8.24 KB** (`index-C2FuXCM7.css`; 11.76 KB headroom), HTML 0.50 KB;
  lazy `ShortcutsDialog-VpkVcPSP.js` 0.87 KB,
  `MoveTaskDialog-uSEzSW05.js` 1.09 KB, `BackupDialog-B7srcNtX.js` 1.86 KB,
  `TagsDialog-Bl-7fOtK.js` 3.27 KB, `ShareCardDialog-u0gD8IjD.js` 3.93 KB,
  `builders-BCJkyWcj.js` 4.64 KB, `browserLocalBackend-CXVxfSqM.js` 5.13 KB.
- Accessibility evidence: Chrome static live axe 0 violations (29 passes;
  incomplete manual-review items documented), 562 AX nodes / 384 interactive /
  0 empty names; 320 px reflow no page overflow; reduced motion
  transition/animation 0.01 ms; WebView2 release axe 0 violations on Overview/
  Backup/Tasks settled; zero browser exceptions.
- Rebuilt v0.32.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,985,600 bytes** SHA-256
  `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896`
  (`SHA256SUMS.txt` **19/19** verified, FileVersion/ProductVersion 0.32.0),
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe`
  **6,556,057 bytes** SHA-256
  `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c`
  (unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed
  **6.50 GB**; clean v0.32.0 release left running PID **36048**. Linux v0.32
  not rebuilt (WSL removed; `release/linux/` remains v0.24 manifest 2/2 with
  expected note).
- Added `docs/disability-accessibility-pass.md`,
  `docs/decisions/0020-disability-accessibility-pass.md`, review
  `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`,
  and `docs/assets/forced-colors-v0.32.png`; updated
  README/ARCHITECTURE/UX/development/release/install/maintenance-audit/
  product-research/roadmap/HANDOFF. **Human Disability accessibility pass
  still open** (disabled participants, native NVDA/JAWS/Narrator/VoiceOver/
  TalkBack, switch/voice control, real phones); heatmap 10-24 px target-size
  limit remains documented.

## [0.31.0] - 2026-12-23

### Added

- **Static-PWA browser-local backend (IndexedDB, ADR 0019):** Ularis can now
  run as a real offline-capable static web app without a Ularis server. New
  lazy-loaded `browser` backend mode (`apps/ui/src/data/browserLocalBackend.ts`,
  **5.11 KB gzip** chunk) stores a canonical **schema-v4 JSON snapshot** in
  IndexedDB (`ularis-browser` -> `kv` -> `snapshot`), validates imports
  before replacing data, serializes mutations, and rolls back in-memory state
  when a storage write fails. Supports tasks, notes, routines (including
  weekday schedule editing), heatmap summaries, year exports, day tags
  (resolve imported tags for `?tag=`), and JSON backup/restore. No new runtime
  dependency, schema bump, sync wire change, or Rust change.
- **Browser-mode selection + honest UI:** unreachable-server gate now offers
  **Use this browser only** (explicit, separate-store warning) in addition to
  Retry; `?local=1` opens browser-local directly and remembers
  `ularis.storageMode=browser`, `?local=0` clears it; `?demo=1` stays
  in-memory. Browser-local mode shows a **Browser only** header badge and
  Backup dialog copy warning that site-data clearing can erase browser data.
  Tauri desktop ignores the preference and remains local SQLite.
- **Disability accessibility pass added to the roadmap/backlog list**
  (owner-requested 2026-12-23) alongside the existing manual screen-reader
  and contrast evidence work.
- **New tests:** `browserLocalBackend.test.ts` (7 tests: reload persistence,
  shared v4 fixture import/canonical export/exact restore, invalid backup
  rejection without data loss, storage write failure rollback, concurrent
  queue writes, routine schedule/archive semantics, corrupt-store/note
  clear-revive), `browserMode.test.ts` (1), Root browser-local flow tests
  (+3), App browser-only badge/Backup dialog test (+1) => **163 UI tests / 17
  files**.

### Changed

- Version bumped to **0.31.0**; full `npm run check` exit 0 on Windows:
  **163 UI tests / 17 files**, **77 core unit + 2 core `backup_compat`
  integration + 14 desktop + 23 server lib + 1 server main + 3 doctests**;
  lint/typecheck/fmt/clippy clean.
- Bundle budgets still pass: initial JS **98.33 KB Vite gzip**
  (`index-BUDmocR-.js`, raw 327.10 KB; **97.15 KB check:bundle** / 2.85 KB
  headroom), CSS **8.02/7.94 KB** (`index-B76EYM4G.css`), HTML 0.49 KB; lazy
  `browserLocalBackend-H9ODTf9B.js` 5.11 KB, `builders-BbqRtbK4.js` 4.63 KB,
  `ShareCardDialog-CFuiT9F5.js` 3.88 KB, `TagsDialog-BwQowv8D.js` 3.18 KB,
  `BackupDialog-BhDVIrq7.js` 1.78 KB, `MoveTaskDialog-CXEJ66Iv.js` 1.02 KB,
  `ShortcutsDialog-CxoEczV9.js` 0.80 KB.
- Real Chrome static smoke on the production build: unreachable gate ->
  Use this browser only -> Browser only badge -> create task -> reload
  persisted -> Settings -> Backup downloaded v4 JSON -> axe-core **0
  violations** (28 passes) -> offline reload served cached shell with
  persisted task; zero exceptions.
- Rebuilt v0.31.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,981,504 bytes** SHA-256
  `0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db`
  (`SHA256SUMS.txt` **19/19** verified, FileVersion/ProductVersion 0.31.0;
  new `browserLocalBackend-H9ODTf9B.js` included), Desktop `Ularis.lnk`
  verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256
  `573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b`
  (unsigned; old 0.30 installer removed); `release:verify` passed;
  `clean:debug` freed **6.51 GB** after final builds; desktop release CDP
  smoke verified no mode badge, Overview/Settings/Backup live axe **0
  violations**, zero exceptions. Linux v0.31 not rebuilt (WSL removed;
  `release/linux/` remains v0.24 manifest 2/2 with expected note).
- Added `docs/decisions/0019-browser-local-static-pwa.md` and review
  `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`; updated
  README/ARCHITECTURE/UX/development/install/release/maintenance-audit/
  product-research/roadmap/HANDOFF. Remaining limits: browser-local data is
  per browser profile/origin and erased by clearing site data unless backed
  up; no browser-to-server sync yet; static app hub deployment and Disability
  accessibility pass remain future work.

## [0.30.0] - 2026-12-23

### Added

- **Performance evidence pass (M6):** measured the release portable on the
  available reference machine (Ryzen 5 2600, 16 GB RAM, Windows 10 Home 22H2
  build 19045, WebView2 159.0.4402.72) and recorded methods/limits in
  `docs/performance-a11y-evidence.md`. Passing budgets: cold fresh-profile
  process spawn to `loadEventEnd` **625.1 ms** (<=1.5 s); warm 5-run median
  **521.9 ms**, max 584.5 ms (<=800 ms); initial JS **97.81 KB** Vite / **96.65
  KB** check (<=100 KB), CSS **8.02 / 7.94 KB** (<=20 KB); release server idle
  **10.16 MB** working set / 1.79 MB private commit (<=30 MB); checkbox click to
  today-cell `data-level` update **4.6 ms**. **Not met:** desktop idle memory is
  **334.3 MB** summed working set / **187.4 MB** private commit at 20 s idle
  (Ularis + 6 WebView2 processes) versus the 120 MB budget; options to revise
  the budget or fund optimization are recorded for the owner (the budget was
  not silently changed).
- **Accessibility audit fix (WCAG 2.1 2.5.3 Label in Name):** live axe-core
  4.14.1 audit of the release WebView2 UI across six states found a serious
  `label-content-name-mismatch` on all seven desktop Settings menu items
  (custom `aria-label`s omitted the visible metadata text). Menu items now use
  accessible names that include the visible label and metadata with explicit
  whitespace text nodes (`Phone access Off`, `Day tags QR / NFC`, `Sync Off`,
  `Year overview HTML · print to PDF`, `Tasks CSV Spreadsheet`, `Share card
  SVG / HTML`, `Backup JSON`; `Keyboard shortcuts` unchanged). Unconfigured
  Sync menu metadata now shows **Off** instead of repeating **Sync**. Added a
  desktop Settings menu accessible-name + axe test in `a11y.test.tsx` and
  updated App/SyncControls menu queries => **151 UI tests / 15 files**. Live
  axe re-run after the fix reports **0 violations** across Overview
  empty/task, Settings menu, Backup dialog, Tasks routine card and Shortcuts
  dialog, with zero browser exceptions.

### Changed

- **Follow-up (2026-12-23):** owner selected **Revise desktop memory budget**
  from next-step options; ADR 0018 revises idle desktop memory to **≤350 MB
  summed process-tree working set and ≤250 MB private commit** on the
  Windows 10/11 WebView2 reference (measured 334.3 MB / 187.4 MB at 20 s
  passes; original pre-measurement 120 MB budget was not met). `deepseek.md`
  §5 updated; no runtime code, version, or artifact changes (v0.30.0 remains
  current).
- Version bumped to **0.30.0**; full `npm run check` exit 0 on Windows:
  **151 UI tests / 15 files**, **77 core unit + 2 core `backup_compat`
  integration + 14 desktop + 23 server lib + 1 server main + 3 doctests**.
  Bundle: initial JS **97.81 KB gzip** (`index-Bs_B4At_.js`, raw 324.77 KB;
  check 96.65 KB / 3.35 KB headroom), CSS **8.02 KB** (`index-B76EYM4G.css`;
  check 7.94 KB), HTML 0.50 KB; lazy `builders-Bhf2SKTE.js` 4.63 KB,
  `ShareCardDialog-Bu4PJyBh.js` 3.87 KB, `TagsDialog-CoPJ_tao.js` 3.18 KB,
  `BackupDialog-DXRV8PUk.js` 1.70 KB, `MoveTaskDialog-w-JDAp0Z.js` 1.02 KB,
  `ShortcutsDialog-CPtZyUVC.js` 0.80 KB.
- Rebuilt v0.30.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,977,408 bytes** SHA-256
  `59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a`
  (`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.30.0);
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.30.0_x64-setup.exe`
  **6,548,977 bytes** SHA-256
  `888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0`
  (unsigned; old 0.29 removed); `npm run release:verify` passed (Linux v0.24
  manifest 2/2 with expected no-v0.30 note; WSL removed). `npm run clean:debug`
  freed **6.72 GB** after final builds. Clean v0.30.0 release launched without
  CDP and left running **PID 12844** with 61,440-byte schema-v4 DB + 89-byte
  auto backups 2026-12-22/23.
- Added `docs/performance-a11y-evidence.md` and review
  `docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`; updated
  README/ARCHITECTURE/UX/development/release/install/maintenance-audit/
  product-research/roadmap/CONTRIBUTING/HANDOFF. M6 remains partial pending
  the desktop memory budget decision, manual screen-reader pass, native-mobile
  decision and v1 tag.

## [0.29.0] - 2026-12-23

### Added

- **Scheduled server JSON backups (opt-in):** when `ULARIS_BACKUP_DIR` is set,
  `ularis-server` writes a complete schema-v4 JSON snapshot at startup and then
  every `ULARIS_BACKUP_INTERVAL_HOURS` hours (default **24**, range 1–168),
  keeping the newest `ULARIS_BACKUP_KEEP` canonical files (default **7**, range
  1–365). Files are named `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` in UTC,
  written via private temp file + rename (0600 files / new folder 0700 on Unix),
  and pruned only when matching the canonical name (manual/unrelated/malformed
  files untouched). Failures are logged and retried without stopping the
  server; invalid interval/keep values fail startup with exit code 2 and a
  clear message. Snapshots use `Database::export_sync_snapshot()` so they are
  the same format as `GET /api/v1/backup` and desktop backups, restorable via
  the hosted UI `Settings -> Backup` or `PUT /api/v1/backup` (`curl` recipe
  documented). New `crates/server/src/backup.rs` + tests (config
  defaults/overrides/invalid values, canonical filename parser, schema-v4 JSON
  write/private permissions/pruning/refresh/zero-retention, scheduler initial +
  periodic writes). No new crates; only the existing `tokio` `time` feature is
  enabled; UI bundle unchanged. Backup env vars documented in
  `docs/hosting.md` §3 with systemd and Windows Task Scheduler examples.
- **Corrupt-database recovery guidance:** `docs/hosting.md` §7–§9 now covers
  automatic server backup restore, raw SQLite file backup/restore, corrupt or
  unopenable DB recovery for desktop and server (preserve the corrupt file,
  protect the backup folder before a desktop relaunch, fresh DB + JSON restore,
  schema-newer refusal, restore drills), and new troubleshooting rows. Server
  startup now prints a clear error when `Database::open` fails, including the
  DB path, underlying error, and a pointer to `docs/hosting.md (Backups and
  restore)`, then exits 2.

### Changed

- Version bumped to **0.29.0** (`version:bump`); full `npm run check` exit 0 on
  Windows: **150 UI tests/15 files**, **77 core unit + 2 core `backup_compat`
  integration + 14 desktop + 23 server lib + 1 server main + 3 doctests**.
  Bundle unchanged from v0.28.0: initial JS **97.77 KB gzip**
  (`index-C6-J8F_6.js`; check metric 96.62 KB), CSS **8.02 KB**
  (`index-B76EYM4G.css`; check 7.94 KB), HTML 0.50 KB; lazy chunks unchanged.
- Runtime smoke of server 0.29.0: with backup dir set, startup wrote
  `ularis-server-2026-12-23T06-57-54-387Z.json` (schemaVersion 4); adding a task
  then `PUT /api/v1/backup` with that file restored the empty startup snapshot
  (task count 1 → 0); `ULARIS_BACKUP_KEEP=0` exited 2 with configuration error;
  corrupt DB exited 2 with the recovery message. Desktop release CDP smoke:
  clean app, no demo badge, Settings menu + Backup dialog open/close, zero
  exceptions; clean app left running PID **32020** with 61,440-byte DB and
  89-byte auto backups for 2026-12-22 + 2026-12-23.
- Rebuilt v0.29.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,977,408 bytes** SHA-256
  `519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931`
  (`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.29.0);
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.29.0_x64-setup.exe` **6,549,207
  bytes** SHA-256
  `838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076`
  (unsigned; old 0.28 removed); `npm run release:verify` passed (Linux v0.24
  manifest 2/2 with expected no-v0.29 note; WSL removed). `npm run clean:debug`
  freed **7.69 GB** after final builds. ADR 0017 + review
  `docs/reviews/2026-12-23-server-backups-v0.29-review.md` added; hosting guide
  env/systemd/Task Scheduler/backups/recovery/troubleshooting updated.

## [0.28.0] - 2026-12-22

### Added

- **Recurring task schedule editing:** on the Tasks tab each active routine
  card gets an **Edit schedule** calendar action that opens an inline Mon–Sun
  weekday picker (reusing the quick-add picker styles) with **Save schedule**
  and Cancel; Enter submits, Escape cancels, and an empty selection cannot be
  saved. Saving updates the card's schedule label/stats and Today's list.
  Core adds `Database::set_routine_weekdays(id, weekdays, today)`: validates
  weekdays, rejects archived routines, replaces the stored `weekdays_mask`
  (no schema change; remains **schema v4**), soft-deletes open occurrences the
  new schedule no longer includes (completed history stays), and materializes
  today's occurrence when the new schedule includes today. The schedule mask
  applies to the routine's whole span, so consistency stats recalculate from
  it; completed history rows are kept. Desktop adds Tauri command
  `update_routine_schedule`; server adds Bearer-protected
  `PATCH /api/v1/routines/{id}/schedule` with `{ weekdays, today }`; demo and
  HTTP adapters mirror the behavior; `useRoutineData.updateSchedule` reloads
  the board then App refreshes Today's tasks. Tests: 2 new core routine tests
  (schema-v4-compatible rescheduling/cleanup + validation/archived), server
  route test, demo backend mirror test, HTTP adapter mapping test, and App
  inline edit/cancel/save/Today-sync test => **150 UI tests / 15 files** and
  **77 core unit + 2 core `backup_compat` integration + 14 desktop + 19 server
  lib + 1 server main + 3 doctests**.

### Changed

- UI production build (verified): initial JS **97.77 KB gzip**
  (`index-C6-J8F_6.js`, raw 324.64 KB, ~2.23 KB Vite headroom; `check:bundle`
  level-9 metric **96.62 KB**, 3.38 KB headroom), lazy `builders` 4.63 KB
  (`builders-aCO-NjSj.js`), `ShareCardDialog` 3.87 KB
  (`ShareCardDialog-CxrMRQyi.js`), `TagsDialog` 3.18 KB
  (`TagsDialog-ENbqkEy_.js`), `BackupDialog` 1.70 KB
  (`BackupDialog-Cq_sSIxB.js`), `MoveTaskDialog` 1.02 KB
  (`MoveTaskDialog-DURY2O8A.js`), `ShortcutsDialog` 0.80 KB
  (`ShortcutsDialog-DuDv6PaG.js`), CSS **8.02 KB gzip**
  (`index-B76EYM4G.css`, raw 42.51 KB; `check:bundle` 7.94 KB), HTML 0.50 KB.
- Rebuilt v0.28.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,967,680 bytes** SHA-256
  `76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9`
  (`SHA256SUMS.txt` **18/18 verified**, FileVersion/ProductVersion 0.28.0);
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.28.0_x64-setup.exe`
  **6,550,811 bytes** SHA-256
  `116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593`
  (unsigned; old 0.27 removed). `npm run release:verify` passed (Linux v0.24
  manifest 2/2 with expected no-v0.28 note; WSL removed so v0.28 Linux
  artifacts not rebuilt). Portable `README.txt` Settings list and recurring
  task notes refreshed (Backup/Share card/Tasks CSV/Shortcuts/schedule edit).
- `npm run clean:debug` after final builds freed 7.25 GB while preserving
  `release/` and the NSIS installer.

## [0.27.0] - 2026-12-22

### Added

- **Tasks CSV export:** Settings -> **Tasks CSV** downloads the currently
  viewed year's active tasks as `ularis-YYYY-tasks.csv` in every backend
  (desktop, hosted server, demo). Columns are
  `date,title,notes,completed,completed_at,routine,created_at,updated_at,id`
  with deterministic date/created/id ordering, RFC 4180 quoting for commas,
  quotes and line breaks in titles/notes, and spreadsheet formula-injection
  guards (cells starting with `=`, `+`, `-`, `@`, tab, or CR get a leading
  apostrophe). Builder remains in the lazy-loaded `builders` chunk; App handler
  uses `getYearExport(year)`. Settings menu now scrolls within the viewport
  (`max-height: calc(100vh - 96px)`), keeping compact windows usable as menu
  items grow. Tests: builder CSV escaping/sorting/formula-guard test + App
  Settings download test => **148 UI tests / 15 files**.

### Changed

- UI production build: initial JS **97.19 KB gzip** (`index-F1cigXvf.js`, raw
  321.99 KB, ~2.81 KB Vite headroom), lazy `builders-BzabiXfb.js` 4.63 KB,
  `BackupDialog-CbBwKmVL.js` 1.70 KB, `ShareCardDialog-x4bhyrog.js` 3.87 KB,
  `TagsDialog-BNlXgDiG.js` 3.18 KB, `MoveTaskDialog-HO525Uue.js` 1.02 KB,
  `ShortcutsDialog-Bwxpxflh.js` 0.80 KB; CSS **7.96 KB gzip**
  (`index-a9BAN5pq.css`; check metric 7.88 KB), HTML 0.49 KB. `check:bundle`
  passes at 96.06 KB JS level-9 metric / 3.94 KB script headroom.
- Re-verified current-state docs at v0.26.0 before this feature (roadmap M5/M6
  status + M6 progress, HANDOFF current milestone/app state, maintenance-audit
  counts/checklist/commands, architecture sizes, development evidence,
  product-research headroom/backup notes).
- Rebuilt v0.27.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,916,992 bytes** SHA-256
  `1939051e4bf98620f3be12e42c26c7d02ba33681f5bda6d6fb41a06b632bb757`
  (`SHA256SUMS.txt` **18/18 verified**, FileVersion/ProductVersion 0.27.0);
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.27.0_x64-setup.exe`
  **6,538,769 bytes** SHA-256
  `4c9997d1abfa1db002590503cc44f992c86b2da234dd0161dc62b8b346c46998`
  (unsigned; old 0.26 removed). `npm run release:verify` passed all checks.
  Linux v0.27.0 not rebuilt (WSL removed; `release/linux/` keeps v0.24.0).
  Runtime CDP on release portable seeded `CSV smoke, "task"` via quick-add,
  clicked Settings -> Tasks CSV, downloaded
  `ularis-2026-tasks.csv` with correctly quoted title and expected columns,
  zero exceptions; clean appdata restored and clean PID **34812** left running.

## [0.26.0] - 2026-12-22

### Added

- **Backup/sync compatibility fixture + policy:** checked-in
  `crates/core/tests/fixtures/backup-v4.json` covers active rows, a routine
  occurrence, and tombstones for every snapshot table; new integration test
  `crates/core/tests/backup_compat.rs` parses/restores it exactly and asserts
  the current `SYNC_SCHEMA_VERSION = 4` so a future schema bump must add
  explicit conversion/migration coverage. `docs/backup-compatibility.md`
  records the schema-snapshot policy (keep fixtures, old-version conversion or
  clear rejection, tested upgrade path, deprecation window, sync guidance).
- **Maintenance automation scripts:**
  - `npm run check:bundle` (`scripts/check-bundle-budget.mjs`) measures the
    built entry JS/CSS referenced by `apps/ui/dist/index.html` with gzip and
    fails over the 100 KB JS / 20 KB CSS budgets; now part of
    `npm run check:ui`.
  - `npm run audit:deps` (`scripts/audit-deps.mjs`) runs npm production audit
    and RustSec `cargo audit` when installed, otherwise prints install guidance.
  - `npm run version:bump -- <version>` (`scripts/bump-version.mjs`) updates
    package/workspace/Tauri/Cargo/Cargo.lock/package-lock versions and prepends
    a CHANGELOG heading; supports `--date` and `--dry-run`.
  - `npm run release:verify` (`scripts/verify-release-artifacts.mjs`) verifies
    portable `SHA256SUMS.txt`, README version, Windows exe
    FileVersion/ProductVersion + shortcut target, current NSIS installer, and
    local Linux manifest when present; flags stale installers.

### Changed

- `npm run check:ui` now ends with `npm run check:bundle`; `version:check` now
  also validates `Cargo.lock` versions for `ularis-core`, `ularis-server`, and
  `ularis-desktop`.
- Tests: **2 new core integration tests** (`backup_compat.rs`), UI remains
  **146 tests / 15 files**; total Rust suite: 75 core unit + 2 core
  backup-compat integration + 14 desktop + 18 server lib + 1 server main + 3
  doctests.
- Rebuilt v0.26.0 Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,917,504 bytes** SHA-256
  `05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e`
  (FileVersion/ProductVersion 0.26.0, `SHA256SUMS.txt` **18/18 verified**);
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.26.0_x64-setup.exe`
  **6,539,556 bytes** SHA-256
  `e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855`
  (unsigned; old 0.25 removed). `npm run release:verify` passed all checks.
  Linux v0.26.0 artifacts not rebuilt (WSL Ubuntu removed; `release/linux/`
  retains v0.24.0 `.deb`/AppImage). Runtime CDP on the v0.26.0 release portable
  verified title + Settings -> Backup automatic-backup status with zero
  exceptions; clean app left running PID 20376. `npm run audit:deps` found 0 npm
  production vulnerabilities and RustSec reported 1 allowed warning (chrono
  unmaintained, RUSTSEC-2026-0543). Documentation adds
  `docs/backup-compatibility.md` and updates README/CONTRIBUTING/development/
  release/maintenance-audit.

## [0.25.0] - 2026-12-22

### Added

- **Automatic rolling local backups (desktop):** on each launch Ularis saves
  the full JSON snapshot to `<app data>/backups/ularis-auto-YYYY-MM-DD.json`
  (private permissions on Unix, same schema as manual backups). The current
  day is refreshed on later launches; the newest **7 daily copies** are kept
  and only `ularis-auto-*.json` files are pruned. Failures are logged without
  blocking startup. **Settings -> Backup** now shows the automatic backup
  folder, latest date, and retained count, and explains how to restore an
  automatic copy via the existing file picker. Hosted/demo transports return
  `null` and hide the desktop-only status. New desktop helper tests cover
  snapshot contents, same-day refresh, retention/preservation of manual and
  unrelated files, private permissions, status metadata, and invalid dates
  (**15 desktop tests**); new UI test covers the status display (**146 UI
  tests / 15 files**).
- **Build/debug cleanup:** `npm run clean:debug` (`scripts/clean-debug.mjs`)
  removes `target/debug/`, repeated `target/release/build` caches,
  `target/release/incremental`, release `.pdb` symbols, and old `tabular-*`
  artifacts while keeping `release/`, final release executables, and the NSIS
  installer. Supports `--dry-run` and reports reclaimed space. Documented in
  `docs/development.md`, `docs/maintenance-audit.md`, `CONTRIBUTING.md`, and
  this feature was prompted by the 2026-12-22 cleanup that reduced the repo
  directory from ~42.4 GB to ~323 MB.
- **Maintenance docs:** note to run `npm run clean:debug` periodically/as
  build caches grow, since repeated Tauri builds leave duplicate build-script
  outputs and debug symbols.

### Changed

- UI production build (verified): initial JS **97.07 KB gzip**
  (`index-Dpi9QTpF.js`, raw 321.29 KB, ~2.93 KB headroom), lazy
  `BackupDialog-Dsi9XoPm.js` 1.70 KB, `ShortcutsDialog-H_z5DmA2.js` 0.80 KB,
  `MoveTaskDialog-C5fKDNZb.js` 1.02 KB, `TagsDialog-rWw-BAhV.js` 3.18 KB,
  `ShareCardDialog-YK3PxmjR.js` 3.87 KB, `builders-Dp73U1xx.js` 4.40 KB,
  CSS **7.96 KB gzip** (`index-rECaZ3_K.css`), HTML 0.50 KB.
- Rebuilt v0.25.0 Windows artifacts + Desktop shortcut: portable
  `release/Ularis/Ularis.exe` **16,916,480 bytes** (FileVersion/ProductVersion
  0.25.0, SHA-256
  `db9eb26ab4a42e3e76cc95f1bf4e64a0429d262c1c44855030c0adb158761eec`,
  `SHA256SUMS.txt` **18/18 verified**); Desktop `Ularis.lnk` ->
  `release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.25.0_x64-setup.exe`
  **6,536,349 bytes** SHA-256
  `8ca469ee440c26309aab264f19d506ce27c4b42a81026e538a89827d613c7800`
  (unsigned; old 0.24 removed). Runtime CDP verified automatic backup creation,
  task capture on relaunch, and Settings -> Backup status/folder, zero
  exceptions; clean app left running PID 26612. Linux v0.25.0 artifacts not
  rebuilt (WSL Ubuntu removed during cleanup); `release/linux/` retains
  v0.24.0 `.deb`/AppImage with `SHA256SUMS.txt`. `npm run clean:debug` verified
  live (6.42 GB freed; release deliverables/NSIS bundle preserved).

## [0.24.0] - 2026-12-22

### Added

- **Global keyboard shortcuts + lazy shortcut sheet:** outside text fields and
  when no dialog/Settings menu is open, `N` opens Today and focuses quick-add,
  `T` returns to Today, `1`/`2` switch Overview/Tasks tabs, and `?` opens a
  lazy-loaded **Keyboard shortcuts** dialog; `Esc` closes the sheet. The
  Settings menu also has a `Shortcuts` item. Typing in inputs/textareas never
  triggers global shortcuts; heatmap arrow/Home/End/Enter/Space behavior is
  unchanged. New App shortcut test covers tab switching, Today reopen/focus,
  sheet open/Escape/menu open, and input ignore (**145 UI tests / 15 files**).
- **Maintenance audit + contributor guide:** `docs/maintenance-audit.md`
  inventories maintenance surfaces, failure scenarios, recurring upkeep and
  streamlining recommendations (schema/backup compatibility, dependency/Node
  lifecycle, local-only CI, release automation, backups, test determinism,
  bundle/platform/docs/security risks); `CONTRIBUTING.md` gives public-repo
  contributor commands/review lanes.

### Changed

- UI production build: initial JS **97.03 KB gzip** (`index-D8-KQiUh.js`, raw
  321.17 KB, ~2.97 KB headroom), lazy `ShortcutsDialog-CWADrD6K.js` 0.80 KB,
  `BackupDialog-DEWEe_E7.js` 1.47 KB, `MoveTaskDialog-TPUAtDJN.js` 1.02 KB,
  `TagsDialog-DiucF0ho.js` 3.18 KB, `ShareCardDialog-B3ZD4XJz.js` 3.87 KB,
  `builders-BORzhhUa.js` 4.40 KB, CSS **7.90 KB gzip** (`index-DfAAH2rj.css`),
  HTML 0.49 KB.
- Rebuilt v0.24.0 release artifacts + Desktop shortcut: portable
  `release/Ularis/Ularis.exe` **16,849,920 bytes** (FileVersion/ProductVersion
  0.24.0, SHA-256
  `af54c00bd2b451725af2f81213fdcea431011d49f6d9ff4c29257af4c58c40a7`,
  `SHA256SUMS.txt` **18/18 verified**); `Ularis.lnk` -> `release\Ularis\Ularis.exe`
  verified; NSIS `Ularis_0.24.0_x64-setup.exe` **6,524,190 bytes** SHA-256
  `b8f243f91a255273748dc7a00f9b66f1b08d8003e9f88d5aefe586c54e202297`
  (unsigned; old 0.23 installer removed). Linux WSL Ubuntu 24.04 full
  `npm run check` exit 0 (145 UI/15 files), `Ularis_0.24.0_amd64.deb`
  **7,449,200 bytes** SHA-256
  `468a016cdfdbd38583d4943320c85b3f4980d3624e8731da9c44753ce279f9a8` and
  `Ularis_0.24.0_amd64.AppImage` **85,502,456 bytes** SHA-256
  `1379f92773f43b3ffa9626541ffeee9abe1938d003c8e7e7d0dc2a4da54e5491` in
  `release/linux/` with SHA256SUMS.txt; `.deb` Xvfb+openbox launch smoke
  `Ularis` 1164x444 + 61,440-byte DB. Release portable CDP verified shortcuts
  (hidden panel -> `2` Tasks -> `N` opens Today + focuses quick-add -> `?`
  opens shortcut sheet -> Escape closes -> Settings item opens/Close closes;
  zero exceptions) and left the clean release app running as PID 30564.

## [0.23.0] - 2026-12-22

### Added

- **Portable JSON backup & restore (`Settings -> Backup`):** downloads a
  complete JSON snapshot of all tasks, task notes, daily notes, routines, and
  day tags (including tombstones) as `ularis-backup-YYYY-MM-DD.json`; restores
  from a chosen `.json` file with explicit confirmation and replaces all current
  data exactly. Available in desktop (Tauri `export_backup`/`import_backup`
  commands) and self-hosted web/server (`GET`/`PUT /api/v1/backup`, Bearer auth
  + 4 MiB limit); hidden in the non-persistent demo. Core adds
  `Database::restore_sync_snapshot` (schema check, row validation, atomic
  replacement); the app reloads tasks/heatmap/routines/past day/day note after
  restore. New lazy `BackupDialog` chunk (1.46 KB gzip); no initial JS imports
  added beyond a lazy reference, menu item, and refresh callback.
- Tests: core restore test (task/note/routine/day-tag snapshot, exact replace,
  invalid row + schema mismatch atomic rejection, empty snapshot wipe); server
  `/api/v1/backup` auth/export/restore/validation/atomicity test; HTTP adapter
  backup mapping test; App dialog export/confirm-restore/invalid-JSON test →
  **144 UI tests / 15 files**, **75 core + 13 desktop + 18 server lib + 1
  server main + 3 doctests**.

### Changed

- UI production build: initial JS **96.71 KB gzip** (`index-hbENe9ki.js`, raw
  319.90 KB, ~3.29 KB headroom), lazy `builders-Df6tU1G_.js` 4.40 KB,
  `ShareCardDialog-DN9-JTux.js` 3.87 KB, `TagsDialog-CloVfSqO.js` 3.18 KB,
  `BackupDialog-DOf3Xg-m.js` 1.46 KB, `MoveTaskDialog-BYe2bfrE.js` 1.02 KB,
  CSS **7.80 KB gzip** (`index-BuHvllx3.css`), HTML 0.49 KB.
- Rebuilt v0.23.0 local release artifacts (portable + NSIS + Desktop shortcut +
  Linux): portable `release/Ularis/Ularis.exe` **16,850,432 bytes**
  (FileVersion/ProductVersion 0.23.0, SHA-256
  `7e42f76f9c32827274fa2f275d447c2ab6fa1b215ffbe8c48ebabc97dd5856f3`,
  `SHA256SUMS.txt` 17/17 verified); Desktop `Ularis.lnk` points to
  `release\Ularis\Ularis.exe`; NSIS `Ularis_0.23.0_x64-setup.exe`
  **6,519,256 bytes** SHA-256
  `4557c7cd466cd3f56c167ffa20a16f7f5b648be696fd7b6ed9612b21d6a86563`
  (unsigned; old 0.22 installer removed). Linux Ubuntu 24.04 WSL2:
  `npm run check` exit 0 (144 UI/15 files, 75 core + 13 desktop + 18 server +
  1 main + 3 doctests), `Ularis_0.23.0_amd64.deb` **7,447,378 bytes** SHA-256
  `b14b8e70b9a5b0fecf1580aab183bfb23bf9ff28d80e9065f9fb479fef94d802` and
  `Ularis_0.23.0_amd64.AppImage` **85,506,552 bytes** SHA-256
  `634245f8bf9ac3c20229334fb05bfaeb088b25a4d727cdac4a89b9c9bb7c4fb3` in
  `release/linux/` with `SHA256SUMS.txt`; `.deb` Xvfb+openbox launch smoke
  `Ularis` 1164x444 + 61,440-byte schema-v4 DB. Release portable CDP runtime
  verified end-to-end backup download -> add extra task -> restore from file ->
  restored task present, extra task gone, zero exceptions (app-data DB backed
  up/restored to clean 61,440 bytes; test download removed).

## [0.22.0] - 2026-12-22

### Added

- **Task notes editor UI:** clicking a Today one-off task title now opens an
  inline form with the title input plus a `Task notes` textarea (optional,
  4,000-character limit, multi-line, `Enter` in the title saves, `Escape`
  cancels). Saving updates title + notes together; clearing notes is saved as
  empty; notes are included in task/day/year exports and sync. Added an App
  test covering multiline notes save, reopen prefill, rename + clear notes
  (**142 UI tests across 15 files**).
- **Lazy-loaded export builders:** task/day/year export builders and their
  filename helpers now load on demand (`features/export/builders` becomes a
  shared lazy chunk `builders-*.js`), freeing initial JS budget for UI work.

### Changed

- UI production build: initial JS **96.46 KB gzip** (`index-BS3tkrqh.js`, raw
  318.88 KB, ~3.54 KB headroom vs the 100 KB budget — down from 99.73 KB at
  v0.21.0), lazy `builders-DrDLT4OI.js` 4.40 KB gzip,
  `ShareCardDialog-DtiMEEKb.js` 3.88 KB, `TagsDialog-3plKis_W.js` 3.18 KB,
  `MoveTaskDialog-DAc9NDQQ.js` 1.02 KB, CSS **7.72 KB gzip**
  (`index-CY9_baj3.css`), HTML 0.49 KB.
- Rebuilt v0.22.0 local release artifacts: portable `release/Ularis/Ularis.exe`
  **16,794,112 bytes** (FileVersion/ProductVersion 0.22.0, SHA-256
  `22b7c331fdb567e7d0e84ca8f1cabb4bf21a13839724c4398b2a037f961c610a`,
  `SHA256SUMS.txt` 16/16 verified); NSIS `Ularis_0.22.0_x64-setup.exe`
  **6,510,376 bytes** (SHA-256
  `bc21f2b1fdb7e1b5ed4705ee42b30c93c34001a769852afac3561168a11b5315`,
  unsigned; old 0.21 installer removed). Linux Ubuntu 24.04 WSL2 full
  `npm run check` exit 0 (142 UI/15 files), built `Ularis_0.22.0_amd64.deb`
  **7,405,466 bytes** SHA-256
  `fd4b5d1a8e0b8692d702d6094a323e19a72d8d4255591396a2b6bd69b2b427e0` and
  `Ularis_0.22.0_amd64.AppImage` **85,469,688 bytes** SHA-256
  `d6306b0461c3d675169984e8959e9bacece40939b0265d7d65972e4585986257`, copied
  with `SHA256SUMS.txt` to git-ignored `release/linux/`; `.deb` launch smoke
  under Xvfb+openbox opened `Ularis` 1164x444 and created the 61,440-byte
  schema-v4 DB. Release portable CDP runtime verified inline task notes
  save/reopen/Escape-cancel with zero exceptions (clean DB backed up/restored).

## [0.21.0] - 2026-12-21

### Added

- **Share progress card (`Settings -> Share card`):** lazy-loaded dialog builds
  a privacy-safe card in Ularis's original rounded widget layout (brand, year
  heatmap, completed tasks, active days, longest streak, routine count) with
  optional display name, tagline, and link fields. Downloads a self-contained
  SVG (`ularis-YYYY-progress-card.svg`) or standalone HTML page
  (`ularis-YYYY-progress-card.html`) that can be hosted on any static site;
  task titles, task notes, daily notes, and routine names are never included,
  links are restricted to http/https, and user text is escaped.
- **Roadmap future backlog + research updates:** OpenCode agent integration
  small plan (future; user-approved loopback API/MCP recipe, no hosted AI/API
  keys), all simple improvements approved (share card done; remaining items
  listed), static app-hub/browser-local PWA plan, Todoist competitiveness/
  drawbacks, and launch/get-the-word-out procedure in `docs/product-research.md`
  and `docs/roadmap.md`.
- Tests: 5 share-card builder tests + App dialog/download test now **141 UI
  tests across 15 files** (plus 74 core + 13 desktop + 17 server lib + 1
  server main + 3 doctests).

### Changed

- UI production build: initial JS **99.73 KB gzip** (`index-BO6C75hN.js`,
  ~0.27 KB headroom), lazy `ShareCardDialog` **3.86 KB gzip**
  (`ShareCardDialog-DCZuFsJx.js`), lazy MoveTaskDialog 1.02 KB + TagsDialog
  3.16 KB, CSS **7.64 KB gzip** (`index-CWXdQu1I.css`), HTML 0.50 KB.
- Rebuilt v0.21.0 local release artifacts: portable `release/Ularis/Ularis.exe`
  **16,794,112 bytes** (FileVersion/ProductVersion 0.21.0, SHA-256
  `ffcecbc7e80c0397d3e44ea9b52ba9b48af37c17d251e3ef3fe9cb08d4245f82`,
  `SHA256SUMS.txt` 15/15 verified); NSIS `Ularis_0.21.0_x64-setup.exe`
  **6,507,810 bytes** (SHA-256
  `e184761f58e2f3252798a5ea65c64899a8c822b158afef27e63d559aec1dc218`,
  unsigned; old 0.20 installer removed). Linux Ubuntu 24.04 WSL2 full
  `npm run check` exit 0 (141 UI/15 files), built `Ularis_0.21.0_amd64.deb`
  **7,403,138 bytes** SHA-256
  `dcd611490dd5b9a28a4110c4baf8fe295ce4f26fe0efccbfc4a0dc8e06eec4b3` and
  `Ularis_0.21.0_amd64.AppImage` **85,461,496 bytes** SHA-256
  `d7c1b5505fca40d6b97ccf190b0cf6ee2bc2ecb2a435290616ace293c46d9d36`, copied
  with `SHA256SUMS.txt` to git-ignored `release/linux/`; `.deb` launch smoke
  under Xvfb+openbox opened `Ularis` 1164x444 and created the 61,440-byte
  schema-v4 DB. Release portable CDP runtime verified Settings -> Share card
  dialog/preview/fill/close with zero exceptions (actions reordered above
  preview for compact windows; screenshot visually reviewed).

## [0.20.0] - 2026-12-21

### Added

- **MIT license adopted:** root `LICENSE` (`Copyright (c) 2026 Ularis
  contributors`); `license: MIT`, `repository`/`homepage` metadata in root and
  workspace `package.json` files, Cargo workspace/member manifests (`license`/
  `repository`), and Tauri bundle metadata (`publisher: Ularis`, GitHub
  `homepage`, `licenseFile` for installer license page). `version:check` now
  also verifies the MIT metadata and root `LICENSE` file.
- **GitHub remote:** source published at
  `https://github.com/OopsieLazy/ularis` (`main` pushed; repo public). First CI
  run on GitHub (`50737516433`, v0.19.0 rename commit) completed **success** for
  UI checks, Rust checks, and Dependency audits (npm production audit + RustSec
  `cargo audit`); workflow status/run links recorded in HANDOFF/review.
- Owner decision: no trademark registration planned; project pages may be hosted
  under **nottco** (Cloudflare website) and the MIT license lets anyone use,
  modify, and redistribute Ularis with the copyright/license notice.

### Changed

- **NSIS installer configuration completed:** explicit current-user install mode
  (`%LOCALAPPDATA%`), English language, embedded WebView2 bootstrapper
  (`embedBootstrapper`, silent) so the installer itself does not fetch the
  bootstrapper when the runtime is missing, installer icon `icons/icon.ico`,
  publisher/homepage/license-page metadata. Rebuilt unsigned
  `Ularis_0.20.0_x64-setup.exe` and portable `release/Ularis/Ularis.exe`.
- NSIS verification performed on the current Windows profile: install 0.19.0 ->
  launch/create task -> upgrade to 0.20.0 (registry version 0.20.0, Publisher
  `Ularis`, URLInfoAbout GitHub homepage, FileVersion 0.20.0) -> verify DB hash
  and task preserved -> silent uninstall removed app dir/registry/shortcuts
  while preserving app-data DB + legacy folder -> restored clean DB/WebView2
  profile and relaunched final portable release (see HANDOFF/review for exact
  evidence/limits: unsigned, no MSI/auto-update, interactive wizard not clicked,
  not a separate clean OS VM).
- Rebuilt artifacts: portable `release/Ularis/Ularis.exe` **16,790,016 bytes**
  (FileVersion/ProductVersion 0.20.0, SHA-256
  `8e4c7e40c5a8ead4d33f7d0b9a2402e835b68495b86948783b787775396950da`,
  `SHA256SUMS.txt` 14/14 verified); NSIS `Ularis_0.20.0_x64-setup.exe`
  **6,503,681 bytes** SHA-256
  `5f5b19226e079353e1bf650ad7767f11638682ffb4c4fb9404cc6ac12deb75b4`;
  old 0.19 installer removed; final clean portable release running as PID 22976
  in Large 1164x444 layout from clean empty schema-v4 DB 61,440 bytes.

- **Linux bundles built and launch-smoke verified (2026-12-21, Ubuntu 24.04
  WSL2):** `Ularis_0.20.0_amd64.deb` **7,396,918 bytes** SHA-256
  `483f835a9f37438d9347ff4e839e9ac976f501acf729d15f0fa1fe38015eede3`
  (depends `libwebkit2gtk-4.1-0, libgtk-3-0`) and
  `Ularis_0.20.0_amd64.AppImage` **85,445,112 bytes** SHA-256
  `6a9475bfbd2a13c8e9d8cc4540f4af359c5d47854c5a633d5685c8316276d8d2`;
  local checksums in git-ignored `release/linux/SHA256SUMS.txt`. Full
  `npm run check` passed on Linux; `.deb` binary and AppImage launched under
  Xvfb + openbox (`Ularis` window 1164x444, empty 61,440-byte schema-v4 DB),
  and the Linux release server passed health/401/auth smoke checks. Real
  compositor/frameless behavior and clean-VM package install remain manual
  checks. Added end-user `docs/install.md`.

### Fixed

- Stabilized the Move-task UI test (`apps/ui/src/App.test.tsx`): it now waits for
  the past-day list refresh and panel removal after the backend transfer instead
  of asserting synchronously, fixing a race exposed by GitHub CI on a docs-only
  commit (full local `npm run check` passes: 136 UI tests / 14 files).
- Stabilized the day-tag sync merge test
  (`crates/core/src/storage/sync_repo.rs`): after creating a tag on device A it
  now sleeps past millisecond timestamp truncation before device B reassigns it,
  so the test verifies a strictly newer `updated_at` wins instead of relying on
  the equal-timestamp lexicographic tiebreak (which could keep the older
  `Week tag` label under fast CI).

## [0.19.0] - 2026-12-21

### Changed

- Public rename from working name Tabular to **Ularis** (derived from
  Tabularis): UI/PWA titles/strings, desktop window title, npm workspaces
  (`@ularis/ui`, `@ularis/desktop`), Cargo crates (`ularis-core`,
  `ularis-server`, `ularis-desktop`), binaries (`Ularis.exe`/`Ularis`), portable
  release folder/artifacts (`release/Ularis`), CI/release workflow names and
  artifact filenames, deploy templates (`nginx-ularis.conf.example`), export/QR
  download filenames (`ularis-task-*`, `ularis-day-*`, `ularis-<year>-overview`,
  `ularis-day-tags.html`), docs, and skill (`verify-ularis`).
- Tauri identifier is now `com.ularis.desktop`; portable shortcut helper creates
  `Ularis.lnk`/`Create Desktop Shortcut.cmd`. Version metadata is bumped to
  `0.19.0` across npm workspaces, Cargo workspace, Tauri config, lockfiles, and
  this changelog.
- Server environment variables/default DB are now `ULARIS_BIND`,
  `ULARIS_DB_PATH`, `ULARIS_WEB_DIR`, `ULARIS_AUTH_TOKEN`, and `ularis.db`.

### Added (rename compatibility / migration)

- Desktop one-time safe migration: when the legacy working-name app-data folder
  (`%APPDATA%\com.tabular.desktop` or
  `~/.local/share/com.tabular.desktop`) contains `tabular.db` and the new
  Ularis data folder has no `ularis.db`, the app copies the DB plus
  `sync-settings.json` and `phone-host-token.txt` into
  `%APPDATA%\com.ularis.desktop` (Unix `~/.local/share/com.ularis.desktop`)
  without modifying or deleting the legacy folder; an existing new DB is never
  overwritten.
- Server reads legacy `TABULAR_*` env vars when the new `ULARIS_*` vars are
  unset and, with no explicit DB path, keeps using an existing working-directory
  `tabular.db` instead of silently creating a new `ularis.db` (explicit env path
  always wins; legacy use logs a deprecation note). `npm run host:pwa` copies
  legacy desktop DB/token/settings once and accepts legacy env vars.
- UI localStorage keys renamed to `ularis.authToken`, `ularis.layout`, and
  `ularis.tagBaseUrl`, with one-time read/migration from the former
  `tabular.authToken`/`tabular.layout`/`tabular.tagBaseUrl` keys (covered by
  unit tests).
- Owner-selected name research and derived candidates recorded in
  `docs/name-research.md`; staged rename/directory-refactor plan in
  `docs/rename-plan.md` (Ularis derived from Tabularis; additional checked names
  Tularion, Ularisio, Ularion, Ularity).
- Repository directory renamed from `Tabular` to `Ularis`; rebuilt Windows
  portable release `release/Ularis/Ularis.exe` (0.19.0, 16,789,504 bytes,
  SHA-256 manifest 14/14 verified, `Ularis.lnk` shortcut) and unsigned NSIS
  installer `Ularis_0.19.0_x64-setup.exe` (4,604,548 bytes); all docs
  screenshots recaptured with Ularis branding; legacy empty-desktop-DB copy
  migration verified at runtime.

## [0.18.0] - 2026-12-20

### Added

- Single-source version metadata aligned at `0.18.0` across npm workspaces,
  Cargo workspace, Tauri config, `package-lock.json`, and this changelog, with
  `npm run version:check` (included in `npm run check`) to fail fast on drift.
- Release checklist/process doc (`docs/release.md`), `CHANGELOG.md`, and
  release scripts: Windows NSIS installer (`npm run package:windows:installer`),
  Linux `.deb`/AppImage bundles (`npm run package:linux`), and SHA-256
  checksums inside the portable Windows folder.
- CI tag release workflow (`.github/workflows/release.yml`) for verified
  Windows portable/installer and Linux `.deb`/AppImage artifacts with
  checksums, plus npm production dependency/RustSec audit job in CI.
- Public name-availability research (`docs/name-research.md`): the working name
  "Tabular" was found in use by multiple active software products, stores, and
  registries; rename candidates and preliminary checks were recorded for owner
  decision (owner later selected Ularis in v0.19.0).

### Changed

- Portable Windows README now shows the app version, updated hardware guidance,
  and integrity instructions; `release/Ularis/SHA256SUMS.txt` lists SHA-256
  hashes for the executable and bundled PWA assets.

### Deferred

- M4.5 remaining physical hardware work (recommended NTAG213/215 NFC NDEF tags
  + printed QR labels, phone camera/NFC into HTTPS Tailscale PWA, USB 2D
  QR/NFC keyboard-wedge reader/always-open PC station helper, optional in-app
  NFC write flow, and physical hardware tests) is deferred until the owner has
  funds for hardware. The recommended path is approved and will be implemented
  then.

## [0.17.0] - 2026-12-20

### Added

- M4.5 phase 2 one-off task transfer/reschedule: Move arrow on one-off Today
  and past-day rows, lazy **Move task** dialog (today/future destination,
  title/notes/completion preserved, inline validation/errors), core
  `Database::transfer_task`, authenticated `POST /api/v1/tasks/{id}/transfer`,
  desktop/HTTP/demo `transferTask`, Today/past lists and heatmap refresh after
  move; routine occurrences rejected/hidden.

## [0.16.0] - 2026-12-20

### Changed

- Header **Settings** dropdown consolidates desktop Phone access, Day tags,
  Sync, and Year overview (browser/PWA Year overview only) with keyboard,
  outside-click, Escape, and focus handling; heatmap footer returns to Today
  stat + plain Less/More and Scheduled legends.

## [0.15.0] - 2026-12-20

### Added

- M4.5 phase 1 physical wall-calendar day tags: schema v4 `day_tags` with
  opaque UUIDv7 tags and tombstones, sync schemaVersion 4, authenticated
  `/api/v1/day-tags` routes, desktop tag/QR commands (local Rust `qrcode` SVG),
  `?tag=` deep links after auth, past-day completion toggles + heatmap/routine
  refresh, lazy desktop Settings → Day tags dialog/printable QR label sheet,
  recommended NFC/QR workflow documentation, and security audit fixes
  (no-redirect sync client, CSP/COOP/CORP hardening, Tauri CSP, HSTS deploy
  templates, private-file permissions, CSPRNG token doc).

## [0.14.0] - 2026-12-20

### Added

- M4 Sync complete: desktop Rust `reqwest` sync client, local settings/token,
  manual/auto sync, offline/error status, FNV-1a pending skip, schema-version
  guard, live data refresh after pull, and Settings → Sync dialog.

## Earlier milestones

| Version | Milestone | Summary |
| --- | --- | --- |
| 0.13.0 | M4 phase 1 | Full-snapshot deterministic merge engine + authenticated `POST /api/v1/sync` with schema version guard. |
| 0.12.0 | M3.9 | Built-in desktop Phone host (embedded token-protected server, Tailscale/LAN URLs + token dialog) and `npm run host:pwa`. |
| 0.11.0 | M3.8 + M5 Windows | Task/day Markdown + printable HTML year overview exports, unique HTTPS path hosting, Windows portable folder + Desktop shortcut. |
| 0.10.0 | M3.7 | Weekday recurring routines, future one-off task dates, accessible schedule markers/legend on heatmap. |
| 0.9.0 | v0.9 UI cleanup | Single-line header brand beside logo; tagline removed. |
| 0.8.0 | M3.6 frame follow-up | Header-integrated window controls, rounded card, no separate title rail/notches. |
| 0.7.0 | M3.6 | Large/Compact + Today-panel persistence and custom frameless rounded desktop widget frame. |
| 0.6.0 | M3.5 | Auto-fit Large heatmap + Large/Compact size toggle. |
| 0.5.0 | M2.5 + M3 | Adaptive heat + Tasks consistency tab; hosted token-protected server, PWA, token gate. |
| 0.4.0 | M2 | Daily notes, day detail, keyboard-accessible heatmap, midnight rollover, accessibility pass. |
| 0.2.0 | M1 | Local tasks, Today panel, live heatmap logging loop. |
| 0.1.0 | M0 | Bootstrap foundation: operating rules, ADRs, workspace skeleton, heatmap preview. |
