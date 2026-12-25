# ADR 0020 — Disability accessibility pass fixes (modal focus, forced colors, targets)

- **Status:** Accepted and implemented for the assisted/automated portion
  (v0.32.0, 2026-12-23). Human disabled-user / native screen-reader validation
  remains an open roadmap item.
- **Deciders:** Owner (added **Disability accessibility pass** to the roadmap
  on 2026-12-23 and asked to continue to the next item); Agent (audit, fixes,
  evidence)
- **Related:** owner-added roadmap item, v0.30.0 performance/a11y evidence,
  v0.31.0 browser-local static PWA, `docs/disability-accessibility-pass.md`,
  review `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`

## Context

The existing automated axe scans and live release audits passed with zero
violations, and the heatmap already had keyboard roving focus, accessible day
labels, reduced-motion CSS and measured contrast. The owner asked for a
**Disability accessibility pass** beyond automated checks. An assisted live
audit (real Chrome + release WebView2 via CDP accessibility tree, keyboard
events, forced-colors/reduced-motion emulation, 320 px reflow and target-size
measurement) found concrete barriers that axe alone missed:

1. Modal dialogs (`Backup`, `Move task`, `Share card`, `Shortcuts`, `Tags`,
   `Phone host`, `Sync`) declared `role="dialog" aria-modal="true"` but did
   not trap Tab, did not close on Escape (except Shortcuts via App global), and
   did not reliably focus-inside/restore-focus. Backup opened with focus on
   `BODY`; Tab escaped behind it.
2. `forced-colors: active` collapsed the green heatmap/routine squares to one
   system background, losing the intensity/state visual encoding, and inputs
   using `outline:none` + box-shadow lost focus indication.
3. Three non-heatmap desktop targets were under the WCAG 2.2 AA 2.5.8 minimum
   of 24 px: quick-add date 23 px high, task title 20.9 px, checkbox hit area
   16 px (heatmap cells are a separate dense-grid decision).
4. `aria-controls` pointed at IDs absent while collapsible menus/panels were
   not rendered (Settings menu closed, inactive tab panel), producing an axe
   `aria-valid-attr-value` incomplete finding.

## Decision

1. **Shared modal focus contract.** Add
   `apps/ui/src/features/a11y/modalFocus.ts` with `useModalFocus` used by all
   dialogs: focus inside on open (dialog container or autofocus/first
   focusable), Trap Tab/Shift+Tab, close on Escape unless the dialog is busy,
   and restore focus to the prior trigger (falling back to a sensible control
   such as `.settings-toggle` / `.quick-add-input` when the trigger disappears).
   All dialog sections receive `tabIndex={-1}` and refs. Busy dialogs keep
   their existing disabled close behavior.
2. **Forced-colors support.** Add scoped `@media (forced-colors: active)`
   rules: system `Highlight` focus outlines for keyboard/input focus;
   heatmap/legend levels 0–4 use `Canvas`/`CanvasText` mixes at 0/24/46/70/100%
   so intensity remains readable without colour; schedule markers use
   `Highlight`/`Canvas` plus dashed upcoming style; routine states use
   fill/border/outline differences.
3. **24 px targets for non-heatmap controls.** Quick-add date 24 px high,
   task title `min-height:24px`, and task checkbox visual 16 px inside a
   24×24 `<label class="task-checkbox-hit">` hit target. **Heatmap grid cells
   remain 10–24 px** by product design; keyboard roving focus, full day labels,
   tooltip, day detail and the quick-add Day field are the non-pointer
   alternatives. Strict WCAG 2.2 2.5.8 conformance for the dense grid is left
   as an explicit owner decision / known limit, not silently claimed passed.
4. **Valid ARIA references.** Emit `aria-controls` only when the target
   element exists (Settings menu open; active tab panel).
5. **TagsDialog labelling.** Tag list gets `role="group"`; per-row label and
   delete controls include the tag label in their accessible names; the date
   input keeps the stable `Tag day` label used by tests.
6. **Evidence + limits.** Record the assisted/automated pass in
   `docs/disability-accessibility-pass.md` and the v0.32 review. Keep the
   owner-added Disability accessibility pass unchecked / marked partially
   complete pending human disabled participants, native screen-reader
   (NVDA/JAWS/Narrator/VoiceOver/TalkBack), switch/voice-control and
   real-device testing.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Shared focus hook + forced-colors + 24 px non-heatmap targets (chosen) | Fixes concrete barriers without new dependencies; keeps bundle within budget; reusable across future dialogs | Adds small hook/CSS and needs per-dialog wiring; heatmap cells remain dense | Best balance for the current architecture |
| Rewrite every dialog separately with per-component focus code | No shared abstraction | Duplication and regression risk when dialogs are added/changed | Reuse one tested hook |
| Expand heatmap cells to 24 px or add a separate large day picker now | Could satisfy WCAG 2.2 2.5.8 target-size fully | Changes the hero calendar density/window/layout and needs owner design decision; existing keyboard/day-detail alternatives already work | Defer as explicit owner decision/known limit |
| Only document findings without code changes | No risk | Leaves real keyboard/screen-reader/high-contrast failures (dialogs, forced colors, small controls) | Violates accessibility-by-default and honest fix expectation |

## Consequences

- **Positive:** keyboard/screen-reader users can operate every modal reliably;
  Escape/focus restore is consistent; forced-colors users retain heat/intensity
  and routine-state distinctions; non-heatmap controls meet 24 px targets;
  ARIA references are valid; tests cover the hook and Backup integration.
- **Trade-offs / limits:** initial JS grew ~0.59 KB (98.92 KB Vite / 97.76 KB
  check; still under 100 KB) and CSS ~0.30 KB (8.31 KB Vite / 8.24 KB check; still
  under 20 KB). Heatmap cell target-size remains a known WCAG 2.2 2.5.8
  limitation. Real disabled-user screen-reader/switch/voice testing is still
  required before the owner-added Disability accessibility pass is complete.
- **Follow-ups:** complete human/native screen-reader pass; consider a larger
  day-picker/focus target if strict 2.5.8 is required; audit Firefox/Safari/
  mobile screen readers; seeded forced-colors capture for routine grids.

## Update (2026-12-25, v0.38.0)

The owner chose **documented exception + alternatives** for heatmap targets
(10–24 px below WCAG 2.2 2.5.8) — recorded in ADR 0024. A quick
assisted/native pass while the live owner Narrator session was deferred to
daytime fixed additional concrete barriers: weekday/Undo/routine-confirm
targets, completed-task contrast on hover/focus tint, inline task/routine
focus return, delete/Undo/restore focus, modal trigger capture
(`data-autofocus`), gate status/focus/description, Always on top
`menuitemcheckbox` semantics, Share preview `role="img"`, and quick-add live
announcement. See `docs/disability-accessibility-pass.md` v0.38 section and
review `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`. The
human live owner session and external disabled-user/native assistive-tech
testing remain open.
