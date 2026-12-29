# Senior-developer review — v1.3.0 human-friendly Phone access passphrase

- **Date:** 2026-12-29
- **Scope:** `apps/desktop/src-tauri/src/{passphrase.rs,lib.rs}`,
  `apps/ui/src/{App.tsx,Root.tsx,styles.css,App.test.tsx,Root.test.tsx}`,
  `apps/ui/src/data/{desktopHost.ts,httpBackend.ts,httpBackend.test.ts}`,
  version/release manifests, `CHANGELOG.md`, ADR 0013 amendment,
  README/ARCHITECTURE/UX/development/hosting/install/release/roadmap/
  known-issues/HANDOFF. No schema/sync/backup/server-route change, no new
  runtime dependency.
- **Verdict:** No blocking findings. Local v1.3.0 Windows artifacts and Desktop
  shortcut updated and verified. Owner later approved commit/push/tag; main
  commits `1c9e1af` + `a181f4e`, tag `v1.3.0`, and Release workflow run
  `52630370944` succeeded, publishing the GitHub Release + `latest.json`
  (observed version 1.3.0).

## Fresh-angle checks

1. **Correctness**
   - `passphrase::generate_passphrase` draws 7 uniform bytes from two UUIDv4
     values (skipping bytes 6/8 fixed version/variant bits) and maps them to a
     fixed 256-word list; output is 7 lowercase 3–5 letter words joined by `-`
     (`>= 16` chars for `AuthState::MIN_TOKEN_LENGTH`). Pure mapping and word
     list invariants are unit-tested.
   - Existing `phone-host-token.txt` values are preserved unless the owner
     clicks **New passphrase**; rotation stops the running host, writes the new
     passphrase atomically via the existing private-file helper, returns it,
     and the UI restarts the host. Verified with a release WebView2 smoke:
     fresh token 7 words/32 chars, rotation changed it, new token `/auth/check`
     200, old token 401, QRs reloaded after restart, Stop closed port.
   - Phone gate normalization only applies to all-letter multi-word input and
     leaves hex/opaque tokens untouched; Root integration test confirms spaces,
     hyphens, and mixed case normalize before auth/storage and that Show/Hide
     toggles the input type.
   - One wording/UX check: the desktop label renders uppercase via existing CSS
     (`text-transform: uppercase`) but accessible name is
     `Access token or passphrase`.
2. **Security/privacy**
   - Passphrase entropy is **56 bits** (7 × 8 bits) from OS-backed UUIDv4
     randomness. The phone/server auth route has a 10-attempts/minute failure
     rate limit (`AUTH_WINDOW`), making online guessing infeasible; the
     64-hex legacy token remains available and still works. Public-facing
     server deployments should keep long random `ULARIS_AUTH_TOKEN` values
     (documented in CHANGELOG/ADR/known issues); this is a local/Tailscale
     phone-host convenience.
   - No token is placed in QR/URL; the QR command still rejects query/fragment/
     userinfo. Passphrase file uses the existing private 0600 creation helper
     (0600 reasserted on Unix); tokens are never logged or returned in smoke
     results. Show/Hide is local UI only; `type=text` is user-controlled.
   - The normalization regex does not accept digits/punctuation, so opaque
     mixed-case/hex tokens are never lowercased or rewritten.
3. **Performance/bundle**
   - `npm run check` **check:bundle PASS**: initial JS **97.63 KB gzip / 100 KB**
     (2.37 KB check headroom; Vite 98.72 KB), CSS **11.57 KB / 20 KB** (Vite
     11.69 KB), HTML 0.49 KB. New word list is in the Rust binary (small static
     array), not JS; no new JS dependency. Root Show/Hide and normalize add
     ~0.38 KB check JS; App rotation adds ~0.3 KB.
   - Rotation briefly stops/restarts the local phone host only on explicit
     click; no background work or network calls besides the existing local
     server.
4. **Architecture/boundaries**
   - Passphrase generation lives in the desktop Rust crate (`passphrase.rs`);
     desktop shell reads/writes the token file and exposes thin Tauri commands
     (`rotate_phone_host_token`); shared UI owns display/rotation flow and
     `httpBackend` owns token input normalization/storage. No server route or
     core schema changes; schema remains v8.
5. **Accessibility/UX**
   - Phone dialog axe **0 / 25 passes** after rotation; default view **0 / 30**.
     New passphrase button has title/visible label; notice uses `role=status`;
     token input has `aria-describedby` hint; Show/Hide has explicit
     aria-label + `aria-pressed`; mobile input disables autocorrect/
     autocapitalization and uses 16 px/44 px coarse-pointer rules.
6. **Maintainability/docs**
   - Unit tests: Rust word list/format/generation/rotation + legacy keep; TS
     normalize helper + checkToken/storage behavior; Root Show/Hide/passphrase
     test; App rotation test (stop/rotate/restart, new token, notice).
   - ADR 0013 amendment, README/ARCHITECTURE/UX/development/hosting/install/
     release/roadmap/known-issues/HANDOFF + dated review; CHANGELOG 1.3.0.
7. **Honest limits**
   - Physical phone typing and scan were not performed; tested in release
     WebView2 (desktop dialog + host restart + Node auth check) and unit/UI
     tests. Owner's existing appdata token remains the old 64-hex value until
     they click **New passphrase**; paired phones and any Desktop Sync reusing
     that token must enter/update it once after rotation.
   - Local `release/linux/` remains v0.24.0; local Windows builds remain
     unsigned as accepted. Published v1.3.0 GitHub Release assets came from the
     tag workflow (run `52630370944`, success); an installed 1.1.0 -> 1.3.0
     binary upgrade smoke was not re-run.

## Verification (actually run)

- `npm run check` exit 0 at **1.3.0**: version/Cargo.lock; lint + typecheck;
  Vitest **232 tests / 24 files**; Vite build + `check:bundle` PASS (97.63 KB
  check JS, 11.57 KB check CSS, HTML 0.49 KB); hub build/check PASS; Rust
  fmt/clippy/tests: **94 core + 8 backup-compat + 18 desktop + 25 server lib +
  1 server main + 3 doctests**.
- `npm run package:windows` + `npm run package:windows:installer` with local
  `TAURI_SIGNING_PRIVATE_KEY`: succeeded; portable `Ularis.exe` 19,480,576 bytes
  SHA-256 `58d8cf043991ee5e6f1613afdfb94a0b846f3e3804eda8a42da871ff292444a1`;
  NSIS `Ularis_1.3.0_x64-setup.exe` 7,147,035 bytes SHA-256
  `dd0783e663cb8298c48ec042804de4290368d928bd3b624b757506e126ad754a` +
  436-char updater `.sig`; stale 1.2.0 installer/sig removed.
- Release WebView2 CDP smoke (`smoke-v130-desktop.mjs`, temp): zero
  exceptions/errors; schedule dot centered; 2 QR images loaded; fresh token
  passphrase; rotation/restart/new auth 200/old auth 401; Phone dialog axe 0
  (25 passes), default axe 0 (30), schema v8.
- `npm run clean:debug` freed **7.71 GB**; `npm run release:verify` passed
  (26/26 portable hashes, exe 1.3.0/1.3.0, shortcut target, NSIS + updater
  signature, Linux v0.24 manifest 2/2, expected NotSigned/no-v1.3-Linux notes).
- Clean final portable `release/Ularis/Ularis.exe` launched without CDP and
  left running as PID **11732**; Desktop `Ularis.lnk` verified pointing at
  `release\Ularis\Ularis.exe`.
