# Senior-developer review — v0.35.0 code-growth simplification pass

- **Date:** 2026-12-24
- **Scope:** owner-requested simplification pass: audit code growth/size,
  duplication, overlapping features and leftover functions across the UI,
  Rust core/server/desktop, CSS, scripts and docs; make safe simplifications
  that preserve behavior and budgets; verify with the full gate, browser smoke,
  release WebView2 smoke, and rebuilt Windows artifacts.
- **Related:** `docs/HANDOFF.md`, `docs/maintenance-audit.md`, `CHANGELOG.md`
- **Verdict:** **Accepted.** The pass removed dead code, consolidated roughly
  500 lines of duplicated offline-backend logic into one 287-line shared
  helper module, made the in-memory demo backend lazy so it leaves the initial
  production bundle, and cut initial JS from 99.68 KB Vite / 98.50 KB
  `check:bundle` to **97.47 KB Vite / 96.36 KB check** (3.64 KB check
  headroom). No user-facing feature, dependency, schema, sync wire format, or
  data behavior was removed; all checks and smokes pass.

## Audit findings

Baseline measured at `HEAD` (`b624e8c`, v0.34.0) with Node line counting
(including tests and generated-free source; docs excluded):

| Extension | Before | After | Change |
| --- | ---: | ---: | ---: |
| Rust (`rs`) | 10,270 lines / 31 files | 10,265 / 31 | -5 |
| TypeScript (`ts`) | 8,485 / 39 | 8,375 / 40 | -110 (incl. new shared helper) |
| TSX (`tsx`) | 9,639 / 24 | 9,694 / 24 | +55 (lazy gate + tests) |
| CSS (`css`) | 3,488 / 1 | 3,488 / 1 | 0 |
| SQL / JS / MJS | 1,467 / 15 | 1,467 / 15 | 0 |
| **Total code** | **33,349 / 110** | **33,289 / 111** | **-60** |

Excluding the new test assertions (`Root.test.tsx` +39), production source
dropped by **99 lines** while about **410 lines** of duplicate logic in
`demoBackend.ts` (-208) and `browserLocalBackend.ts` (-202) moved into the
new shared `backendHelpers.ts` (287 lines). The largest remaining modules are
`styles.css` (3,488), `crates/server/src/lib.rs` (2,432), `apps/ui/src/App.tsx`
(2,095), `App.test.tsx` (2,002), `browserLocalBackend.ts` (1,229),
`routine_repo.rs` (1,181), desktop `lib.rs` (1,143), `task_repo.rs` (898),
`DayPanel.tsx` (798), `sync_repo.rs` (765), `ContributionHeatmap.tsx` (622),
desktop `sync.rs` (612), `ConsistencyBoard.tsx` (537), `backup.rs` (523),
`builders.ts` (500) and `demoBackend.ts` (497).

Audited areas and decisions:

| Area | Audit finding | Action / resolution |
| --- | --- | --- |
| Offline adapters (`demoBackend`, `browserLocalBackend`) | Duplicate title/notes/waiting-on/day-note validation, ISO weekday scheduling, routine consistency formulas, `toDayNote` and `toRoutine` projections; demo sorted with its own copy of the UI helper. | Added `apps/ui/src/data/backendHelpers.ts` with shared validation, weekday/routine formulas and projectors; both adapters import it; demo reuses `features/tasks/sortTasks.ts`. Demo now also validates task-note length like core (parity fix, covered by existing tests). Browser-local parses backup fields with its own strict error-shaping wrapper, so that remains local. |
| Bundle / demo transport | `backend.ts` statically imported `demoBackend.ts`, keeping the dev/`?demo=1` transport in every production desktop/server bundle even though those paths never call it. | `backend.ts` now exposes `shouldUseDemoBackend(search)` and only creates Tauri/HTTP synchronously. `Root.tsx` lazy-imports `demoBackend` when Vite dev or `?demo=1` requests it, with `opening-demo` / retryable `demo-error` gate states; `opening-demo` keeps the same no-data-loss behavior. `App.tsx` now requires a `backend` prop from `Root` or tests instead of owning a module-level `createBackend()` default. |
| Demo backend loading UX | New lazy demo needs a loading state and failure recovery. | Gate shows “Opening the in-memory demo…” while loading; a failed chunk load shows the sanitized error + **Try again**; existing browser-local and server paths are unchanged. Two new `Root.test.tsx` tests cover lazy success (no server probe) and failure/retry. |
| Dead / leftover code | `Routine::is_daily` in core had no callers anywhere. Several UI helpers/constants (`isoWeekdayOf`, `previousScheduledDate`, `lastScheduledOnOrBefore`, `scheduledDaysBetween`, `HEAT_BASELINE_PEAK`, `urlBaseText`, `NOTE_AUTOSAVE_MS`, `UNDO_TIMEOUT_MS`) were exported but never imported; desktop `build_tag_url` and server backup bounds were unnecessarily public. | Removed `Routine::is_daily`; made internal helpers private in TS and Rust. Header Settings menu rows in `App.tsx` were reduced to one `SettingsMenuItem` component (-22 lines in App). |
| Duplicated UI markup | Eight Settings menu buttons repeated the same `role`, class, aria-label, and label/meta spans. | One `SettingsMenuItem` renders the consistent structure; accessible names and behavior unchanged (existing shell/a11y tests pass). |
| CSS / scripts | CSS has no dead selectors or unused custom properties after accounting for dynamic `is-${state}`, `is-${statusTone}`, and `desktop-resize-handle--${direction}` templates; scripts are single-purpose and referenced from npm scripts. | No CSS or script changes; documented audit as clean rather than forcing churn. |
| Features to trim/combine | Offline transports look similar but serve distinct contracts (in-memory preview/tests vs durable IndexedDB vs SQLite) and all are covered by tests/ADR 0019; no approved feature is redundant or superseded. | Kept every feature. Combined only deterministic shared logic; no user-facing behavior or capability removed. |
| Stale docs/comments | `crates/server/src/backup.rs` still described schema-v4 snapshots after the v0.33 v5 bump; `browserMode.ts` comment described a different helper; README/ARCHITECTURE/development bundle/test counts needed refresh. | Corrected schema-v4 → v5 in server backup docs/test message, clarified comments, and refreshed current-state docs. Historical CHANGELOG/ADR/review entries were deliberately left as history. |
| Feature-size hotspots | `App.tsx` (2,095 lines) and `crates/server/src/lib.rs` (2,432) remain large; splitting App's orchestration or server route handlers is a higher-risk refactor. | Not split in this pass; recorded as maintenance follow-up with tests required before extraction. |

## Verification evidence

- **Full gate (`npm run check`, 2026-12-24, Windows):** exit 0 at **0.35.0**;
  version/Cargo.lock check clean; lint/typecheck/fmt/clippy clean; **178 UI
  tests / 19 files** (2 new Root lazy-demo/retry tests); **79 core unit + 4 core
  `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests**.
- **Bundle budgets:** Vite initial JS **97.47 KB gzip** (324.28 KB raw,
  `index-CRUefY2d.js`); `check:bundle` zlib level-9 **96.36 KB / 100 KB**
  (3.64 KB headroom, down from 98.50 KB / 1.50 KB headroom). CSS unchanged
  **8.48 KB Vite / 8.40 KB check** (`index-CEFr42z3.css`; 11.60 KB headroom),
  HTML ~0.5 KB. Lazy chunks: shared `backendHelpers-DY67DlCx.js` 1.10 KB,
  `demoBackend-D3TNJ4jj.js` 1.91 KB, `browserLocalBackend-DOBnquxS.js` 4.57 KB,
  `builders-BHTLhmIl.js` 4.73 KB, `ShareCardDialog-RvcqLB0M.js` 3.93 KB,
  `TagsDialog-Dav_koAb.js` 3.27 KB, `BackupDialog-XeqyGFxS.js` 1.86 KB,
  `MoveTaskDialog-Cw9wJmv-.js` 1.08 KB, `ShortcutsDialog-amt4rHW0.js` 0.87 KB.
- **Production static browser smoke (headless Chrome, `apps/ui/dist`):**
  - `?demo=1`: lazy `demoBackend-…` + `backendHelpers-…` chunks observed,
    “Demo · not saved” badge, created task, axe-core **0 violations**
    (28 passes).
  - `?local=1`: lazy `browserLocalBackend-…` + `backendHelpers-…` chunks
    observed, “Browser only” badge, created task, reload persisted, JSON
    backup downloaded with `schemaVersion: 5` and 1 task, offline reload via
    service worker worked, axe-core **0 violations** (28 passes).
  - Static host with `?local=0` and no API: unreachable gate still offered
    **Try again** and **Use this browser only**.
  - Zero browser exceptions or script errors.
- **Release WebView2 smoke (0.35.0 portable, appdata + local profile backed
  up/restored):** fresh profile loaded only hashed entry `index-CRUefY2d.js`,
  CSS, and Tauri IPC resources (no `demoBackend`, `backendHelpers`, or
  `browserLocalBackend` chunk); title contains Ularis, no mode badge; created a
  task; Tauri `export_backup` returned `schemaVersion: 5` with that task;
  Settings menu items included `Always on top Off` and all existing actions;
  axe-core **0 violations** on default view and Settings menu (28 passes
  each); graceful close + relaunch persisted the task; zero exceptions.
- **Artifacts rebuilt:** portable `release/Ularis/Ularis.exe` **17,043,456
  bytes** SHA-256
  `0d4c4a3dd95cbaf0ac55e0fd2f6c85c3c0070e35e71a0171d514a5921c59fd29`
  (`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.35.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.35.0_x64-setup.exe` **6,564,843 bytes**
  SHA-256
  `ae45033b3a7f591f3971540dddb4c643f6119951e79154aab298a16907450188`
  (unsigned; old 0.34 installer removed); `release:verify` passed; Linux v0.35
  not rebuilt (WSL removed; `release/linux/` v0.24 manifest 2/2 expected
  note). `npm run clean:debug` freed **8.97 GB** after checks/packaging.
- **Clean final release:** launched without CDP and left running as **PID
  4492** (`Ularis`, responding; 61,440-byte schema-v5 DB; auto backups
  2026-12-22/23/24 89 bytes; legacy `com.tabular.desktop` untouched;
  `Always on top` default Off restored).

## Limits / follow-ups

- No approved feature was trimmed or dropped: demo, browser-local, HTTP and
  desktop transports are intentionally distinct and tested. Only shared pure
  helpers were combined.
- `App.tsx` and `crates/server/src/lib.rs` remain the largest modules; future
  extraction should be a dedicated tested refactor rather than mixed into a
  release.
- `demoBackend` now loads asynchronously in Vite dev/`?demo=1` (brief
  “Opening the in-memory demo…” state) and still follows shared helper chunks;
  production desktop/server startup does not load it.
- Previous limits remain unchanged: human Disability accessibility pass +
  heatmap 10–24 px target-size owner decision, tray/reminders/global quick-add
  hotkey (new plugins/owner decisions), real Linux desktop/clean-VM checks,
  Node 22 LTS, signing/auto-update/hosted-sync decisions, browser-to-server
  sync/off-device backups, native mobile vs PWA, and final v1.0.0 checklist/tag.
