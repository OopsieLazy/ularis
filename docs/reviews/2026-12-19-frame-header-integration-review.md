# Senior-developer review — frame follow-up: integrated header controls, no notches

- **Date:** 2026-12-19
- **Reviewer perspective:** Senior developer reviewing the owner follow-up on the
  M3.6 custom desktop widget frame fresh (correctness, UX/layout, accessibility,
  platform, maintainability, docs)
- **Scope:** commit `b35e7b6` (`refactor(desktop): integrate window controls
  into header line and remove punch-out notches`) plus refreshed Large/Compact
  screenshots and docs for the amended frame; builds after layout persistence
  checkpoint `9495760` and initial frame experiment `4b356d7`.
- **Owner request:** "in place of the titlebar, shift the top set of buttons
  over and add the minimize large and close onto that line with the same
  spacing, same styling (removes space going to titlebar leaving the logo and
  buttons to the right of it. remove the hole punches keep card styling. And
  continue."
- **Verdict:** **Approved.** All layout/geometry, drag-region, styling, and
  accessibility concerns were resolved and verified on the real Tauri/WebView2
  runtime. Owner visual sign-off on the refined frame is requested.

## 1. What was reviewed

- **Header integration:** `DesktopFrame.tsx` replaced `DesktopTitlebar` with
  `DesktopWindowControls` (labelled `Window controls` group of three 26 px
  circular icon buttons: Minimize / Maximize↔Restore / Close). `App.tsx` removed
  the title rail and drag-zone component, renders `DesktopWindowControls` at the
  end of `.header-actions` when `backend.mode === 'local'`, and marks the normal
  `<header class="app-header">` with `data-tauri-drag-region="deep"` only for the
  desktop shell. `main.tsx` still adds `html.desktop-shell` synchronously.
- **CSS:** removed `--titlebar-height`/`--widget-notch-radius`/`--widget-notch-y`,
  titlebar/drag-zone/grip/title rules, and all mask/notch cutout rules; kept
  `.desktop-stage` 12 px transparent margin + drop shadow, `.app.app--desktop`
  rounded 22 px paper card/inset outer ring/overflow hidden, inset hairline
  `::after`, maximized edge-to-edge mode, 8 resize handles, desktop flex
  overrides; changed card padding/gap back to `14px 18px 18px` / `12px`;
  restyled `.window-controls` as bordered pill group matching `.year-nav` and
  `.window-control` as 26 px circular buttons matching `.icon-button`; brand
  grab cursor/header user-select none in desktop shell.
- **Geometry/config:** `tauri.conf.json` width 1164 / height 444 / min 384×324;
  `lib.rs` constants `WINDOW_WITH_PANEL=(1164,444)`, `WINDOW_COMPACT=(844,328)`;
  capabilities description updated (same five window permissions, no new
  permission/plugin/command); browser/PWA layout unaffected.
- **Tests:** `DesktopFrame.test.tsx` updated for integrated controls; `App.test`
  desktop-shell test asserts no titlebar/drag-zone, header `data-tauri-drag-region
  ="deep"`, controls inside `.header-actions`, 8 handles, browser path has none,
  controls safe no-ops in jsdom; `a11y.test.tsx` desktop-frame scan still zero
  violations (controls now inside the header landmark; no titlebar region
  needed). Test count unchanged at 109 across 11 files.
- **Docs/assets:** ADR 0008 amended (final design + history), ADR 0007 window
  sizes refreshed, roadmap v0.8 follow-up approval, README/ARCHITECTURE/UX/
  development/handoff/verify-tabular updated (no title rail/notches, integrated
  controls, new sizes/build hashes), refreshed `today-panel.png` (1164×444) and
  `compact-heatmap.png` (844×328) composited over neutral gradient with rounded
  22 px clip (no notch circles); this review and initial M3.6 review retained
  for history.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | Geometry / vertical space | Removing the 28 px title rail while keeping old window heights (464/348) would leave 20 px extra card height; keeping titlebar padding/gap would shift content heights away from approved 1140×420/820×304 geometry. | High | Restored desktop card padding/gap to browser rhythm (`14px 18px 18px` / `12px`) and recalculated logical windows as card + 24 px shadow margin only: **1164×444 Large+panel** (card 1140×420, header 36, main 1104×340) and **844×328 Compact** (card 820×304, main 784×224), min 384×324. Synced `lib.rs`, `tauri.conf.json`, CSS vars/comments; CDP measured exact geometry. |
| 2 | Layout / compact header fit | Adding a 90 px window-control pill to `.header-actions` on the compact window (card 820, content 784) risked overflow or brand/action collision since header doesn't wrap above 640 px. | High | Styled controls as a compact 90 px pill group (3×26 px buttons, 2 px gap, 3 px padding, same border/shadow as year-nav) kept in existing 8 px `.header-actions` gap. Runtime CDP at Compact measured brand right 226, actions x238..814 (exact 12 px gap), window controls x724..814, all controls same vertical center, `headerFits=true`, `docWidth=844`; Large has 325 px brand gap. Screenshots confirm clean one-line header at both sizes. |
| 3 | Drag/maximize behavior after removing titlebar | With the title rail/drag-zone deleted, the window still needs reliable pointer drag + double-click maximize without making header buttons start drags. | High | Put Tauri's `data-tauri-drag-region="deep"` on the existing `<header class="app-header">` only for desktop shell. Tauri's built-in drag script walks composed path and blocks clickable elements (buttons, role=tab, inputs, etc.) without the attr, so brand/empty header drag/maximize works while all header buttons + window controls remain clickable. Brand gets grab/grabbing cursor; header `user-select:none` in desktop shell. Verified real Tauri runtime: trusted CDP double-click on brand/logo toggles maximize; Maximize/Restore buttons, Compact/Large clicks, and Close all still work; zero console errors. |
| 4 | Visual / notch removal | Removing the mask holes risked also dropping card styling or leaving residual mask/titlebar CSS/vars. | Medium | Deleted mask-image/mask-composite rules and `--widget-notch-*`/`--titlebar-height` vars and titlebar/drag-zone/grip/title rules; kept transparent window + 12 px margin + CSS drop shadow, rounded 22 px paper card, inset outer ring via `box-shadow`, inset 5 px hairline `::after`, overflow hidden, isolation, maximized state (radius 0/shadow none/inset border hidden/handles removed). Runtime computed `maskImage: none`, radius 22 px, no titlebar/drag-zone elements; screenshots updated to clean rounded card over neutral gradient clip. |
| 5 | Styling consistency | Owner asked controls use the same spacing/styling as the top buttons; old window controls were small 25×22 rounded rects with 3px gap, which would look like a foreign element after Today. | Medium | `.window-controls` now uses the same pill language as `.view-tabs`/`.year-nav`/`.size-toggle` (border `--line`, radius 999, surface background, subtle shadow, 3 px padding, 2 px inner gap) and `.window-control` mirrors `.icon-button` (26 px circle, `--muted` icon, `#edf3ee` hover, 2 px accent focus ring); Close hover keeps soft red `--danger` on `#fdf1ef`. Existing 8 px gap between header action groups preserved. Icons enlarged slightly to 13 px; labels/ARIA/title unchanged. |
| 6 | Accessibility / landmarks | Moving controls from a dedicated titlebar region into the header could leave ambiguous grouping or lose the previous axe motivation. | Medium | Controls remain a named `role="group" aria-label="Window controls"` now nested inside the existing `<header>` banner landmark; titlebar region/grip/title aria-hidden removed. Buttons keep explicit labels and Maximize↔Restore label update. All four axe scans (including desktop frame) pass zero violations with color-contrast disabled in jsdom. Focus order flows naturally: brand then tabs/year/size/Today then window controls; header drag script ignores buttons even when focus/click lands on them. |
| 7 | Test regressions | Removing `DesktopTitlebar`/drag-zone would break old assertions; desktop-shell test needed to prove integration and browser isolation. | Medium | Rewrote `DesktopFrame.test.tsx` around `DesktopWindowControls` (group/class, button labels/handlers, restore state) and kept 8-handle tests; updated App test to assert no titlebar/drag-zone, header drag attr only in local mode, controls nested in `.header-actions`, 8 handles, browser has none/no drag attr, controls no-op safely in jsdom; retained 109 tests/11 files. `npm run check` passes (lint/typecheck/build/fmt/clippy/tests). |
| 8 | Bundle/docs/rollback | Removing titlebar/chrome should not inflate bundle; screenshots/docs/ADR needed to reflect refined design and rollback chain. | Medium | Bundle improved slightly: JS 88.85 KB gzip (was 88.90), CSS 6.40 KB gzip (was 6.69), HTML 0.49 KB gzip; hashes `index-BFh1DcJm.css`, `index-X6hhmbak.js` (raw CSS 31.95 KB, JS 292.53 KB). ADR 0008 rewritten with amendment history; ADR 0007 sizes updated; roadmap v0.8 records owner follow-up; README/ARCHITECTURE/UX/development/handoff/skill updated; refreshed Large/Compact screenshots; initial `4b356d7` + refinement `b35e7b6` frame commits documented separately from persistence `9495760` and baseline `4a4ed76`. |
| 9 | Verification evidence | jsdom cannot verify header same-row fit, real drag-region behavior, or new geometry. | High | Ran actual Tauri debug build with WebView2 remote debugging CDP + WinAPI on seeded data: initial 1164×444 geometry/header rects/no mask/no titlebar/drag region deep; maximize → 1920×1040 work area/restore; header-brand double-click maximize; Compact 844×328 with exact header fit/no overflow/main 784×224; back Large 1164×444; close click exits process; console issues none. Real seeded PrintWindow captures of both sizes refreshed docs screenshots (composited over neutral gradient rounded clip); seeded DB deleted; final clean binary launched from empty DB (PID 24740, rect 1164×444) and left running. |

## 3. Fresh-angle checklist

### Correctness
- Window constants/config/CSS alignment: Large 1164×444 = 1140×420 card + 24 px
  margin; Compact 844×328 = 820×304 card + 24 px margin; min 384×324 = 360×300
  card + 24 px margin. Header + gaps + padding + main exactly preserve expected
  main heights 340 / 224. Browser/PWA layout unchanged; titlebar/notches fully
  removed (no dead CSS/vars/components/exports).
- Header drag region only on desktop local header; `deep` built-in skips
  clickable tags; buttons work; double-click brand maximizes (runtime verified).
  Maximize/restore state updates label/icon, data-maximized, handles removal;
  minimize/close via wrappers/permissions (close runtime verified; minimize
  helper unchanged from prior runtime check and covered by component tests).
- Layout persistence and sizing handlers untouched except small window numbers;
  Compact/Large/panel state behavior preserved and runtime-tested again.

### Security / privacy
- Capability permissions unchanged and minimal (five window actions);
  `core:default`; no new Rust commands/plugins/network; CSP unchanged; window
  helper wrappers no-op/catch outside Tauri; browser path never renders controls
  or drag attr; layout localStorage remains non-sensitive display preference
  separate from token key.

### Performance
- Removed titlebar/mask CSS and markup slightly reduced shared bundle: JS
  88.85 KB gzip / CSS 6.40 KB gzip / HTML 0.49 KB gzip (budgets 100/20 met; ~11 KB
  JS headroom remains, monitor M4/M6). No new runtime dependencies; SVG icons
  inline; drag/resize handlers native Tauri built-ins or pointerdown-only; one
  onResized listener only in Tauri with cleanup.

### Architecture
- Existing app header is the single top row in both browser and desktop; desktop
 -only differences are scoped to `html.desktop-shell` + `backend.mode==='local'`
  (window controls component, drag attr, resize handles, wrapper/card CSS).
  `DesktopFrame.tsx` now exports presentational `DesktopWindowControls` +
  `DesktopResizeHandles`; `desktopWindow.ts` remains the Tauri bridge; no new
  Rust surface. Rollback chain preserved: persistence `9495760`, initial frame
  `4b356d7`, refinement `b35e7b6`; ADR 0008 records amendment history; next M4
  sync ADR remains 0009.

### Accessibility/UX
- Window controls match existing header pill/icon-button spacing/styling;
  group labelled "Window controls"; buttons labelled Minimize/Maximize↔Restore/
  Close with visible focus rings and contrast tokens; inside header landmark so
  axe zero violations (4 scans). No titlebar duplicate heading/title; brand
  remains sole h1; drag region decorative behavior does not add tab stops; 8
  resize handles remain aria-hidden pointer-only. Header same-row fit verified
  at both sizes (exact 12 px gap compact) so all controls visible/unclipped.

### Maintainability
- Removed dead titlebar/notch code and vars; comments updated for integrated
  header/card model; tests updated and green (109/11 files); lint/typecheck/fmt/
  clippy clean; build/tests documented with exact hashes/sizes. Screenshots
  refreshed with clean rounded clip; temp scripts outside repo; clean DB final
  launch.

### Docs/roadmap
- ADR 0008 rewritten with amendment history/final decision/verification; ADR
  0007 sizes aligned; roadmap v0.8 notes owner follow-up and final geometry;
  README/ARCHITECTURE/UX/development/hand-off/verify-tabular updated; initial
  review retained as history and this follow-up review added; M4 sync next
  (ADR 0009).

## 4. Verification summary (final refined code, 2026-12-19)

| Check | Result |
| --- | --- |
| `npm run lint` / `typecheck` | Pass (0 errors/warnings) |
| `npm run test:ui` | **109 passed** / 11 files (heatmap 21, backend 10, httpBackend 8, ContributionHeatmap 12, layoutPreference 3, useDayNote 8, rollover 6, DesktopFrame 3, App 29, Root 5, axe 4); zero axe violations with color-contrast disabled |
| `npm run build:ui` | Pass; CSS 31.95 KB raw / **6.40 KB gzip**; JS 292.53 KB raw / **88.85 KB gzip**; HTML 0.99 KB / **0.49 KB gzip** (budgets met) |
| `cargo fmt --all --check` / `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: 62 core + 5 desktop + 12 server unit tests, 3 core doctests |
| `npm run check` | Pass end-to-end after final refined code |
| Tauri `build --debug --no-bundle` | Pass; embedded hashes `index-BFh1DcJm.css`, `index-X6hhmbak.js` |
| Live Tauri/WebView2 CDP runtime (seeded) | Large 1164×444, app 1140×420, header 1104×36, brand right 233, actions 558..1134 (width 576), window controls 1044..1134 (width 90), Today 957..1036, all same row, `headerFits=true`, `controlsInActions=true`, no titlebar/drag-zone, maskImage none, radius 22 px, dragRegion deep, 8 handles, main 1104×340; Maximize → 1920×1040 work area, radius 0, maxAttr true, handles 0, label Restore; Restore → 1164×444; trusted double-click on header brand → maximizes; Compact → 844×328, card 820×304, main 784×224, brand right 226 / actions 238..814 (12 px gap), window controls 724..814, `headerFits=true`, `docWidth=844`, radius 22 px, handles 8, panel hidden; back Large → 1164×444; Close button exits process; console issues none |
| Layout persistence | Compact click saved layout and restored 844×328 compact on relaunch; Large click restored 1164×444 panel; clear layout + close verified (prior runtime check, same code paths) |
| Real desktop screenshots | Seeded final Tauri `PrintWindow` captures Large 1164×444 and Compact 844×328 composited over neutral gradient with rounded 22 px clip (no notch cutouts) → `docs/assets/today-panel.png`, `docs/assets/compact-heatmap.png`; seeded DB deleted afterwards |
| Owner playtest launch | Final clean binary launched from empty local DB (49 KB) at 1164×444 Large/panel-open, **PID 24740**, left running |
| CI on GitHub | **Not run** |

**Not verified / known gaps:** physical pointer drag-to-move from header and
edge/corner drag-resize not automated with real mouse (component tests +
permissions + trusted CDP header-brand double-click maximize + prior button
runtime checks; owner playtest covers); PrintWindow cannot capture transparency
so docs screenshots composited over neutral backdrop/rounded clip (live desktop
show-through relies on Tauri transparent window + CSS, owner visual check);
Linux frameless/transparent compositing and resize handles unverified; layout
preference is per-device localStorage (Compact/panel-hidden relaunch briefly
starts default then shrinks); selected year/day/tab/note reset by design; JS
bundle 88.85 KB gzip (~11 KB headroom); prior M3/M3.5/M3.6 gaps still open
(physical phone PWA install/touch, HTTPS Linux host, CI, native screen reader,
dev:desktop hot reload, startup/memory/RSS budgets, M4 sync not started — next
ADR 0009).
