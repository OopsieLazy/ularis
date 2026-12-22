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
| Bundle budget | Adding a dialog/builder could push initial JS over the 100 KB gzip budget (only ~0.40 KB headroom at v0.20). | Dialog + builder are a lazy chunk (`ShareCardDialog-DCZuFsJx.js` 3.86 KB gzip); initial JS is 99.73 KB gzip (~0.27 KB headroom); CSS 7.64 KB gzip / 20 KB. |
| UX / accessibility | New menu item/dialog must be keyboard/close friendly and consistent with other dialogs. | `Settings -> Share card` uses existing menu/menuitem pattern; dialog has `role=dialog`, `aria-modal`, labelled title, close button, preview `aria-label`, labelled inputs, existing backdrop/close behavior; App test opens/downloads/closes. |
| Correctness | Year filtering / streak math could diverge from heatmap semantics. | Stats filter to the viewed year's completed tasks; longest streak iterates `yearDates(year)` with completed-by-date; empty year returns zeroes; tests cover year filtering, 2-day streak, and empty year. |
| Packaging/versioning | Version/lockfile/CHANGELOG drift. | Root/workspace/Tauri/Cargo versions bumped to 0.21.0, package-lock/Cargo.lock synced, CHANGELOG 0.21.0 added; `npm run version:check` passes. |

## Verification evidence

- `npm run check:ui` (run before version bump docs; version check + Rust full
  `npm run check` run after bump — see HANDOFF): lint/typecheck clean; **141 UI
  tests across 15 files** (5 share-card builder tests + App share dialog test;
  includes 4 axe scans); build: initial JS **99.73 KB gzip** (`index-BO6C75hN.js`,
  raw 328.26 KB), lazy `MoveTaskDialog-D7t00QNT.js` 1.02 KB, `TagsDialog-C14Ecjhe.js`
  3.16 KB, `ShareCardDialog-DCZuFsJx.js` 3.86 KB, CSS `index-CWXdQu1I.css`
  7.64 KB gzip, HTML 0.50 KB.
- Rust unchanged functionally; version bump only (74 core + 13 desktop + 17
  server lib + 1 server main + 3 doctests green); full `npm run check` exit 0
  on Windows and Linux WSL Ubuntu 24.04 (141 UI/15 files each).
- Release portable CDP runtime verification (PID 35584, stopped after test):
  Settings menu listed Phone access/Day tags/Sync/Download year overview/Share
  progress card; clicking Share card opened dialog `Share progress card` with
  SVG preview containing 2026; filling display name `Alex` updated the preview;
  Close removed the dialog; zero page exceptions. Screenshot visually reviewed;
  action buttons were moved above the preview after first screenshot showed
  them below the fold in the 444 px-high window.
- Rebuilt release artifacts: portable `release/Ularis/Ularis.exe` 16,794,112
  bytes SHA-256 `ffcecbc7...5f82` (SHA256SUMS 15/15 verified, FileVersion
  0.21.0); NSIS `Ularis_0.21.0_x64-setup.exe` 6,507,810 bytes SHA-256
  `e184761f...c218` (unsigned, old 0.20 removed); Linux WSL
  `Ularis_0.21.0_amd64.deb` 7,403,138 bytes SHA-256 `dcd61149...c4b3`,
  `Ularis_0.21.0_amd64.AppImage` 85,461,496 bytes SHA-256 `d7c1b550...9d36`
  in git-ignored `release/linux/` with SHA256SUMS; `.deb` launch smoke under
  Xvfb+openbox `Ularis` 1164x444 + 61,440-byte schema-v4 DB.
- No secrets/personal paths added; research/roadmap docs reference generic
  examples and sources only.

## Limits / follow-ups

- Share card is a downloadable SVG/standalone HTML page; there is no hosted
  public-card URL/accounts/static hub yet (future static app hub/browser-local
  PWA work).
- Visual QA was done in the release WebView2 window screenshot only; other
  browsers/responsive sizes and optional PNG/social-OG sharing could follow.
- v0.21.0 NSIS installer was rebuilt but not re-installed (silent
  install/upgrade/uninstall verified at v0.20.0); Linux real-compositor
  frameless/resize and clean-VM package install remain manual checks.
- OpenCode agent integration, other simple improvements (notes UI, reminders,
  IndexedDB/backup, etc.), static hub, and M6 remain future/approved work.
