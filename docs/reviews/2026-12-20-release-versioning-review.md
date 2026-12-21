# Senior-developer review — v0.18 release engineering, versioning, and name research

- **Date:** 2026-12-20
- **Scope:** single-source version `0.18.0` across npm workspaces / Cargo
  workspace / Tauri config / lockfiles / `CHANGELOG.md`; `scripts/check-version.mjs`
  (`npm run version:check` in `npm run check`); `scripts/package-windows-portable.mjs`
  version/README/SHA-256 changes; `package.json` scripts
  (`package:windows:installer`, `package:linux`); `CHANGELOG.md`;
  `docs/release.md`; `docs/name-research.md`; roadmap/ADR 0015 M4.5 hardware
  deferral; `.github/workflows/ci.yml` version/security job and new
  `.github/workflows/release.yml`
- **Verdict:** **Approved for the verified scope.** Windows version metadata,
  portable checksums, and NSIS artifact build are verified locally. Linux
  bundles, GitHub Actions runs, and clean-profile Windows install/upgrade/
  uninstall remain explicitly unverified M5 gaps.

## Findings / resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Version drift | Desktop installer, server `/api/v1/health`, npm packages, and changelog could disagree; a release tag could point at a different manifest version. | Root `package.json` is the single source (`0.18.0`). `check-version.mjs` checks workspace package manifests, Tauri config, `[workspace.package]` Cargo version, member `version.workspace = true` inheritance, package-lock top-level/root/workspace entries, and CHANGELOG heading. `npm run check` runs it first; release workflow rejects mismatched `vX.Y.Z` tags. |
| Checksums/integrity | Portable folder had no way to verify the exe/PWA assets; artifacts need checksums for release. | Portable script writes sorted `release/Tabular/SHA256SUMS.txt` (14 files: exe + `web/` + README/shortcut; excludes itself) after files settle; verified all 14/14 lines by recomputing with Node crypto. Windows FileVersion/ProductVersion 0.18.0 verified via `VersionInfo`. Release workflow writes portable zip/setup checksums (`SHA256SUMS-windows.txt`) and Linux `SHA256SUMS.txt`. |
| Installer/release scripts | NSIS/Linux build commands were ad hoc; no reproducible scripts or documented release process. | Added `package:windows:installer` (verified locally: `Tabular_0.18.0_x64-setup.exe`, 4,599,566 bytes, SHA-256 `45736a06...b479`) and `package:linux` (`--bundles deb,appimage`; not built locally). `docs/release.md` documents commands, version bump, checklist, checksums, tag flow, and remaining verifications. `CHANGELOG.md` added with `## [0.18.0]`. |
| CI security/release | Security audit recommended external CVE scans; tag artifacts/checksums were not configured; CI still never run remotely. | `ci.yml` adds `npm run version:check`, `security` job running `npm audit --omit=dev --audit-level=high` (0 vulnerabilities locally) and `cargo install cargo-audit --locked` + `cargo audit`; `release.yml` re-runs full checks + tag match, builds Windows portable zip/NSIS and Linux `.deb`/AppImage, uploads workflow artifacts + checksums. YAML parsed successfully. CI/release runs remain unverified (no remote); `cargo audit` not run locally. |
| Security of release workflow | Audit/build workflows must not leak secrets or publish unsigned artifacts unintentionally. | `permissions: contents: read` only; no secret printing; no GitHub Release publish and no signing; tag-trigger/manual dispatch only (not PR code); uses `npm ci` lockfile. Non-blocking follow-up: pin third-party actions to commit SHAs if supply-chain hardening becomes a requirement. |
| Performance | Version/checksum steps could slow checks or alter UI budget. | Version check is a tiny file-read script; checksum hashing adds negligible time to packaging; UI build hashes unchanged (initial 99.50 KB gzip JS, CSS 7.52 KB, HTML 0.50 KB, ~0.5 KB headroom); release exe remains 16,772,608 bytes. |
| M4.5 deferral | Owner wants physical hardware work recorded for later when funds are available; shouldn't be marked done or silently dropped. | Roadmap M4.5 remaining section, summary row, approval log, ADR 0015 status/amendment, README, HANDOFF, portable README, and verify skill explicitly say recommended NTAG213/215 NFC + QR labels, USB 2D QR/NFC keyboard-wedge station helper, optional in-app NFC write, and physical hardware tests are deferred pending owner funds and will be implemented then. Phase 1 + transfer remain done. |
| Name verification | "Tabular" could collide with existing products; a rename affects productName/identifier/data folder. | `docs/name-research.md` records public evidence (Databricks Tabular, `tabular.email`, Tabular Editor, legacy tablature app, App Store CSV scanner, npm/crates `tabular`, registered `.com`/GitHub handle) and preliminary-checked candidates **Fernwins, Plotfern, Yeargrove, Tallyear** (+ Heatfern caveat), rejected similar names, and the Tauri identifier/data migration consideration. Explicitly not legal/trademark clearance; no rename performed; owner decision requested before public release. |
| Docs/maintainability | New versioning/release flow must be discoverable for a beginner/new agent. | README quick commands/docs links/repo map, `docs/release.md`, `docs/development.md` command table/evidence, ARCHITECTURE status/folder map, HANDOFF state/next steps, roadmap v0.18 approval log, verify-tabular skill updated. |

## Verification evidence (v0.18)

- `npm run check` exit 0 (now starts with `npm run version:check`): **133 UI
  tests / 14 files**, **74 core + 12 desktop + 17 server** unit tests + **3
  doctests**; lint, typecheck, fmt, clippy clean; version check reports `0.18.0`
  matches workspaces/Cargo/Tauri/package-lock/CHANGELOG.
- `npm run package:windows` exit 0: `release/Tabular/Tabular.exe`
  **16,772,608 bytes**, FileVersion/ProductVersion **0.18.0**; README version,
  integrity, and deferred-hardware text present; `SHA256SUMS.txt` 14 files
  verified 14/14, exe SHA-256
  `914b4ca430957caeca9bb634da27afb4e212412b9275c3999710cf13e819de8f`;
  clean launch from empty schema-v4 DB left running **PID 33560** (61,440 bytes,
  no sync settings/phone token/tag base); Desktop `Tabular.lnk` verified.
- `npm run package:windows:installer` exit 0:
  `target/release/bundle/nsis/Tabular_0.18.0_x64-setup.exe` 4,599,566 bytes,
  SHA-256 `45736a06abb07e415137c2802fc75b4e496ae6a9d4846998cb2574bd3293b479`
  (unsigned; install/upgrade/uninstall not performed).
- `npm audit --omit=dev --audit-level=high`: `found 0 vulnerabilities`.
- Workflow YAML parsed successfully via Python `yaml.safe_load`; scripts pass
  `node --check`. **GitHub Actions CI/release workflows have not run** (no git
  remote configured); Linux `.deb`/AppImage not built; `cargo audit` not run
  locally; clean-profile installer install/uninstall not performed.

## Limits / next M5/M6 work

- Verify `.github/workflows/ci.yml` and `release.yml` on GitHub after the owner
  adds a remote; confirm Ubuntu WebKitGTK/AppImage dependencies and cargo-audit
  install, then record workflow run links/results.
- Build and launch Linux `.deb`/AppImage; verify frameless transparency/resize
  on Linux.
- Verify Windows NSIS install, launch, create task, upgrade, uninstall, and
  data-folder expectations on a clean Windows user profile; record evidence.
- Owner decision on public name (candidate list in `docs/name-research.md`) and
  SPDX license before public v1; then implement rename/identifier/migration
  plan if chosen.
- M4.5 physical hardware work resumes when owner funds are available
  (recommended NFC/QR tag/scanner station path).
