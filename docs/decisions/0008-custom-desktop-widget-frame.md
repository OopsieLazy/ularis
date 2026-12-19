# ADR 0008 — Frameless rounded desktop widget frame with custom title rail and punch-out border

- **Status:** Accepted and implemented (2026-12-19), owner-directed experiment
  (committed separately from the layout-persistence checkpoint)
- **Deciders:** Owner (asked for "a better OS taskbar … stylized for the rounded
  widget look, like the border of a punch out card" and chose the custom
  frameless widget frame + notched outer frame in clarification); Agent (window
  geometry, CSS mask/border treatment, titlebar/resize implementation)
- **Related:** `docs/roadmap.md` M3.6, ADR 0007 (layout persistence), ADR 0006
  (Large/Compact sizing), ADR 0002/0003 (window sizes/panel),
  `apps/desktop/src-tauri/tauri.conf.json`,
  `apps/desktop/src-tauri/capabilities/default.json`,
  `apps/desktop/src-tauri/src/lib.rs`, `apps/ui/src/data/desktopWindow.ts`,
  `apps/ui/src/features/window/DesktopFrame.tsx`, `apps/ui/src/App.tsx`,
  `apps/ui/src/styles.css`

## Context

The owner said the current build works well and requested:

> "Include a better OS taskbar, as in stylized for the rounded widget look, like
> the border of a punch out card but before proceeding with this part save a
> commit to return to incase build not to desire."

They asked for a checkpoint commit before the visual experiment so it can be
reverted if not desired. Focused questions clarified:

1. **"OS taskbar"** meant a **custom desktop window frame** — replace the native
   Tauri title bar with a frameless rounded widget window, transparent rounded
   outer card, custom draggable title row with minimize/maximize/close, and a
   punch-out-card border treatment. Browser/PWA headers stay unchanged.
2. **Punch-out border style:** **notched outer frame** — rounded outer widget
   card with inset border/shadow plus a subtle notch/cutout accent along the
   frame edge in the existing low-contrast green/paper palette.

The existing desktop window uses native OS decorations at inner size 1140 × 420
(open panel) / 820 × 304 (compact) with a custom Today/size toggle already
inside the UI. Removing native decorations/platform chrome is a Tauri config,
permission, and cross-platform visual decision, so it is recorded here as its
own ADR. To keep rollback easy, implementation landed in a separate commit
after the layout-persistence checkpoint (`9495760`), with the previously
approved M3.5 state at `4a4ed76`.

## Decision

### 1. Window configuration and geometry

- `tauri.conf.json` main window: `decorations: false`, `transparent: true`,
  `shadow: false`, logical `width: 1164`, `height: 464`, `minWidth: 384`,
  `minHeight: 344`. The native title bar is gone; the transparent window lets
  the rounded card and its side notches show the desktop behind them.
- Rust window-size constants stay in sync:
  `WINDOW_WITH_PANEL = (1164.0, 464.0)`, `WINDOW_COMPACT = (844.0, 348.0)`.
- **Preserve approved content geometry:** a 12 px transparent shadow margin on
  all sides plus a 28 px custom title rail are added around the existing app
  layout so the working area inside remains equivalent to old 1140 × 420
  (panel open) / 820 × 304 (compact) windows:
  - desktop shell card = window − 24 px margin: 1140 × 440 (open panel, includes
    28 px titlebar + 10 px gap + 36 px header + 10 px gap + 340 px main + 16 px
    bottom padding = 440) or 820 × 324 (compact → main 224 px);
  - content width: window − 24 px margin − 36 px card padding = 1104 px (open) /
    784 px (compact), matching the prior widths;
  - min window 384 × 344 preserves the old 360 × 300 content floor.
- Window sizes are still defined in two places (`WINDOW_*` in `lib.rs` and
  `tauri.conf.json` defaults); update both together. Browser/PWA layout and
  screenshots keep their existing viewport sizes and `.app`/`.app-header`
  styling — custom chrome classes only activate under `html.desktop-shell` and
  when `backend.mode === 'local'` (Tauri).

### 2. Custom title rail and window controls (Tauri desktop only)

- `DesktopTitlebar` (28 px high, full-bleed of card, `z-index: 20`,
  `role="region" aria-label="Window title bar"`) contains:
  - a decorative drag zone (`data-tauri-drag-region="deep"`, `aria-hidden="true"`)
    with a low-contrast 6-dot grip and muted "Tabular" label. Tauri's built-in
    drag script handles dragging and double-click maximize for the drag zone;
    interactive controls live outside it so they are never intercepted;
  - `role="group" aria-label="Window controls"` with three 25 × 22 rounded icon
    buttons: **Minimize window**, **Maximize window** (switches to **Restore
    window** when maximized), and **Close window** (soft red `--danger` hover).
    Buttons have visible `:focus-visible` rings, explicit `aria-label`/`title`,
    and no extra tab stops outside the normal button order.
- `desktopWindow.ts` wraps `@tauri-apps/api/window` helpers
  (`minimize`, `toggleMaximize` + `isMaximized`, `close`,
  `startResizeDragging`, `onResized` subscription). Every helper is a no-op
  outside Tauri and catches errors so window-control hiccups never crash the
  React app.
- `App` subscribes to maximize state only when `isDesktopShell`, updates the
  maximize/restore icon label, sets `data-maximized="true"` on the stage/card,
  and passes handlers to the titlebar; `main.tsx` adds `html.desktop-shell`
  synchronously in Tauri before React paints to avoid a page-background flash.
- **Capabilities:** `capabilities/default.json` keeps `core:default` and adds
  only `core:window:allow-start-dragging`,
  `core:window:allow-start-resize-dragging`, `core:window:allow-minimize`,
  `core:window:allow-toggle-maximize`, and `core:window:allow-close`. No
  filesystem, shell, network, or plugin permissions are added; CSP is
  unchanged; no new Rust commands are needed.

### 3. Frameless resizing

- `DesktopResizeHandles` renders eight invisible, decorative (`aria-hidden`)
  hit targets inside the rounded card: 4 px strips on edges, 8 px corners,
  absolute `z-index: 40`. Left-button `mousedown` calls
  `startResizeDragging(direction)` through the helper; handles are removed when
  maximized. They are pointer-only (standard OS window resizing is pointer
  based); keyboard users keep the accessible maximize/restore, minimize, and
  close buttons plus OS window shortcuts.
- Titlebar controls have 12 px right padding so the close button never overlaps
  the top-right 8 px resize handle.

### 4. Rounded widget card, inset ring, and punch-out notches

Scoped to `html.desktop-shell` + `.desktop-stage` / `.app.app--desktop`:

- `html.desktop-shell`/`body`/`#root` become transparent with `overflow: hidden`;
  `.desktop-stage` fills the viewport, supplies a 12 px transparent shadow margin
  and applies CSS `filter: drop-shadow(0 10px 22px rgb(23 36 28 / 24%))` +
  tight shadow.
- `.app.app--desktop` becomes the floating paper card: `border-radius: 22px`,
  paper radial/linear gradient background, `overflow: hidden`,
  `isolation: isolate`, and a 1 px outer ring drawn as `inset box-shadow`
  (`inset 0 0 0 1px #c7d5c9`) rather than a layout-consuming border so content
  geometry stays exact.
- **Punch-out notches:** CSS `mask-image` combines two radial-gradient circles
  (8 px radius centered at the left/right edges at `y = 34px`, the titlebar seam
  between the 28 px rail and the 10 px gap before the header) with a full opaque
  layer using `mask-composite: intersect` (plus `-webkit-` equivalents). Only the
  two semicircular notches are cut out of the card; the transparent window shows
  the desktop through them. Browser fallback: if `mask-composite` is
  unsupported, the union fallback leaves the card visible without cutouts rather
  than hiding content.
- **Inset card border:** `.app--desktop::after` draws a 1 px hairline border
  inset 5 px with radius `calc(22px - 5px)` plus a subtle white top highlight;
  because it is a child of the masked card, the notches clip this line too,
  giving the die-cut border look. `pointer-events: none`.
- **Maximized state:** `data-maximized="true"` removes margin/padding, CSS
  radius, mask, shadow, and inset border so the app fills the monitor work area
  edge-to-edge; resize handles are not rendered.
- **Desktop-shell flex fixes:** because the custom-framed desktop window is a
  fixed-size card (not a scrolling web page), `.app.app--desktop .app-main`,
  `.tab-panel`, and `.workspace` keep `flex: 1; min-height: 0` with main
  `overflow-y: auto`, overriding the ≤920 px browser stacking rule that made
  the compact window's card stop short of the bottom. (Caught by real runtime
  geometry: main was 170 px instead of 224 px before the fix.)
- **Accessibility:** drag zone decorative/`aria-hidden`; titlebar is a labelled
  region (axe required landing landmarks for the window-controls group, fixed
  with `role="region" aria-label="Window title bar"`); window controls have
  explicit labels, visible focus rings, hover states using existing contrast
  tokens (muted on paper, `--danger` on `#fdf1ef` close hover); no new movement
  beyond existing global reduced-motion handling. Added a fourth axe scan for
  the desktop frame (zero violations with color-contrast disabled in jsdom).

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| What "OS taskbar" means | Custom frameless desktop window frame + title rail | In-app bottom dock/taskbar; native taskbar/icon-only change | Owner confirmed custom window frame matches "rounded widget look" and punch-out border |
| Frame/notch treatment | Rounded transparent card + inset hairline + semicircular side notches via CSS mask | Rounded frame only (no literal notches); in-app card borders only | Owner chose notched outer frame; side notches at titlebar seam read as punch-card/die-cut outline without cluttering controls |
| Window shadow | CSS filter drop-shadow on transparent stage; Tauri `shadow: false` | Native undecorated shadow (`shadow: true`) | Native undecorated Windows shadow adds a 1px white border and can conflict with rounded/notched transparency; CSS shadow follows the masked silhouette |
| Window sizes | Enlarge logical window to 1164×464 / 844×348 so inner content stays 1140×420 / 820×304 | Keep 1140×420 and let titlebar/margins shrink content | Preserves approved content layout and heatmap/Daily panel room; constants/config updated together |
| Window API access | JS `@tauri-apps/api/window` wrappers + five explicit window permissions | Custom Rust commands for min/max/close/drag/resize | Standard Tauri API already exposes everything; smallest new code, capability list documents the narrow actions; helper no-ops outside Tauri |
| Drag implementation | Tauri `data-tauri-drag-region="deep"` built-in | Custom mousedown handler invoking startDragging | Built-in handles drag + double-click maximize consistently across platforms and skips clickable controls automatically |
| Resize on frameless window | Explicit 8 pointer handles calling `startResizeDragging` | Rely on OS undecorated native edges | Frameless window edge resizing is not reliable cross-platform; explicit handles preserve resizability with the rounded transparent frame |
| Backward compatibility | Desktop-only classes conditional on `backend.mode==='local'` + `html.desktop-shell`; browser/PWA untouched | Apply rounded frame to browser too | Browser/PWA already have OS/browser chrome; owner scope was desktop window frame, and PWA screenshots/layout should remain stable |

## Consequences

**Positive**

- Desktop app now reads as a cohesive rounded floating widget: subtle drag rail
  with grip/title and integrated minimize/maximize-restore/close, soft shadow,
  paper card, inset die-cut hairline, and two symmetrical punch-out side notches
  showing the desktop behind them.
- Maximize/restore, minimize, close, drag-region double-click maximize, Compact
  window resizing, and persisted-layout relaunch were verified on the real
  Tauri/WebView2 runtime via remote debugging CDP + WinAPI; exact content
  geometry (main 1104×340 open / 784×224 compact) preserved.
- Browser/PWA/HTTP/token-gate UI is untouched; existing tests and responsive
  behavior remain valid. Capability additions are limited to five window
  actions with no new Rust commands/plugins/network surface.
- Rollback is straightforward: layout persistence is `9495760`; the visual
  frame experiment is the separate `4b356d7` commit (revert it to return to the
  prior native-titlebar build while keeping persisted layout state).
- Desktop frame gets its own axe scan; build remains within budgets at
  88.90 KB gzip JS / 6.69 KB gzip CSS (budgets 100 KB / 20 KB).

**Negative / trade-offs / known limits**

- `@tauri-apps/api/window` plus frame/resize wiring increased the shared bundle
  from ~83.9 KB to **88.90 KB gzip JS** (still under the 100 KB budget, ~11 KB
  headroom remaining for M4 sync); CSS is 6.69 KB gzip (≤20 KB). Monitor in
  M5/M6.
- Windows-first verification: maximize/minimize/close/drag double-click were
  exercised on Windows 11 + WebView2. Linux transparent-window compositing,
  frameless resize handles, and shadow behavior are unverified (Linux runtime
  remains an M5/M6 gap); if a Linux compositor cannot do transparent windows,
  the card could show an opaque background around its rounded corners.
- Native pointer drag-to-move on the title rail and drag-resizing via edge/corner
  handles were not automated with physical mouse input; component tests cover
  callbacks, permissions were added, double-click maximize was verified via
  synthetic CDP mouse events, and owner playtest covers dragging/resizing.
- Actual desktop alpha transparency is hard to prove in GDI `PrintWindow`
  captures (transparent margins appear black); docs screenshots were composited
  over a neutral gradient + clipped rounded/notched card path. The live window
  uses Tauri `transparent: true` + transparent CSS backgrounds; owner sees the
  real desktop show-through in the running app.
- Window logical sizes changed (1164×464 open / 844×348 compact; min 384×344)
  to keep content area unchanged; docs/constants/config were updated together.
  On maximized state the custom frame becomes edge-to-edge without notches.
- The title rail adds 28 px of chrome inside the card, compensated by window
  size; content working area is unchanged but total card is 20 px taller than
  the old `.app` box.
- Rounded corners/mask rely on modern CSS (`mask-composite: intersect`); where
  unsupported the card still renders with its rounded/inset/ring styling but the
  side notches are not cut out.
- The custom frame is desktop-only; the PWA gets browser chrome instead (by
  design).

**Follow-ups**

- Owner visual sign-off on the running app; if not desired, revert `4b356d7`
  (frame code/tests/config) and optionally this ADR/related docs. Persistence
  `9495760` remains independently useful.
- M5/M6: evaluate native drag/resize on Linux, bundle-budget headroom, and
  whether to read persisted layout in Rust before window creation to avoid the
  brief relaunch shrink for Compact/panel-hidden.
- M4 sync's future ADR is now **0009** (0006 sizing, 0007 layout persistence,
  0008 desktop frame).

## Verification

- Rust/desktop: `cargo fmt --all --check`, `cargo clippy --workspace
  --all-targets -- -D warnings`, `cargo test --workspace` all pass (62 core +
  5 desktop + 12 server, 3 core doctests). Tauri `build --debug --no-bundle`
  passes with final UI hashes `index-DIMzrzI_.css`, `index-Crb66uQX.js`; config
  with `decorations:false`, `transparent:true`, `shadow:false`, sizes and the
  five capability permissions compiles/validates.
- UI: `npm run lint`, `npm run typecheck`, `npm run test:ui` — **109 tests across
  11 files** (heatmap 21, backend 10, httpBackend 8, heatmap component 12,
  layoutPreference 3, useDayNote 8, rollover 6, DesktopFrame 3, App 29, Root 5,
  axe 4; 4 axe scans zero violations with color-contrast disabled in jsdom).
  `npm run build:ui`: JS 292.80 KB raw / **88.90 KB gzip**, CSS 33.32 KB raw /
  **6.69 KB gzip**, HTML 0.99 KB /**0.50 KB gzip** (budgets met). `npm run check`
  passed end-to-end.
- New tests: `DesktopFrame.test.tsx` (3: titlebar drag region/aria/handlers,
  maximize↔restore label, 8 decorative handles + left-click only + disabled);
  App desktop-shell test (titlebar/stage/handles present only for local backend,
  class toggling, controls present/no-op outside Tauri, header still works);
  App layout/persistence tests and layoutPreference tests as ADR 0007; desktop
  frame axe scan added to `a11y.test.tsx` (caught/fixed missing landmark via
  `role="region"`). Component test count includes existing suite totals above.
- **Live real Tauri runtime** (debug binary + `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=
  --remote-debugging-port=9223`, CDP against actual WebView2 page): initial
  1164×464, app card 12,12 1140×440, titlebar 28 high, header 36, main
  1104×340, 8 resize handles, `html.desktop-shell` true, body background
  transparent, mask-image radial-gradient applied, drag region `deep`, layout
  value written; maximize button click → inner/outer 1920×1040 (screen work area
  1920×1040), app fills, `data-maximized=true`, handles 0, label "Restore
  window"; restore click → 1164×464 restored; double-click drag region via
  `Input.dispatchMouseEvent` → maximizes; minimize → WinAPI `IsIconic=true`
  (restored via ShowWindow); Compact click → 844×348, app 820×324, main
  784×224, compact grid, panel hidden, handles 8, layout compact/panelOpen true;
  kill/relaunch with persisted compact → restores 844×348 compact panel hidden;
  Large click → 1164×464 panel visible main 1104×340; Close button click →
  process exits to 0; console issues none.
- Real desktop seeded screenshot (`docs/assets/today-panel.png`) and Compact
  screenshot (`docs/assets/compact-heatmap.png`) captured via `PrintWindow` on
  the `Tauri Window` class from the final seed (2026-12-19 Exercise 83% 40/48,
  Read 10 pages 69% 20/29) then composited over a neutral gradient + rounded/
  notched clip to represent transparent margins/shadow in documentation;
  seeded DB deleted; final clean binary launched (PID 14928) at 1164×464 with
  empty DB and left running for owner playtest.
