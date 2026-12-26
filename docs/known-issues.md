# Known issues and accepted limits — v1.0.0 (updated v1.1.0)

- **Date:** 2026-12-26
- **Owner decision:** On 2026-12-26 the owner chose to **tag v1.0.0 with
  owner-accepted known issues** after fixing the v0.42 project limits. These
  are explicitly accepted for the v1.0.0 tag; they are not hidden claims of
  completion.
- **v1.1.0 update (2026-12-26):** desktop auto-update from signed GitHub
  Releases is implemented (prompt before install; optional launch check), and
  the GitHub Actions release workflow plus conditional Windows Authenticode
  signing hook are ready. v1.1.0 builds remain **unsigned** until the owner
  supplies a certificate/cloud-signing secrets; GitHub secrets, tag `v1.1.0`,
  and GitHub Release publishing are owner ops. Accessibility hardening shipped
  (skip link, shortcut metadata, modal background `inert`, `prefers-contrast`
  tokens, focus/status fixes); human live assistive-tech sessions remain
  deferred as noted below.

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
3. **Installers are unsigned (v1.0.0 and current v1.1.0 local builds) and
   auto-update requires release setup.** v1.1.0 adds the signed-manifest
   updater, lazy update dialog, release workflow, and optional Authenticode
   hooks (`docs/signing.md`), but a code-signing certificate/Azure Artifact
   Signing account and GitHub repository secrets have not been purchased/added
   yet. SmartScreen may warn until then. Clean-VM/interactive wizard visual
   check, MSI, and auto-update without GitHub secrets/Release remain owner
   decisions/ops.
4. **Static hub deployment and GitHub Release upload are owner ops.**
   `hub/dist` builds/checks locally with canonical `apps.nottco.com`, hidden
   donation slot, one Ularis card; Cloudflare Pages/DNS, GitHub Release binary
   upload, second card, and donation URL are not performed here.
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
  GitHub secrets and the first `v1.1.0` tag/publish are still owner ops. Windows
  Authenticode signing is conditional on certificate secrets and is not active
  in the current unsigned local builds.
