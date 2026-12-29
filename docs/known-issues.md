# Known issues and accepted limits — v1.0.0 (updated v1.2.0)

- **Date:** 2026-12-26 (v1.2.0 note 2026-12-29)
- **Owner decision:** On 2026-12-26 the owner chose to **tag v1.0.0 with
  owner-accepted known issues** after fixing the v0.42 project limits. These
  are explicitly accepted for the v1.0.0 tag; they are not hidden claims of
  completion.
- **v1.3.0 update (2026-12-29):** Phone access now uses human-friendly 7-word
  passphrases for new tokens (56 bits; intended for the rate-limited
  local/Tailscale host) and adds **New passphrase** rotation; existing 64-hex
  tokens remain valid until rotated, so paired phones/Desktop Sync using the old
  token keep working until you rotate and re-enter the new passphrase once. The
  phone token gate accepts spaces/case and has Show/Hide. Local Windows
  portable/NSIS artifacts were rebuilt at 1.3.0 with the updater signature and
  Desktop shortcut verified; local `release/linux/` remains v0.24.0, Windows
  builds remain unsigned as accepted, and physical phone typing/scan remains an
  owner check.
- **v1.2.0 update (2026-12-29):** desktop Phone access now shows scannable
  local QR codes for reachable Tailscale/Wi-Fi URLs (address only — never the
  access token; enter the token once on the phone) and the singleton schedule
  dot is centered in heatmap cells; schema/sync remain v8. Local Windows
  portable/NSIS artifacts were rebuilt at 1.2.0 with the updater signature and
  the Desktop shortcut verified; local `release/linux/` remains v0.24.0 until
  Linux packages are built on a tag, Windows builds remain unsigned as accepted,
  and physical phone camera scan remains a quick owner check.
- **v1.1.0 update (2026-12-26):** desktop auto-update from signed GitHub
  Releases shipped (prompt before install; optional launch check), the updater
  secret `TAURI_SIGNING_PRIVATE_KEY` was added via the existing repository
  credential, dry-run run `52022612375` passed, and tag `v1.1.0` / run
  `52024140503` published the GitHub Release
  (https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0) with Windows
  portable/NSIS + updater signature, Linux `.deb`/AppImage + updater signature,
  checksums and `latest.json`. All v1.1.0 Windows builds remain **unsigned** because the owner
  backburnered the Authenticode certificate on 2026-12-26 (no recurring monthly
  subscription); update integrity uses the Tauri updater signature + HTTPS
  GitHub Releases + published SHA-256 manifests (SHA-256 is not a SmartScreen
  trust substitute). A real installed upgrade 1.0.9 -> published 1.1.0 via the
  live manifest passed on the current Windows profile. Accessibility hardening
  shipped (skip link, shortcut metadata, modal
  background `inert`, `prefers-contrast` tokens, focus/status fixes); human live
  assistive-tech sessions remain deferred as noted below.

## Accepted for v1.0.0 (owner ops / deferred)

1. **Linux desktop artifacts are v0.24.0.** WSL Ubuntu was removed during disk
   cleanup; v0.25.0-v1.0.0 rebuilt Windows artifacts only. The Linux build
   script (`npm run package:linux`), v0.24 `.deb`/AppImage manifest (2/2), and
   install notes remain; rebuilding current Linux packages + a real Linux
   compositor/clean-VM smoke is a follow-up.
2. **Human/native accessibility sessions are deferred.** Automated axe 0
   evidence, keyboard/reflow/reduced-motion/forced-colors checks, and the
   documented heatmap 2.5.8 exception + alternatives exist; the owner live
   Narrator/keyboard session and external disabled-user/native NVDA/JAWS/
   VoiceOver/TalkBack/switch/voice sessions remain follow-ups. No strict
   heatmap 2.5.8 conformance is claimed.
3. **Installers are unsigned (v1.0.0 and published v1.1.0 builds).** The
   owner put a Windows Authenticode certificate on the backburner on 2026-12-26
   to avoid a recurring monthly subscription; SmartScreen may warn and this is
   accepted. v1.1.0 update integrity uses the Tauri updater signature (pinned
   public key) plus HTTPS GitHub Releases and published `SHA256SUMS-windows/
   linux.txt` manifests; SHA-256 checks verify downloads but do not replace
   publisher trust. The updater secret and v1.1.0 GitHub Release are configured;
   a real installed 1.0.9->1.1.0 update via the live manifest passed. Remaining:
   clean-VM/interactive wizard visual check, MSI, optional free SignPath
   Foundation/paid certificate if revisited, and real Linux desktop clean-VM
   checks.
4. **Static hub deployment and later release ops remain owner ops.**
   `hub/dist` builds/checks locally with canonical `apps.nottco.com`, hidden
   donation slot, one Ularis card; Cloudflare Pages/DNS, second card, and
   donation URL are not performed here. The v1.1.0 GitHub Release, artifacts and
   `latest.json` were published by the public tag workflow; future releases use
   the same tag push.
5. **Hosted/server and off-device backup limits documented in hosting/release
   docs.** Manual JSON backups and rolling desktop/server backups exist; off-
   machine/encrypted copies and periodic restore drills remain operator tasks.
   Browser-local static mode has no browser-to-server sync. QR pairing/
   short-lived token work stays last by owner decision.
6. **M4.5 physical day tags/scan-station hardware remains deferred pending
   owner funds** (QR/NFC writing/station helper/physical tests).

## v1.0.0 product limits (documented design boundaries)

- Project dependencies support FS/SS/FF/SF with non-negative working-day lag
  0..3650; no negative lag/leads, lags beyond 3650, or in-place dependency
  type/lag editing (remove/re-add to change).
- Working calendars use whole working weekdays plus explicit non-working dates
  (max 500); no working hours, partial days, per-resource calendars, or
  automatic holiday imports.
- Parent tasks auto-span direct children and derive completion; their dates are
  not independently editable while they have children. Existing edges touching
  parent tasks from older data are ignored for scheduling.
- Resources/costs are lightweight solo metadata: optional task assignee and
  flat cost in minor units plus a plain project currency label; no rates,
  time tracking, resource leveling, budgets by category, or accounting.
- Baseline stores one active snapshot of current active task dates; tasks
  created after saving a baseline have no baseline bar until re-saved; no
  multiple baselines or baseline reporting export.
- Critical path is a read-only zero-float highlight over leaf tasks on the
  project working calendar; no resource-constrained critical path.
- Drag editing is pointer-only (move/resize bars, no drag connector drawing);
  the task table remains the keyboard/AT editing path.
- Dates use inclusive calendar days; project timeline month labels remain
  fixed English short months. Parent/baseline/dependency metadata is not yet
  shown in task/day Markdown exports or CSV (project data is in JSON backup/
  sync).
- Task `Tasks` consistency board/heatmap and Daily views remain local-first
  desktop/server/PWA behavior; no accounts, telemetry, integrations, or plugins.

## v1.1.0 updater/signing notes (not v1.0.0 tag blockers)

- Auto-update downloads only from the signed GitHub Releases manifest and
  installs only after the user confirms **Install update**. Automatic
  installation applies to the NSIS-installed desktop app; the portable
  `Ularis.exe` copy is manual-update only, and Linux `.deb` installs do not use
  the AppImage updater path.
- v1.0.0 had no updater, so the first updater-capable release (v1.1.0+) must be
  installed manually once. Future updates require the Tauri updater private key
  (kept outside the repo; add it as GitHub secret
  `TAURI_SIGNING_PRIVATE_KEY` and back it up). Losing the key prevents existing
  installs from accepting updates signed by a new key.
- GitHub Actions tag releases were added as the public workflow exception;
  `TAURI_SIGNING_PRIVATE_KEY` is configured, dry-run run `52022612375` and
  tag run `52024140503` passed, and `v1.1.0` is published. Windows Authenticode
  signing is backburnered (no monthly cost) and not active in published unsigned
  builds; update integrity uses the Tauri signature + SHA-256 manifests. Real
  installed upgrade 1.0.9 -> 1.1.0 via the live manifest passed; clean-VM
  Linux/Windows checks remain open.
