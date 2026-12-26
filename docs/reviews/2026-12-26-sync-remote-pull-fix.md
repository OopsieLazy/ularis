# Senior-developer review — fix remote-only additions never pulled by desktop auto sync

- **Date:** 2026-12-26
- **Scope:** `apps/desktop/src-tauri/src/sync.rs`,
  `apps/desktop/src-tauri/src/lib.rs` (auto-sync pull behaviour)
- **Verdict:** Fixed and covered by regression test. No schema, dependency, UI
  contract, or server route changes.

## Reported symptom

A Windows/Linux Ularis desktop app did not automatically receive additions made on
a Tailscale-connected iPhone. The phone's changes appeared only on the phone/server
side until manual Sync now or a local desktop edit.

## Root cause

`auto_sync` (called by the UI's 1.5 s post-edit timer, 30 s retry, focus, and
online events) invoked `run_sync(state, true)` with `only_if_pending = true`.
`run_sync` hashed the **local** snapshot and returned immediately when that
fingerprint matched `last_synced_fingerprint`, without any HTTP request. Phone
writes change only server state, so the desktop fingerprint never changed and every
automatic attempt was skipped. Manual Sync now passed `false`, which is why manual
sync worked.

## Fix

- Removed the `only_if_pending` shortcut entirely: `run_sync(state)` always posts
  the local snapshot to `{server}/api/v1/sync` and applies the returned merged
  snapshot. The existing deterministic merge is idempotent and the personal dataset
  is small, so always syncing on the existing triggers is correct and simple.
- `sync_now` and `auto_sync` both call the same full sync.
- No UI change needed: `runAutoSync` already applies successful outcomes and the
  existing live-refresh handler reloads tasks/heatmap/routines/day/unedited note.

## Regression test

In `sync::tests::sync_roundtrip_reaches_real_server_and_merges_both_ways`:

1. Desktop syncs first task to a real local Axum server.
2. Test asserts `get_sync_info().pending == false` (local unchanged).
3. A second connection to the server SQLite DB creates `Phone-added task`
   (simulating the phone writing server state).
4. Sync runs again; test asserts `tasks == 2` and the phone task exists in the
   local desktop DB.

## Verification

- `cargo fmt --all -- --check` exit 0
- `cargo test -p ularis-desktop --lib sync` — 4 passed, 0 failed
  (`settings_validate_normalize_and_persist`, `fingerprint_changes_when_local_snapshot_changes`,
  `sync_rejects_redirects_without_following_them`,
  `sync_roundtrip_reaches_real_server_and_merges_both_ways`)

## Honest limits / notes

- Verified against a real local Axum server over loopback, not a physical iPhone +
  Tailscale run in this session.
- Slightly more periodic network requests (one small snapshot every 30 s/focus/
  online while configured) are the accepted trade for never missing remote-only
  changes. Offline/error outcomes still never block local logging.
- Unrelated pre-existing uncommitted work in this repository was left untouched.
