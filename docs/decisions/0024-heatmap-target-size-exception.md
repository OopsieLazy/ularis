# ADR 0024 — Heatmap target-size exception + accessible alternatives

- **Status:** Accepted (2026-12-25, v0.38.0; owner answered "Documented
  exception + alternatives" during the Disability accessibility quick pass)
- **Deciders:** Owner (chose the exception and alternatives); Agent (quick
  pass audit, implementation of related fixes)
- **Related:** ADR 0020 (Disability accessibility pass fixes), ADR 0021
  (waiting-on metadata), `docs/disability-accessibility-pass.md`,
  `docs/ux.md`, `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`

## Context

Ularis's hero is the GitHub-style contribution heatmap: a full year fits in
the card at 10–24 px cells depending on Large auto-fit/Compact and viewport.
Automated plus live checks in v0.32.0 fixed all non-heatmap controls to at
least 24 px, but the dense calendar cells still fall below the WCAG 2.2 AA
2.5.8 target-size minimum (24 × 24 px), and the spacing exception is not met
in the dense calendar.

The owner-added **Disability accessibility pass** left this as an explicit
owner decision before v1, alongside the human disabled-user / native
assistive-technology session. On 2026-12-24/25 the owner chose:

> **Documented exception + alternatives** — keep the dense hero heatmap as-is;
> rely on 24 px controls, keyboard roving focus, day detail, and the quick-add
> date field as alternatives; record 2.5.8 as a known limit.

## Decision

1. **Keep the dense heatmap cells (10–24 px).** The calendar remains the
   product's primary visual overview at its current density and window
   geometry. No mandatory 24 px grid or layout redesign is introduced.
2. **Maintain the documented alternatives.** Keyboard users get roving
   tabindex with arrow-key day movement and Home/End, Enter/Space opens the
   focused day, and every day has a full accessible name. Any day can also be
   reached through the day detail panel and the labelled **Day** date field in
   quick-add. All non-heatmap controls meet the 24 px target minimum on desktop
   and larger touch sizes under `(pointer: coarse)`.
3. **Record the limit honestly.** The heatmap grid is documented as a known
   WCAG 2.2 2.5.8 exception/limit in `docs/ux.md`,
   `docs/disability-accessibility-pass.md`, README/HANDOFF, and the v1
   known-issues list. Do not claim strict 2.5.8 conformance for the heatmap.
4. **Revisit only on owner request.** Adding a spacious 24 px mode, making the
   grid always 24 px, or replacing cell clicks with a non-interactive grid +
   separate 24 px picker remains a future design option, not approved work.
5. **Keep the rest of the quick pass moving.** v0.38.0 fixes concrete
   barriers found in the quick pass: 24 px weekday picker/Undo/routine
   confirmation targets, inline edit/delete/Undo/routine focus return,
   completed-task title contrast on hover/focus, modal trigger capture,
   gate status/focus, Always on top checkbox semantics, share preview image
   role, and quick-add live confirmation.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Documented exception + existing alternatives (chosen) | Preserves the hero calendar density/window; zero new layout or bundle cost; honest known limit; alternatives already tested | Heatmap cells remain below strict WCAG 2.2 2.5.8 | Owner chose this balance for v1; alternatives and non-heatmap targets are verified |
| Optional spacious 24 px mode | Could satisfy 2.5.8 when enabled; keeps compact default | New layout/mode, scroll/window behavior, more UI and tests; still not default 2.5.8 unless forced | Larger design change; owner did not approve now |
| Always 24 px grid | Strict target size everywhere | Changes the hero density/year-in-card layout, likely requires horizontal scroll or larger window | Conflicts with product/desktop geometry |
| Non-interactive grid + 24 px day picker | Makes all pointer targets meet 24 px | Removes direct heatmap click/exploration; significant UX change | Bigger redesign; defer unless revisited |

## Consequences

- **Positive:** The dense heatmap remains; all other controls stay ≥24 px;
  keyboard/day-panel/date-field alternatives are documented and verified;
  the owner decision is recorded instead of silently claiming conformance.
- **Limits:** Heatmap cells (10–24 px) remain a known WCAG 2.2 2.5.8
  limitation; real human disabled-user/native screen-reader/switch/voice/phone
  sessions remain open (the owner-guided live Narrator/keyboard session was
  deferred to daytime during this pass).
- **Verification:** See `docs/disability-accessibility-pass.md` v0.38 section
  and `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`:
  live target audit 0 non-heatmap failures, axe 0 violations, keyboard focus
  returns verified, static/hosted/desktop smokes passed.
