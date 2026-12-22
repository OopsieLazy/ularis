# Senior-developer review — v0.21.0 Share progress card

- **Date:** 2026-12-21
- **Scope:** lazy `ShareCardDialog` + pure `features/share/shareCard.ts`
  (original widget-layout SVG/standalone HTML progress card with optional
  display name/tagline/link), Settings menu item (desktop + browser/PWA), CSS
  preview/dialog styles, tests, version bump to 0.21.0, README/CHANGELOG/docs/
  roadmap updates (OpenCode future plan, Todoist competition/drawbacks, launch
  playbook, approved simple-improvements backlog).
- **Verdict:** **Approved for the verified scope.** The share card is
  privacy-safe, lazy-loaded (initial JS stays under 100 KB gzip), escaped, and
  tested. No backend/schema changes; data is read from the existing
  `getYearExport` + `listRoutineHeatmaps` path.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Privacy | A share card could leak task titles, task notes, daily notes, or routine names. | Builder uses only yearly stats, heatmap counts/schedule dots, routine count, and explicit optional display fields. Tests assert task title/notes/routine name strings are absent from SVG/HTML. |
| Injection / links | User text/links in SVG/HTML could inject markup or `javascript:` links. | All fields are single-line cleaned, length-bounded, and `escapeHtml`-escaped (including quotes). `sanitizeShareLink` allows only http/https (schemeless domains get `https://`); SVG shows link text without an anchor, HTML contains no scripts. Tests cover `<script>`, `&`, and `javascript:` rejection. |
| Bundle budget | Adding a dialog/builder could push initial JS over the 100 KB gzip budget (only ~0.40 KB headroom at v0.20). | Dialog + builder are a lazy chunk (`ShareCardDialog-D_k6BneQ.js` 3.86 KB gzip); initial JS is 99.74 KB gzip (~0.26 KB headroom); CSS 7.64 KB gzip / 20 KB. |
| UX / accessibility | New menu item/dialog must be keyboard/close friendly and consistent with other dialogs. | `Settings -> Share card` uses existing menu/menuitem pattern; dialog has `role=dialog`, `aria-modal`, labelled title, close button, preview `aria-label`, labelled inputs, existing backdrop/close behavior; App test opens/downloads/closes. |
| Correctness | Year filtering / streak math could diverge from heatmap semantics. | Stats filter to the viewed year's completed tasks; longest streak iterates `yearDates(year)` with completed-by-date; empty year returns zeroes; tests cover year filtering, 2-day streak, and empty year. |
| Packaging/versioning | Version/lockfile/CHANGELOG drift. | Root/workspace/Tauri/Cargo versions bumped to 0.21.0, package-lock/Cargo.lock synced, CHANGELOG 0.21.0 added; `npm run version:check` passes. |

## Verification evidence

- `npm run check:ui` (run before version bump docs; version check + Rust full
  `npm run check` run after bump — see HANDOFF): lint/typecheck clean; **141 UI
  tests across 15 files** (5 share-card builder tests + App share dialog test;
  includes 4 axe scans); build: initial JS **99.74 KB gzip** (`index-DcxAQQyY.js`,
  raw 328.26 KB), lazy `MoveTaskDialog-CR-WOY82.js` 1.02 KB, `TagsDialog-VwZvQzRq.js`
  3.16 KB, `ShareCardDialog-D_k6BneQ.js` 3.86 KB, CSS `index--nFnmEIH.css`
  7.64 KB gzip, HTML 0.50 KB.
- Rust unchanged functionally; version bump only (74 core + 13 desktop + 17
  server lib + 1 server main + 3 doctests green).
- No secrets/personal paths added; research/roadmap docs reference generic
  examples and sources only.

## Limits / follow-ups

- Share card is a downloadable SVG/standalone HTML page; there is no hosted
  public-card URL/accounts/static hub yet (future static app hub/browser-local
  PWA work).
- Generated SVG/HTML has not been pixel-reviewed in a browser or real desktop
  screenshot in this chunk; visual QA and optional PNG/social-OG sharing could
  follow.
- Local Windows/Linux release artifacts are rebuilt separately after the
  version bump; see HANDOFF for artifact state.
- OpenCode agent integration, other simple improvements (notes UI, reminders,
  IndexedDB/backup, etc.), static hub, and M6 remain future/approved work.
