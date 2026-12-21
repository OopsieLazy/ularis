# Changelog

All notable changes to Tabular are recorded here. The project uses pre-1.0
semantic-style milestone versions (`0.x.0`); the single source of truth is the
root `package.json`, verified against the other manifests by
`npm run version:check`. Dates are local development dates (UTC offsets may
differ on release).

## [Unreleased]

### Planned

- Public rename from working name "Tabular" to **Ularis** (derived from
  Tabularis), including a staged refactor of packages/crates/binary, UI/PWA
  brand strings, Tauri identifier/data migration decisions, release/CI/deploy
  names, docs/screenshots, and the repository directory. Owner selected Ularis
  on 2026-12-21; see `docs/name-research.md` (including derived candidates
  Tularion/Ularisio/Ularion/Ularity) and `docs/rename-plan.md`. No rename has
  been executed yet.

## [0.18.0] - 2026-12-20

### Added

- Single-source version metadata aligned at `0.18.0` across npm workspaces,
  Cargo workspace, Tauri config, `package-lock.json`, and this changelog, with
  `npm run version:check` (included in `npm run check`) to fail fast on drift.
- Release checklist/process doc (`docs/release.md`), `CHANGELOG.md`, and
  release scripts: Windows NSIS installer (`npm run package:windows:installer`),
  Linux `.deb`/AppImage bundles (`npm run package:linux`), and SHA-256
  checksums inside the portable Windows folder.
- CI tag release workflow (`.github/workflows/release.yml`) for verified
  Windows portable/installer and Linux `.deb`/AppImage artifacts with
  checksums, plus npm production dependency/RustSec audit job in CI.
- Public name-availability research (`docs/name-research.md`): "Tabular" is in
  use by multiple active software products, stores, and registries; rename
  candidates and preliminary checks recorded for owner decision.

### Changed

- Portable Windows README now shows the app version, updated hardware guidance,
  and integrity instructions; `release/Tabular/SHA256SUMS.txt` lists SHA-256
  hashes for the executable and bundled PWA assets.

### Deferred

- M4.5 remaining physical hardware work (recommended NTAG213/215 NFC NDEF tags
  + printed QR labels, phone camera/NFC into HTTPS Tailscale PWA, USB 2D
  QR/NFC keyboard-wedge reader/always-open PC station helper, optional in-app
  NFC write flow, and physical hardware tests) is deferred until the owner has
  funds for hardware. The recommended path is approved and will be implemented
  then.

## [0.17.0] - 2026-12-20

### Added

- M4.5 phase 2 one-off task transfer/reschedule: Move arrow on one-off Today
  and past-day rows, lazy **Move task** dialog (today/future destination,
  title/notes/completion preserved, inline validation/errors), core
  `Database::transfer_task`, authenticated `POST /api/v1/tasks/{id}/transfer`,
  desktop/HTTP/demo `transferTask`, Today/past lists and heatmap refresh after
  move; routine occurrences rejected/hidden.

## [0.16.0] - 2026-12-20

### Changed

- Header **Settings** dropdown consolidates desktop Phone access, Day tags,
  Sync, and Year overview (browser/PWA Year overview only) with keyboard,
  outside-click, Escape, and focus handling; heatmap footer returns to Today
  stat + plain Less/More and Scheduled legends.

## [0.15.0] - 2026-12-20

### Added

- M4.5 phase 1 physical wall-calendar day tags: schema v4 `day_tags` with
  opaque UUIDv7 tags and tombstones, sync schemaVersion 4, authenticated
  `/api/v1/day-tags` routes, desktop tag/QR commands (local Rust `qrcode` SVG),
  `?tag=` deep links after auth, past-day completion toggles + heatmap/routine
  refresh, lazy desktop Settings → Day tags dialog/printable QR label sheet,
  recommended NFC/QR workflow documentation, and security audit fixes
  (no-redirect sync client, CSP/COOP/CORP hardening, Tauri CSP, HSTS deploy
  templates, private-file permissions, CSPRNG token doc).

## [0.14.0] - 2026-12-20

### Added

- M4 Sync complete: desktop Rust `reqwest` sync client, local settings/token,
  manual/auto sync, offline/error status, FNV-1a pending skip, schema-version
  guard, live data refresh after pull, and Settings → Sync dialog.

## Earlier milestones

| Version | Milestone | Summary |
| --- | --- | --- |
| 0.13.0 | M4 phase 1 | Full-snapshot deterministic merge engine + authenticated `POST /api/v1/sync` with schema version guard. |
| 0.12.0 | M3.9 | Built-in desktop Phone host (embedded token-protected server, Tailscale/LAN URLs + token dialog) and `npm run host:pwa`. |
| 0.11.0 | M3.8 + M5 Windows | Task/day Markdown + printable HTML year overview exports, unique HTTPS path hosting, Windows portable folder + Desktop shortcut. |
| 0.10.0 | M3.7 | Weekday recurring routines, future one-off task dates, accessible schedule markers/legend on heatmap. |
| 0.9.0 | v0.9 UI cleanup | Single-line header brand beside logo; tagline removed. |
| 0.8.0 | M3.6 frame follow-up | Header-integrated window controls, rounded card, no separate title rail/notches. |
| 0.7.0 | M3.6 | Large/Compact + Today-panel persistence and custom frameless rounded desktop widget frame. |
| 0.6.0 | M3.5 | Auto-fit Large heatmap + Large/Compact size toggle. |
| 0.5.0 | M2.5 + M3 | Adaptive heat + Tasks consistency tab; hosted token-protected server, PWA, token gate. |
| 0.4.0 | M2 | Daily notes, day detail, keyboard-accessible heatmap, midnight rollover, accessibility pass. |
| 0.2.0 | M1 | Local tasks, Today panel, live heatmap logging loop. |
| 0.1.0 | M0 | Bootstrap foundation: operating rules, ADRs, workspace skeleton, heatmap preview. |
