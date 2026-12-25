# ADR 0023 — Hosted offline cache + snapshot sync for phone/PWA writes

- **Status:** Accepted and implemented (2026-12-24, v0.37.0; owner said
  "continue, move QR pairing decision to last")
- **Deciders:** Owner (approved simple-improvements backlog; directed
  continuation and moved QR pairing to last); Agent (design, implementation,
  verification)
- **Related:** ADR 0014 (sync snapshot merge engine + desktop client), ADR
  0019 (browser-local IndexedDB static PWA), `docs/product-research.md`
  (offline phone writes), `docs/backup-compatibility.md`, v0.37.0 review
  `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`

## Context

Static browser-local mode (ADR 0019) already gives a durable IndexedDB store
for `?local=1` / **Use this browser only** deployments. The hosted phone/PWA
mode was still online-only: every read and write called `/api/v1`, so losing a
phone signal meant losing writes (and an offline reload showed the unreachable
gate, even after a previous successful login).

Existing pieces fit together without server/schema changes:

- `browserLocalBackend.ts` already implements every `TaskBackend` operation in
  a serialized IndexedDB snapshot store (schema v5, validating v4 upgrades).
- The server already has authenticated `POST /api/v1/sync` (ADR 0014), a
  symmetric deterministic last-write-wins full-snapshot merge with schema
  version guard and atomic storage.
- The service worker already caches the app shell for offline reload.

## Decision

1. **Separate hosted cache database.** The hosted wrapper uses IndexedDB
   database `ularis-hosted-cache` via the existing browser-local snapshot
   engine. Standalone static mode keeps `ularis-browser`; the two stores can
   never mix or silently stand in for each other.
2. **Local-first hosted wrapper (`hostedOfflineBackend.ts`, lazy).** Every
   read/write is delegated to the local snapshot store. Mutations are persisted
   locally first and return without waiting for the network; a 350 ms debounce
   pushes/pulls through the existing authenticated `POST /api/v1/sync` with
   the stored Bearer token and imports the winning merged snapshot. A
   `localVersion` + exclusive lock guard means a local edit landing while a
   sync request is in flight is never overwritten: the response is skipped and
   another merge runs. Sync failures keep local data and retry on online/focus/
   visibility or the next local edit.
3. **Root integration with fallback.** For hosted HTTP mode, after the existing
   health/token checks Root lazy-loads the wrapper and performs an initial sync
   before mounting `App`; if IndexedDB or initial sync is unavailable, it falls
   back to the direct HTTP transport (preserving online compatibility). When
   health is unreachable, a saved `ularis.hostedCache=ready` marker reopens the
   cached wrapper offline instead of only showing the gate; the offline copy
   starts in `offline` state and syncs when connectivity returns.
4. **Honest status + live refresh.** The wrapper exposes optional
   `getHostedSyncInfo` / `subscribeHostedSync` / `syncHostedNow` hooks on
   `TaskBackend`. The header shows a calm neutral badge:
   `Syncing…`, `Offline · saved here`, or `Sync error` (hidden when synced). A
   merge that changes the local snapshot dispatches `ularis-hosted-synced`,
   and `App` refreshes today's tasks/summaries/routines/past day/note (unless a
   note draft is dirty) without restarting.
5. **Backup semantics.** `exportBackup` returns the local schema-v5 snapshot
   (including pending offline edits). `importBackup` requires a connection and
   performs the existing online exact replace via `PUT /api/v1/backup` plus
   local cache replacement; an ambiguous network failure during restore empties
   the local cache so a later sync pulls server state instead of re-uploading
   stale rows, and validation failures keep the previous local snapshot.
6. **No new dependency, schema, server route, or startup-bundle growth.** The
   wrapper is a 4.19 KB raw / 1.68 KB gzip lazy chunk
   (`hostedOfflineBackend-*.js`); initial JS rises only because of the small
   Root/App status wiring (still under budget). Static browser-local mode,
   desktop Tauri sync, and server behavior are unchanged.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Local snapshot cache + existing `/api/v1/sync` (chosen) | Reuses tested v5 snapshot/merge and IndexedDB engine; no server/schema/dependency; full offline writes + reload; symmetric LWW across devices | Whole-snapshot writes; LWW clock skew; 4 MiB sync cap; restore must be online | Matches personal daily-task scale and existing backup/sync architecture |
| Offline mutation queue translated to REST calls | Smaller local cache could be imagined | Needs stable provisional IDs, optimistic server mapping, retry/duplicate ordering, per-endpoint validation, and still needs cached reads; much more code/risk | Existing `/sync` already solves conflict merging and tombstones |
| Reuse `ularis-browser` directly for hosted data | One store code path | Silently mixes server data with static Browser-only data; dangerous on shared origin | Separate database is explicit and safe |
| Require online restore via existing backup route only | Matches existing exact restore | Restoring while offline is impossible anyway; keep online-only with local cache update | Chosen behavior keeps exact server semantics |
| QR pairing before offline writes | Smaller UI feature | Owner explicitly moved QR pairing decision to last (pending opt-in/short-lived token design) | Deferred per owner ordering |

## Consequences

- **Positive:** hosted phone/PWA can log tasks, notes, and routine edits without
  a connection; reloading offline reopens the last synced copy; changes sync
  through the existing LWW merge when back online; no dependency/schema/server
  change; static browser-local mode remains available separately.
- **Trade-offs / limits:** hosted cache data is per browser profile/origin and
  clearing site data erases it unless exported; full-snapshot sync inherits
  ADR 0014 limits (LWW clock skew, shared token/no per-device revocation,
  4 MiB cap, tombstones not purged); backup restore requires connectivity;
  offline cache marker/data are not encrypted; initial hosted open needs one
  successful sync before offline reopening works; static browser-local mode
  still does not sync to an arbitrary server URL (same-origin hosted mode is
  the offline-sync path); QR pairing remains last/future by owner direction.
- **Follow-ups:** optional browser-to-server sync for static browser-local
  deployments, encrypted/off-device backups, per-device tokens, and the human
  Disability/Linux/platform items remain.

## Verification

See `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md` and
`docs/HANDOFF.md`: full `npm run check` at 0.37.0 (**188 UI tests / 20 files** +
79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3
doctests), real `ularis-server` Chrome smoke (online sync, offline write,
offline reload showing both tasks, reconnect merge, axe 0), static
demo/browser-local smoke, release Windows WebView2 smoke, rebuilt portable/NSIS
artifacts, and clean running release.
