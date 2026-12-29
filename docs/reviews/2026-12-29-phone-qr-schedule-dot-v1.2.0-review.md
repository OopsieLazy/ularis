# Senior-developer review — v1.2.0 Phone access QR + centered schedule dot

- **Date:** 2026-12-29
- **Scope:** `apps/desktop/src-tauri/src/{tags.rs,lib.rs}`,
  `apps/ui/src/{App.tsx,styles.css,App.test.tsx,data/desktopHost.ts,data/desktopHost.test.ts}`,
  version/release manifests, `CHANGELOG.md`, ADR 0009/0013 amendments,
  README/ARCHITECTURE/UX/development/hosting/install/release/roadmap/HANDOFF/
  known-issues. No core storage, server route, schema/sync, or new dependency
  changes.
- **Verdict:** No blocking findings. Local v1.2.0 Windows artifacts and Desktop
  shortcut are updated and verified; no tag/push/publish was performed (owner
  release step).

## Fresh-angle checks

1. **Correctness**
   - QR targets are derived from `phoneHost.urls`, excluding loopback
     (`127.0.0.1`/`localhost`/`::1`) so a phone never scans an unusable
     localhost address. Tailscale addresses are labelled from `100.64.0.0/10`;
     other non-loopback IPv4s are labelled Wi-Fi / LAN.
   - `render_phone_url_qr` reuses the existing Rust `qrcode` renderer and
     validates `http`/`https`, host presence, forbidden userinfo, and
     forbidden query/fragment before encoding. Loopback-only dialogs show a
     calm hint instead of an empty/broken QR grid; QR rendering failures in
     the UI leave the placeholder and do not block the dialog or server.
   - Schedule dot uses `left/top: 50%` + `translate(-50%, -50%)`; Release
     WebView2 measured a centered dot on an 11.65625 px cell (left/top
     5.82812 px, transform -2.5/-2.5). Compact 10 px cells still fit the 5 px
     dot plus 1 px halo.
   - Release script bumped single-source version to 1.2.0 and package/release
     verification validated exe FileVersion/ProductVersion, all 26 portable
     checksums, NSIS signature, and shortcut target.
2. **Security/privacy**
   - **Tokens never enter URLs or QR payloads.** The command rejects query
     strings/fragments/userinfo, the dialog states this explicitly, and App
     tests assert the rendered QR `src` and dialog text do not contain the
     token. The existing token gate stays; the user enters the token once.
   - QR SVG comes only from the local Rust `qrcode` crate (path geometry, no
     input text) and is exposed to the UI as a CSP-allowed
     `data:image/svg+xml;charset=utf-8,...` `<img>` rather than injected HTML.
     Images have descriptive alt text and no token metadata.
   - No new Tauri capability/JS permission or network endpoint; no secret,
     generated artifact, or local DB added to git (`release/` remains ignored).
3. **Performance/bundle**
   - `npm run check` **check:bundle PASS**: initial JS **97.25 KB gzip / 100 KB**
     (2.75 KB check headroom; Vite 98.36 KB), CSS **11.52 KB / 20 KB** (Vite
     11.65 KB), HTML 0.49 KB. New initial JS cost is small (helper/QR UI);
     no new JS runtime dependency.
   - QR rendering runs only while the Phone dialog is open; images are
     small (~6.8–9.0 KB data URLs in the real smoke) and rendered locally in
     Rust.
4. **Architecture/boundaries**
   - QR command lives beside the existing local QR helper (`tags.rs`) and is a
     thin Rust-to-UI wrapper; address filtering/labels live in the pure
     desktopHost module, keeping Tauri calls out of presentational logic.
   - Schema/sync/backup remain **v8**; no changes to core/server transport.
5. **Accessibility/UX**
   - Phone dialog axe-core **0 violations / 25 passes** (desktop default
     0/30); QR images load in WebView2 (`naturalWidth` 185–198) and are
     screen-reader named (`QR code for the Tailscale phone address`,
     `QR code for the Wi-Fi / LAN phone address`). Captions show the address
     and type; loopback-only message is plain text.
   - Centered dot keeps solid/half/hollow/faint shape states, halo, legend,
     tooltip, caption, and ARIA labels; colour is not the only cue.
6. **Maintainability/docs**
   - Unit tests cover URL-label/filter/data-URL helpers; Rust test covers
     plain-address acceptance and query/fragment/userinfo rejection; App tests
     cover QR render + token absence + no-loopback fallback.
   - ADR 0013/0009 amendments, release notes, README/ARCHITECTURE/UX/
     development/hosting/install/release/roadmap/known-issues/HANDOFF updated,
     including the owner requirement that `release/` and `Desktop\Ularis.lnk`
     stay pointed at `release\Ularis\Ularis.exe`.
7. **Honest limits**
   - A real physical phone camera scan of the generated QR was not performed
     in this session; layout/content and local QR generation were verified in
     tests + release WebView2, and the QR payload is a plain address.
   - Local `release/linux/` remains v0.24.0 (Linux packages are built by the
     tag workflow when a release is published); local Windows builds remain
     unsigned (owner-accepted) while the NSIS updater signature is present.
   - No git tag, push, or GitHub Release publish was done; those remain owner
     steps per `docs/release.md` / `release-tag` skill.

## Verification (actually run)

- `npm run check` exit 0 at **1.2.0**: version/Cargo.lock check; lint +
  typecheck; Vitest **229 tests / 24 files**; Vite build + `check:bundle` PASS
  (97.25 KB check JS, 11.52 KB check CSS, HTML 0.49 KB); hub build/check PASS;
  Rust fmt/clippy/tests: **94 core + 8 backup-compat + 15 desktop + 25 server
  lib + 1 server main + 3 doctests**.
- `npm run package:windows` + `npm run package:windows:installer` with local
  `TAURI_SIGNING_PRIVATE_KEY`: succeeded; portable `Ularis.exe` 19,467,264 bytes
  SHA-256 `0ce2dc1b7512ab2db0322ae4040ea1cd8d969c0650653aa2dc4585f7475c6e38`;
  NSIS `Ularis_1.2.0_x64-setup.exe` 7,137,119 bytes SHA-256
  `d8f8c5de1f08d3f95c7cf2e6225d608ef0b4d39daafb7d77c0c1d7bf506ca6e4` +
  436-char updater `.sig`; stale 1.1.0 installer/sig removed.
- Release WebView2 CDP smoke (`smoke-v120-desktop.mjs`, temp folder): zero
  exceptions/errors; schedule dot centered; 2 reachable QR images loaded with
  Tailscale + Wi-Fi/LAN labels; token absent; query URL rejected; Stop closed
  dialog; phone dialog axe 0 (25 passes), default axe 0 (30); backup schema v8.
- `npm run clean:debug` freed **10.45 GB**; `npm run release:verify` passed
  (26/26 checksums, exe 1.2.0/1.2.0, desktop shortcut target, NSIS + updater
  signature, Linux v0.24 manifest 2/2, expected NotSigned and no-v1.2-Linux
  notes).
- Clean final portable `release/Ularis/Ularis.exe` launched without CDP and
  left running (see HANDOFF for PID/DB/backups); Desktop `Ularis.lnk` verified
  pointing at `release\Ularis\Ularis.exe`.
