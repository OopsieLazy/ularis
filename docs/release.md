# Releasing Tabular

This is the working release procedure for Tabular (M5). It covers the current
versioning scheme, local Windows builds, Linux CI bundles, checksums, and the
owner sign-off steps still required before a public release.

> **Naming note:** "Tabular" is a working/internal name. Public availability
> checks show active products using it; the owner selected **Ularis** (derived
> from Tabularis) on 2026-12-21, but the rename has not been executed yet — see
> [`docs/name-research.md`](name-research.md) and
> [`docs/rename-plan.md`](rename-plan.md). Complete formal name clearance and
> the staged rename before buying a domain, publishing store listings, or
> tagging a public v1 release; current v0.18 artifacts still use Tabular.

## Versioning (single source of truth)

The app version lives in **root `package.json`** (currently `0.18.0`). Every
other manifest must match it:

- `apps/ui/package.json` and `apps/desktop/package.json` (npm workspaces)
- `package-lock.json` root/workspace entries
- `Cargo.toml` `[workspace.package] version` (inherited by `tabular-core`,
  `tabular-server`, `tabular-desktop`; `/api/v1/health` reports this version)
- `apps/desktop/src-tauri/tauri.conf.json` `version`
- `CHANGELOG.md` heading `## [<version>]`

Run:

```bash
npm run version:check
```

`npm run check` runs this check first, and CI/release workflows run it too.
The release workflow also refuses a `vX.Y.Z` tag whose version does not match
root `package.json`.

To bump a release:

1. Edit root `package.json` to the new version.
2. Update the three workspace/tauri manifests and `Cargo.toml`.
3. Run `npm install --package-lock-only --ignore-scripts` to sync
   `package-lock.json`; a Cargo build/test updates `Cargo.lock` workspace crate
   versions.
4. Add the new `## [<version>]` section to `CHANGELOG.md`.
5. Run `npm run version:check` and the full `npm run check`.

## Local Windows builds

```bash
npm run check                      # version + UI + Rust checks
npm run package:windows            # portable folder: release/Tabular/
npm run package:windows:installer  # NSIS installer: target/release/bundle/nsis/
```

- **Portable folder** (`scripts/package-windows-portable.mjs`): builds the Tauri
  release executable without installers, copies `Tabular.exe`, writes
  `README.txt` + `Create Desktop Shortcut.cmd`, copies the built PWA assets into
  `web/` (used by the embedded Phone host), writes `SHA256SUMS.txt` for the exe
  and `web/` files, and creates/updates the Desktop `Tabular.lnk` shortcut on
  Windows. `release/` is git-ignored.
- **NSIS installer:** Tauri's installer bundle is written under
  `target/release/bundle/nsis/`. Code signing is out of scope unless the owner
  decides later; installers are unsigned.
- Verify checksums from the portable folder with `certutil -hashfile
  Tabular.exe SHA256`, PowerShell `Get-FileHash .\Tabular.exe -Algorithm
  SHA256`, or Git Bash `sha256sum -c SHA256SUMS.txt`.
- **Clean-profile installer verification is still required before calling M5
  done:** install, launch, create a task, upgrade over an existing version, and
  uninstall on a clean Windows user profile while confirming the app-data
  folder/DB is preserved as intended. Record the result in `docs/HANDOFF.md`.

## Local Linux builds

On a Linux host with the Tauri WebKitGTK dependencies installed:

```bash
npm run package:linux   # tauri build --bundles deb,appimage
```

Artifacts are written under `target/release/bundle/deb/` and
`target/release/bundle/appimage/`. The CI release workflow performs this on an
Ubuntu runner and writes checksums; **Linux `.deb`/AppImage builds and runtime
launch have not yet been verified locally or in CI** (as of v0.18.0). Record
runtime smoke results (launch, create task, frameless window/resize) before
marking M5 done.

## CI workflows

- `.github/workflows/ci.yml`:
  - `ui`: `npm run version:check`, then `npm run check:ui` (lint, typecheck,
    Vitest, production Vite build).
  - `rust`: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets
    -- -D warnings`, `cargo test --workspace` on Linux.
  - `security`: `npm audit --omit=dev --audit-level=high` and RustSec
    `cargo audit` (installed with `cargo install cargo-audit --locked`).
- `.github/workflows/release.yml` (triggered by pushing a `v*` tag or manually):
  - `verify`: installs Linux deps + workspace deps, checks tag vs `package.json`
    version, runs full `npm run check`.
  - `windows`: builds the portable folder + NSIS installer, packages
    `release/tabular-<version>-windows-x64-portable.zip` and
    `release/tabular-<version>-windows-x64-setup.exe`, writes
    `release/SHA256SUMS-windows.txt`, uploads them as workflow artifacts.
  - `linux`: builds `.deb` + AppImage, writes `SHA256SUMS.txt` in
    `release/linux/`, uploads as a workflow artifact.

**Status:** Both workflows are defined but **have not yet run on GitHub** (no
git remote is configured yet). The first push should confirm the Linux package
list, AppImage tooling, and `cargo audit`; fix any runner issues and record the
run link/results in `docs/HANDOFF.md`. The release workflow uploads artifacts to
the workflow run only — it does not publish a GitHub Release or sign binaries.

## Release checklist (execute once per release)

- [ ] Owner confirms scope, version, name/brand decision, and license (MIT
      recommended; `LICENSE` still pending).
- [ ] Version bumped in root `package.json`, workspace/Tauri manifests, Cargo
      workspace; `package-lock.json` and `Cargo.lock` synced; `CHANGELOG.md`
      has `## [<version>]`; `npm run version:check` passes.
- [ ] `npm run check` exits 0 (see `.opencode/skills/verify-tabular/SKILL.md`
      for expected counts and smoke checks).
- [ ] `npm run package:windows` exits 0; `release/Tabular/SHA256SUMS.txt`
      exists and verifies; clean launch works (no seeded DB/settings/secrets).
- [ ] `npm run package:windows:installer` exits 0; clean-profile install,
      launch, create task, upgrade, and uninstall verified (manual, record
      evidence; not yet done at v0.18.0).
- [ ] Linux `.deb`/AppImage built via release workflow/CI or Linux host; launch
      smoke verified; checksums recorded (not yet done at v0.18.0).
- [ ] CI `security` job passes (`npm audit` prod + `cargo audit`); record any
      accepted advisory with owner sign-off.
- [ ] No databases, secrets, `release/`, `dist/`, or build output committed;
      `git status` clean; `release/` ignored.
- [ ] Commit the release changes (`docs: release vX.Y.Z ...` or the documented
      release commit), create annotated tag `vX.Y.Z` on the verified commit, and
      push the tag so `.github/workflows/release.yml` builds artifacts.
- [ ] Download the workflow artifacts, verify SHA-256 files, run final smoke
      checks for Windows and Linux, and attach checksums/release notes to the
      GitHub Release once the remote/release process is approved.

## Out of scope / open items

- Code signing, store publishing, auto-update, and GitHub Release publishing
  are not implemented.
- Owner Linux server DNS/TLS deploy and real remote sync/hardware tests remain
  separate ops tasks.
- M4.5 physical hardware (recommended NTAG213/215 NFC tags + printed QR labels,
  USB 2D QR/NFC keyboard-wedge station, always-open helper, optional in-app NFC
  writing, physical tests) is deferred until the owner has funds for hardware;
  implement the recommended path then.
