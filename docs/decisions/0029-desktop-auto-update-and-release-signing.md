# ADR 0029 — Desktop in-app updates, GitHub tag releases, code-signing scaffold, and accessibility hardening

- **Status:** Accepted and implemented for v1.1.0 (2026-12-26); tagged and
  published on GitHub Releases. Windows Authenticode certificate is **backburnered
  by owner** (no monthly subscription; unsigned/SmartScreen warning accepted;
  integrity via Tauri updater signature + HTTPS + published SHA-256 manifests).
  Accessibility hardening implemented and verified.
- **Deciders:** Owner (2026-12-26 prompt: “continue assistive measures, and
  begin signed installers (with auto update), whether it is watching for changes
  on git repo or etc”; answers: **Accessibility hardening now**, **GitHub
  Releases + prompt**, **GitHub Actions on tags**; asked certificate prices and
  whether a lone exe can avoid buying one) and Agent (design, implementation,
  tests, docs, release scripts).
- **Related:** `docs/signing.md`, `docs/known-issues.md`, `docs/release.md`,
  `docs/ux.md`, `docs/disability-accessibility-pass.md`,
  `apps/desktop/src-tauri/tauri.conf.json`,
  `apps/desktop/src-tauri/src/lib.rs`, `apps/ui/src/data/desktopUpdater.ts`,
  `apps/ui/src/features/updates/UpdateDialog.tsx`,
  `scripts/windows-signing.mjs`, `scripts/package-windows-installer.mjs`,
  `scripts/generate-updater-manifest.mjs`,
  `.github/workflows/release.yml`,
  `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`.
- **Owner amendment (2026-12-26):** Windows Authenticode certificate/cloud
  signing is **backburnered** by the owner to avoid a recurring monthly
  subscription. Published v1.1.0 Windows builds remain unsigned (SmartScreen
  warning accepted known issue). Update integrity relies on the Tauri updater
  signature (Ed25519/minisign public key pinned in `tauri.conf.json`) over HTTPS
  GitHub Releases, plus published `SHA256SUMS-windows/linux.txt` manifests for
  manual download verification. SHA-256 checks are not a substitute for
  publisher identity/SmartScreen trust and are not trusted alone for auto-update.
  Free SignPath Foundation (application) or a paid certificate can be added via
  secrets later without code changes. Real installed upgrade 1.0.9 -> published
  1.1.0 via the live manifest passed (temporary local signed test build, not
  published); updater key backup steps are in `docs/signing.md`.

## Context

v1.0.0 is tagged with owner-accepted issues: unsigned installers/no auto-update
and human accessibility sessions deferred. The owner asked to continue
assistive measures and begin signed installers with auto-update, wondering
whether auto-update watches the git repo and whether a lone portable exe avoids
certificate costs.

Auto-update is not a git watcher. Tauri’s updater checks a signed HTTPS JSON
manifest; a release workflow builds artifacts and publishes that manifest per
version tag. WebView2 cannot silently trust an unsigned exe; legitimate
SmartScreen trust requires an Authenticode certificate/cloud signing account
(prices researched in `docs/signing.md`), while a lone portable exe still works
if the owner accepts the warning/manual update trade-off.

## Decision

1. **Auto-update via GitHub Releases + explicit prompt.** Add
   `tauri-plugin-updater 2.14.1` as a desktop-only Rust dependency (no new JS
   dependency/plugin capability). Configure pinned production public key and
   endpoint
   `https://github.com/OopsieLazy/ularis/releases/latest/download/latest.json`.
   Rust commands `check_for_updates` and `install_update` wrap the plugin so the
   UI receives only version/notes/date metadata and never URL/signature values
   or direct plugin permissions.
2. **Update UX.** Lazy `UpdateDialog` supports checking, up-to-date, available,
   error/retry, download progress/installing, and installed states; explicit
   **Install update** confirmation only. Settings -> **Check for updates** opens
   it manually; optional launch check defaults On (`ularis.updates.autoCheck`)
   and opens the prompt only when a newer release exists (quiet on offline
   errors). Portable copies (`Ularis.exe`) are detected, automatic install is
   disabled, and the dialog points to GitHub Releases for manual replacement.
3. **GitHub Actions tag release workflow.** Publish
   `.github/workflows/release.yml` (owner-approved exception to the local-only
   workflow policy; other workflows stay local/ignored). On `v*` tags it runs
   the full check, builds Windows portable/NSIS + signed updater artifact and
   Linux `.deb`/AppImage + signed updater artifact, runs
   `scripts/verify-release-artifacts.mjs`, generates `latest.json` + release
   notes from `CHANGELOG.md`, and publishes a GitHub Release with all assets.
4. **Free Tauri updater signing keypair.** Generate it locally outside the repo;
   commit only the public key. Private key is never in the repo and must be
   added to GitHub secret `TAURI_SIGNING_PRIVATE_KEY` (plus password if set).
   First updater-capable build must be manually installed once because v1.0.0
   has no updater.
5. **Conditional Windows Authenticode signing scaffold (cert later).** Add
   env-driven Tauri `--config` signing options (`WINDOWS_CERTIFICATE_THUMBPRINT`
   and `WINDOWS_SIGN_COMMAND`), a Node installer wrapper, optional PFX import
   steps in the workflow, and Authenticode reporting/enforcement
   (`release:verify --require-signed`). Builds stay unsigned without a
   certificate; `docs/signing.md` records current costs/options and answers the
   lone-exe question. No certificate or cloud-signing secret is stored in the
   repo.
6. **Accessibility hardening (assistive measures).** Add a visible-on-focus skip
   link to a focusable `<main>` landmark, `aria-keyshortcuts` metadata for
   tabs/quick-add, `inert` isolation of background siblings while modals are
   open, stronger `prefers-contrast: more` tokens, stable focus after
   project/task create/delete, timeline hint linkage via `aria-describedby`,
   loading `role=status` announcements, and token-gate error
   description/`aria-invalid`. Keep the table-first/keyboard contract and no new
   runtime UI dependencies.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Poll git commits/branches from the app | Not a release channel; exposes source changes without signed binaries and unnecessary network/source exposure. Tags/releases with signed manifests are the update unit. |
| Silent background auto-install | Could interrupt work/update over poor connections; owner selected prompt-based updates. |
| `tauri-plugin-updater` JS package + updater permissions | Adds JS surface and exposes plugin commands/URLs to webview; Rust wrappers keep the capability surface narrow. |
| Require an Authenticode cert before shipping updater | Blocks progress on a purchase; Tauri updater signatures are independent and free, so ship verified updater path with optional Authenticode hook. |
| Self-signed certificate to “look signed” | Not trusted by other machines unless every user installs a root cert; does not solve SmartScreen. |
| Assert human accessibility pass | Cannot substitute for disabled-user/native AT sessions; add automated/assistive improvements and evidence only. |

## Consequences

- **Positive:** Desktop users get calm, signed-manifest updates from GitHub
  Releases with no automatic install; version metadata only; portable users are
  told honestly to update manually. Tag pushes can produce a complete release
  plus `latest.json` once secrets are set. Accessibility improves for keyboard,
  screen-reader, high-contrast, and modal users. Certificate/signing is one
  secret away from enforcement.
- **Trade-offs/limits:** New Rust dependency + updater/zip/reqwest code increases
  binary size (initial JS +0.64 KB check / +0.63 KB Vite gzip; lazy UpdateDialog
  ~1.9 KB gzip). Startup check makes one HTTPS request by default (can be turned
  off). Updater signature key must be backed up; GitHub secrets/tag/Release are
  owner ops. Windows Authenticode still requires owner purchase/provisioning;
  unsigned builds may warn. Portable copy cannot auto-install; `.deb` does not
  auto-update. Linux v1.1 artifacts come from CI (local Linux artifacts remain
  v0.24.0). Human live assistive-tech sessions remain open.
