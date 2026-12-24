# Senior-developer review — v0.33.0 "Waiting on / delegated to" task metadata

- **Date:** 2026-12-23
- **Scope:** owner-approved backlog item **"waiting on / delegated to" chip +
  filter**: optional task field, SQLite migration 0005 + sync schema v5,
  v4 backup/browser-local upgrade compatibility, editor/chip/filter UI, forced
  colors, Markdown/HTML/CSV exports, adapters/API/Tauri/demo/browser-local,
  tests, and docs.
- **Related:** ADR 0021,
  `docs/decisions/0021-waiting-on-task-metadata.md`,
  `docs/backup-compatibility.md`, `docs/HANDOFF.md`
- **Verdict:** **Accepted.** The implementation is complete across core,
  desktop, server, demo, browser-local, and UI layers; v4 backups/sync
  snapshots and saved browser-local stores upgrade losslessly; tests, live
  release smoke, accessibility scan, and Windows artifacts passed. No blocking
  findings.

## Findings / resolutions

| Area | Risk / considered issue | Resolution |
| --- | --- | --- |
| Correctness / compatibility | Schema v5 could strand v0.32 backups, saved browser-local data, or sync peers. | Added migration 0005 (default empty, CHECK ≤120) and explicit v4→v5 upgrade in core restore/merge, server/desktop backup import, and browser-local `parseSnapshot`. Kept `backup-v4.json`, added `backup-v5.json`; tests cover upgrade, exact v5 roundtrip, tombstones + waitingOn, v3/v6 atomic rejection, saved-v4 browser store load/upgrade. Old v0.32 peers receiving v5 sync responses reject clearly and must update both sides; documented in compatibility policy/changelog. |
| Input validation / security | Free-text field could bypass limits, smuggle markup, or overflow exports. | Trimmed + 120-character cap in core validation, UI hook, demo and browser-local validators; SQLite CHECK/parameterized SQL; Year overview HTML escapes waiting text (tested with `Alex & <b>`); CSV formula-injection guard applies to `waiting_on`; Markdown/HTML outputs are plain text; no new endpoints or auth surface. |
| Data behavior | Completed tasks could show a stale "Waiting on" chip or stay in the waiting filter. | Chips render only on open tasks; the filter counts/filters open waiting tasks only; editing/completing removes the chip and updates the filter count live; saved data remains in exports/backups. Changing the viewed day resets the filter without a state-setting effect (lint-clean). |
| Accessibility / UX | New input/button/chip could fail keyboard, labeling, target size, or forced-colors expectations after v0.32. | Input has `aria-label="Waiting on"`, maxLength 120, Escape cancel and Enter-form save; filter is a real button with `aria-pressed` and count in its name; ≥24 px target; chip is readable static text with tooltip and ellipsis; forced-colors overrides preserve border/Canvas/Highlight pressed state. Release WebView2 axe-core: **0 violations** on active waiting filter (28 passes) and waiting-only empty state (26 passes); forced-colors pressed filter computed Highlight/HighlightText values. |
| Architecture / adapters | `waitingOn` could drift between Tauri, HTTP, demo, browser-local, exports, sync, and backup. | Core `Task`/`SyncTask` carry `waiting_on`/`waitingOn`; Tauri `update_task` and server `PATCH` accept optional field (omitted = unchanged, `""` = clear); all four TS adapters mirror it; exports/sync/backup tests updated; browser-local schema validation requires `waitingOn` for v5 and defaults it for v4. |
| Performance / bundle | Adding field/UI/export lines must stay under JS 100 KB / CSS 20 KB budgets. | No new dependency. Initial JS **99.45 KB Vite / 98.28 KB check** (1.73 KB check headroom; up ~0.52 KB), CSS **8.48/8.40 KB** (11.60 KB headroom; up ~0.16 KB); `check:bundle` PASS. Lazy builders grew to 4.75 KB, browserLocalBackend to 5.25 KB; no extra render loop or listeners. |
| Tests / reviewers | New feature touched many layers; test flake could hide regressions. | **171 UI tests / 18 files** (browser-local v5 fixture/validation/v4-load tests + App edit/chip/filter/complete test + builders CSV/HTML/waiting tests + adapter/HTTP/API payload tests); **79 core unit + 4 core backup-compat integration + 14 desktop + 23 server lib + 1 server main + 3 doctests**. Full `npm run check` exit 0 at 0.33.0. Fixed a test-order flake by looking up the edited task by title rather than relying on same-millisecond UUID order. |
| Docs / claims | Schema/capability changes must be discoverable and not overclaimed as team assignment. | ADR 0021, updated compatibility policy, README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/HANDOFF and portable README describe metadata-only limits (no notifications/accounts/auto-clear) and v4 conversion/peer-update behavior. |

## Verification evidence

- **Full gate (`npm run check`, 2026-12-23, Windows):** exit 0 at **0.33.0**;
  version/Cargo.lock check clean, lint/typecheck/fmt/clippy clean, **171 UI /
  18 files**, **79 core unit + 4 `backup_compat` + 14 desktop + 23 server lib +
  1 server main + 3 doctests**; `check:bundle` PASS (entry JS `index-B4cgoZ4u.js`
  98.28 KB / CSS `index-CEFr42z3.css` 8.40 KB gzip level-9; Vite 99.45/8.48 KB,
  HTML 0.49 KB; lazy `browserLocalBackend-De2p6922.js` 5.25 KB,
  `builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB,
  `TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB,
  `MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB).
- **Release WebView2 0.33.0 CDP smoke** (clean temp appdata backed up/restored):
  title `Ularis — daily consistency tracker`, no mode badge; added `Chase
  invoice` + `Send file`; edited waiting text `"  Alex  "` -> chip `Waiting on
  Alex`, filter `Waiting on others (1)`; Tauri `export_backup` returned
  `schemaVersion: 5` with `waitingOn: "Alex"` / `""`; filter showed only `Chase
  invoice`; axe-core 0 violations on filter (28 passes) and empty waiting view
  (26 passes); forced-colors active filter used Highlight background/black text;
  completing the task removed the chip, filter became `Waiting on others (0)`
  with calm empty copy; zero exceptions.
- **Artifacts rebuilt:** portable `release/Ularis/Ularis.exe` **17,038,848
  bytes** SHA-256
  `18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0`
  (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.33.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes**
  SHA-256
  `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212`
  (unsigned; old 0.32 installer removed); `release:verify` passed; Linux v0.33
  not rebuilt (WSL removed; `release/linux/` v0.24 manifest 2/2 with expected
  note). `npm run clean:debug` freed **9.18 GB** after final checks/packaging;
  `release:verify` re-passed. Clean v0.33.0 release left running as PID
  **13784** (61,440-byte schema-v4→v5 upgraded DB + 89-byte auto backups
  2026-12-22 legacy/v5 2026-12-23; legacy `com.tabular.desktop` untouched).

## Limits / follow-ups

- Free-text metadata only (no assignee accounts, reminders/notifications, due
  dates, team sharing, or automatic clearing when complete; completed rows hide
  the chip but keep the text).
- Old v0.32 sync peers must update both devices before syncing again; v4
  backups/imports are accepted and upgraded, v3/v6+ are rejected atomically.
- Browser-local v4 store upgrade is covered by unit tests with the shared v4
  fixture; live Chrome/static and mobile/real-phone smokes were not repeated for
  this field (release WebView2 live smoke covered the desktop path).
- Checksum/hash sizes and docs are recorded for this environment only; Linux
  desktop/real-compositor/clean-VM, NSIS clean-VM/wizard, signing/auto-update,
  browser-to-server sync/off-device backups, human Disability accessibility
  pass, and heatmap target-size owner decision remain open.
