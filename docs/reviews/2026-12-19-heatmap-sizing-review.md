# Senior-developer review — auto-fit large heatmap + Large/Compact toggle

- **Date:** 2026-12-19
- **Reviewer perspective:** Senior developer seeing the owner-directed sizing
  diff fresh (correctness, UX, accessibility, performance, maintainability, docs)
- **Scope:** owner-directed addition after M3 (roadmap v0.6) — pure
  `fitHeatmapMetrics` helper, `ContributionHeatmap` auto-fit sizing via
  ResizeObserver/layout effect + `data-size`, `App` Large/Compact state machine
  and window/panel behavior, header `Heatmap size` segmented toggle, CSS
  clamping/mobile/coarse-pointer rules, new helper/component/App tests,
  refreshed screenshots and docs (ADR 0006).
- **Verdict:** **Approved.** No blocking correctness/accessibility findings;
  trade-offs chosen by the owner (square width-limited cells leaving vertical
  whitespace; phone min-size scroll fallback; browser tabs cannot physically
  resize) are documented in ADR 0006 and owner-facing summary.

## 1. What was reviewed

- `apps/ui/src/features/heatmap/heatmap.ts`: `HeatmapSize`,
  `HEATMAP_WEEKDAY_RESERVE`, `HEATMAP_MIN_CELL`, `HEATMAP_MAX_CELL`,
  `HeatmapFitMetrics`, `fitHeatmapMetrics(availableWidth, weekCount)`.
- `apps/ui/src/features/heatmap/ContributionHeatmap.tsx`: `size` prop,
  `useFittedCellMetrics` (`useLayoutEffect` + guarded `ResizeObserver`),
  inline `--cell`/`--gap` custom properties in Large only, `data-size` attr,
  re-check active-cell visibility when size/fit change.
- `apps/ui/src/App.tsx`: `heatmapSize` state (default Large), remembered
  `panelOpen`, `panelVisible` derivation, `openPanel`/`closePanel`/
  `handleTogglePanel`/`handleHeatmapSizeChange`/`handleSelectDay`/
  `handleTabChange` interactions, Overview-only size toggle with
  `aria-pressed`, day panel render condition, `autoFocusQuickAdd` behavior.
- `apps/ui/src/styles.css`: `.size-toggle` / `.size-toggle-button` (green-tint
  active token pair), phone/coarse-pointer sizes, grid label `clamp()` tuning.
- Tests: `heatmap.test.ts` (+3), `ContributionHeatmap.test.tsx` (+2),
  `App.test.tsx` (+4); full gate `npm run check`.
- Docs/assets: ADR 0006, roadmap v0.6, ARCHITECTURE, UX, development, README,
  HANDOFF, verify-tabular skill, refreshed `today-panel.png` (real desktop),
  `server-overview.png`, `tasks-consistency.png`, `tasks-phone.png`,
  `phone-view.png`, `token-gate.png`; this review.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | UX / expectation | With 53 week columns and square cells, filling the 1140 × 420 card width only grows cells from 10 px to ≈ 11.7 px when the Day panel is open; the large vertical whitespace in the white card remains. Filling height would need ~25 px-tall rectangular cells, horizontal pannable zoom, or a different week layout. | Medium (expectation) | Raised explicitly in the clarification question before coding; owner chose **Auto-fit square cells** knowing the trade-off. Implemented exact width fill (no overflow) and documented that bigger gains appear on wider browser/window sizes and when the panel is hidden. Kept the door open for a separate rectangular/zoom decision later. |
| 2 | UX / touch accessibility | Naively shrinking cells to fit narrow cards would make a phone grid ~4–5 px per cell, below readable/touch-friendly sizes and inconsistent with the approved `pointer: coarse` targets. | **High** if unguarded | `fitHeatmapMetrics` enforces `HEATMAP_MIN_CELL = 10`; below the fitted minimum width (≈ 666 px for 53 weeks with a 2 px gap) it returns the original 10 px / 3 px grid and the existing internal horizontal scroller handles it. Verified phone 360 px: resolved 10 px cells, internal scroll 722/318, `document.scrollWidth = innerWidth = 360`, no page overflow. |
| 3 | Correctness / layout | Measuring and rounding cell widths can overshoot the card by a fraction of a pixel and trigger an unwanted horizontal scrollbar or overflow; a stale fit could briefly apply after toggling back from Compact. | Medium | `fitHeatmapMetrics` floors cells to hundredths and reserves the weekday column/gap; `useLayoutEffect` re-measures before paint on mode/week-count changes, and ResizeObserver follows window/panel/Tasks transitions. Component test mocks a 754 px stage and asserts inline `--cell: 11.66px`, `--gap: 2px`; CDP measured inner 753.78 within stage 754 and `scrollWidth = clientWidth = 758`. |
| 4 | State machine / panel+window | Adding a second layout toggle risks contradictory states with Today's toggle, panel visibility, day selection, Tasks tab full-width mode, and repeated window resize calls. | High | Defined one derivation `panelVisible = panelOpen && heatmapSize === 'large'`; Compact intentionally preserves `panelOpen` as the remembered preference while hiding the panel and requesting 820 × 304; Large restores it; Today toggle from Compact exits to Large + panel open + 1140 × 420; selecting a day from Compact opens detail in Large; Tasks widens for the board and returning chooses `compact ? false : panelOpen`. Added four App integration tests covering default, Compact→Large restore, Today-from-Compact, hidden-panel memory + day selection from Compact, and Tasks round-trip (`panelCalls` sequences). |
| 5 | Focus management | Switching Compact/Large mounts/unmounts the Day panel; if quick-add kept `autoFocus`, focus would jump from the header toggle into the hidden/reappeared input, breaking keyboard flow. | Medium | `handleHeatmapSizeChange` (and existing tab return) sets `autoFocusQuickAdd = false`; opening via Today or initial launch still focuses quick-add. Focus remains on the activated Large/Compact button; existing focus-preservation tests still pass. |
| 6 | Accessibility / header density | New segmented toggle adds controls to the already-crowded 360 px header; active/inactive contrast and 36 px touch targets need to hold; the 365-cell grid's keyboard/tooltip behavior must not regress. | Medium | Used a single `role="group" aria-label="Heatmap size"` with two `aria-pressed` buttons, existing measured token pairs (accent-strong on mint 7.20:1; muted on white 5.77:1), 36 px button height under coarse pointer; header actions already wrap within `max-width:100%` and 360 px phone verification shows two action rows and `scrollWidth = 360 = innerWidth`. Grid aria labels/tooltip/keyboard tests unchanged and all pass; first axe scan includes the new controls with zero violations. |
| 7 | Performance | Resizing cells on every ResizeObserver tick could re-render 365 day cells or measure in a loop. | Low | `fitHeatmapMetrics` is a tiny constant loop; state updates only when `cell`/`gap` change; `DayCell` remains memoised and only the figure's inline CSS variables change. No new runtime dependencies; bundle grew to 83.90 KB gzip JS / 5.88 KB gzip CSS (within 100/20 budgets). |
| 8 | Correctness / labels | At larger cell sizes fixed 9 px weekday/month labels look small; too-large labels could crowd month columns. | Low | Added `clamp()` on month/weekday font sizes and month-row height based on `--cell`, leaving the 10 px default values unchanged (9.5 px / 9 px / 12 px) and capping at 11.5 px / 11 px / 16 px. Verified CDP and real desktop screenshot. |
| 9 | Docs / ADR numbering | The handoff had reserved ADR 0006 for M4 sync; adding this decision would collide, and existing docs/screenshots still showed only the old header and fixed-size grid. | Medium | Created ADR 0006 for heatmap auto-fit/size toggle, moved M4's next ADR reference to **0007** in HANDOFF/roadmap notes, updated ARCHITECTURE/UX/development/README/roadmap v0.6/skill/handoff, and refreshed real desktop + hosted screenshots with the new header and fitted grid. |
| 10 | Verification completeness | Owner-facing claim needs real-browser and real-desktop evidence, not only jsdom tests (jsdom has no layout/ResizeObserver). | High | Added pure helper tests + mocked measurement component test + App state tests, then verified actual computed sizes/overflow in headless Edge at 1140/1400/800/360 widths and rebuilt/rendered real Tauri desktop via PrintWindow (`Tauri Window`, 1156 × 459 outer). Native Tauri click of Compact/Large was not automated; UI tests assert the `setTaskPanelOpen` calls and existing desktop command handles the window resize; owner playtest covers the physical button. |

## 3. Fresh-angle checklist

### Correctness
- `fitHeatmapMetrics`: invalid width/week count returns 10/3; narrow (<666 for
  53 weeks) returns 10/3 scroll fallback; exact 666 returns 10/2; desktop 754
  returns 11.66/2 with total ≤ available and <1 px slack; leap 54-week shrinks
  appropriately; max cap 24/5. Cell size used for both width and height
  (`--cell`), so cells stay square.
- `ContributionHeatmap`: `size` defaults to large; Compact applies no inline
  variables so CSS-root 10/3 governs; Large measures stage width in layout
  effect + ResizeObserver; active-cell visibility effect includes fit/size;
  tooltip positions derive from live rects; all existing 365-button, keyboard,
  aria, roving tabindex tests pass.
- `App`: default Large + panel open 1140 × 420; Compact hides panel, flushes
  note, resets selected day to Today, requests false; remembers `panelOpen`;
  Large restores it; Today from Compact exits Compact and opens panel; selected
  day from Compact opens detail in Large; Tasks widens (`true`) and Overview
  return uses `compact ? false : panelOpen`; toggles render only on Overview.
- Hosted/CDP rerun with dynamic local date 2026-12-19: adaptive levels and
  routine stats identical, token gate/unlock, 360 layouts, service worker
  active/control, offline cached-shell screen, and online remount all still
  pass.

### Security / privacy
- No server/API/auth/storage/schema/permission changes; no new network calls or
  runtime dependencies. Only inline CSS custom properties (`--cell`/`--gap`) on
  the figure are added, permitted by the existing CSP `style-src 'unsafe-inline'`
  already required for grid/tooltip inline styles. No user input enters the
  sizing math (only measured container width and week count), avoiding
  injection/DoS concerns.

### Performance
- Helper is constant-time O(5 gaps); ResizeObserver updates only when rounded
  cell/gap changes; state lives locally in `ContributionHeatmapInner`, App
  re-renders only on toggles; memoised `DayCell`s unaffected. Build within
  budgets (83.90 KB gzip JS / 5.88 KB gzip CSS, raw 272.40 KB / 29.05 KB).
- No new timers or observers leak: layout effect disconnects its observer on
  unmount/dep change; existing scroller observer untouched.

### Architecture
- Pure geometry helper in `features/heatmap/heatmap.ts` (testable, DOM-free);
  component owns measurement + CSS variables; App owns mode/window/panel state
  and calls existing `TaskBackend.setTaskPanelOpen`. No desktop/server/core
  changes needed; ADR 0006 records trade-offs and amends ADR 0002 behavior
  context; ADR numbering collision with future M4 ADR resolved (0007 next).

### Accessibility/UX
- Header group has accessible label; buttons use native `aria-pressed`; active
  state uses measured AA/AAA contrast token pair; 36 px coarse targets; wrap at
  360 px keeps all controls reachable; new controls included in axe scan (zero
  violations with color-contrast disabled in jsdom). Focus stays on toggle when
  panel mounts/unmounts. Existing heatmap keyboard/tooltip/screen-reader model,
  reduced-motion rules, and touch targets preserved. Known UX trade-offs
  documented: no vertical fill at 420 height, browser tab can't resize physical
  window, phone min-size fallback makes Large/Compact grid identical below fit
  threshold, preference not persisted across launches.

### Maintainability
- Constants/comments explain CSS coupling (`HEATMAP_WEEKDAY_RESERVE` vs 24+8 gap,
  fallback 10/3); helper doc has plain-language algorithm; App comments explain
  remembered `panelOpen` and focus choice. No dead code/TODOs. Tests added at
  each layer (pure helper, component wiring, state integration); full gate
  green.
- Docs updated and screenshots refreshed; no most-recent-state claim left stale.

### Docs/roadmap
- Roadmap v0.6 records owner-directed sizing addition and approval log; ADR
  0006 links code/UX/verification; UX describes new header order, sizing rules,
  phone behavior and contrast; ARCHITECTURE updates components/flows/open
  decisions; development updates test counts/build sizes/smoke checklist/helpers;
  README shows new feature and links; handoff reflects latest state/commits/
  verification/gaps and M4 next (ADR 0007); verify-tabular skill updated counts/
  smoke procedure; review in `docs/reviews/`.

## 4. Verification summary (final code, 2026-12-19)

| Check | Result |
| --- | --- |
| `npm run lint` / `typecheck` | Pass (0 errors/warnings) |
| `npm run test:ui` | **98 passed** / 9 files (heatmap 21, backend 10, httpBackend 8, heatmap component 12, note hook 8, rollover 6, App 25, Root 5, axe 3) |
| `npm run build:ui` | Pass; CSS 29.05 KB raw / **5.88 KB gzip**; JS 272.40 KB raw / **83.90 KB gzip**; HTML 0.99 KB / 0.50 KB gzip (budgets 100 KB / 20 KB met) |
| `npm run check` | Pass end-to-end after final code (UI + Rust) |
| `cargo fmt --all --check` / `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **62 core + 5 desktop + 12 server** unit tests, **3 core doctests** |
| Tauri `build --debug --no-bundle` | Pass with final embedded UI (hashes `index-lYXzbby9.css`, `index-BdHKZp2O.js`) |
| Real desktop render | Seeded throwaway local DB via server API (dynamic local date 2026-12-19: Exercise 83% 40/48, Read 10 pages 69% 20/29), launched final binary, enumerated `Tauri Window` / title `Tabular` (1156 × 459 outer), `PrintWindow(hwnd, hdc, 2)` refreshed `docs/assets/today-panel.png`; verified Large/Compact + Today controls and fitted grid; deleted seeded DB afterwards |
| Headless Edge/CDP sizing check (`?demo=1`) | 1140: Large 11.66 px/2 px, stage 754, inner 753.78, no h-scroll, panel visible; Compact 10 px/3 px, panel hidden; 1400 Large 12.56/3; 800 Large 10.84/2 no page overflow; 360 phone both 10/3 internal scroll, `docWidth=innerWidth=360`, aria-pressed states correct |
| Hosted seeded server/CDP rerun (dynamic seed, Dec 19) | Token gate wrong/right + stored token; adaptive Dec 1=4/Dec 5=3/Dec 10=2/today=1; routine cards same stats; 360 Tasks+Overview `docWidth=innerWidth=360`, coarse true; service worker active/controls; offline cached-shell unreachable screen; online remount; screenshots refreshed |
| Owner playtest launch | Clean local DB after screenshot; final debug binary launched from empty DB and left running for playtest |

**Not verified / known gaps:** native Tauri clicking of Compact/Large to observe
the physical window resize (covered by App `panelCalls` tests + unchanged
desktop window command + real render; owner can click it in running app); no
physical phone install/touch; Linux/CI/startup-memory budgets unchanged from M3
gaps; height-filling heatmap is intentionally out of scope per owner answer.
