# Senior-developer review — v0.32.0 Disability accessibility pass (assisted/automated portion)

- **Date:** 2026-12-23
- **Scope:** owner-added **Disability accessibility pass** — assisted live audit
  + fixes: shared modal focus contract across Backup/Move/Share/Shortcuts/Tags/
  Phone host/Sync dialogs; forced-colors CSS for heatmap, schedule markers,
  routine states and focus indicators; 24 px hit targets for non-heatmap
  controls; conditional `aria-controls`; TagsDialog labels; evidence/tests/docs.
- **Related:** ADR 0020, `docs/disability-accessibility-pass.md`,
  `docs/decisions/0019-browser-local-static-pwa.md`, `docs/HANDOFF.md`
- **Verdict:** **Accepted for the assisted/automated scope.** Real keyboard,
  focus, high-contrast and target-size barriers were fixed and verified in
  Chrome and the release WebView2 app. The human disabled-user / native
  screen-reader session remains open and is clearly tracked, not claimed done.

## Findings / resolutions

| Area | Risk / baseline issue | Resolution |
| --- | --- | --- |
| Modal focus | `role="dialog" aria-modal="true"` without focus trap/Escape/restore is misleading to screen-reader/keyboard users. Baseline Chrome test: Backup opened with focus on `BODY`, Escape left it open, Tab escaped behind it. | `useModalFocus` hook focuses dialog content, traps Tab/Shift+Tab, closes on Escape unless busy, restores focus to trigger or fallback (`Settings`/quick-add). Wired to all six lazy/inline dialogs; live verification in Chrome and WebView2: focus inside Backup, Tab wraps, Escape closes and focus returns to Settings. |
| Forced colors | High-contrast users lost heatmap intensity/routine-state encoding and focus outlines on inputs styled with `outline:none`/box-shadow. | Scoped forced-colors CSS uses `Highlight` focus outlines, `Canvas`/`CanvasText` mixed levels 0–4, distinct schedule markers and routine borders/fills. WebView2 computed legend colors are five distinct grayscale values; capture `docs/assets/forced-colors-v0.32.png` reviewed. |
| Target size | Quick-add date 23 px, task title 20.9 px, checkbox hit area 16 px (below WCAG 2.2 2.5.8 24 px minimum). | Date 24 px, title min-height 24 px, checkbox visual 16 px in 24×24 label hit target. Live target audit finds no non-heatmap controls <24 px. Heatmap cells remain 10–24 px by design and are documented as a known WCAG 2.2 limitation/owner decision rather than overclaimed. |
| ARIA / labels | `aria-controls` referenced absent menu/tab-panel IDs; TagsDialog rows had duplicate generic names and `aria-label` on a plain div. | `aria-controls` only emitted when target exists; tag list `role="group"`, row names include tag label; stable `Tag day` kept. Axe `aria-valid-attr-value` incomplete cleared. |
| Bundle/perf | New hook/CSS could breach 100 KB JS / 20 KB CSS budgets or add runtime cost. | No new dependency. Initial JS **98.92 KB Vite / 97.76 KB check** (2.24 KB check headroom), CSS **8.31 / 8.24 KB** (11.76 KB headroom); `check:bundle` PASS. Hook uses one document keydown listener per open dialog only; no background listeners. |
| Tests | Dialog wiring could silently regress or break busy/disabled close behavior. | New `modalFocus.test.tsx` (4: focus/trap/restore, empty dialog container, removed trigger fallback, busy Escape ignored) + `a11y.test.tsx` Backup integration (+1) => **168 UI tests / 18 files**. Full `npm run check` exit 0 at 0.32.0 (Rust unchanged 77 core + 2 `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests). |
| Docs/claims | Accessibility pass could be overstated as complete or a 100% WCAG audit despite no disabled participants/native screen reader. | `docs/disability-accessibility-pass.md`, ADR 0020 and review explicitly separate assisted/automated evidence from remaining human/native screen-reader, switch/voice, Firefox/Safari/mobile and heatmap target-size limits; roadmap/HANDOFF keep human portion open. |

## Verification evidence

- **Chrome static (`apps/ui/dist`, browser-local mode):**
  - axe-core 4.14.1 tags `wcag2a/2aa/21a/21aa/22aa`: **0 violations**, 29 passes.
    Incomplete manual-review: 2 layered-background color-contrast heuristics
    (token ratios measured separately), 1 label-name heuristic, 365 heatmap
    target-size nodes (known dense grid limit).
  - AX tree: 562 nodes, **384 interactive** (380 button / 2 tab / 1 textbox /
    1 checkbox), **0 empty interactive names**.
  - Reflow 320×640 CSS px: `innerWidth=320`, `clientWidth=305`,
    `scrollWidth=305`, no page overflow outside internal heatmap scroll.
  - Reduced motion: `matches:true`, cell transition/animation `1e-05s`.
  - Forced colors: `matches:true`; legend backgrounds distinct: `rgb(0,0,0)`,
    `color(srgb 0.24 0.24 0.24)`, `color(srgb 0.46 0.46 0.46)`,
    `color(srgb 0.7 0.7 0.7)`, `rgb(255,255,255)`; capture reviewed.
  - Targets after fix: quick-add date 24, task title 24, checkbox 16 px visual
    inside 24×24 label; no non-heatmap control under 24 px.
- **Release desktop WebView2 0.32.0 (CDP, clean temp appdata backed up/restored):**
  - title `Ularis — daily consistency tracker`, no mode badge.
  - Backup dialog opens with focus inside dialog container; Escape closes and
    returns focus to Settings; forced-colors legend matches five distinct
    grayscale values; zero browser exceptions.
  - axe-core 0 violations on Overview empty (26 passes), Backup dialog (26),
    and Tasks empty after transition settles (24). (Measuring during the
    120 ms tab color transition can catch blended intermediate colors; wait
    for transition before auditing.)
- **Artifacts:** portable `release/Ularis/Ularis.exe` **16,985,600 bytes**
  SHA-256 `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896`
  (`SHA256SUMS.txt` 19/19, FileVersion/ProductVersion 0.32.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes**
  SHA-256 `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c`
  (unsigned; old 0.31 removed); `release:verify` passed after
  `clean:debug` freed **6.50 GB**; Linux v0.32 not rebuilt (WSL removed;
  v0.24 manifest 2/2 with expected note). Clean v0.32.0 release left running
  for owner playtest as PID **36048**.

## Limits / follow-ups

- The human **Disability accessibility pass** remains open: disabled
  participants, real NVDA/JAWS/Narrator/VoiceOver/TalkBack, switch/voice
  control, and real phone hardware were not available in this environment.
- Heatmap cells remain 10–24 px (WCAG 2.2 2.5.8 target-size limitation); an
  owner decision on a larger calendar/day-picker is required for strict
  conformance.
- Firefox/Safari/macOS and real iOS/Android screen readers are untested;
  forced-colors capture was not separately repeated with a seeded routine
  grid (CSS state rules exist).
- All other v0.31/v0.30 limits remain: browser-local data per profile/origin,
  no browser-to-server sync, Linux desktop/clean-VM checks pending, NSIS
  unsigned, native-mobile decision.
