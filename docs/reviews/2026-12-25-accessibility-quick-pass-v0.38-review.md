# Senior-developer review — v0.38.0 accessibility quick pass

- **Date:** 2026-12-25
- **Scope:** Quick assisted/native pass of the owner-added Disability
  accessibility pass after the owner deferred the live Narrator/keyboard
  session to daytime. Concrete target-size, keyboard-focus, contrast,
  semantics, gate announcement, and dialog-trigger fixes; owner heatmap
  2.5.8 decision recorded in ADR 0024.
- **Related:** ADR 0020, ADR 0024, `docs/disability-accessibility-pass.md`,
  `docs/ux.md`, `docs/HANDOFF.md`
- **Verdict:** **Accepted.** The quick pass found and fixed real keyboard,
  target-size, contrast, semantics, and announcement barriers with focused
  tests, live Chrome evidence, full checks, and desktop/static/hosted smokes.
  The human live owner session and external disabled-user research remain
  open and are not claimed complete.

## Findings / resolutions

| Area | Risk / considered issue | Resolution |
| --- | --- | --- |
| Task-tab targets | Weekday picker buttons were 20 × 26 px; axe reported 7 serious `target-size` violations on Tasks. | `.weekday-option` width 24 px (height 26 px); live audit 0 target failures on Tasks and schedule form. |
| Undo/routine targets | Undo button was 47.4 × 22.1 px; routine archive-confirm/schedule-cancel buttons could be under 24 px. | `.undo-button`, `.routine-confirm-yes`, `.routine-confirm-no` get `min-height: 24px`; live audit 0 failures across undo bar, schedule form, archive confirm. |
| Completed title contrast | `--faint` (#687a6e) is 4.57:1 on white but only 4.26:1 on the hover/focus row tint (#f4f8f4); restoring focus exposed an axe color-contrast violation. | Completed task titles use `--muted` (#586a5e: 5.77:1 white, 5.38:1 on #f4f8f4), hover uses `--ink`; live axe 0 including mobile/injected sync badge. |
| Task edit/delete focus | Escape/save edit and delete/Undo unmounted the focused control and left focus on `BODY`. | Task edit save/cancel restores focus to the task title; delete hands focus to Undo when focus was dropped; Undo success restores the task title; failed restore refocuses Undo; Undo timeout moves to quick-add only if the bar had focus. Unit/live verified. |
| Routine focus | Rename/schedule Escape/save and archive confirmation dropped focus. | Rename/schedule escape/save restore the originating action; archive confirm opens on Cancel (`aria-label` group), Cancel/Escape returns to Archive, successful archive focuses the archived card heading (`tabIndex=-1`, focus-visible outline). |
| Modal trigger capture | Dialog components used React `autoFocus`, which moved focus inside during commit before `useModalFocus` captured the trigger; Move Escape returned to quick-add instead of the task Move button and `?` returned to Settings. | Dialog `autoFocus` props replaced by `data-autofocus`; the hook captures the real trigger in its effect before moving focus, then restores it; fallback remains for removed triggers (e.g., moved/deleted row or Settings menu item). New modalFocus test. |
| Gate announcements/focus | Loading/token gate copy was not live; unreachable gate left focus on body. Token hint was not linked. | Loading/token copy has `role=status`; error Try again buttons autofocus; token input has `aria-describedby` to copy + hint; live gate unreachable shows Try again focused. |
| Always on top semantics | Toggle was `role=menuitem` with On/Off text; screen readers did not get checked state; arrow nav only queried menuitems. | `role=menuitemcheckbox` + `aria-checked={alwaysOnTop}` with visible `Always on top On/Off` name; menu arrow selector includes menuitemcheckbox. App/a11y/desktop smoke verified false state; unit verifies On/Off updates. |
| Share preview semantics | `.share-card-preview` had `aria-label` on a plain div (axe incomplete `aria-prohibited-attr`). | Added `role="img"`; axe incomplete gone. |
| Quick-add feedback | Adding today's task silently cleared input for screen-reader users. | Persistent visually hidden polite live region announces `Task added: <title>` while focus stays in quick-add; future-date status notice unchanged. |
| Heatmap target decision | Heatmap 10–24 px remains below WCAG 2.2 2.5.8; owner decision was required before v1. | Owner chose documented exception + alternatives; ADR 0024 records decision, alternatives, and no strict-conformance claim. |
| Test/documentation coverage | New focus/contrast/target behaviors could regress; live session deferred. | New `focusReturn.test.tsx` (5), modalFocus +1, Root +1 => **195 UI tests / 21 files**; README/UX/ARCHITECTURE/roadmap/CHANGELOG/HANDOFF/disability evidence updated honestly. |

## Verification evidence

- **Full gate (`npm run check`, 2026-12-25, Windows):** exit 0 at **0.38.0**;
  version/Cargo.lock clean; lint/typecheck/fmt/clippy clean; **195 UI tests
  across 21 files**, **79 core unit + 4 core `backup_compat` + 14 desktop + 23
  server lib + 1 server main + 3 doctests**.
- **Bundle:** initial JS **98.76 KB Vite / 97.62 KB check** (`index-qpgwB43A.js`;
  329.19 KB raw; 2.38 KB check headroom), CSS **8.54 KB Vite / 8.47 KB check**
  (`index-C7BUn_6A.css`; 11.53 KB headroom), HTML 0.49 KB. Lazy:
  `hostedOfflineBackend-CPl9CSyr.js` 1.67 KB, `backendHelpers-CVOTVXdo.js` 1.10,
  `demoBackend-Ce5OR-J8.js` 1.93, `browserLocalBackend-BfrEEOsA.js` 4.58,
  `builders-CcXu4KjH.js` 4.74, `ShareCardDialog-nLb8H8no.js` 3.95,
  `TagsDialog-BhumyoZk.js` 3.28, `BackupDialog-DpvQWcO_.js` 1.86,
  `MoveTaskDialog-CpaGSgWV.js` 1.09, `ShortcutsDialog-CcVoZoEp.js` 0.87 KB.
- **Live Chrome audit (static local backend, 1280/640/320/390 coarse touch):**
  0 target failures across Overview, Tasks, Settings menu, Move/Backup/Share/
  Shortcuts dialogs, task edit, Undo/restored bars, routine schedule form,
  archive confirm, mobile 390, and gate; 0 axe violations on all states
  including injected offline sync badge; 392 interactive AX nodes with 0
  empty names; 320/390 px no horizontal overflow (even with sync + browser
  badges); forced colors distinct heat levels + visible new elements; reduced
  motion active. Contrast: waiting chip 6.87:1, waiting filter / sync badge
  5.77:1, restored bar 7.58:1; completed title 5.77:1 white / 5.38:1 on
  hover/focus tint.
- **Live keyboard focus flows:** edit Escape/save -> task title; delete ->
  Undo; Undo -> restored task title; Move Escape -> task Move button (was
  quick-add); routine rename Escape -> Rename; schedule Escape -> Edit
  schedule; archive confirm open -> Cancel; cancel -> Archive; quick-add stays
  focused with polite announcement; gate unreachable -> Try again focused.
- **Smokes:** static browser v0.38 (demo/browser-local lazy chunks, empty hint,
  delete/Undo restored notice, schema-v5 backup, offline reload, axe 0 28/28,
  unreachable gate, zero exceptions); release Windows WebView2 v0.38 (hashed
  entry/no offline chunks, empty hint, delete focus Undo, Undo focus task
  title, restored notice, schema-v5 export, Always on top menuitemcheckbox
  aria-checked false, axe 0 26/28/28, relaunch persistence, zero exceptions);
  real `ularis-server` 0.38.0 hosted smoke (token gate, online sync, offline
  write/badge, offline reload both tasks, reconnect merge schema 5, axe 0
  28/28, zero exceptions).
- **Artifacts:** portable `release/Ularis/Ularis.exe` **17,047,552 bytes**
  SHA-256 `044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637`
  (22/22 checksums, FileVersion/ProductVersion 0.38.0), Desktop `Ularis.lnk`
  verified; NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes** SHA-256
  `a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f`
  (unsigned; old 0.37 removed); `release:verify` passed; `clean:debug` freed
  **6.72 GB**; Linux v0.38 not rebuilt (WSL removed; v0.24 manifest 2/2).
  Clean release left running **PID 33852** (DB 61,440 bytes; backups 12-24 and
  12-25; legacy untouched).

## Limits / open items

- **Owner live Narrator/keyboard session deferred to daytime.** Narrator audio
  was confirmed on this PC after manual launch; Win+Ctrl+Enter did not start
  it initially. The task-by-task owner session with safe test tasks is still
  to run and record. External disabled participants and other native
  screen readers (NVDA/JAWS/VoiceOver/TalkBack), switch/voice control, and
  real phones remain open.
- Heatmap cells remain 10–24 px below WCAG 2.2 2.5.8 by owner decision (ADR
  0024); documented alternatives are verified, no strict conformance claimed.
- Owner playtest of v0.38 focus/target fixes and v0.37 hosted offline features
  remains requested; other v1 items (real Linux/clean-VM checks, tray/
  reminders/hotkey, static browser-local sync, signing/hosted sync, native
  mobile vs PWA, final known-issues list/tag) remain open.
