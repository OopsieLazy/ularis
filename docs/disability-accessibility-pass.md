# Disability accessibility pass — evidence (v0.32.0, 2026-12-23)

This pass is the owner-added **Disability accessibility pass** from the
2026-12-23 roadmap item. It is an assisted/automated accessibility pass plus
real-browser and WebView2 checks: it found and fixed real keyboard, focus,
forced-colors and target-size barriers. It does **not** replace a human session
with disabled participants or native screen-reader/switch/voice-control
hardware (see limits at the end).

> **Update:** the **v0.38.0 quick pass** (owner decisions, live audit, fixes,
> and remaining limits) is appended at the end of this file. The owner live
> Narrator/keyboard session was deferred to daytime and is still pending; this
> document does not claim the human pass is complete.

## Environment and tools

- Windows 10 Home 22H2 build 19045, Ryzen 5 2600, 16 GB RAM.
- Release desktop `release/Ularis/Ularis.exe` **0.32.0** (WebView2
  159.0.4402.72) and production static UI `apps/ui/dist` in headless Chrome.
- Chrome DevTools Protocol (`Runtime.evaluate`, `Accessibility.getFullAXTree`,
  `Input.dispatchKeyEvent`, `Emulation.setEmulatedMedia`,
  `Emulation.setDeviceMetricsOverride`), axe-core **4.14.1**
  (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`), unit/integration
  tests in `apps/ui/src`.

## Findings and fixes

| Area | Baseline finding | Fix | Verifying evidence |
| --- | --- | --- | --- |
| Modal focus contract | **Backup dialog** opened with focus on `BODY`; Escape did not close it; Tab from the last button escaped to the page behind. Other dialogs (Move task, Share card, Tags, Shortcuts, Phone host, Sync) also lacked a shared focus trap/Escape/return-focus contract. | Added `features/a11y/modalFocus.ts` (`useModalFocus`) and wired all dialogs: moves focus inside (dialog container or autofocus/first control), traps Tab/Shift+Tab, closes on Escape when not busy, and restores focus to the trigger (or sensible fallback if trigger was removed, e.g. Settings menu item -> `.settings-toggle`). Busy dialogs ignore Escape until the operation finishes. Dialogs now carry `tabIndex={-1}` refs. | Chrome live: Backup opens with focus inside `.backup-dialog`; Tab from last button wraps to `Close backup dialog`; Escape closes (`open:false`) and returns focus to **Settings**. Unit tests `modalFocus.test.tsx` (4) + `a11y.test.tsx` integration (1). |
| Forced colors / high contrast | Without forced-colors rules, system colors collapsed heatmap/routine squares to one background and inputs using `outline:none`/box-shadow had no high-contrast focus indicator. | Added `@media (forced-colors: active)` rules: focus outlines use `Highlight`; heat levels 0–4 use `Canvas`/`CanvasText` mixes (`0%`, `24%`, `46%`, `70%`, `100%`); schedule markers use `Highlight`/`Canvas` with dashed upcoming shape; routine states use fills/borders/outline; legend matches. | WebView2 forced-colors live: `matches:true`, legend computed backgrounds distinct (`rgb(0,0,0)`, `color(srgb .24)`, `.46`, `.7`, `rgb(255,255,255)`); visual capture `docs/assets/forced-colors-v0.32.png` reviewed (grid, controls, today panel, badge all visible). |
| Target size (motor) | Desktop non-heatmap controls below WCAG 2.2 2.5.8 24 px minimum: quick-add date **23 px** high, task title **20.9 px**, task checkbox **16 px** hit target. | Quick-add date height **24 px**; task-title `min-height:24px`; task checkbox visible 16 px centered inside a **24×24 px** `<label class="task-checkbox-hit">` hit target without shifting row layout. | Chrome live target measurement: zero non-heatmap controls under 24 px on Overview/desktop; heatmap cells remain the documented exception below. |
| Dangling ARIA references | Settings toggle always referenced `aria-controls="settings-menu"` even when the lazy menu was absent; inactive tab referenced a non-rendered panel. Axe reported `aria-valid-attr-value` incomplete on the Settings toggle. | `aria-controls` is now emitted only while the referenced menu/panel exists. | Axe rerun: `aria-valid-attr-value` no longer incomplete; 0 violations. |
| Screen-reader labels | `TagsDialog` tag rows used duplicate generic `Tag label` / `Tag day` / `Delete tag` accessible names and `aria-label` on a plain div. | Tag list is `role="group"`; per-row label/delete names include the tag label (`Tag label for Week 1`, `Delete tag Week 1`); `Tag day` retains its stable label for date inputs. | TagsDialog tests pass; axe 0 violations; AX tree shows no empty interactive names. |
| Reflow / zoom | Need confirmation at narrow width (approx. 400% zoom at 1280 px). | No layout change needed for 320 px target; existing responsive wrapping and internal heatmap scroll hold. | Chrome at 320×640 CSS px: `innerWidth=320`, `clientWidth=305` (scrollbar), `scrollWidth=305`, no overflowing elements outside internal heatmap/routine scroll regions. |
| Reduced motion | Need confirmation CSS media query actually disables motion. | Existing `prefers-reduced-motion` rule verified. | Chrome emulated reduce: `matches:true`, heatmap cell `transitionDuration=1e-05s`, `animationDuration=1e-05s`. |

## Axe / accessibility tree / keyboard evidence

- **Browser-local static UI (Chrome):** axe-core `wcag2a`/`wcag2aa`/`wcag21a`/
  `wcag21aa`/`wcag22aa` → **0 violations** across Overview with task +
  browser-local **Browser only** badge; **29 passes**. Remaining incomplete
  manual-review items: 2 color-contrast nodes over layered/gradient
  backgrounds (measured token table remains the contrast evidence; `h1` is
  reported because of overlapping decoration), 1 label-name heuristic item
  (visible labels/accessible names covered by tests), and 365 `target-size`
  nodes on the dense heatmap grid (known limitation below).
- **Desktop release WebView2:** axe-core `wcag2a`/`wcag2aa`/`wcag21a`/
  `wcag21aa` → **0 violations** on Overview empty (26 passes), Backup dialog
  (26 passes), Tasks empty after transition settles (24 passes); Tasks
  measurement immediately during the tab color transition can briefly observe
  blended mid-transition colors, so allow the 120 ms transition to settle.
- **Accessibility tree:** 562 nodes on Overview with task; **384 interactive**
  roles (380 button, 2 tab, 1 textbox, 1 checkbox) and **0 empty interactive
  names**.
- **Keyboard/focus:** Settings menu opens focusing first item and Escape
  returns focus to Settings; Backup dialog traps Tab/Shift+Tab, Escape closes
  and returns focus to Settings; shortcut sheet Escape test, inline edits, day
  grid arrow/Home/End/Enter/Space, schedule edit Escape, and Move dialog flows
  remain covered by 168 UI tests.

## Residual limits (still open for the human Disability accessibility pass)

- No session yet with disabled participants, or native NVDA/JAWS/Narrator/
  VoiceOver/TalkBack, switch control, or voice-control hardware. This pass is
  assisted/automated and browser-engine evidence, not user research.
- **Heatmap cells (365 buttons) are 10–24 px** depending on Compact/Large fit;
  they fall below the WCAG 2.2 AA 2.5.8 24 px target-size minimum (spacing
  exception not met in the dense calendar). Keyboard roving focus, full
  day aria labels, tooltip, day detail, and quick-add Day field provide
  alternatives; changing the calendar density/adding a larger day picker is an
  owner decision if strict 2.5.8 conformance is required.
- Mozilla Firefox/Safari/macOS and real iOS/Android screen readers were not
  tested. The hosted-server token gate and browser-local gate share the same
  CSS/markup patterns; the live browser test used browser-local static mode.
- At 320 px the heatmap itself remains horizontally scrollable inside its card
  (intentionally preserving calendar readability), while the page itself does
  not overflow.
- Forced-colors visual capture covers browser-local Overview; routine grids
  use CSS border/fill rules but were not separately screenshot-audited with a
  seeded routine in forced-colors mode.

## Verification summary

- Full `npm run check` exit 0 at **0.32.0**: **168 UI tests / 18 files**, 77
  core unit + 2 `backup_compat` + 14 desktop + 23 server lib + 1 server main +
  3 doctests; `check:bundle` PASS (entry JS **97.76 KB** gzip level-9 / Vite
  98.92 KB, 2.24 KB check headroom; CSS **8.24 KB** check / 8.31 KB Vite,
  11.76 KB headroom).
- Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,985,600 bytes** SHA-256
  `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896`
  (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.32.0),
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe`
  **6,556,057 bytes** SHA-256
  `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c`
  (unsigned; old 0.31 removed); `npm run release:verify` passed; Linux v0.32
  not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note).
- `npm run clean:debug` freed **6.50 GB** after final builds; clean v0.32.0
  release left running for owner playtest as **PID 36048**.

---

# v0.38.0 quick pass — owner decisions, live audit, fixes (2026-12-24/25)

After the owner said "Awesome lets rock the disability pass, ask defining
questions as we go," the defining answers were:

- **Pass format:** live owner-guided pass (keyboard + Narrator first; safe
  test tasks; center ADHD/cognitive load, screen reader/Narrator, keyboard/
  motor, low vision/contrast).
- **Fix scope:** fix concrete barriers now (small-to-medium UI/CSS/ARIA/copy
  with tests and budget checks); larger redesigns proposed separately.
- **Heatmap 10–24 px decision:** **Documented exception + alternatives** —
  keep the dense hero heatmap; rely on 24 px controls, keyboard roving focus,
  day detail, and quick-add Day field; record WCAG 2.2 2.5.8 as a known limit
  (ADR 0024).
- **Environment:** built-in Windows tools (Narrator, Magnifier, On-Screen
  Keyboard, forced colors, keyboard-only, zoom/reflow) plus Chrome touch/
  mobile emulation. No NVDA/JAWS/voice control or phone available on this PC.

**Schedule note:** the owner session started late at night. Win+Ctrl+Enter did
not start Narrator (no Narrator process; system volume was 60% unmuted and
voices were installed); launching `Narrator.exe` manually plus a short SAPI
check confirmed audio worked and the owner heard Narrator. The owner then
deferred the task-by-task session: *"too late right now for this pass. Do
quick pass yourself then we can circle back and test in the day."* The owner
live Narrator session is therefore **still pending (daytime)**, along with
external disabled-user and other assistive-tech/phone sessions. Nothing in
this section claims those were performed.

## Quick-pass method (assisted/native, not a human session)

- Real Chrome (headless) against production `apps/ui/dist` in browser-local
  mode, with seeded tasks (open/completed/waiting-on), notes, and routines.
- Target-size measurement of every visible interactive control across
  Overview, Tasks, Settings menu, Move/Backup/Share/Shortcuts dialogs, task
  edit form, Undo bar/restored notice, routine rename/schedule/archive states,
  gate screen, mobile 390 touch emulation, and 640/320 px reflow.
- Keyboard-only CDP key events for tabs, heatmap, menus, dialogs, inline
  edits, delete/Undo, routine editors, and quick-add; AX tree via
  `Accessibility.getFullAXTree`; axe-core with `wcag2a`, `wcag2aa`,
  `wcag21a`, `wcag21aa`, `wcag22aa`.
- Emulated `forced-colors: active`, `prefers-reduced-motion: reduce` and
  contrast ratios for new/changed surfaces.
- Release Windows WebView2 smoke (portable 0.38.0) for desktop-only Settings/
  Always on top and focus flows; real `ularis-server` 0.38.0 hosted smoke for
  token gate/offline cache; static demo/browser-local smoke.

## Findings and fixes

| Area | Finding | Fix | Evidence |
| --- | --- | --- | --- |
| Tasks weekday targets | 7 weekday buttons in new-routine picker were 20 × 26 px; axe reported 7 serious `target-size` violations. | `.weekday-option` width 24 px (height 26 px). | Live audit 0 target failures; axe `tasks-tab-view` 0 violations. |
| Undo / routine targets | Undo button was 47.4 × 22.1 px; routine archive-confirm/schedule-cancel buttons could be under 24 px. | `.undo-button`, `.routine-confirm-yes`, `.routine-confirm-no` min-height 24 px. | Live measurements 0 failures on Undo bar, schedule form, archive confirm. |
| Completed title contrast | `--faint` on white is 4.57:1, but on hover/focus row tint `#f4f8f4` it is 4.26:1 (axe violation surfaced when focus restored after Undo / on mobile). | Completed task title uses `--muted` (5.77:1 white, 5.38:1 tint); hover uses `--ink`; static hover stays muted. | Live axe 0 on all states including mobile and injected sync badge. |
| Inline task edit focus | Escape/save unmounted focused input and dropped focus to `BODY`. | Pending focus id restores focus to the task title button after cancel/save; deleted edited row skips restore. | `focusReturn.test.tsx`; live edit Escape/save -> task title. |
| Delete/Undo focus | Delete/Undo unmounted focused controls; focus dropped to `BODY`. | Delete focuses Undo when focus was dropped; Undo success focuses restored task title; failure refocuses Undo; Undo timeout moves to quick-add only if bar had focus. | `focusReturn.test.tsx`; live delete -> Undo -> task title; desktop WebView2 smoke same. |
| Routine editor focus | Rename/schedule Escape/save and archive confirm/cancel dropped focus. | Rename/schedule restore original action button; archive confirm opens on Cancel, Cancel/Escape returns to Archive, successful archive focuses archived card heading (`tabIndex=-1`, focus-visible outline). | `focusReturn.test.tsx`; live flows verified. |
| Modal trigger capture | Dialog components used React `autoFocus`, which focused inside during commit before `useModalFocus` captured trigger; Move Escape went to quick-add, `?` to Settings. | Dialog `autoFocus` props changed to `data-autofocus`; hook captures trigger in effect before moving focus; fallback still handles removed triggers. | New modalFocus test; live Move Escape -> task Move button; unit/a11y tests pass. |
| Gate screen | Loading/token copy not live; unreachable gate left focus on `BODY`; token hint not connected. | Loading/token copy `role=status`; unreachable/browser/demo-error Try again autofocus; token input `aria-describedby` copy + hint. | Root tests; live unreachable gate focus on Try again; hosted token gate smoke passes. |
| Always on top semantics | `role=menuitem` with On/Off text lacked checked state; arrow navigation only queried menuitem. | `role=menuitemcheckbox` + `aria-checked={alwaysOnTop}` with visible `Always on top On/Off` name; menu arrow selector includes both roles. | Unit tests; release WebView2 smoke `menuitemcheckbox` / `aria-checked=false`. |
| Share preview | `aria-label` on plain div (`aria-prohibited-attr` incomplete). | Preview container `role="img"`. | Axe incomplete gone; Share dialog axe 0 violations. |
| Quick-add announcement | Adding today's task cleared input silently for screen readers. | Persistent sr-only `aria-live="polite" aria-atomic` region announces `Task added: <title>`; focus remains in input; future-day status notice unchanged. | `focusReturn.test.tsx`; live audit live-region text. |
| Heatmap 2.5.8 | Dense grid 10–24 px below 24 px; owner decision needed before v1. | Owner chose documented exception + alternatives; ADR 0024. | Recorded in ADR 0024; `docs/ux.md`/HANDOFF known limits. |

## v0.38.0 verification summary

- Full `npm run check` exit 0 at **0.38.0**: **195 UI tests / 21 files** (new
  `focusReturn.test.tsx` 5 + modalFocus +1 + Root +1), 79 core unit + 4
  `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests;
  lint/typecheck/fmt/clippy clean.
- Bundle: initial JS **98.76 KB Vite / 97.62 KB check** (`index-qpgwB43A.js`;
  2.38 KB check headroom), CSS **8.54/8.47 KB** (`index-C7BUn_6A.css`; 11.53 KB
  headroom), HTML 0.49 KB; lazy hostedOfflineBackend 1.67, backendHelpers 1.10,
  demoBackend 1.93, browserLocalBackend 4.58, builders 4.74, ShareCardDialog
  3.95, TagsDialog 3.28, BackupDialog 1.86, MoveTaskDialog 1.09,
  ShortcutsDialog 0.87 KB.
- Live Chrome audit: 0 target failures across all views/dialogs/routine
  states/mobile 390/gate; 0 axe violations on all audited states; 392
  interactive AX nodes / 0 empty names; 320/390 px no page overflow; forced
  colors distinct; reduced motion active; contrast waiting chip 6.87:1,
  waiting filter/sync badge 5.77:1, restored bar 7.58:1, completed title
  5.77:1 white / 5.38:1 tint.
- Static demo/browser-local smoke, release WebView2 smoke, and real
  `ularis-server` 0.38.0 hosted offline/reconnect smoke all passed with zero
  exceptions and axe 0 (28/28, 26/28/28, 28/28).
- Artifacts: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
  `044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637`
  (22/22 checksums); NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes**
  SHA-256 `a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f`
  (unsigned); `release:verify` passed; `clean:debug` freed 6.72 GB; clean
  v0.38.0 release left running **PID 33852**; Linux v0.38 not rebuilt (WSL
  removed; v0.24 manifest 2/2 expected note).

## Residual limits (still open)

- **Owner live Narrator/keyboard session deferred to daytime** (safe test
  tasks, keyboard+Narrator first). Audio confirmed after manual Narrator
  launch; Win+Ctrl+Enter did not start Narrator on this PC (test-environment
  note, not an Ularis app issue). Record findings after that session.
- **External disabled participants / native screen readers** (NVDA, JAWS,
  Narrator full task session, VoiceOver, TalkBack), switch control, voice
  control, and real phones are still not tested.
- **Heatmap cells remain 10–24 px** below WCAG 2.2 2.5.8 by owner decision
  (documented exception + alternatives; ADR 0024; no strict conformance
  claim).
- Firefox/Safari/macOS and iOS/Android screen readers remain untested;
  forced-colors capture still focuses browser-local Overview rather than a
  seeded routine grid (CSS rules cover routine states).


## v1.1.0 accessibility hardening + update dialog (assistive/automated, 2026-12-26)

This increment continues the assisted/automated portion only; it does **not**
replace the still-deferred human live Narrator/keyboard session or external
disabled-user/native assistive-tech sessions.

### Implemented

- **Skip link:** first focusable control is "Skip to main content"; hidden until
  focused (verified visible with opacity 1/transform identity in WebView2) and
  moves focus to the focusable `<main id="main-content">` landmark.
- **Shortcut metadata:** tabs expose `aria-keyshortcuts="1/2/3"`; quick-add
  input exposes `aria-keyshortcuts="N"`.
- **Modal background isolation:** shared `useModalFocus` marks sibling content
  `inert` while a dialog is open and removes it before restoring focus.
  Verified in WebView2: Settings -> Check for updates dialog made header/main
  `inert`, kept focus inside the dialog, and restored both plus focus to the
  Settings button after close. Unit tests cover background inert toggle/restore.
- **High contrast preference:** `prefers-contrast: more` darkens muted/faint
  tokens and strengthens borders; live WebView2 emulation changed `--muted`
  from `#586a5e` to `#3f5045`. Forced-colors/reduced-motion blocks remain.
- **Focus return + descriptions:** project create focuses the project title,
  project delete focuses New project name, task delete focuses New project task
  title; timeline scroll region is described by the accessible-table hint;
  loading text is `role="status"`; token-gate invalid token sets
  `aria-invalid` and links the alert via `aria-describedby`.
- **Update dialog:** lazy desktop-only modal with checking/available/error/
  installed/progress states, role=status live progress, native progress bar
  labelled "Update download progress", role=alert errors, explicit Install/Later,
  and auto-check preference checkbox; axe 0 (21 passes) in release WebView2.

### Verification

- Full `npm run check` exit 0 at v1.1.0: **224 UI tests / 23 files** (new
  UpdateDialog + App/assistive/hardening/modal/gate tests), 94 core + 8
  backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests; hub
  build/check PASS.
- Release WebView2 smoke (`smoke-v110-desktop.mjs` on final portable
  `Ularis.exe` 19,445,760 bytes): skip link focus/visibility/main move,
  aria-keyshortcuts 1/2/3/N, prefers-contrast token change, Settings -> Check
  for updates dialog (calm error with no GitHub Release yet/404 expected) with
  header+main inert, focus inside, auto-check default On and preference
  persistence false/true, close restoring inert/focus to settings-toggle,
  dialog axe 0 (21 passes), default view axe 0 (28 passes), schema v8 backup;
  zero exceptions/errors.
- **Still open:** owner live Narrator/keyboard session (daytime), external
  disabled-user/native NVDA/JAWS/Narrator/VoiceOver/TalkBack/switch/voice/phone
  sessions, manual native contrast evidence, real Firefox/Safari/mobile screen
  readers, and owner certificate/GitHub Release ops (see `docs/known-issues.md`).
