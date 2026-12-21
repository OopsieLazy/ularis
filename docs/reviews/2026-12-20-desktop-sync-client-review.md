# Senior-developer review — M4 Sync phase 2 desktop client, settings, UI, schema guard, and live refresh

- **Date:** 2026-12-20
- **Scope:** owner-approved direct Rust `reqwest` client in desktop crate +
  reuse of server access token; `sync-settings.json` validation/persistence;
  Tauri commands `get_sync_info`/`save_sync_settings`/`sync_now`/`auto_sync`;
  pending fingerprint/auto-sync; Sync footer button + accessible dialog/status;
  live UI refresh after pull; `SYNC_SCHEMA_VERSION` guard; ADR 0014 update
- **Verdict:** **Approved / M4 Sync complete (owner-directed phase 2).** Manual
  and automatic sync, offline/error handling, token auth, schema-version
  mismatch, push/pull merge, and live refresh verified on real release desktop
  against a token-protected server. Remaining limits documented honestly
  (clock-skew LWW, token reuse/no per-device revocation, 4 MiB snapshot cap,
  unbounded tombstones, phone PWA remains online-only, no physical second-device
  test); M5 Linux/CI/versioning and M6 hardening/v1 remain later.

## Findings/resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Transport/dependency choice | Tauri has no network permission/plugin; adding one affects capability surface and rules require owner approval. | Owner chose direct Rust `reqwest` 0.13.5 confined to the desktop crate (`default-features=false`, `json` + `rustls`, 20s timeout) behind thin Tauri commands. JS capabilities remain `core:default` + five window actions; request goes to `{server}/api/v1/sync` with Bearer token when set, so path-prefixed reverse-proxy URLs work. |
| Secret storage/logging | Reusing server token could leak into logs/bundle/URL or allow unsafe URL forms. | Settings stored only in app-data `sync-settings.json` (Unix mode 600; Windows user-profile ACL), never bundled/logged; URL validation rejects non-http(s), missing host, embedded credentials, query/fragment; token trimmed ≥16 chars (matching server) with no whitespace/control; device name ≤80; save resets synced fingerprint. Network errors log only timeout/connect booleans, not token/URL. |
| Offline/sync status semantics | Sync failure must never block local logging; statuses must be distinguishable. | Rust returns calm outcomes: unreachable/timeout -> `offline`; 401/403 token rejection, 413 >4 MiB, 429, other non-2xx, bad JSON/URL -> `error`; local commands unaffected. UI shows Offline/Error message and keeps tasks/notes interactive; verified offline state with local task still visible then restored sync. |
| Pending/auto-sync correctness | Timestamp high-water marks break with clock skew/future remote rows; need no migration; avoid constant HTTP posts. | Store stable FNV-1a fingerprint of canonical local snapshot JSON in settings; pending = fingerprint differs; `auto_sync` returns immediately when unchanged. Auto trigger ~1.5s after data changes settle, focus/online, and 30s retry. Verified manual idempotence/auto-skip in Rust tests and auto-push in real UI run. |
| Schema mismatch | Old/new clients could silently mis-merge rows. | Added `SYNC_SCHEMA_VERSION = 3` + camelCase `schemaVersion` (serde default 3 for older payloads); core rejects mismatch before touching storage with validation; server returns JSON 400; core atomicity + server test prove mismatch rejected without data change. |
| Pull visibility in UI | After server merge local DB changes but React state would stay stale until restart. | On successful sync UI refreshes today's tasks, heatmap summaries, routines, past-day tasks, and reloads the daily note only when not dirty (`retryLoad` now forces persisted reload). Verified real server task and day note appeared in UI after manual sync without restart. |
| UI fit/a11y/bundle budget | Header compact gap is only 27 px; adding another header pill would overflow; JS headroom only ~4 KB. | Put desktop-only Sync button in existing heatmap footer (hidden in browser/PWA), reuse modal/button styling, labelled inputs/status `role=status` + inline validation `role=alert`, autoFocus URL. Compact 844×328: footer 746×34, Sync 65×24 inside footer, header brand gap 27, docWidth 844, no overflow. Build 97.38 KB JS gzip / 7.36 KB CSS / 0.50 KB HTML (~2.6 KB JS headroom remains — watch future UI). |
| Tests/evidence | Need honest verification and working history. | `npm run check` exit 0: 128 UI/13 files (3 new SyncControls tests), 70 core + 9 desktop + 15 server + 3 doctests, lint/tsc/fmt/clippy clean. Real release portable (16,448,512 bytes + web/) CDP + live server verified dialog/status, push+pull, server day-note refresh, offline message, restore, auto-sync push, compact fit, zero console errors; screenshots refreshed; final clean release PID 23564 left running from empty DB. Commits split core/server schemaVersion, desktop client, UI, docs. |

## Security/transport review summary

- Auth reuses existing Bearer token + server rate limit/Origin guard/no-store;
  owner explicitly approved token reuse; TLS via rustls for HTTPS; HTTP only for
  loopback/Tailscale/trusted LAN with token (documented in hosting guide).
- No new JS permissions/plugins; no token in frontend bundle, URL, or logs;
  local settings file mode 600 on Unix; validation rejects credential-bearing
  URLs.
- Known accepted risks: shared token has no per-device revocation; token stored
  in local file relies on OS profile ACLs on Windows; no certificate pinning;
  LWW relies on device clocks; 4 MiB cap; tombstones not purged.

## Remaining gaps (honest)

- Phone PWA remains online-only (no local offline write queue); online phone
  writes land directly in server state that desktop sync pulls.
- No physical second Windows/Linux desktop or real phone remote sync run; tests
  simulate devices via core/server snapshots and real release desktop against a
  local token-protected server.
- M5 remaining Linux `.deb`/AppImage + CI artifact builds/checksums/versioning
  and M6 hardening/v1 (budgets, backup/import, audits, native mobile decision,
  license, tag) are not done.
