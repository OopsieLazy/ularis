# Contributing to Ularis

Thanks for helping improve Ularis. It is a local-first daily task tracker
(Windows/Linux desktop via Tauri, plus a self-hosted web/PWA server) released
under the [MIT License](LICENSE).

## Ground rules

- Keep the app **local-first and privacy-respecting**: no telemetry, no
  third-party analytics, no accounts required, no secrets committed.
- Keep it small: avoid new runtime dependencies unless clearly justified; lazy
  load new UI so the initial JS stays under the **100 KB gzip** budget (20 KB
  CSS). Current sizes are printed by `npm run build:ui`.
- Preserve existing data: database migrations are forward-only
  (`crates/core/migrations/`), and backup/sync schema changes need
  compatibility tests. Never commit databases, `.env` files, tokens, build
  output, or release artifacts (`release/`, `target/`, `dist/` are ignored).
- Keep the public repository clean: CI workflow files and AI/agent tooling are
  intentionally local-only and git-ignored. **No GitHub Actions run
  automatically**; run the local gate before every commit.

## Local setup

Prerequisites and platform packages are in
[`docs/development.md`](docs/development.md). Quick version:

- Node.js ≥ 22.12 (Node 22 LTS; `.nvmrc`/`.node-version` pin verified 22.24.0), npm ≥ 10
- Rust ≥ 1.92 (stable), Cargo
- Windows: Visual Studio Build Tools C++ workload + WebView2 Runtime
- Linux: WebKitGTK 4.1/GTK3 dev packages (see `docs/development.md`)

```bash
npm ci
npm run check          # version check + UI lint/typecheck/tests/build + Rust fmt/clippy/tests
npm run dev:desktop    # Tauri dev window (Windows/Linux)
npm run dev:ui         # browser demo at http://localhost:1420
```

Common focused commands:

```bash
npm run lint
npm run typecheck
npm run test:ui
npm run build:ui
npm run check:rust
npm run version:check
npm run version:bump -- 0.30.0   # bump manifests/Cargo/Tauri/locks + prepend CHANGELOG heading
npm run clean:debug   # dry-run: node scripts/clean-debug.mjs --dry-run
npm run check:bundle  # after build:ui; enforces 100 KB initial JS / 20 KB CSS gzip
npm run audit:deps    # npm production audit + RustSec cargo audit if installed
npm run release:verify # after packaging; verifies hashes/exe version/shortcut/NSIS (+Linux if present)
```

Tauri/Rust builds can leave multiple GB of debug/release build caches and
symbols under `target/`. Run `npm run clean:debug` after heavy builds or when
the directory grows; it preserves `release/`, release executables, and the NSIS
installer bundle.

## Making a change

1. **Small, focused commits** using Conventional Commits (`feat(ui): ...`,
   `fix(core): ...`, `docs: ...`, `test: ...`, `chore: ...`).
2. **Add/update tests** for behavior changes. UI tests live beside source
   under `apps/ui/src/**/*.test.tsx`; Rust tests live in each crate/module.
3. **Run `npm run check`** and report what actually passed. Do not claim a
   check passed if it was not run. For UI changes, smoke-test the built app or
   browser demo; for backup/sync/storage changes, verify both successful and
   invalid inputs.
4. **Update docs** when behavior, setup, or release steps change:
   `README.md`, `CHANGELOG.md` (single-source version must match
   `package.json`), `docs/development.md`, `docs/release.md`,
   `docs/HANDOFF.md`, and the relevant ADR/review. Keep current-state facts
   consistent; old historical notes should be clearly dated.
   Backup/sync schema changes must follow
   [`docs/backup-compatibility.md`](docs/backup-compatibility.md) and keep the
   checked-in v4 fixture working (add an explicit conversion test before
   bumping `SYNC_SCHEMA_VERSION`).
   Optional desktop rolling backups live under
   `<app data>/backups/ularis-auto-YYYY-MM-DD.json` (not committed; plain JSON
   containing personal data, so keep private).
5. **Review** the diff for correctness, privacy/security, bundle size,
   accessibility (labels, keyboard, contrast), and maintainability. Avoid
   committing generated files or machine-specific paths/IPs.

## Releases (maintainer)

See [`docs/release.md`](docs/release.md) for the full checklist. In short:
run `npm run version:bump -- <version>` (then fill in the prepended
`CHANGELOG.md` section), run `npm run version:check` and `npm run check`,
rebuild Windows portable/NSIS and Linux `.deb`/AppImage artifacts, run
`npm run release:verify` (and inspect Linux checksums when built), smoke-test
the built app, and record evidence in `docs/HANDOFF.md` plus a dated review
note. The local-only workflows can be wired manually if desired; do not assume
remote CI/CD exists.

## Reporting issues / security

- Use GitHub Issues for bugs and feature requests; include OS, app version
  (Settings or release file), steps to reproduce, and sanitized logs. Never
  paste access tokens, sync settings, or private task/note contents.
- Security or privacy issues: contact the repository owner privately before
  public disclosure. Do not attach real databases or backup JSON files.

## License

By contributing, you agree that your contributions are licensed under the
MIT License included in this repository.
