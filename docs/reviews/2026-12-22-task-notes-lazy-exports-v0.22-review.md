# Senior-developer review — v0.22.0 Task notes editor + lazy export builders

- **Date:** 2026-12-22
- **Scope:** inline task edit form now includes an optional multi-line
  `Task notes` textarea saved with the title (`DayPanel.tsx`,
  `useTaskData.ts` `updateTaskDetails`, `TASK_NOTES_MAX_CHARS = 4000`);
  App task/day/year export builders + filename helpers lazy-loaded via dynamic
  import from `App.tsx` (and `shareCard` lazy chunk); CSS for task edit
  fields/notes; new App notes save/clear test; version 0.22.0; docs/roadmap
  backlog update.
- **Verdict:** **Approved for the verified scope.** No backend/schema changes
  were required (`update_task` already accepts optional notes across Tauri,
  HTTP, demo, and Rust core); notes UI closes a documented gap and lazy loading
  export builders restores comfortable initial JS budget headroom.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Data loss / semantics | Saving title edits could wipe existing notes; clearing notes could be ignored; routine/past rows shouldn't silently change behavior. | Edit form pre-fills both title and notes; `updateTaskDetails` sends `{id, title, notes}` and compares both before skipping; title-only saves keep notes; clearing notes saves empty string; one-off Today rows remain the only editable rows (routine/past read-only semantics unchanged). App test covers save notes, reopen prefill, rename + clear notes. |
| Validation | Notes over 4,000 chars or titles blank could hit backend errors. | UI `maxLength={TASK_NOTES_MAX_CHARS}` (mirrors Rust `NOTES_MAX_CHARS = 4000`), title trim/empty check keeps inline error banner, and optimistic update rolls back to snapshot if backend rejects. Core remains authoritative. |
| Exports / sync | Task notes must still appear in exports and sync snapshots; lazy-loaded exports must not break task/day/year downloads or error handling. | Existing builders unchanged; dynamic `import('./features/export/builders')` in all three App export handlers with try/catch reporting user-safe errors; App task-export test updated to await the lazy download; builders stay a shared lazy chunk (`builders-DrDLT4OI.js` 4.40 KB gzip) used by Year overview and Share card. |
| Bundle budget | Notes UI in `DayPanel`/`App` could exceed 100 KB gzip initial JS. | Export builders moved out of initial bundle; initial JS dropped from 99.73 KB to **96.46 KB gzip** (~3.54 KB headroom) despite notes UI/CSS; notes UI add ~0.3 KB. CSS 7.72 KB / 20 KB. |
| Accessibility / UX | Multi-line notes input + Escape cancel + Enter-save semantics could conflict. | Title input keeps existing Enter-submit/Escape-cancel; notes textarea supports newlines and Escape cancel (`aria-label="Task notes"`, placeholder, rows=2, resizable); form has labelled inputs and Save task button; title button tooltip notes when notes exist. |
| Packaging/version | Version/lockfile/CHANGELOG drift. | Root/workspace/Tauri/Cargo bumped to 0.22.0, package-lock/Cargo.lock synced, CHANGELOG 0.22.0 added; `npm run check` exit 0 on Windows and Linux WSL. |

## Verification evidence

- `npm run check` exit 0 at version 0.22.0 on Windows and Linux (Ubuntu 24.04
  WSL2): version check + **142 UI tests / 15 files** (new task notes
  save/prefill/clear test; 4 axe scans) + 74 core + 13 desktop + 17 server lib +
  1 server main + 3 doctests.
- Build: initial JS **96.46 KB gzip** (`index-BS3tkrqh.js`, raw 318.88 KB,
  ~3.54 KB headroom), lazy `builders-DrDLT4OI.js` 4.40 KB,
  `ShareCardDialog-DtiMEEKb.js` 3.88 KB, `TagsDialog-3plKis_W.js` 3.18 KB,
  `MoveTaskDialog-DAc9NDQQ.js` 1.02 KB, CSS **7.72 KB gzip**
  (`index-CY9_baj3.css`), HTML 0.49 KB.
- Release portable CDP runtime check (v0.22.0): added task via quick-add, opened
  inline edit (`Task notes` textarea present), saved notes, reopened edit and
  confirmed notes persisted, Escape cancelled; zero exceptions. Clean app-data
  DB (61,440 bytes) backed up and restored afterwards.
- Rebuilt artifacts: portable `release/Ularis/Ularis.exe` 16,794,112 bytes
  SHA-256 `22b7c331fdb567e7d0e84ca8f1cabb4bf21a13839724c4398b2a037f961c610a`
  (`SHA256SUMS` 16/16 verified, FileVersion 0.22.0); NSIS
  `Ularis_0.22.0_x64-setup.exe` 6,510,376 bytes SHA-256
  `bc21f2b1fdb7e1b5ed4705ee42b30c93c34001a769852afac3561168a11b5315`
  (unsigned; old 0.21 removed). Linux WSL `Ularis_0.22.0_amd64.deb` 7,405,466
  bytes SHA-256 `fd4b5d1a8e0b8692d702d6094a323e19a72d8d4255591396a2b6bd69b2b427e0`,
  `Ularis_0.22.0_amd64.AppImage` 85,469,688 bytes SHA-256
  `d6306b0461c3d675169984e8959e9bacece40939b0265d7d65972e4585986257` in
  git-ignored `release/linux/` with SHA256SUMS; `.deb` Xvfb+openbox launch
  smoke `Ularis` 1164x444 + 61,440-byte schema-v4 DB.

## Limits / follow-ups

- Task notes editing is available for Today one-off tasks only (matching
  rename/edit rules); routine occurrence notes and past/future day rows remain
  read-only in the panel. Task notes still have no separate standalone notes
  view; they are edited inline with the title.
- v0.22.0 NSIS installer was rebuilt but not re-installed; real Linux
  compositor/frameless/resize and clean-VM package install remain manual M5
  checks.
- Remaining approved improvements (browser-local IndexedDB + JSON backup/import
  + static hub, reminders/tray/quick-add hotkey, QR pairing, waiting-on /
  delegated-to field, keyboard shortcut sheet, offline phone writes, routine
  editing, rolling backups, a11y/perf pass) and OpenCode agent integration
  remain future work.
