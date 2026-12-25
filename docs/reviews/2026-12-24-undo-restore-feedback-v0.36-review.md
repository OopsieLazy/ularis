# Senior-developer review — v0.36.0 undo restore feedback + clearer empty hints

- **Date:** 2026-12-24
- **Scope:** approved simple-improvement backlog #4: finish the delete/Undo
  feedback loop with an accessible "Task restored." confirmation and retry on
  restore failure, and make Today/day-detail empty and first-run hints clearer.
  No schema, sync, dependency, or backend contract changes.
- **Related:** `docs/HANDOFF.md`, `docs/ux.md`, `CHANGELOG.md`,
  `docs/product-research.md` §4
- **Verdict:** **Accepted.** Delete/Undo remains optimistic and soft-delete
  backed; successful restore now gives visible screen-reader-announced
  confirmation, transient restore failures keep the Undo action available and
  show the sanitized error, and empty states explain what to do next. Full gate
  and browser/desktop release smokes pass; Windows artifacts rebuilt.

## Findings / resolutions

| Area | Risk / considered issue | Resolution |
| --- | --- | --- |
| Correctness / undo lifecycle | Adding a restore confirmation could race with the Undo timer, leave stale success copy after another delete, or allow double-click restores while a restore request is pending. | Restore keeps the existing soft-delete + `restoreTask` contract. `undoDelete` guards with a ref while in flight, clears the 6 s Undo timer, only clears the Undo target after success, then shows "Task restored." for 4 s. `showUndoBar` clears any restore notice first, and unmount cleans up both timers. |
| Failure handling | Previously a failed restore removed the Undo bar, leaving no retry path. | On failure the error banner receives the sanitized message (`Could not restore that task.`) and `showUndoBar(task)` keeps/restores the Undo bar with a fresh 6 s window so the user can retry. A regression test fails the first restore, retries, and confirms the task returns with the success notice. |
| Accessibility / UX | A transient success bar must be announced politely, not steal focus, and keep contrast; failure must remain an alert. | Both the Undo bar and restored confirmation use `role="status"` (polite live region); the restore toast has no button and does not move focus. The Undo button stays labelled "Undo" and disables only while restoring. Restored text `#f2f6f2` on `--accent-strong` `#145a32` measures **7.58:1**; forced-colors adds a visible border to the bar and button. Axe-core found 0 violations in the release WebView2 delete bar (26 passes), default view (28) and Settings menu (28). |
| Empty / first-run guidance | Existing copies were friendly but did not explain the core heatmap reward or what to do on an empty day detail view. | Today empty copy now reads "Nothing here yet. / Add one small thing above to start the day. Completed tasks turn the grid green." Day-detail empty copy now reads "No tasks on this day. / Pick another date on the grid, or leave a note below." Tests assert both new hints; existing headings stay stable for screen-reader landmarks. |
| Performance / bundle | UI additions must stay within 100 KB JS / 20 KB CSS and 350 MB / 250 MB desktop budgets. | No new dependency or Rust change. Initial JS moved from 97.47 to **97.67 KB Vite** / **96.36 to 96.58 KB check** (3.42 KB check headroom); CSS from 8.48 to **8.52 KB Vite** / 8.40 to **8.44 KB check** (11.56 KB headroom). The 4 s/6 s timers are tiny and cleaned up on unmount; no polling/network work added. |
| Tests / regression | Existing undo test expected the status bar to disappear immediately, and new branches need coverage. | Updated existing delete/Undo test to assert the restored notice; added restore-failure/retry and restored-notice-replaced tests; added empty-copy assertions => **180 UI tests / 19 files**. Full `npm run check` exit 0 at 0.36.0. |
| Docs / claims | Could overstate a UI toast as a persistence or sync change. | Docs explicitly scope this to UI feedback over the existing soft-delete/restore path; no schema/backup/sync/network change. New review + updated UX/ARCHITECTURE/development/README/CHANGELOG/HANDOFF/roadmap/maintenance-audit/product-research/release/install. |

## Verification evidence

- **Full gate (`npm run check`, 2026-12-24, Windows):** exit 0 at **0.36.0**;
  version/Cargo.lock check clean; lint/typecheck/fmt/clippy clean; **180 UI
  tests / 19 files**, **79 core unit + 4 core `backup_compat` + 14 desktop + 23
  server lib + 1 server main + 3 doctests**.
- **Bundle:** initial JS **97.67 KB Vite / 96.58 KB check** (325.06 KB raw,
  `index-BIIy2FDQ.js`; 3.42 KB headroom); CSS **8.52 KB Vite / 8.44 KB check**
  (`index-MwVOWHwC.css`; 11.56 KB headroom), HTML ~0.50 KB. Lazy chunks:
  shared `backendHelpers-Di58b5An.js` 1.10 KB, `demoBackend-DIiuhMcp.js`
  1.92 KB, `browserLocalBackend-jNCyzhAf.js` 4.57 KB,
  `builders-BS6iZkHf.js` 4.73 KB, `ShareCardDialog-BudBM3Ez.js` 3.93 KB,
  `TagsDialog-CvU2EcFg.js` 3.27 KB, `BackupDialog-71vWRvm8.js` 1.86 KB,
  `MoveTaskDialog-DayxUdJa.js` 1.09 KB, `ShortcutsDialog-BfpUaKle.js` 0.87 KB.
- **Production static Chrome smoke:** `?demo=1` loaded lazy demo/helper chunks,
  showed empty hint, created task, deleted and clicked Undo -> "Task restored."
  notice + restored row, axe 0 (28 passes); `?local=1` showed empty hint,
  persisted task across reload, exported schemaVersion 5 backup, offline reload
  worked, axe 0 (28 passes); `?local=0` unreachable gate intact; zero
  exceptions/errors.
- **Release WebView2 smoke (portable 0.36.0, appdata + local profile backed
  up/restored):** fresh profile loaded only hashed entry `index-BIIy2FDQ.js`,
  CSS and Tauri IPC resources (no demo/helper/browser-local chunks); empty hint
  visible; created task; delete showed Undo bar with axe 0 (26 passes); Undo
  restored task and showed "Task restored."; Tauri `export_backup` returned
  schemaVersion 5 with the restored task; Settings menu included `Always on top
  Off` and all actions; axe 0 default/menu (28 passes each); graceful close +
  relaunch persisted the task; zero exceptions.
- **Artifacts rebuilt:** portable `release/Ularis/Ularis.exe` **17,043,456
  bytes** SHA-256
  `33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1`
  (`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.36.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019 bytes**
  SHA-256
  `862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835`
  (unsigned; old 0.35 installer removed); `release:verify` passed; Linux v0.36
  not rebuilt (WSL removed; `release/linux/` v0.24 manifest 2/2 expected
  note). `npm run clean:debug` freed **8.93 GB** after checks/packaging.
- **Clean final release:** launched without CDP and left running as **PID
  36624** (`Ularis`, responding; 61,440-byte schema-v5 DB; auto backup
  2026-12-24 89 bytes; legacy `com.tabular.desktop` untouched; `Always on top`
  default Off restored).

## Limits / follow-ups

- Undo still applies only to Today task deletes (the only delete surface); past
  days remain read-only completion surfaces. Restored confirmation is a brief
  in-flow status, not a persistent notification/history.
- Remaining approved simple-improvement items: QR pairing for Sync/Phone
  (opt-in/short-lived token design), offline phone writes/browser-to-server
  sync, and smaller polish ideas. Tray/reminders/global quick-add hotkey still
  need new Tauri plugins/owner decisions; human Disability accessibility pass
  + heatmap 10-24 px target-size decision, real Linux/clean-VM checks, Node 22
  LTS, signing/hosted-sync decisions, off-machine/encrypted backups, native
  mobile decision, and final v1.0.0 checklist/tag remain open.
