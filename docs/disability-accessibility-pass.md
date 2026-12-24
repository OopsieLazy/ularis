# Disability accessibility pass — evidence (v0.32.0, 2026-12-23)

This pass is the owner-added **Disability accessibility pass** from the
2026-12-23 roadmap item. It is an assisted/automated accessibility pass plus
real-browser and WebView2 checks: it found and fixed real keyboard, focus,
forced-colors and target-size barriers. It does **not** replace a human session
with disabled participants or native screen-reader/switch/voice-control
hardware (see limits at the end).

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
