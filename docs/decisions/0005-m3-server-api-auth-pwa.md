# ADR 0005 — M3 hosted server API, token auth, and installable PWA

- **Status:** Accepted and implemented (2026-12-18), Milestone 3
- **Deciders:** Owner (approved M3 roadmap and confirmed PWA phone approach:
  "yeah #3 good"); Agent (API/auth/security/PWA design details)
- **Related:** `docs/roadmap.md` M3, `docs/hosting.md` (ops guide),
  `docs/ARCHITECTURE.md`, `docs/ux.md`, `crates/server/src/lib.rs`,
  `apps/ui/src/Root.tsx`, `apps/ui/src/data/httpBackend.ts`,
  `apps/ui/public/{manifest.webmanifest,sw.js,offline.html}`

## Context

Through M2, Tabular was a desktop-only Tauri app backed by local SQLite. The
owner approved M3: use Tabular from a phone on the same LAN/VPN through an
installable PWA served by a small self-hosted Rust server, without exposing
data to the public internet. The roadmap required an ADR before any
non-loopback binding, covering auth/pairing, loopback defaults, constant-time
comparison, security headers, rate limiting, request limits, API semantics
mirroring core, and PWA assets. The owner also confirmed the installable-PWA
approach (no native wrapper for v1).

The existing `Database` in `tabular-core` owns one `rusqlite::Connection` and
must stay the single source of SQL/validation. The UI already talks to a
narrow `TaskBackend` interface with Tauri and demo adapters, so the web client
should add a transport rather than rewrite components.

## Decision

### 1. Server state and database access

- `crates/server` owns `AppState { db: Arc<Mutex<Database>>, auth: AuthState }`.
  The database handle is shared across requests behind a `std::sync::Mutex`;
  every handler runs its short synchronous DB closure inside
  `tokio::task::spawn_blocking` so Tokio worker threads never block on SQLite.
- A poisoned lock is logged and turned into a generic JSON 500 rather than
  panicking the process.
- **No connection pool and no WAL mode change in M3.** One serialized
  connection is simple, keeps transactions and migrations identical to
  desktop, and is ample for a personal single-user server with tiny traffic.
  If profiling in M4/M6 shows concurrent reads blocked by writes, a connection
  pool per request or WAL can be added behind the same core API.

### 2. API surface (`/api/v1`)

All responses are JSON with camelCase fields matching the Rust domain types
(`serde(rename_all = "camelCase")`, dates `YYYY-MM-DD`, UTC RFC 3339
timestamps). Routes:

| Method + path | Core call | Behaviour |
| --- | --- | --- |
| `GET /health` | none | **Public** probe: `{status, service, version, authRequired}` |
| `GET /auth/check` | none | Protected; `{ok:true}` for a valid token (used by the UI gate) |
| `GET /tasks?date=YYYY-MM-DD` | `list_day_tasks(date)` | Materializes routine occurrences, then active tasks oldest-first |
| `POST /tasks` `{title, notes?, taskDate}` | `create_task` | 201 with created task |
| `PATCH /tasks/{id}` `{title, notes?}` | `update_task` | Omitting/null `notes` preserves existing notes |
| `POST /tasks/{id}/toggle` | `toggle_task` | 200 with updated task |
| `DELETE /tasks/{id}` | `delete_task` | 204 no body (soft delete) |
| `POST /tasks/{id}/restore` | `restore_task` | 200 with restored task (Undo) |
| `GET /days?year=YYYY` | `list_day_summaries(year)` | Adaptive heat rows (`completed`, `heatLevel`) |
| `GET /notes/{date}` | `get_day_note(date)` | 200 with note or JSON `null` |
| `PUT /notes/{date}` `{body}` | `save_day_note(date, body)` | 200 with saved note; blank body clears → JSON `null` |
| `GET /routines?year=YYYY&today=YYYY-MM-DD` | `list_routine_heatmaps(year, today)` | Consistency board cards |
| `POST /routines` `{title, startDate}` | `create_routine` | 201 with routine; materializes start day |
| `PATCH /routines/{id}` `{title}` | `rename_routine` | 200 with routine; updates active occurrences |
| `POST /routines/{id}/archive` `{onDate}` | `archive_routine` | 200 with routine; stops schedule permanently |

- **Errors** use one shape everywhere: `{ "code": "...", "message": "..." }`,
  matching desktop's `CommandError` codes (`validation`, `notFound`,
  `unauthorized`, `rateLimited`, `forbidden`, `payloadTooLarge`, `internal`).
  Unknown `/api/*` routes return JSON 404 (never SPA HTML). Malformed JSON,
  missing/invalid query parameters, bad ids/dates, and unsupported media types
  are mapped to JSON errors by custom extractors (`ApiJson`, `ApiQuery`).
  Storage/corruption/migration errors are logged server-side and replaced with
  a generic 500 message so paths/SQL never reach clients.
- **Body limit:** 128 KiB on the API router (`DefaultBodyLimit`), enough for a
  maximal 10,000-character daily note even with JSON escaping, small enough to
  bound abuse; oversized bodies return JSON 413 `payloadTooLarge`.
- **No CORS headers** are sent. The API is intended to be same-origin only.
- **Cross-origin request guard (CSRF hardening):** because a no-header `POST`
  (e.g. `/toggle`) is a CORS "simple request" that browsers send cross-site even
  without CORS permission, any API request carrying an `Origin` header must
  have an origin host matching the `Host` header, otherwise it gets JSON 403
  `forbidden`. Requests with no `Origin` (curl/native clients) are allowed.
  This matters for the loopback no-token convenience mode and for token mode.

### 3. Authentication and loopback safety

- **One shared access token** configured by `TABULAR_AUTH_TOKEN`
  (environment variable). Surrounding whitespace is trimmed; the token must be
  at least 16 characters or startup fails with a configuration error. Generate
  a long random token (see `docs/hosting.md`).
- **Loopback without a token is allowed** (`127.0.0.1`, `::1`) for local
  convenience. **Non-loopback binding without a token is refused at startup**
  (`main.rs` exits code 2 before binding), not merely warned about.
- When a token is set, every `/api/v1/*` route except `GET /health` requires
  `Authorization: Bearer <token>` (case-insensitive scheme, trimmed value).
  Missing, malformed, or wrong credentials get 401 `unauthorized`.
- **Constant-time-ish token comparison:** equal-length byte slices are compared
  without short-circuiting on the first mismatch (length mismatch returns early;
  token length is not treated as secret). The token is never logged, returned in
  errors, or placed in URLs.
- **Failure rate limit:** after 10 failed auth attempts in a 60-second window,
  API auth returns 429 `rateLimited` (even for a valid token) until the window
  expires. A successful authenticated request resets the counter. The limiter
  is process-global (single user server), not per-IP.
- **UI token gate (`Root.tsx`):** in production browser/PWA mode, the UI probes
  `/health`; when `authRequired` is true it asks for the access token and checks
  it against `/auth/check` before mounting the app. A saved token in this
  browser (`localStorage['tabular.authToken']`) is validated on **every load**:
  if the server rejects it (token rotated/removed), it is cleared and the gate
  is shown with an explanatory message instead of looping on 401s. Any 401 from
  a normal API call also clears the stored token and tells the user to reload
  and re-enter it. Network failures show a retry screen, never a blank page.
- The token is stored only in that browser's `localStorage`; it is never shown
  in the address bar, logged, or sent to any origin other than the one serving
  the app (same-origin `fetch`).
- **Token changes/rotation:** change `TABULAR_AUTH_TOKEN`, restart the server;
  existing browsers clear the stale token on next load/401 and ask for the new
  one.

### 4. Security headers and static hosting

Every response (API and static/PWA assets) gets:

- `Content-Security-Policy`: `default-src 'self'; script-src 'self';
  style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';
  connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'self';
  form-action 'self'; frame-ancestors 'none'`. `'unsafe-inline'` styles are
  needed because the heatmap positions cells/tooltip with style attributes; no
  inline scripts are allowed and no third-party origins are reachable.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(),
  geolocation=()`.
- API responses additionally get `Cache-Control: no-store` (task/note/routine
  data never cached by browsers or proxies).

Static hosting: `/api` is nested before the static service. Everything else is
served from `TABULAR_WEB_DIR` (`apps/ui/dist`) by `ServeDir`; unknown paths
fall back to `index.html` with 200 so SPA refreshes work. `index.html`,
`manifest.webmanifest`, `sw.js`, `offline.html`, and icons are served from the
same origin; API routes never fall back to HTML.

### 5. UI transport and runtime selection

- `TaskBackend` now covers tasks, day summaries, daily notes, routines, and
  panel toggle. Runtime selection in `apps/ui/src/data/backend.ts`:
  - Tauri window (`__TAURI_INTERNALS__` present) → `tauriBackend.ts` (IPC to
    local SQLite; no network);
  - Vite dev (`import.meta.env.DEV`) or `?demo=1` → `demoBackend.ts`
    (in-memory, explicitly badged "Demo · not saved", including routine
    materialization/consistency and note clear/revive);
  - production browser/PWA → `httpBackend.ts` (same-origin `/api/v1` fetch,
    bearer token header when stored, server error normalisation).
- The hosted deployment is never silently demo data: demo requires dev mode or
  an explicit `?demo=1` query parameter. `Root.tsx` resolves auth before
  mounting `App`.
- Browser tests mock `fetch` and cover route/method/body mapping, token header,
  null note responses, error codes, network failures, and storage failures.

### 6. Installable PWA

- `apps/ui/public/manifest.webmanifest`: name/short name, description, `id` and
  `start_url` `/`, `scope` `/`, `display: standalone`, theme/background
  `#f2f5f1`, 192×192 and 512×512 PNG icons (512 also marked `maskable`), built
  from the desktop app icon.
- `index.html`: manifest link, apple-touch-icon, theme-color, iOS standalone
  meta, updated description/title.
- `sw.js` (service worker, registered only in production non-Tauri builds):
  - **Never caches `/api/*`, non-GET requests, or cross-origin requests** — task
    and note data always goes to the network so the UI's honest error/retry
    state remains in control.
  - **Navigations are network-first:** a successful response is cached as the
    app shell; on network failure it serves the cached `/index.html`; if this
    device has never completed a load, it serves `offline.html`.
  - **Static same-origin GET assets are cache-first** (hashed JS/CSS, icons,
    manifest, favicon) and cached on first successful fetch. Vite hashes asset
    filenames, so deployments naturally cache new files; bump `SHELL_CACHE`
    when changing shell caching strategy. Unhashed `sw.js` itself is checked by
    the browser on navigation updates.
  - Install pre-caches `/`, `/index.html`, `/offline.html`, manifest, favicon,
    and icons; `skipWaiting` + `clients.claim` let the first load activate.
- `offline.html` is a styled standalone offline page for first-visit offline
  navigations. Once the shell has been cached, an offline reload shows the
  cached app shell and the UI's token/server-unreachable screen (verified in
  headless Edge with network emulation).
- Deep links are unnecessary (single view), but the SPA fallback covers them.
- **Install/SW requires a secure context:** HTTPS or localhost. Plain HTTP on a
  LAN IP still loads the app online but browsers will not register the service
  worker or offer a proper PWA install. `docs/hosting.md` explains HTTPS via a
  reverse proxy/Tailscale/VPN as the recommended phone setup.
- `docs/hosting.md` covers Linux systemd, Windows Task Scheduler, environment
  variables, token generation, LAN/VPN/reverse-proxy guidance (reverse proxy
  must preserve the original `Host` header), backup/restore, and phone install
  steps.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Auth mechanism | Shared bearer token in env + localStorage, loopback exempt | Per-device pairing with session cookies; no auth; OAuth | No accounts/cloud; token is simple to host and works with fetch/PWA; cookies would add CSRF/session complexity; pairing UX can come later if needed |
| Loopback without token | Allowed, non-loopback refused without token | Require token always | Local desktop/browser smoke convenience; loopback no-token risk is bounded with the Origin/Host CSRF guard; non-loopback is hard-blocked |
| Server DB concurrency | One `Mutex<Database>` + `spawn_blocking` | Connection-per-request/pool or WAL | Smallest change, no duplicated migrations/state, enough for personal traffic; can be revisited in M4/M6 behind core API |
| API transport | Same-origin fetch `/api/v1`, no CORS | Separate API origin/CORS | Avoids CORS/token-in-URL complexity; server hosts UI + API together |
| PWA caching | Network-first navigation + cache-first hashed static; never API | Cache API responses/offline mutations; network-only | Offline writes need real sync conflict handling (M4); caching API would show stale data dishonestly; shell caching gives fast loads and graceful offline screen |
| Token storage | `localStorage` (persists across app/PWA restarts) | `sessionStorage` (gone when PWA closes); in-memory only | PWA users would re-enter token constantly; localStorage XSS exposure is bounded by strict CSP, no third-party scripts, and same-origin-only code |
| Offline screen | `offline.html` + cached shell UI unreachable state | One generic browser error | Reassures users data is safe on server, explains reconnect; cached shell also shows token/server state when possible |
| Icons | Reuse desktop app icon at 192/512 PNG | Separate PWA artwork | Consistent branding, no new design dependency |

## Consequences

**Positive**

- One small Rust server + shared React PWA gives phone access with no native
  mobile codebase and identical core semantics to desktop.
- Non-loopback exposure cannot happen accidentally without a token.
- Strict CSP, no CORS, same-origin Origin check, JSON-only errors, body limit,
  constant-time compare, rate limit, and no secret logging give a reasonable
  security baseline for a personal LAN/VPN app.
- PWA service worker verified active/controlling page, cached shell offline
  reload shows the friendly unreachable screen, and returning online mounts the
  app normally.
- Web/PWA bundle remains tiny: 83.34 KB gzip JS / 5.79 KB gzip CSS (budgets
  100 KB / 20 KB); HTML 0.99 KB raw / 0.49 KB gzip. No new UI runtime
  dependencies (server added workspace crates already present: `chrono`,
  `uuid`).

**Negative / trade-offs / known limits**

- Single shared token, not per-device accounts or roles. Anyone with the token
  has full access; rotate by changing the env var.
- Auth failure limit is global per process (10 failures/60 s) and resets on a
  successful request; an attacker on the LAN could temporarily lock out token
  use for up to a minute, and legitimate success slightly weakens brute-force
  throttling. With a long random token (≥16 chars enforced, recommend 32+ hex
  bytes), offline/online guessing is impractical; a per-IP limiter is a
  follow-up if exposure grows.
- localStorage token is readable by same-origin XSS; strict CSP (no inline
  scripts, no third-party origins) and no user HTML rendering keep the surface
  small. `httpBackend` never places tokens in URLs; server never logs them.
- The token is sent over the transport: on plain LAN HTTP it could be observed
  by someone sniffing the network. Use HTTPS (reverse proxy/Tailscale/VPN) for
  phone use; see `docs/hosting.md`. Loopback-only local use is not exposed.
- Offline is **app-shell only**; writes/toggles/notes require the server. True
  offline capture and sync arrive in M4.
- Service worker caches `/index.html` network-first; if a future shell uses
  unhashed runtime assets not in pre-cache, bump `SHELL_CACHE`/precache list.
- SQLite server runs default journal mode (not WAL); writes serialize behind the
  mutex. No streaming/pagination needed for single-user year/day sizes.
- PWA install on phones requires HTTPS or localhost; plain HTTP LAN gives the
  online UI but not SW/install. Physical phone home-screen install and real
  touch device were not exercised in development (headless Edge mobile
  emulation used).
- Server fetches tasks for a day materialize routine occurrences as a side
  effect on GET; this matches desktop `list_tasks` command design and is
  idempotent, but GET is not perfectly side-effect-free (documented trade-off
  to keep Today consistent without a separate "generate" call).
- Archived routines cannot be unarchived; routine schedules are daily only
  (see ADR 0004).
- No web push notifications, no multi-user/account model, no rate limit on
  non-auth API traffic beyond body size (personal server assumption).

**Follow-ups**

- M4: sync desktop ↔ server (UUIDv7, UTC timestamps, tombstones already in
  place; need sync API/cursors/conflict policy and pairing considerations).
- M5/M6: Linux runtime/package verification, service packaging docs in
  `docs/hosting.md` exercised on a real host, optional systemd hardening,
  HTTPS deployment verification, physical phone install/touch pass, native
  screen-reader pass, startup/memory budget measurements, and a per-IP rate
  limiter if ever exposed beyond trusted network/VPN.

## Verification

- Server tests: 12 passing (auth config validation + constant-time compare,
  public health/authRequired, protected routes + bearer parsing, rate limit
  reset/lockout, cross-origin Origin/Host guard allowing same-origin/no-Origin
  and rejecting mismatch, task CRUD/toggle/summary/revive, malformed JSON/query
  errors, oversized JSON body 413 `payloadTooLarge`, note save/clear, routine
  full HTTP flow, JSON 404, static SPA fallback + security headers).
  `cargo clippy --workspace --all-targets -- -D warnings` clean;
  `cargo fmt --all --check` clean.
- Live server smoke on Windows debug build: health reports `authRequired` true
  with token and false without; non-loopback bind (`0.0.0.0`) without token
  exits with config error before listening; curl without token → 401 JSON,
  with token → 200; MIME types for manifest (`application/manifest+json`), SW
  (`text/javascript`), icons (`image/png`); CSP/nosniff/no-store headers;
  create/toggle/note/routine via HTTP persisted.
- Headless Edge/CDP against the built UI + debug server with a seeded throwaway
  DB (1140×459 and 360×780): token gate shown and rejects wrong token, unlocks
  with token, stores it; adaptive levels Dec 1=4, Dec 5=3, Dec 10=2, today=1;
  Tasks board shows Exercise 83% (40/48 days, 25/30 last 30, 11-day streak) and
  Read 10 pages 69% (20/29 days, 20/29, 3-day streak); mobile Tasks/Overview
  width 360 equals innerWidth (no page overflow) and `(pointer: coarse)`;
  service worker registered + active + controlling page; offline reload shows
  the cached shell/unreachable copy; back online mounts app.
- UI tests: 89 across 9 files, including `httpBackend.test.ts` (8) and
  `Root.test.tsx` (5) with mocked fetch/localStorage, plus axe scans (3).
- Production build: 83.34 KB gzip JS / 5.79 KB gzip CSS / 0.49 KB gzip HTML;
  `npm run check` passed end-to-end.
- Desktop `build --debug --no-bundle` succeeded after final UI; real desktop
  PrintWindow screenshot refreshed (`docs/assets/today-panel.png`).
- Not verified: physical phone/PWA install-to-home-screen, HTTPS reverse-proxy
  deployment on a real Linux host, Linux binary runtime, remote GitHub CI,
  startup/memory budgets.
