# Desktop updates, release automation, and code signing (v1.1.0, ADR 0029)

This guide covers the desktop in-app updater, the GitHub Actions tag release
workflow, and what it takes to produce Windows-signed (Authenticode) installers.
It answers the owner's question: **can we avoid buying a certificate and ship a
lone portable exe?** — yes, but with honest limits described below.

## How auto-update works (it does not watch git commits)

Auto-update does **not** poll the git repository, branches, or commits. The
desktop app (`tauri-plugin-updater`) requests one signed JSON manifest:

```text
https://github.com/OopsieLazy/ularis/releases/latest/download/latest.json
```

That URL always serves the `latest.json` asset from the newest published
(non-draft, non-prerelease) GitHub Release. The manifest names the new version,
release notes, and per-platform installer URL plus a **Tauri updater signature**
(minisign-style keypair, independent of Microsoft Authenticode). Ularis verifies
the signature with the public key embedded in
`apps/desktop/src-tauri/tauri.conf.json` before installing. Releases are produced
when a version tag (`vX.Y.Z`) is pushed; `.github/workflows/release.yml` builds,
signs the updater artifact, verifies the version/checks, creates `latest.json`,
and publishes the GitHub Release. Nothing in this pipeline reacts to ordinary
commits.

Security/UX rules:

- **No silent install.** Startup checks are optional (default On; checkbox in the
  updates dialog, stored as `ularis.updates.autoCheck`) and only open a prompt
  when a newer release exists. Offline/launch failures stay quiet. Manual
  **Settings -> Check for updates** shows errors with a Retry button.
- **Install only after confirmation.** Download/install starts only from
  **Install update**; progress is announced in a live status region and native
  progress bar. On Windows the installer exits Ularis after launching; on
  Linux/AppImage the user reopens Ularis when installation finishes.
- **Rust-side only.** The UI calls `check_for_updates` / `install_update` Tauri
  commands; it never gets download URLs/signatures or direct updater plugin
  permissions. Only minimal release metadata reaches the webview.
- **Local-first data remains local.** The update request sends no task/note data.
- **Portable copy stays manual.** Automatic install uses the NSIS installer
  (`%LOCALAPPDATA%\Ularis`). `release/Ularis/Ularis.exe` is detected as the
  portable copy and the dialog disables automatic install, pointing to
  `https://github.com/OopsieLazy/ularis/releases` for manual replacement.
- **First updater build needs one manual install.** v1.0.0 has no updater, so
  install the first updater-capable build (v1.1.0+) manually once; later signed
  releases can then update automatically.

## Tauri updater signing key (free; unrelated to Microsoft signing)

The updater signature key was generated locally with:

```bash
npm run tauri --workspace @ularis/desktop -- signer generate --ci -w "%USERPROFILE%\.tauri\ularis-updater.key"
```

The **public** key is committed inside `apps/desktop/src-tauri/tauri.conf.json`
(`plugins.updater.pubkey`). The **private** key is intentionally **not** in the
repository; it lives at `%USERPROFILE%\.tauri\ularis-updater.key` on this
machine for this chunk. Back it up somewhere private. If it is lost, already
installed updater clients can no longer accept updates signed by a replacement
key and a manual reinstall would be needed.

### How to back up the updater key (owner steps)

The updater private key is the file `%USERPROFILE%\.tauri\ularis-updater.key`
(no password currently; public key `ularis-updater.key.pub` is also on disk and
committed inside `tauri.conf.json`). The GitHub secret
`TAURI_SIGNING_PRIVATE_KEY` is an encrypted copy that GitHub Actions can read,
**not** something you can download back ? keep your own offline copy so you can
restore a lost PC or replace the secret later.

1. Copy both files to an encrypted/offline location you control, for example a
   BitLocker-encrypted USB drive or a secure note/password-manager attachment.
   Do not put the private key in git, GitHub issues, chat, plain cloud storage,
   or an unencrypted archive.
2. Example with 7-Zip (choose a strong passphrase at the prompt; store the
   passphrase separately from the archive):
   ```powershell
   & 'C:\Program Files\7-Zip\7z.exe' a -p -mhe=on `
     'E:\Backups\ularis-updater-key-backup.7z' `
     "$env:USERPROFILE\.tauri\ularis-updater.key" `
     "$env:USERPROFILE\.tauri\ularis-updater.key.pub"
   ```
   If 7-Zip is not installed, copy the files directly to the encrypted drive or
   use your password manager; do not use plain `Compress-Archive` alone
   (it does not encrypt).
3. Verify the backup by testing/extracting it and comparing
   `(Get-FileHash <file> -Algorithm SHA256).Hash` with the original files; do
   not paste the output/key into chat.
4. To restore later: copy the key back to
   `%USERPROFILE%\.tauri\ularis-updater.key`, then update the GitHub secret
   (Settings -> Secrets and variables -> Actions ->
   `TAURI_SIGNING_PRIVATE_KEY`, or `gh secret set` if the GitHub CLI is
   installed). Losing the key while the GitHub secret still exists does not stop
   CI releases, but losing both requires a new keypair, a new public key in
   `tauri.conf.json`, and a manual reinstall for existing updater clients.

Before tagging a release, the owner adds the private key to GitHub:

1. Repository **Settings -> Secrets and variables -> Actions** -> add
   `TAURI_SIGNING_PRIVATE_KEY` with the **contents** of
   `%USERPROFILE%\.tauri\ularis-updater.key` (the file path also works for local
   builds, but a GitHub secret should hold the key content).
2. If the key has a password, add `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
   (The generated key for this chunk has no password; `--ci` warned about that.
   Regenerate with `-p` or `tauri signer generate` interactively if a password
   is preferred, and replace the public key + secret together.)

Local signed builds use the same variables, for example:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Join-Path $env:USERPROFILE '.tauri\ularis-updater.key'
npm run package:windows
npm run package:windows:installer
```

`createUpdaterArtifacts: true` makes the NSIS build emit
`Ularis_<version>_x64-setup.exe.sig` (and the Linux AppImage build emit
`*.AppImage.sig`). `npm run release:manifest` writes `latest.json` from those
signatures; `npm run release:verify` reports whether the updater signature is
present.

## Windows Authenticode signing (backburnered by owner 2026-12-26)

**Owner decision:** do not pay a recurring monthly subscription for a Windows
Authenticode certificate/cloud signing for now. Published v1.1.0 Windows builds
are unsigned and SmartScreen warnings remain an accepted known issue. Update
integrity is already enforced by the **Tauri updater signature** (minisign/Ed25519
public key pinned in `tauri.conf.json`; private key signs the release artifact
in CI) plus HTTPS to GitHub Releases; the published
`SHA256SUMS-windows.txt` / `SHA256SUMS-linux.txt` files and `latest.json`
provide manual SHA-256 verification.

**SHA-256 check vs certificate ? what it does and does not solve:**

- SHA-256 checksums detect corrupted/truncated downloads and let a user compare a
  downloaded installer with the published manifest. They are **not** a
  replacement for the updater signature if an attacker can replace both the
  installer and the checksum manifest; auto-update therefore trusts the Tauri
  signature, not a manifest hash alone.
- SHA-256 does **not** remove SmartScreen ?Unknown publisher? warnings; only a
  trusted Authenticode certificate (plus reputation over time) or code shipped
  through a trusted store does that. The lone portable exe / unsigned installer
  path remains available with warnings.
- Manual verification (PowerShell):
  ```powershell
  Invoke-WebRequest -Uri 'https://github.com/OopsieLazy/ularis/releases/download/v1.1.0/SHA256SUMS-windows.txt' -OutFile SHA256SUMS-windows.txt
  Get-FileHash .\Ularis_1.1.0_x64-setup.exe -Algorithm SHA256
  Get-Content .\SHA256SUMS-windows.txt
  ```
  Linux: download `SHA256SUMS-linux.txt` beside the `.deb`/`.AppImage` and run
  `sha256sum -c SHA256SUMS-linux.txt` (files are listed with `./`).
- To revisit later: add `WINDOWS_CERTIFICATE` + password secrets (PFX path
  below) or apply for free SignPath Foundation open-source signing; no code
  changes are needed, the workflow conditionally signs and enforces
  `--require-signed`.
- Note: a custom/cloud signer command can also be set through
  `WINDOWS_SIGN_COMMAND`, but the GitHub workflow currently only wires the PFX
  secret path.

### Can we get around it with a lone exe?

- **Yes for functionality.** Ularis runs as a portable exe with no account,
  server, or installer. Auto-update integrity still works because Tauri verifies
  the updater signature with the free keypair above.
- **No for the SmartScreen warning.** An unsigned exe or installer downloaded
  through a browser has no trusted publisher. Windows may show “Windows
  protected your PC” / “Unknown publisher”, and Windows 11 Smart App Control can
  block unsigned apps outright. A self-signed certificate does not help unless
  every user manually installs your root certificate (not recommended).
- **Portable + auto-update are separate.** The portable copy is manual-update
  only; automatic updates apply to the NSIS-installed app. If the owner prefers
  the lone portable exe, keep publishing the portable zip and treat the updates
  dialog as a “new version available” check with a manual download link.
- **EV no longer instantly bypasses SmartScreen.** Since 2024 Microsoft treats
  OV and EV certificates the same for SmartScreen reputation; signing every
  release with the same certificate lets reputation build over time, and
  submitting the app to Microsoft can help. No certificate removes every warning
  on day one.

### Approximate costs (checked 2026-12-26; verify current prices/eligibility)

| Option | Approximate cost | Notes |
| --- | --- | --- |
| **Azure Artifact Signing** (formerly Trusted Signing) | Basic ~**$9.99/month** (~$119.88/year; 5,000 signatures/month, extra ~$0.005/signature) | Paid Azure subscription required; individual accounts currently limited to US/Canada, organizations in US/Canada/EU/UK. Good low-cost cloud-HSM route. |
| **OV code-signing certificate** (SSL.com example) | **$129/year** (1-year) or about **$96.75/year** on a 5-year plan; hardware token ~**$379** one-time or cloud eSigner ~**$20/month** (~$180/year) | Hardware/cloud key storage is required since 2023. Typical year-one total roughly **$310–$510**; other CAs commonly quote **$150–$300+/year** plus token/HSM. |
| EV certificate | Usually **$400+/year** plus token/HSM; some CAs far more | No instant SmartScreen bypass since 2024; not recommended solely for reputation. |
| **SignPath Foundation** | **Free** for qualifying open-source projects | Requires application/approval; worth trying for Ularis's MIT open-source release. |
| Certum open-source signing | From ~**€25** | Separate eligibility/approval; compare coverage. |
| No certificate (current v1.1.0 state) | $0 | Portable/NSIS remain unsigned; SmartScreen may warn; auto-update still verifies with the Tauri key. |

Sources checked 2026-12-26: Microsoft Learn “Code signing options for Windows
app developers” and Tauri v2 “Windows Code Signing” docs; SSL.com, Sectigo,
DigiCert and Certum published pricing; SignPath Foundation; a 2026-12-10
code-signing price roundup. Prices and eligibility change — confirm before
purchasing. This is not legal or purchasing advice.

### Wiring a certificate into releases

**Option A — PFX certificate in the Windows certificate store (implemented):**

1. Buy an OV code-signing certificate and export/import it as `.pfx` on the
   release runner (or use the CA's cloud-HSM signer via custom command).
2. In GitHub repository secrets add:
   - `WINDOWS_CERTIFICATE`: base64 of the `.pfx` (for example
     `certutil -encode certificate.pfx base64.txt` then paste one line)
   - `WINDOWS_CERTIFICATE_PASSWORD`: the `.pfx` export password
   - optional `WINDOWS_CERTIFICATE_TSP=1` if the CA uses a TSP timestamp URL
     (for example SSL.com); otherwise the default timestamp URL is
     `http://timestamp.digicert.com`.
3. `.github/workflows/release.yml` imports the certificate into
   `Cert:\CurrentUser\My`, sets `WINDOWS_CERTIFICATE_THUMBPRINT`, and the build
   scripts pass it through `scripts/windows-signing.mjs` to Tauri’s
   `bundle.windows.certificateThumbprint` / `digestAlgorithm` / `timestampUrl`.
4. The workflow runs `node scripts/verify-release-artifacts.mjs
   --require-signed` when the certificate secret is present, so an unsigned
   build fails instead of shipping silently.

For local builds, import the PFX into `Cert:\CurrentUser\My` and set
`WINDOWS_CERTIFICATE_THUMBPRINT` before running the packaging scripts; run
`npm run release:verify -- --require-signed` to confirm both the portable exe
and NSIS installer report Authenticode `Valid`.

**Option B — custom/cloud signer (scaffolded locally):**

Set `WINDOWS_SIGN_COMMAND` to a command containing `%1` (placeholder for the
file to sign), for example an Azure Artifact Signing or eSigner CLI invocation.
`scripts/windows-signing.mjs` passes it as Tauri’s `bundle.windows.signCommand`.
The GitHub Actions workflow currently supports the PFX secret path; extending it
for a cloud signer means installing that CLI and passing its credentials as
secrets (owner decision, not enabled by default).

## Release checklist (GitHub Actions on tags)

1. Ensure `TAURI_SIGNING_PRIVATE_KEY` (and optional password + Windows
   certificate secrets) exist in GitHub Actions secrets.
2. Bump version + fill `CHANGELOG.md` (this chunk sets **1.1.0**).
3. Run `npm run check`; build local Windows artifacts if desired; run
   `npm run release:verify`.
4. Commit and push `main`; optionally trigger a manual `workflow_dispatch`
   dry-run (builds/tests both platforms without publishing). Then tag and push
   `vX.Y.Z`; the tag triggers `.github/workflows/release.yml` and publishes.
5. The workflow runs the full checks, builds Windows portable/NSIS + signed
   updater artifact and Linux `.deb`/AppImage + signed updater artifact, writes
   `latest.json` + release notes from `CHANGELOG.md`, and publishes the GitHub
   Release with all assets. `latest.json` is then served at
   `releases/latest/download/latest.json`.
6. Smoke-test an installed older version -> update prompt -> install, and check
   the Authenticode signature on the downloaded artifacts.

**Current status (2026-12-26):** `TAURI_SIGNING_PRIVATE_KEY` is configured
in GitHub Actions secrets (added through the existing repository credential),
manual dry-run run `52022612375` passed all three build/verify jobs (publish
skipped), and tag push `v1.1.0` (commit `5d7e9a0`) triggered successful run
`52024140503`. The GitHub Release
https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 is public with:
- Windows portable zip 7,592,732 B SHA-256 `56a3e170...2584`;
  NSIS `Ularis_1.1.0_x64-setup.exe` 7,125,126 B SHA-256 `393fa37f...b4a7` +
  signature `.exe.sig`; `SHA256SUMS-windows.txt`;
- Linux `.deb` 8,596,616 B SHA-256 `f1f53e85...9f83`, AppImage 91,392,504 B
  SHA-256 `c3131a24...7b22` + `.AppImage.sig`; `SHA256SUMS-linux.txt`
  (artifacts built on GitHub Actions; local `release/linux/` remains v0.24.0);
- `latest.json` (4,720 B) with verified Windows/Linux signatures and matching
  release URLs; downloaded NSIS hash was checked against the published manifest.

All published v1.1.0 Windows builds remain **unsigned** because no Authenticode
certificate/cloud signer has been supplied; no `WINDOWS_CERTIFICATE` secret
exists. A local portable copy regular check against the live manifest shows
"Ularis 1.1.0 is up to date." The published CI NSIS installer (7,125,126 B) was
downloaded (hash matched), silently installed on the current Windows profile,
launched as the installed app (`check_for_updates` returned
`portable:false, available:null`; dialog showed "Ularis 1.1.0 is up to date."),
then silently uninstalled with app-data DB preserved and the Desktop shortcut
restored to portable.

**Real upgrade test (2026-12-26):** a temporary locally built signed v1.0.9
NSIS installer (version bump restored afterward; never published) was installed
on the current Windows profile. Its updater checked the live GitHub Release
manifest, prompted "Version 1.1.0 is available", and after clicking **Install
update** Tauri verified the signature, downloaded the published v1.1.0 installer,
and upgraded the installed exe from 1.0.9 to 1.1.0 (restarted automatically).
Reopening the installed app returned `{currentVersion:"1.1.0", portable:false,
available:null}` and kept the 106,496-byte schema-v8 DB; the temporary install
was then uninstalled and the portable release restored. Certificate signing and
clean-VM checks remain deferred/open. `.deb` installs do not use the AppImage updater path; only
the NSIS-installed Windows app and AppImage support automatic install.

## Update/rollback notes

- `latest.json` should only be regenerated from a complete CI build with both
  Windows and Linux signatures; a malformed/unsigned manifest is rejected by
  the updater.
- If a bad release ships, publish a newer version (Tauri ignores same/older
  versions by default; downgrades are intentionally not enabled).
- A lost/rotated updater private key requires replacing the pubkey in a new
  manual build; existing installs cannot verify updates signed by a different
  key.
- Client task/note data is untouched by app updates; schema upgrades follow
  `docs/backup-compatibility.md` (v1.1.0 remains schema v8).
