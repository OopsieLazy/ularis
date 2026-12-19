# Senior-developer review — layout state persistence + custom desktop widget frame

- **Date:** 2026-12-19
- **Reviewer perspective:** Senior developer seeing the owner-directed M3.6 diff
  fresh (correctness, security, performance, architecture, accessibility/UX,
  maintainability, docs)
- **Scope:** owner-directed additions after M3.5 (roadmap v0.7):
  1. remember Large/Compact heatmap size + Today panel state across relaunches
     (`9495760`, ADR 0007);
  2. custom frameless rounded desktop widget window with draggable title rail,
     window controls, resize handles, transparent margins, inset ring, and
     punch-out side notches (`4b356d7`, ADR 0008).
  Checkpoint requirement: layout persistence was committed first, and the
  visual window-frame experiment is a separate commit after it (and after
  previously approved M3.5 `4a4ed76`) so it can be reverted independently.
- **Verdict:** **Approved.** All blocking/accessibility/runtime geometry issues
  found during implementation and real-WebView2 checks were fixed. Owner
  visual sign-off on the desktop frame is requested (the frame commit is easy
  to revert).

## 1. What was reviewed

- **Layout persistence:** new `features/layout/layoutPreference.ts` +
  `layoutPreference.test.ts`; `App.tsx` lazy init, save effect, launch
  `setTaskPanelOpen(false)` restore effect; `App.test.tsx` isolation cleanup +
  3 relaunch/corruption tests.
- **Custom desktop frame:** `data/desktopWindow.ts` wrappers around
  `@tauri-apps/api/window`; `features/window/DesktopFrame.tsx` +
  `DesktopFrame.test.tsx`; `App.tsx` `isDesktopShell` state/effects/titlebar
  and 8-handle rendering; `main.tsx` synchronous `desktop-shell` class;
  `styles.css` desktop-only transparent stage/card/mask/notch/titlebar/
  controls/resize handles/maximized/flex overrides; `a11y.test.tsx` fourth axe
  scan; `apps/desktop/src-tauri/tauri.conf.json` frameless transparent window
  + sizes; `capabilities/default.json` five window permissions; `lib.rs`
  window constants/comments; refreshed `docs/assets/today-panel.png` and
  `compact-heatmap.png` (PrintWindow captures composited over neutral
  background/shape).
- **Docs:** ADR 0007 (layout persistence), ADR 0008 (desktop frame), roadmap
  v0.7/M3.6, README, ARCHITECTURE, UX, development, HANDOFF,
  verify-tabular skill, this review; ADR 0006/0005/M4 references where needed.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | Correctness / storage | Persisted layout JSON comes from browser storage and can be absent, corrupt, partial, or unavailable (private/hardened browsers). Blind parsing or throwing would break startup; a single bad field should not wipe a valid sibling. | Medium | `parseLayoutPreference` validates JSON/object/types field-by-field with defaults `{large, panelOpen:true}`; load/save wrap localStorage in try/catch. Tests cover missing/corrupt/array/partial/round-trip/blocked storage; App test covers corrupt value falling back to Large + panel open. |
| 2 | Correctness / launch window | On desktop, a saved Compact or panel-hidden layout must restore the compact window size, while Large + panel-open should not fire redundant resize IPC. Effect dependencies must not re-fire on later state changes or backend changes unexpectedly. | High | `restoreCompactWindowOnLaunch` derives only from the initial loaded layout; effect calls `setTaskPanelOpen(false)` once per backend only when needed. Tests assert exact `panelCalls` for Compact relaunch, hidden-panel relaunch, and zero calls for Large+open. Real Tauri relaunch via CDP confirmed 844×348 compact restore and 1164×464 Large restore. |
| 3 | Correctness / custom-frame geometry | Adding a 28 px title rail + 12 px margins inside the old 1140×420 window would have shrunk the heatmap/panel content; a normal 1 px CSS card border also consumed 2 px. | High | Enlarged logical window to 1164×464 (open) / 844×348 (compact) / min 384×344, synced `lib.rs` constants + `tauri.conf.json`, so content work area matches old geometry. Replaced border with inset `box-shadow` ring; runtime CDP measured exact card 1140×440, header 36, main 1104×340, and compact card 820×324/main 784×224. |
| 4 | Correctness / compact window layout | In the real 844-wide frameless Compact window, the ≤920 px media rule `.app-main { flex: initial }` stopped the workspace/card short of the frame bottom: measured main height was **170 px instead of 224 px**, leaving a large empty paper strip. Caught by real Tauri CDP measurement, not jsdom. | High | Added higher-specificity desktop-shell overrides `.app.app--desktop .app-main/.tab-panel/.workspace { flex:1; min-height:0 }` with main `overflow-y:auto`; verified Compact main 784×224 and Large main 1104×340. Browser/PWA media rules remain unchanged. |
| 5 | Accessibility / landmarks | Axe scan of the desktop frame failed: `.window-controls` sat outside any landmark because the custom title rail was a plain `div` before `<header>`. Adding the scan caught a real moderate violation. | Medium | Gave the title rail `role="region" aria-label="Window title bar"`; drag zone stays decorative `aria-hidden`, controls remain a labelled group. Re-ran all 4 axe scans: zero violations (color-contrast disabled in jsdom); added the desktop-frame axe test to the suite. |
| 6 | UX / frame interaction correctness | Frameless window needs reliable move/maximize/minimize/close/resize without native chrome. Risks: drag region stealing button clicks; resize handles overlapping the close button; double toggle of maximize; missing permissions resulting in silent failure; maximized window retaining rounded margins/notches/handles. | High | Titlebar controls live outside the `data-tauri-drag-region="deep"` zone; built-in Tauri script ignores buttons by tag and handles drag + double-click maximize. Resize handles are 4 px edges / 8 px corners (not 12 px) and titlebar has 12 px right padding so close stays clickable. Minimal five window permissions added; JS helpers no-op/catch outside Tauri. Maximized state fills screen, removes mask/radius/shadow/handles, switches label to Restore window. Real WebView2 CDP verified maximize/restore geometry (1920×1040), drag-region double-click maximize, minimize (WinAPI `IsIconic`), compact resize, relaunch persistence, Large restore, close process exit, and zero console errors. |
| 7 | Visual / PrintWindow transparency | `PrintWindow(hwnd, hdc, 2)` captures the transparent window margin as opaque black (GDI has no alpha), so raw captures would show black corners/notches in docs. Actual desktop show-through could not be captured in the test session because another top-level window remained foreground. | Medium (evidence/clarity) | Documented limitation honestly; composited the real PrintWindow seeded captures over a neutral gradient with the exact rounded-card + notch clip (and approximate shadow) for `today-panel.png` and refreshed `compact-heatmap.png`. Live window uses Tauri `transparent:true`, `shadow:false`, transparent html/body computed `rgba(0,0,0,0)`, CSS mask circles and drop-shadow; owner sees real desktop show-through in the running app. |
| 8 | Performance / bundle budget | Importing `@tauri-apps/api/window` plus frame/resize/persistence logic grew shared JS even though browser/PWA never uses desktop controls: gzip JS went from 83.90 KB (M3.5) to 88.90 KB (+5.0 KB; persistence alone 84.12 KB, frame ~4.8 KB). | Medium (budget risk) | Still under the 100 KB gzip budget (≈11.1 KB headroom) and CSS 6.69 KB ≤20 KB. No new runtime npm dependency (window API already in `@tauri-apps/api` dependency). Frame/titlebar code is Tauri-only at runtime; browser render path unchanged. Flagged in ADR 0008/review to monitor during M4 sync. |
| 9 | Accessibility / focus & semantics | Custom titlebar adds keyboard tab stops before the app header and duplicates the "Tabular" brand; duplicate visible heading/accessible text or unlabelled icon buttons would hurt screen-reader/keyboard users. Resize handles must not enter tab order. | Medium | Drag zone/title/grip are `aria-hidden`; controls are native buttons with explicit `aria-label`/`title` (Minimize window, Maximize/Restore window, Close window), visible focus ring, hover states using existing contrast tokens; resize handles are decorative `aria-hidden` pointer-only divs. Header controls remain reachable; App test confirms header tabs/Large still present inside frame. `main.tsx` adds desktop-shell class synchronously only in Tauri to prevent background flash. |
| 10 | Architecture / rollback & docs | Owner explicitly asked to save a commit before the frame experiment. Persistence and frame are different concerns/risk profiles; capability expansion and window-size changes need clear documentation. | High | Persistence committed separately (`9495760`) with ADR 0007; frame experiment committed separately (`4b356d7`) with ADR 0008 including revert guidance; checkpoint `4a4ed76` remains the M3.5 baseline. ADR 0008 records five capability permissions, no Rust command/plugin/network additions, CSP unchanged, geometry sync between config/lib.rs/CSS, browser fallback/mask fallback, Linux/Linux transparency gap, and M4 sync ADR number shifted to 0009. Docs/roadmap/handoff/skill updated. |
| 11 | Testing isolation | Layout persistence writes localStorage on every App mount; a previous test's saved layout could leak into later App tests, and localStorage from the demo could affect expectations. | Medium | App test suite clears `LAYOUT_STORAGE_KEY` in `afterEach`; layoutPreference tests clear key/restore mocks; each test explicitly asserts state. Browser-mode App test confirms no `.desktop-stage`/window controls/resize handles; native Tauri helper no-ops safely in jsdom tests. |

## 3. Fresh-angle checklist

### Correctness
- **Persistence:** valid/invalid/partial JSON handling, defaults, field-level
  fallback, blocked storage, save-on-change; App lazy init, one-time compact
  launch resize only when needed, no resize IPC for Large+panel-open;
  Compact→Large remembered `panelOpen` semantics unchanged from ADR 0006;
  browser setTaskPanelOpen no-op. Verified in jsdom + live Tauri relaunch.
- **Window frame geometry:** config 1164×464 / 844×348 / min 384×344; card
  1140×440 / 820×324; titlebar 28; header 36; main 1104×340 / 784×224; exact
  match between CSS margin/titlebar/gap/padding and Rust constants/config.
- **Controls:** titlebar buttons call wrappers; maximize returns state and
  updates `data-maximized`/label/handles; onResized subscription updates when
  OS maximizes (double-click); resize handles only left-button mousedown; no
  handles when maximized; close/minimize/maximize verified in real WebView2;
  drag region uses built-in deep attribute and double-click maximize verified
  via trusted CDP mouse events.
- **Styling fallbacks:** mask-composite intersection cuts notches; without
  support default union leaves card visible; maximized removes mask/radius/
  margins; browser path untouched (no desktop-shell class/wrappers).
- **Screenshots:** real seeded PrintWindow captures from final build; composite
  clip matches 22 px radius + 8 px notches at y=34; final clean binary launched
  from empty DB and left running.

### Security / privacy
- **Capabilities least privilege:** only `core:window:allow-start-dragging`,
  `allow-start-resize-dragging`, `allow-minimize`, `allow-toggle-maximize`,
  `allow-close` added to existing `core:default`; no fs/shell/network/plugin
  permissions; no new Rust commands; CSP unchanged; no secrets/local data in
  localStorage layout key (`tabular.layout` contains only size enum + boolean).
- **Tauri-only enforcement:** desktop window wrappers check `isTauriRuntime()`
  before `getCurrentWindow()`; callbacks catch errors; browser/PWA hosts never
  import/use capabilities at runtime; token auth unaffected; no schema/API
  changes.
- **Server/core:** untouched; auth/rate-limit/Origin guard/headers still pass
  existing 12 server tests; token key `tabular.authToken` separate from layout
  key.
- **Supply chain:** no new runtime or dev dependencies (`@tauri-apps/api/window`
  is part of existing `@tauri-apps/api`), Cargo.lock unchanged.

### Performance
- Layout read/write is one tiny JSON localStorage entry on layout change;
  validation O(1); effects only run on mount/layout change.
- ResizeObserver already existed for heatmap fitting; new frame state adds one
  onResized listener only in Tauri and cleans up on unmount. Resize handles
  only invoke native resizing on pointerdown. Window controls are plain SVG.
- Bundle: 88.90 KB gzip JS / 6.69 KB gzip CSS / 0.50 KB gzip HTML (budgets
  100/20 met). CSS frame uses single mask/drop-shadow, no animations; global
  reduced-motion rule disables existing hover transitions.
- Native window operations are async OS calls; helper failures swallowed.

### Architecture
- Layout preference is UI presentation state in a pure, tested feature module
  (localStorage), not forced into core/server/SQLite; ADR 0007 records why.
- Desktop frame is isolated: Tauri config/capabilities + Rust constants +
  `desktopWindow.ts` bridge + presentational `DesktopFrame` components + App
  composition; shared UI keeps browser/PWA behavior unchanged via
  `backend.mode === 'local'` and `html.desktop-shell`. No new Rust commands
  because Tauri 2 window API covers actions with narrow ACL permissions.
- Rollback separation: persistence and visual experiment independent commits;
  ADR 0008 documents revert path and Linux/Linux transparency caveat; ADR
  numbering continues (M4 sync now 0009).

### Accessibility/UX
- Custom titlebar is labelled region; drag zone decorative; window controls
  native labelled buttons with focus rings/hover contrast; window controls
  group labelled; resize handles invisible/untabbable; maximize↔restore label
  updates; fourth axe scan passes zero violations. Focus order: titlebar
  controls then header tabs/year/size/Today then heatmap/panel; existing
  keyboard/tooltip/roving tabindex behaviors unchanged.
- Visual: transparent 12 px margin with soft CSS drop shadow; 22 px rounded
  paper card; inset die-cut hairline ring; symmetrical 8 px punch-out side
  notches at titlebar seam; muted grip/title; understated controls; maximized
  edge-to-edge; theme matches existing green/paper palette. Browser/PWA keeps
  normal browser chrome (no duplicate titlebar).
- Trade-offs documented: Compact relaunch shrinks after first mount (brief);
  selection/year/tab/note state still resets; layout not synced; Linux
  transparency/drag-resize untested; PrintWindow screenshot composite due GDI
  alpha limitation.

### Maintainability
- Clear beginner-readable headers explain persistence defaults/fallback and
  frame geometry/why transparency/mask/fallback; constants synced and called
  out in comments; no dead code/TODOs; components separated (titlebar/resize
  handles vs window API wrappers vs App state).
- Tests: 109 across 11 files; new layoutPreference (3), DesktopFrame (3), App
  persistence (3) + desktop shell (1), fourth axe scan; existing 98 all still
  pass. Lint/typecheck/clippy/fmt clean. Real runtime verification steps
  recorded in ADR 0008/review/handoff (WebView2 remote debugging + WinAPI).
- Screenshots refreshed for the new frame (today-panel + compact-heatmap);
  scripts/temp artifacts kept outside repo; local DB cleaned after seeding.

### Docs/roadmap
- ADR 0007 (layout persistence) and ADR 0008 (custom widget frame) added;
  roadmap v0.7 records owner-directed M3.6 with checkpoint/rollback commits,
  approval log, and M4 sync ADR now 0009; README/ARCHITECTURE/UX/development/
  HANDOFF/verify-tabular updated for layout memory, frame visuals/interactions,
  new window logical sizes/content geometry, capability permissions, counts/
  sizes/hashes, verification evidence, and known gaps. Review dated
  2026-12-19 recorded.

## 4. Verification summary (final code, 2026-12-19)

| Check | Result |
| --- | --- |
| `npm run lint` / `typecheck` | Pass (0 errors/warnings) |
| `npm run test:ui` | **109 passed** / 11 files (heatmap 21, backend 10, httpBackend 8, ContributionHeatmap 12, layoutPreference 3, useDayNote 8, rollover 6, DesktopFrame 3, App 29, Root 5, axe 4); axe scans zero violations with color-contrast disabled |
| `npm run build:ui` | Pass; CSS 33.32 KB raw / **6.69 KB gzip**; JS 292.80 KB raw / **88.90 KB gzip**; HTML 0.99 KB / 0.50 KB gzip (budgets 100/20 met) |
| `cargo fmt --all --check` / `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **62 core + 5 desktop + 12 server** unit tests, **3 core doctests** |
| `npm run check` | Pass end-to-end after final code (UI → Rust) |
| Tauri `build --debug --no-bundle` | Pass with final embedded UI hashes `index-DIMzrzI_.css`, `index-Crb66uQX.js`; frameless transparent window config + capabilities validated |
| Live Tauri/WebView2 runtime via remote-debugging CDP | Initial window 1164×464, card 1140×440, titlebar 28, header 36, main 1104×340, 8 handles, transparent body computed, mask applied, drag region deep, layout written; Maximize → 1920×1040 work area, fills screen, `data-maximized=true`, handles 0, label Restore window; Restore → 1164×464; drag-region double-click maximize works; Minimize → WinAPI `IsIconic=true`/restored; Compact → 844×348, card 820×324, main 784×224, panel hidden, layout saved; relaunch with saved compact restores 844×348 compact; Large click → 1164×464 panel true; Close button exits process; console issues none |
| Layout persistence runtime | Compact click saved `{"heatmapSize":"compact","panelOpen":true}`; relaunch restored Compact window/size/panel state; Large click saved `{"heatmapSize":"large","panelOpen":true}` and restored panel/window/content geometry; clearing key + close works |
| Real desktop screenshots | Seeded throwaway local DB (Exercise 83% 40/48, Read 10 pages 69% 20/29) + final Tauri binary; `PrintWindow` captures of Large 1164×464 and Compact 844×348 composited over neutral gradient with rounded/notched clip → `docs/assets/today-panel.png`, `docs/assets/compact-heatmap.png`; seeded DB deleted afterwards |
| Owner playtest launch | Clean local DB (49 KB empty schema) + final binary launched (PID 14928) at 1164×464 Large/panel-open and **left running** for owner playtest |
| CI on GitHub | **Not run** |

**Not verified / known gaps:** native pointer drag-to-move on title rail and
drag-resizing via edge/corner handles not automated (component tests +
permissions + double-click drag-region runtime check; owner playtest covers);
actual desktop alpha show-through not screen-captured due foreground constraints
(PrintWindow shows transparent margins black; docs composites used; Tauri
`transparent:true` + transparent CSS verified via computed styles); Linux
frameless/transparent compositing and resize handles unverified; physical phone
PWA install/touch, HTTPS reverse-proxy Linux host, native screen-reader session,
`npm run dev:desktop` hot reload, cold/warm startup + idle memory/RSS budgets
still unverified; layout preference is per-device localStorage (not synced);
Compact/panel-hidden relaunch briefly starts at default window size then shrinks
after mount; desktop shell resized very small stacks/scolls via main overflow
but exhaustive tiny-window visual pass not done; M4 sync not started (ADR 0009
next).
