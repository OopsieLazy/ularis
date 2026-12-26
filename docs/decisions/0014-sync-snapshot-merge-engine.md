# ADR 0014 — M4 Sync: full-snapshot last-write-wins merge, authenticated server endpoint, and desktop reqwest client

- **UI amendment (v0.16, 2026-12-20):** the footer Sync button and header
  Phone pill were consolidated into the header **Settings** dropdown (desktop
  items: Phone access, Day tags, Sync, Year overview; browser/PWA: Year overview
  only) and the footer returned to plain legends; Sync dialog/status behavior is
  unchanged (status now shown as the Settings menu item meta label).
- **Status:** Accepted and **Implemented (phase 1 + phase 2 complete 2026-12-20)**
  — core merge engine + server `/api/v1/sync` verified; desktop reqwest client,
  local sync settings, Sync footer/dialog, manual/auto sync, offline/error
  status, schema-version guard, and live UI refresh implemented and verified.
  Owner approved direct Rust `reqwest` in the desktop crate and reuse of the
  server access token on 2026-12-20.
- **Deciders:** Owner (roadmap M4 approved; "continue build"/"build the rest"
  instructions; chose Rust `reqwest` in desktop crate + reuse server access
  token); Agent (snapshot shape, deterministic conflict rules, endpoint shape,
  phase split, settings/fingerprint design)
- **Related:** `docs/roadmap.md` M4, ADR 0005 (server auth), ADR 0009
  (weekday routines), ADR 0010 (exports), ADR 0013 (Phone host),
  `crates/core/src/domain/sync.rs`, `crates/core/src/storage/sync_repo.rs`,
  `crates/server/src/lib.rs`, `apps/desktop/src-tauri/src/sync.rs`,
  `apps/ui/src/data/desktopSync.ts`
- **Amendment (2026-12-26):** desktop auto-sync no longer skips the network call
  when the local fingerprint is unchanged. A phone addition changes only server
  state, so the `only_if_pending` shortcut caused remote-only additions never to be
  pulled automatically. `run_sync` now always performs the full-snapshot POST+merge
  for manual and automatic triggers; regression test added. See
  `docs/reviews/2026-12-26-sync-remote-pull-fix.md`.

## Context

Roadmap M4 elevates sync so desktop and phone/server databases converge without
data loss. Existing schema already has client-side UUIDv7 ids, UTC millisecond
timestamps, `updated_at`, and soft-delete `deleted_at` tombstones on tasks,
daily notes, and routines. Needed: a deterministic merge algorithm shared by
both shells, an authenticated server endpoint, and a desktop client/settings
surface. Design drivers: small personal dataset (hundreds/thousands of rows);
deterministic, symmetric conflict resolution; no silent resurrection of deleted
rows; safe handling of lazy routine occurrences created with different ids on
different devices; strict validation at boundaries; keep ordinary API routes at
128 KiB body limit; keep the UI bundle ≤100 KB gzip and desktop workspace JS
capabilities unchanged.

## Decision (phase 1 — core + server)

1. **Full-snapshot sync, not cursors in v1.** A snapshot contains every row
   (active + tombstones) for tasks, notes, and routines: `SyncSnapshot {
   schemaVersion, tasks, notes, routines }` with camelCase JSON.
   `Database::export_sync_snapshot()` returns canonical ordering; no per-device
   change-log table/migration is needed. Size cap for the sync route is 4 MiB
   while ordinary routes stay 128 KiB.
2. **Schema-version guard (`SYNC_SCHEMA_VERSION = 3`):** matches SQLite schema
   v3 (`routines.weekdays_mask` plus current sync fields). Wire JSON includes
   `schemaVersion` (serde defaults missing older payloads to 3); `merge_sync_snapshot`
   rejects mismatches with a validation error before touching storage, and the
   server returns JSON 400 validation. Old/new clients fail clearly instead of
   mis-merging.
3. **Deterministic symmetric merge in core (`merge_snapshots`):**
   - Row comparison order is total: `updated_at` first, then remaining fields in
     a fixed struct/derived order (ADR wire structs derive `Ord` with `updated_at`
     first). `merge(A,B) == merge(B,A)` and merge is idempotent.
   - Routines conflict by `id` (weekday list/deleted tombstone). Notes conflict
     by `date`; tombstones win only when newer (deleted note bodies sanitised to
     empty). Tasks merge by `id` first (same-id tombstone vs active handles
     deletion); active recurring-task occurrences with the same `(routine_id,
     task_date)` but different ids collapse to the greater row, so the winner id
     propagates and the unique active-occurrence index cannot fail across
     devices.
   - Incoming rows are validated/normalized before merge: title 1–200, task
     notes ≤4000, daily-note body ≤10000 and active bodies non-empty, routine
     weekdays non-empty ISO 1–7; invalid input returns `CoreError::Validation`
     and leaves stored data untouched.
   - `Database::merge_sync_snapshot` loads existing rows, merges existing +
     incoming, atomically replaces the three tables in one transaction (union of
     both sides; losing duplicate routine-occurrence rows removed), and returns
     the canonical merged snapshot. Shared by server and desktop client so
     conflict rules cannot drift.
4. **Server endpoint `POST /api/v1/sync`:** protected by existing Bearer auth,
   rate-limit, Origin/Host guard, security headers/no-store; body is a
   `SyncSnapshot`, response is merged canonical snapshot. Route-specific 4 MiB
   body limit layer; ordinary CRUD routes retain 128 KiB. Invalid rows return
   JSON `400 {code:"validation"}`; storage errors sanitised/logged.

## Decision (phase 2 — desktop client, owner-approved 2026-12-20)

1. **Network client:** direct Rust `reqwest` 0.13.5 in `ularis-desktop` with
   `default-features = false, features = ["json", "rustls"]`; 20 s timeout;
   HTTPS/TLS via rustls with platform verifier. Exposed through thin async Tauri
   commands `get_sync_info`, `save_sync_settings`, `sync_now`, `auto_sync`.
   Browser/PWA JS bundle and the five narrow Tauri JS capabilities stay
   unchanged (no Tauri HTTP plugin/capability). Request goes to
   `{server_url}/api/v1/sync` with `Authorization: Bearer <token>` when set, so
   a URL with a unique path prefix (for example `https://host/ularis`) works
   with the existing reverse-proxy templates.
2. **Credentials/model:** owner chose reusing the server access token for v1
   (same token as the hosted server/Phone host); no per-device token
   management/revocation added. Settings live only in app data
   `sync-settings.json` (`serverUrl`, `token`, `deviceName`, `lastSyncedAt`,
   `lastSyncedFingerprint`; Unix mode 600 on write). Validation: server URL
   must be `http://` or `https://` with host, no embedded username/password,
   no query/#fragment, trailing slash trimmed; token trimmed ≥16 characters with
   no whitespace/control chars; device name ≤80 characters (defaults to OS host
   name/`This PC`). Token is never logged or bundled; saving resets last-synced
   fingerprint/status.
3. **Sync flow + status:** `sync_now` exports local full snapshot, posts it,
   parses the canonical merged snapshot, and merges it into local SQLite via
   `merge_sync_snapshot`. Network unreachable/timeout returns calm `offline`
   status; 401/403, 413 (>4 MiB), 429, other non-2xx, or bad JSON return `error`
   status; local logging remains untouched. Success records `lastSyncedAt` and
   a stable FNV-1a fingerprint of the canonical local snapshot JSON. Pending is
   detected without schema migration by comparing the current local snapshot
   fingerprint to the saved fingerprint; `auto_sync` returns immediately when
   unchanged.
4. **Desktop UI (desktop-only):** header **Settings → Sync** menu item (v0.16
   consolidation; originally a compact footer button; hidden in
   browser/PWA) shows unconfigured/pending/syncing/synced/offline/error states
   and opens an accessible `Sync` modal dialog (`role=dialog aria-modal`,
   labelled inputs Server URL / Access token / Device name, status region,
   inline validation/auth errors, Save, Sync now, Close). On mount desktop reads
   sync info; auto-sync runs ~1.5 s after local data changes settle, on
   window focus/online, and on a 30 s retry interval while configured, with
   Rust skipping unchanged snapshots. After a successful sync the UI refreshes
   today's tasks, heatmap summaries, routines, past-day tasks, and reloads an
   unedited daily note so pulled server changes appear without restart. Settings
   dialog/control fits the 146 px footer and compact 844×328 layout.
5. **Transport guidance / limits:** HTTP is allowed for loopback/Tailscale/trusted
   LAN (Phone host/tokens remain protected; Tailscale encrypts the tunnel);
   HTTPS reverse proxy via `deploy/` is recommended for public DNS/PWA install.
   Never expose the server publicly without a token. Token reuse means no
   per-device revocation; token rotation requires updating sync settings on each
   desktop. No certificate pinning.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Cursor vs snapshot | Full snapshot union merge | Per-row updated_at cursor + client change log | Snapshot is tiny for personal data, avoids new migration/cursor state, and is symmetric/idempotent; 4 MiB sync route cap added |
| Conflict policy | Row-level LWW by `updated_at` + deterministic field tiebreak | Field-level merge; CRDTs; manual conflict UI | Simple, predictable, testable; clock skew caveat documented; field-level/CRDTs much larger scope |
| Routine occurrence conflicts | Collapse active same `(routine_id,task_date)` different ids to greater row | Force deterministic occurrence IDs migration; reject duplicates | Avoids breaking existing schema/unique index during multi-device lazy materialization; winner id propagates symmetrically |
| Merge implementation | Shared Rust core pure merge + transactional table replacement | SQL upserts only; client-side merge duplicated | Symmetric total ordering easy to test in Rust; atomic and shared by shell/server; data volume small |
| Body limit | Route-specific 4 MiB for `/v1/sync`, keep 128 KiB elsewhere | Raise global limit; chunked pagination | Preserves strict limits on normal endpoints; pagination/cursors deferred |
| Schema mismatch | `schemaVersion` field checked in core/server | Ignore/assume compatible | Clear failure instead of silent mis-merge; SQLite schema still forward-only |
| Desktop HTTP client | Direct Rust `reqwest` in desktop crate (rustls/json), thin Tauri commands | Tauri HTTP plugin; fetch from UI | Owner chose reqwest; JS capability/plugin surface and UI bundle stay unchanged; desktop-only client keeps browser/PWA direct online API |
| Credentials | Reuse server access token for v1 | Per-device tokens/revocation | Owner chose reuse for simplest pairing; server auth/rate-limit already exists; per-device tokens deferred |
| Pending/auto sync | Persist fingerprint of canonical snapshot in settings + fingerprint comparison | Per-device dirty flag/change log; timestamp high-water mark | No migration; robust to remote/future timestamps; wrong timestamps/clock changes only cause an extra safe sync |
| Phase split | Core commit, server commit, docs; then schemaVersion commit, desktop client commit, UI commit, docs | One large sync commit | Readable verified history; network dependency decision isolated |

## Consequences

**Positive**

- Full M4 desktop↔server sync is implemented and verified: deterministic
  symmetric LWW union, tombstones, routine-occurrence collision handling,
  validation, schema-version mismatch rejection, authenticated 4 MiB endpoint,
  desktop token-safe settings, manual/auto sync, offline/error status that never
  blocks local logging, and live UI refresh after pull.
- No migrations; schema remains v3. No new Tauri JS permissions/plugin; desktop
  network uses owner-approved Rust `reqwest`. UI stays under budgets (97.38 KB
  JS / 7.36 KB CSS gzip; ~2.6 KB JS headroom remains — monitor future UI).
- Clean commit history on `main` (core, server, schema version, desktop client,
  UI, docs).

**Negative / limits**

- LWW uses device timestamps; significant clock skew can make an older edit win.
  Ties resolve deterministically but there is no manual conflict merge UI.
- Full snapshots rewrite all rows in one transaction; fine for personal data but
  not very large multi-user datasets. 4 MiB cap yields JSON 413 / desktop error
  above it. No cursors/incremental sync; tombstones kept forever (no purge yet).
- Credentials reuse one server token with no per-device revocation/rate-limit
  separation; token sits in local app-data JSON (mode 600 on Unix; Windows relies
  on user profile ACLs). HTTP transport is token-protected but not encrypted at
  the app layer — use Tailscale/HTTPS outside loopback.
- Phone PWA remains an online client of the server: offline phone writes are not
  queued locally (online phone writes are immediately in server state that
  desktop sync pulls). Desktop/phone share local DB only while the built-in
  Phone host (ADR 0013) runs.
- Physical second-desktop/real-phone remote sync playtest not performed; runtime
  verification used real release desktop + local server over loopback/Tailscale
  capability paths + CDP, and core/server tests simulate two devices. Linux
  desktop/server runtime/CI and M6 hardening/v1 remain.

## Verification

- `npm run check` exit 0 (2026-12-20): **128 UI tests across 13 files** (new
  `SyncControls.test.tsx` 3 tests: manual sync/dialog/status, inline validation
  + browser hiding, auto-sync trigger) + **70 core + 9 desktop + 15 server** unit
  tests + **3 doctests**; ESLint/typecheck/fmt/clippy clean.
- Build: CSS 39.04 KB raw / **7.36 KB gzip** (`index-BlrXCzFo.css`), JS 320.47
  KB raw / **97.38 KB gzip** (`index-BFIMXPuJ.js`), HTML 0.99 KB / **0.50 KB
  gzip**; budgets 100 KB JS / 20 KB CSS met (~2.6 KB JS headroom remains).
- Core tests: merge symmetry/idempotence/LWW/tiebreak; routine occurrence
  collapse; tombstones propagate to active queries; invalid row/empty note
  rejected atomically; schema-version mismatch rejected without changing data.
- Server test: `/api/v1/sync` 401 without auth, merge/LWW/visibility, >128 KiB
  snapshot accepted, blank title 400, schemaVersion 999 400 validation, ordinary
  CRUD oversized body still 413. Desktop tests (9 total): settings
  validation/persistence/endpoint normalization; fingerprint changes; real local
  server roundtrip with token, idempotence, auto-skip, wrong-token error,
  unreachable offline outcome; existing token/URL tests.
- Real release portable (`release/Ularis/Ularis.exe` 16,448,512 bytes + `web/`)
  built via `npm run package:windows`, launched from clean DB with CDP + live
  `ularis-server` (token-protected): footer Sync opened dialog (labels Server
  URL/Access token/Device name, status region, buttons Sync now/Save/Close);
  manual sync pushed local task and pulled server task + server day note that
  refreshed into the UI without restart; status Synced + last-synced time;
  unreachable URL produced Offline message while local task stayed visible;
  restoring URL synced again; adding a local task auto-synced to server within
  debounce; compact 844×328 header unchanged (brand gap 27) and footer 746×34
  with Sync 65×24 inside footer; zero console errors. Large/Compact desktop
  screenshots refreshed with Sync footer button. Final clean release launched
  from empty DB with no sync-settings/token files and left running (**PID
  23564**).
