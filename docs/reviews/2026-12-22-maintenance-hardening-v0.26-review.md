# Senior-developer review — v0.26.0 maintenance hardening

- **Date:** 2026-12-22
- **Scope:** v4 backup/sync compatibility fixture + integration test +
  `docs/backup-compatibility.md`; `scripts/check-bundle-budget.mjs`
  (`check:bundle`), `scripts/audit-deps.mjs` (`audit:deps`),
  `scripts/bump-version.mjs` (`version:bump`),
  `scripts/verify-release-artifacts.mjs` (`release:verify`), `check-version`
  Cargo.lock checks, package script/test updates, docs/version 0.26.0, rebuilt
  Windows artifacts and runtime smoke.
- **Verdict:** **Approved for the verified scope.** The maintenance scripts are
  dependency-free Node scripts, fail visibly on drift, avoid deleting or
  rewriting user data, and were exercised live (`version:bump`,
  `check:bundle`, `audit:deps`, `release:verify` failure + success). Limits
  (Linux artifact still v0.24, chronological unmaintained warning, Node 20
  toolchain, manual docs evidence) are recorded below.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Schema compatibility | Future `SYNC_SCHEMA_VERSION` bumps could silently break v4 manual/auto backups or allow untested fixture edits. | Checked-in `crates/core/tests/fixtures/backup-v4.json` covers active + tombstone rows for tasks/notes/routines/day tags, routine-linked task, task notes, and `weekdays`; `crates/core/tests/backup_compat.rs` restores exactly, checks repository-visible rows, and asserts `SYNC_SCHEMA_VERSION == 4` with an explicit failure message pointing to `docs/backup-compatibility.md`. Policy requires old-version conversion or clear rejection, tests, and a two-bump deprecation window. |
| Bundle budget | Manual Vite output is easy to forget when adding UI imports. | `check-bundle-budget.mjs` reads built `dist/index.html`, follows referenced entry JS/CSS, measures gzip level 9, and fails over 100 KB JS / 20 KB CSS; wired into `check:ui` and `check`. Tested pass at 95.94 KB JS / 7.88 KB CSS by its metric (Vite reports 97.07 / 7.96 KB) with ~4.06 KB script headroom. |
| Dependency audits | No automatic advisory checks; cargo-audit could be missing. | `audit-deps.mjs` runs `npm audit --omit=dev --audit-level=high`, probes `cargo audit --version`, and runs RustSec if present or prints install guidance. Live run: 0 npm vulnerabilities; cargo-audit loaded 1683 advisories and emitted 1 allowed warning (`chrono` unmaintained, RUSTSEC-2026-0543). |
| Version bump drift | Manual editing of manifests/locks/Tauri/Cargo/CHANGELOG caused past release metadata errors. | `bump-version.mjs` validates semver/date, updates 8 files including `Cargo.lock` and package-lock workspaces, prepends a dated CHANGELOG heading, supports `--dry-run`; used live for 0.25.0 -> 0.26.0. `check-version.mjs` now verifies Cargo.lock workspace crate versions too. `version:check` passed. |
| Release evidence | Hashes/shortcut/exe version/NSIS artifacts can be stale or mismatched. | `verify-release-artifacts.mjs` checks portable manifest hashes (all 18), README version string, Windows exe FileVersion/ProductVersion, Desktop shortcut target, current NSIS installer/stale installer warning, and Linux manifest when present. Tested pre-rebuild: failed as expected listing stale 0.25 exe/README and missing 0.26 NSIS; after rebuild: passed all checks with expected Linux-v0.24 note. |
| Script safety | Build helper scripts could accidentally mutate repo or delete artifacts. | Scripts are read-only except `bump-version` (only version/heading writes; dry-run available) and `clean:debug` (v0.25, preserves deliverables). No secrets/private data read; no new dependencies. |
| Version metadata | UI/desktop binary version could drift from package version. | `version:bump` updated manifests + Cargo.lock + lockfile; rebuilt portable exe reports FileVersion/ProductVersion 0.26.0; `release:verify` confirms. |
| Runtime regression | Packaging changes or new scripts could hide a broken launch. | Full `npm run check` passed after version bump; release portable CDP verified title and Settings -> Backup automatic-backup status, zero exceptions; clean app left running PID 20376 with empty 61,440-byte DB + 89-byte auto backup. |

## Verification evidence

- `npm run check` exit 0 at version 0.26.0 on Windows:
  - version check matches workspaces/Cargo/Cargo.lock/Tauri/package-lock/CHANGELOG
  - UI lint/typecheck/build pass; **146 UI tests / 15 files**
  - `check:bundle` PASS: entry JS 321.29 KB raw / **95.94 KB gzip** (4.06 KB
    headroom), CSS 42.02 KB raw / **7.88 KB gzip** (Vite report: 97.07 KB JS,
    7.96 KB CSS, 0.50 KB HTML)
  - Rust fmt/clippy clean; **75 core unit + 2 core `backup_compat` integration
    + 14 desktop + 18 server lib + 1 server main + 3 doctests**.
- `npm run audit:deps`: npm production audit **0 vulnerabilities**; RustSec
  `cargo audit` **1 allowed warning** (`chrono` 0.4.46 unmaintained,
  RUSTSEC-2026-0543; 1683 advisories loaded, no vulnerability failures).
- `version:bump -- 0.26.0 --dry-run` then live run updated 8 files + CHANGELOG;
  `version:check` passed; re-running `version:bump 0.26.0` was refused as
  already at that version (exit 1, no writes).
- `release:verify` before rebuild correctly failed (README/exe 0.25 vs expected
  0.26, missing 0.26 NSIS); after rebuild passed:
  - portable 18/18 SHA-256 files verified
  - exe FileVersion/ProductVersion 0.26.0
  - Desktop `Ularis.lnk` -> `release\Ularis\Ularis.exe`
  - NSIS `Ularis_0.26.0_x64-setup.exe` 6,539,556 bytes SHA-256
    `e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855`
  - Linux manifest 2/2 verified; note reports no v0.26 Linux artifacts
- Portable `release/Ularis/Ularis.exe` **16,917,504 bytes** SHA-256
  `05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e`
  (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.26.0); Desktop
  shortcut target verified.
- Runtime smoke on v0.26.0 release portable with CDP (`--remote-debugging-port=9228`):
  title `Ularis — daily consistency tracker`; Settings -> Backup showed
  `Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` + backups
  folder; zero page exceptions; clean app **PID 20376** (`Ularis`, responding)
  left running with `%APPDATA%\com.ularis.desktop\ularis.db` 61,440 bytes and
  89-byte `backups\ularis-auto-2026-12-22.json`.
- Linux v0.26.0 artifacts were not rebuilt because the WSL Ubuntu distro was
  removed during earlier disk cleanup; `release/linux/` retains v0.24.0
  `.deb`/AppImage with `SHA256SUMS.txt`.

## Limits / follow-ups

- `check:bundle` uses `zlib.gzipSync(..., { level: 9 })` (95.94 KB JS / 7.88 KB
  CSS); Vite's printed gzip metric is slightly different (97.07 KB / 7.96 KB).
  Both are under budget; docs report both to keep the distinction clear.
- `audit:deps` reports a RustSec **warning** for `chrono` being unmaintained
  (not a vulnerability). Replacing/updating chrono or adding a documented
  allow-list is follow-up work before v1.
- `release:verify` requires the current NSIS installer by default (can pass
  `--allow-missing-installer`); Linux artifacts are optional via
  `--require-linux` because local Linux packaging is not always present.
- Node remains 20.20.2 locally (Node 22 LTS migration still pending), clean
  VM/real Linux checks, server scheduled backups/corrupt-DB recovery, and
  signing/auto-update decisions remain open.
