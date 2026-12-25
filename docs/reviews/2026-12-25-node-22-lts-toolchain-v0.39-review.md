# Senior-developer review — v0.39.0 Node 22 LTS toolchain verification

- **Date:** 2026-12-25
- **Scope:** Approved maintenance-audit follow-up / owner-approved simple
  improvements backlog item **Node 22 LTS**: verify the repository on Node 22
  LTS, move `engines.node` and docs to Node 22 LTS, add toolchain pin files,
  and rebuild/verify release artifacts under Node 22. No app behavior, schema,
  server route, or runtime dependency change.
- **Related:** `docs/maintenance-audit.md`, `docs/development.md`,
  `docs/performance-a11y-evidence.md`, `CHANGELOG.md`, `docs/HANDOFF.md`
- **Verdict:** **Accepted.** Node 22.24.0 LTS (npm 10.9.9) passes a clean
  `npm ci` and full `npm run check`, produces identical UI bundle hashes, and
  rebuilds/smokes all Windows/hosted release artifacts. Node 20 EOL risk is
  closed; remaining toolchain work is ordinary future Node upgrades.

## Changes

| Area | Change | Reason / verification |
| --- | --- | --- |
| Engines | Root `package.json` and `package-lock.json` `engines.node` `>=20.19.0` → **`>=22.12.0`** (Vite 8's Node 22 line requirement). | Node 20 reached end-of-life April 2026; Node 22 LTS is the verified baseline. |
| Toolchain pin | Added **`.nvmrc`** and **`.node-version`**, both `22.24.0`. | Reproducible local/contributor setup; `.nvmrc` works with nvm/fnm/asdf-style managers, `.node-version` with nvm-windows/other managers. |
| Local environment | Verified with nvm-windows: installed/switched to **Node v22.24.0** (npm 10.9.9). Existing Node 20.20.2 and Node 24.12.0 remain installed for other projects; active symlink is Node 22.24.0. | `node -v`/`npm -v` confirmed; no repo secret or system-wide config committed. |
| Docs | README/CONTRIBUTING/development/release prerequisites moved to Node 22.12+ / LTS 22.24.0 verified; maintenance audit risk/recommendation/checklist updated; performance evidence notes historical Node 20 measurement plus Node 22 verification; architecture/roadmap/HANDOFF/release/install/CHANGELOG updated. | Contributors should not be directed to EOL Node 20. |

## Verification evidence

- **Clean install (Node 22.24.0 / npm 10.9.9):** `npm ci` exit 0; added 248
  packages, audited 251 packages, **0 vulnerabilities**, no engine warnings.
- **Full check (`npm run check`, Node 22.24.0, 2026-12-25):** exit 0 at
  **0.39.0**; version/Cargo.lock clean; lint/typecheck/fmt/clippy clean;
  **195 UI tests / 21 files**; **79 core unit + 4 core `backup_compat` + 14
  desktop + 23 server lib + 1 server main + 3 doctests**.
- **Bundle unchanged:** initial JS **98.76 KB Vite / 97.62 KB check**
  (`index-qpgwB43A.js`, 2.38 KB check headroom), CSS **8.54 / 8.47 KB**
  (`index-C7BUn_6A.css`, 11.53 KB headroom), HTML 0.49 KB; identical asset
  hashes to v0.38.0, confirming no app/bundle drift from toolchain change.
- **Smokes under Node 22-built artifacts:**
  - static demo/browser-local: lazy chunks, empty hint, delete/Undo restored
    notice, schema-v5 backup, offline reload, axe 0 (28/28), unreachable gate,
    zero exceptions;
  - release Windows WebView2 0.39.0: hashed entry/no offline chunks, empty
    hint, delete→Undo→restored-title focus, Always on top `menuitemcheckbox`
    aria-checked false, schema-v5 export, axe 0 (26/28/28), relaunch
    persistence, zero exceptions;
  - real `ularis-server` 0.39.0 hosted offline/reconnect: health version
    0.39.0, token gate, online sync, offline write/badge, offline reload both
    tasks, reconnect merge schema 5, badge cleared, axe 0 (28/28), zero
    exceptions.
- **Artifacts rebuilt under Node 22.24.0:**
  - portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
    `3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a`
    (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.39.0);
    Desktop `Ularis.lnk` verified;
  - NSIS `Ularis_0.39.0_x64-setup.exe` **6,568,483 bytes** SHA-256
    `d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d`
    (unsigned; old 0.38 removed);
  - `release:verify` passed; `clean:debug` freed **6.72 GB**; Linux v0.39 not
    rebuilt (WSL removed; v0.24 manifest 2/2 expected note); clean release left
    running **PID 31176** (DB 61,440 bytes; backups 2026-12-24 + 2026-12-25;
    legacy untouched).

## Limits / follow-ups

- Node 22 is Maintenance LTS; when it reaches end-of-life (April 2027) or
  earlier if dependencies raise requirements, move the pin/engines to the next
  active LTS (Node 24 is already installed on this PC but was not the selected
  approved target) and repeat this verification.
- This chunk intentionally changes no runtime app code, dependencies, schema,
  server route, or package payload beyond metadata/version; existing open v1
  items (owner live narrator/keyboard session, external Disability sessions,
  remaining tray/reminders/hotkey plugins/owner decisions, static browser-local
  sync, off-machine/encrypted backups, real Linux/clean-VM checks, signing,
  native mobile vs PWA, final known-issues/tag) remain unchanged.
