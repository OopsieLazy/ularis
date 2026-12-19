# Senior-developer review — M3.8 exports, unique URL path hosting & portable Windows folder

- **Date:** 2026-12-19
- **Reviewer perspective:** Senior developer reviewing owner-directed M3.8
  exports plus the v0.11 deployment/packaging follow-up fresh (correctness,
  security/XSS, path/routing, PWA/service worker, performance budgets,
  accessibility, maintainability, docs/handoff)
- **Scope:** click-to-export Markdown task/day + self-contained printable HTML
  year overview (ADR 0010); relative-base UI + scope-relative PWA + unique
  `/tabular/` path proxy support (ADR 0011); portable Windows release folder
  `release/Tabular/Tabular.exe` + Desktop shortcut helper (ADR 0012)
- **Verdict:** **Approved.** All checks/tests/runtime verification pass; M4
  Sync (ADR 0013) and remaining M6/Linux packaging items remain next.

## Highlights / findings resolved

| Area | Finding / risk | Resolution |
| --- | --- | --- |
| Export data parity | Building the year overview by looping 365 days in the UI would be slow on phone/HTTP and duplicate transport logic. | Added read-only core `get_year_export(year)` snapshot (active tasks ordered by date/creation + active notes ordered by date), `YearExport` domain type/tests, desktop `get_year_export` command, HTTP `GET /api/v1/export?year=` (auth/security middleware + no-store automatically), and demo mirror; core+server+backend+HTTP tests. |
| Export safety | Titles/daily notes/task notes are user-controlled; injecting raw text into printable HTML would create stored XSS; filenames could traverse paths. | `escapeHtml` escapes `& < > " '` for all text/attrs/titles; `sanitizeFilenameSegment` removes illegal/control chars, collapses whitespace, trims dots/dashes/limit; tests include `<script>`/quotes injection payloads, zero `<script>` in output, self-contained no external URLs. Note bodies preserved verbatim/newlines. |
| Bundle budget | M3.7 was 90.40 KB gzip JS (~9.6 KB headroom); adding exporters must not breach 100 KB. | Export builders/download + UI controls added ~4.67 KB gzip; final JS **95.07 KB gzip** (≤100 KB, ~4.9 KB headroom), CSS 6.83 KB gzip (≤20 KB), HTML 0.49 KB. No dependencies added; ADR 0010 keeps real PDF generator deferred pending owner approval if budget tightens. |
| Download UX/a11y | Export must be keyboard/phone-accessible and not drag-only; new controls must not break focus order/labels. | Normal labelled buttons: task-row `Export task "…"`, day header `Export day` (disabled until tasks loaded), footer `Download year overview`; download uses Blob anchor. Existing keyboard-only test updated for new tab stops (footer year button, Export day) and passes; 4 axe scans remain zero violations; note draft is flushed before day export and content uses current draft. |
| Tauri download behavior | Browser Blob download might be blocked in Tauri WebView2; ADR 0010 required runtime verification. | Real release portable Tauri click on task export downloaded `tabular-task-2026-12-19-Exercise.md` into Downloads with correct Markdown (test file removed); no console errors. |
| Multi-app HTTPS URL | Root-absolute Vite assets, `/api/v1`, root SW/manifest/scope would collide with other apps on a shared Linux server. | Vite `base:'./'`, relative index/manifest links/icons, scope-relative SW (`tabular-shell-v2`, scoped API exclusion), relative SW registration, `apiBaseForBaseUri` in httpBackend; deploy Caddy/nginx templates + hosting guide for unique subdomain and stripped `/tabular/` path. Real prefix-stripping proxy + Edge CDP at `http://127.0.0.1:4180/tabular/` verified assets/manifest/API/unlock/SW scope `/tabular/`/offline cached shell, zero errors; unit test covers base resolution. |
| Portable folder + shortcut | Need drag-drop folder and Desktop shortcut, no installer/registry/secret; data must persist across folder moves; build output not committed. | `npm run package:windows` script builds Tauri release `--no-bundle`, writes `release/Tabular/Tabular.exe`, `README.txt`, `Create Desktop Shortcut.cmd`, creates `Desktop\Tabular.lnk`; release folder git-ignored via `release/`; shortcut target verified; release exe launched clean DB, window 1164×444, DB 49 KB, M3.8 UI layout checks passed; README notes WebView2 requirement/data location. |
| Docs/roadmap | New features/milestones must be reflected and sync ADR number kept coherent. | ADR 0010 marked implemented, ADR 0011 unique URL, ADR 0012 portable folder, roadmap v0.11/M3.8 Done/M5 in-progress Windows portable done, sync ADR now 0013; README/ARCHITECTURE/UX/development/HANDOFF/verify-tabular/hosting updated; refreshed desktop + hosted screenshots; this review. |

## Verification summary (final code)

- `npm run check` passed: **125 UI tests / 12 files** (new export builders/helper
  tests, App task/day/year export click tests incl. note flush, demo/http export
  snapshots, base-path resolution), **67 core + 5 desktop + 14 server** tests + 3
  doctests, lint/typecheck/fmt/clippy clean.
- Production build: CSS 35.08 KB raw / 6.83 KB gzip (`index-D-3wmjEv.css`), JS
  311.26 KB raw / **95.07 KB gzip** (`index-BPnlve5P.js`), HTML 0.99 KB / 0.49
  KB gzip.
- Release Tauri portable build via `npm run package:windows`; shortcut
  `Tabular.lnk` created; actual Tauri download verified; M3.8 runtime layout
  CDP Large/Compact fits, zero console issues; unique-path proxy runtime verified;
  root hosted `m3-visual` rerun green; refreshed docs screenshots; final clean
  release portable binary left running from empty DB (PID in HANDOFF).
- **Not done this turn (honest gaps):** M4 Sync (ADR 0013) not started; M6 full
  hardening/performance budgets/native screen-reader/real Linux host/TLS
  deployment/Linux `.deb`/AppImage/CI artifact publishing and code signing
  remain pending; actual owner Linux server DNS/TLS setup is remote ops.

## Fresh-angle checklist

- **Correctness:** export snapshot excludes deleted rows, orders chronologically,
  rejects invalid years; year HTML handles empty years/notes/routines; day export
  uses today's live list or selected day list and flushes note; download helper
  revokes URL asynchronously; relative API/resolve/window paths work at root and
  `/tabular/`; service worker scoped excludes `/tabular/api/*` and other paths.
- **Security/privacy:** new export route protected by existing Bearer/auth/
  rate-limit/Origin guard/security headers/no-store; no new commands requiring
  capability/permissions/plugins/network; all HTML user text escaped; filenames
  sanitized; no secrets/paths leaked; deploy templates keep loopback+token+no
  CORS+Host preservation; release folder contains no DB/secrets/config.
- **Performance:** bundle under 100/20 budgets (~4.9 KB JS headroom remain,
  monitor tightly); year export builds in-memory from one core snapshot (no 365×
  request loop); export UI controls add small inline SVG no icon library;
  `useRoutineData` behavior unchanged; build script release is separate manual
  command; no runtime dependency added.
- **Architecture/accessibility:** core owns export query; desktop/server/demo/
  HTTP parity; pure builders separate from DOM download; relative base handled
  in httpBackend/static assets/SW/manifest; buttons labeled/native/focus rings,
  keyboard test updated, axe four scans zero; README/ADR/handoff explain
  operations/rollback.
- **Maintainability:** comments/beginner docs for builders/download/script/
  deploy templates; tests colocated; no dead code; release ignored; straightforward
  packaging script; roadmap/milestone statuses and ADR numbering explicit.
