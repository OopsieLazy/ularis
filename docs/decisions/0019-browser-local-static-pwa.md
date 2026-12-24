# ADR 0019 — Browser-local IndexedDB backend for static PWA hosting

- **Status:** Accepted and implemented (2026-12-23, v0.31.0; owner-approved
  simple-improvements backlog item from 2026-12-21)
- **Deciders:** Owner (approved the browser-local/static PWA backlog direction
  and asked to continue to the next item on 2026-12-23); Agent (design,
  implementation, verification)
- **Related:** `docs/product-research.md` (static hosting gap + suggested next
  steps), `docs/roadmap.md` (M6 + Future/owner-approved backlog),
  `docs/backup-compatibility.md`, ADR 0014 (sync snapshot v4), ADR 0015 (day
  tags), v0.23.0 JSON backup, v0.30.0 performance/a11y evidence, v0.31.0
  review `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`

## Context

Ularis was already a complete desktop app and a complete self-hosted web/PWA
when paired with the Rust server, but a pure static deployment (GitHub Pages /
Cloudflare Pages) had no durable data layer: the production browser build
probed same-origin `/api/v1/health`, showed the unreachable gate if no server
answered, and `?demo=1` was only an in-memory preview that reset on reload.
`docs/product-research.md` identified this as the remaining static web gap and
recommended a browser-local `TaskBackend` using IndexedDB plus JSON
backup/import wiring before building a static app hub.

Constraints:

- Initial JS must stay within the **100 KB gzip** budget (only ~2.2 KB Vite
  headroom at v0.30.0). New storage code must be lazy-loaded.
- Browser storage must stay local-first and private: no accounts, telemetry,
  third-party origins, or automatic upload.
- The saved format should reuse the existing **schema-v4 JSON snapshot**
  (`SyncSnapshot`) so desktop/server backups restore into browser-local mode
  and browser-local backups restore elsewhere without a new schema.
- No new runtime dependency should be needed for IndexedDB.

## Decision

1. **New backend mode `browser`.** Add `'browser'` to `BackendMode` and
   implement `apps/ui/src/data/browserLocalBackend.ts`, dynamically imported
   only when browser-local mode is selected. Tauri stays `local` (SQLite over
   IPC); hosted server stays `http`; `?demo=1` / Vite dev stays `demo`
   (in-memory, badged).
2. **IndexedDB single-record snapshot store.** Use database
   `ularis-browser`, version `1`, object store `kv`, key `snapshot`, holding
   the canonical schema-v4 `SyncSnapshot` JSON (tasks, notes, routines,
   dayTags, tombstones). Each mutation runs through a serialized queue,
   validates/sanitizes input, works on a draft snapshot, persists the
   canonical JSON in one IndexedDB `readwrite` transaction, and replaces
   in-memory state only after the transaction succeeds (failed writes leave
   existing state unchanged). `importBackup`/`exportBackup` use this same
   format; a failed import leaves current data untouched.
3. **Explicit static-mode selection in `Root.tsx`.** In Tauri the desktop
   shell ignores the browser preference. In a browser, `?local=1` (or the
   "Use this browser only" button when no server responds) selects
   browser-local mode and remembers `ularis.storageMode = browser` in
   localStorage; `?local=0` clears the preference and probes the server
   again. `?demo=1` remains the non-persistent demo. The gate never silently
   switches to an empty local store when a server is unreachable; the user
   makes an explicit choice and sees the separate-store warning.
4. **Honest browser UI.** A non-demo header badge reads **Browser only** with
   a title pointing to Settings -> Backup. Settings -> Backup remains
   available and its copy explains that restoring replaces browser-local
   data and clearing site data can erase it. Automatic backup status stays
   `null` (desktop-only), and desktop Sync controls remain hidden in browser
   mode.
5. **Validated schema-v4 compatibility.** Import rejects wrong schema
   versions, malformed fields, invalid UUID/dates/timestamps/weekdays,
   duplicate row ids/dates, and active empty notes, matching core rules
   (trimmed titles, 200/4,000/10,000-character caps, day-tag labels/control
   characters) and initialises `dayTags` to `[]` when omitted (matching the
   core serde default). `resolveDayTag` can resolve imported day tags for
   `?tag=` deep links; tag provisioning/QR generation stays desktop-only.
6. **Offline shell reused as-is.** The existing PWA service worker caches the
   app shell/static assets; with browser-local IndexedDB the static build now
   works for real offline reloads without any API server.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| IndexedDB single-record schema-v4 snapshot (chosen) | Native browser API, no dependency, tiny lazy chunk, reuses backup format, exact restore, works offline | Whole snapshot rewritten per mutation; not a relational store for very large histories | Matches personal daily-task scale and keeps backups/import simple; can migrate to per-entity stores later without changing public data shape |
| `localStorage` JSON | Simplest API | ~5 MB quota, synchronous main-thread writes, string-only, already used for small prefs | Unsafe for years of notes/backups and could jank UI |
| SQLite-WASM/OPFS | Relational queries | Large WASM runtime/dependency, OPFS/browser compatibility, bigger build and initial/lazy payload | Overkill for this small data model and violates "keep it small" |
| Server-only production build | No new client code | Does not close the static-hosting gap; GitHub Pages/Cloudflare static cannot run Rust/Axum | This item exists specifically to close that gap |
| Silently fall back to empty local storage when health probe fails | Zero-click static launch | Could make a temporarily offline server user believe their data vanished and split their notes across stores | Explicit choice + badge + backup warning is safer |
| Keep `?local=1` only, no remembered preference | No persistent setting | Static users would see the unreachable gate on every reload without the query param | Remembering the explicit choice makes static use practical; `?local=0` is the escape hatch |

## Consequences

- **Positive:** static PWA hosting is now a real local-first app; tasks,
  notes, routines, schedules, heatmap summaries, year export, and JSON
  backup/restore work with no server. Same-origin hosting plus service worker
  gives offline reloads. No new dependency, schema bump, sync wire change, or
  desktop Rust change. Lazy chunk kept initial JS passing: **98.33 KB Vite /
  97.15 KB `check:bundle`** (2.85 KB check headroom), CSS unchanged
  **8.02/7.94 KB**, lazy chunk **5.11 KB gzip** (`browserLocalBackend`).
- **Trade-offs / limits:** data lives per browser profile and origin; clearing
  site data erases it unless a JSON backup was downloaded. No automatic
  cloud/off-device backup and no browser-to-server sync (desktop Sync remains
  the sync path; an optional self-hosted server URL/token in browser mode is
  future work). Whole-snapshot writes are fine for personal task histories
  but revisit per-table stores if large datasets appear. Browser-local mode
  cannot provision physical day tags from the desktop-only Tags dialog.
  Imported timestamps preserve valid ISO-8601 text; generated values use UTC
  `toISOString()`.
- **Follow-ups:** static app hub deployment (Cloudflare Pages/Cloudflare
  Workers static assets, GitHub Releases links, demo link), optional
  browser-to-self-hosted-server sync, restore-drill documentation, and the
  owner-added **Disability accessibility pass** on the roadmap list.

## Verification

- `npm run check` exit 0 at **0.31.0**: **163 UI tests / 17 files** (new
  `browserLocalBackend.test.ts` 7 tests incl. fixture import, exact backup
  round-trip, validation, write failure rollback, concurrent queue, routine
  schedule/edit, corrupt-store handling; new `browserMode.test.ts` 1 test;
  Root +3 browser-local gate/preference tests; App +1 badge/dialog test)
  + 77 core unit + 2 core `backup_compat` integration + 14 desktop + 23 server
  lib + 1 server main + 3 doctests; `check:bundle` PASS.
- Real Chrome static smoke (production `vite preview` of `apps/ui/dist`):
  unreachable server gate offered **Use this browser only** -> local mode
  opened with **Browser only** badge -> task created -> reload persisted ->
  Settings -> Backup downloaded v4 JSON containing the task -> axe-core 0
  violations (28 passes; `color-contrast` and label-name incomplete in
  synthetic check) -> offline reload via service worker served cached shell
  with persisted task; zero browser exceptions.
- Rebuilt v0.31.0 Windows artifacts + `release:verify` + desktop release CDP
  smoke (no badge, Settings/Backup desktop copy, axe 0 violations) recorded in
  `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md` and
  `docs/HANDOFF.md`.
