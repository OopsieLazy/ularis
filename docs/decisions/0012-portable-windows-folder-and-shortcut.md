# ADR 0012 — Drag-and-drop portable Windows folder and desktop shortcut

- **Status:** Accepted and implemented for Windows (2026-12-19) — owner-directed
  M5 packaging increment; Linux installers/CI artifacts still pending in M5
- **Deciders:** Owner ("add to final v1 a complete drag and dropable build folder
  that can go into my apps folder … and just have a desktop shortcut to");
  Agent (packaging script/layout, shortcut helper, verification)
- **Related:** `docs/roadmap.md` M5, `scripts/package-windows-portable.mjs`,
  `package.json` (`package:windows`), `.gitignore` (`release/`),
  `apps/desktop/src-tauri/tauri.conf.json`
- **Numbering note:** M4 sync's future ADR is now **0013** (after 0009
  scheduling, 0010 exports, 0011 unique URL hosting, 0012 portable packaging).

## Context

Owner wants a complete, self-contained Windows desktop deliverable for v1 that
can be dragged into an apps folder and launched via a Desktop shortcut — no
installer ceremony, no build tools on the target. Roadmap M5 covers repeatable
Windows/Linux packaging; this increment delivers the Windows portable folder
ahead of Linux `.deb`/AppImage and CI artifact publishing.

## Decision

1. **`npm run package:windows`** (`scripts/package-windows-portable.mjs`) runs
   the Tauri release build with `--no-bundle`, copies
   `target/release/tabular-desktop.exe` to
   **`release/Tabular/Tabular.exe`** (renamed product-facing executable), and
   writes two files beside it:
   - `README.txt` — drag folder to apps folder, double-click `Tabular.exe`,
     shortcut instructions, WebView2 system requirement, data location.
   - `Create Desktop Shortcut.cmd` — creates/updates `Tabular.lnk` on the
     current user's Desktop pointing at `%~dp0Tabular.exe` with working dir
     `%~dp0` and app icon, so it still works after the folder is moved.
2. **Desktop shortcut now:** running the script on Windows also creates/updates
   `%USERPROFILE%\Desktop\Tabular.lnk` pointing at the freshly built folder.
   (`Create Desktop Shortcut.cmd` is the portable re-create path after moving
   the folder.) No elevation/admin required; only per-user Desktop COM
   shortcut via built-in `WScript.Shell`.
3. **Portability semantics:** the folder is a plain directory (no registry, no
   services, no installer). App data stays in the existing per-user location
   `%APPDATA%\com.tabular.desktop\tabular.db` and layout preference in
   WebView2 localStorage, so updating/moving the folder preserves tasks/notes;
   deleting the folder uninstalls, deleting app-data removes data. Renaming the
   exe/placeholder does not change the Tauri identifier `com.tabular.desktop`.
4. **Runtime prerequisite:** current Windows 10/11 includes Microsoft Edge
   WebView2 Runtime; README notes this requirement. No bundled runtime bootstrapper
   or installer is added in this increment. `release/` is git-ignored; the
   script and docs are committed and reproducible on a dev machine with the
   Tauri toolchain.
5. **Still M5 scope later:** Linux portable/package builds (`.deb`/AppImage),
   CI artifact uploads/checksums, version/changelog single-source-of-truth,
   optional signed installers; code signing remains out of scope. M6 budgets and
   remaining hardening still apply.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Deliverable shape | Portable folder + exe + helper cmd + README | NSIS/MSI installer | Owner asked for drag-and-drop apps-folder folder, no install; installer tooling/CI not needed yet |
| Shortcut creation | Script creates Desktop `.lnk` + in-folder cmd for after moving | Manual right-click only; auto-start/registry | Owner asked to just have a desktop shortcut; in-folder cmd keeps shortcut correct if folder moved |
| Name | `release/Tabular/Tabular.exe` | Keep `tabular-desktop.exe` | Product-facing name in apps folder/README/shortcut; same binary/identifier/data |
| Build mode | Tauri release `--no-bundle` with embedded UI | Debug exe | Release build is smaller/faster and self-contained; no dev tooling needed |

## Consequences

**Positive**

- Owner can drag `release/Tabular` into an apps folder and run `Tabular.exe` or
  use the created Desktop shortcut; folder includes clear README and a
  re-create-shortcut helper; reproducible via `npm run package:windows`.
- No new dependencies/permissions/network/data-path changes; existing data is
  preserved across folder moves; release build uses final M3.8/M3.7/M5 UI.

**Negative / limits**

- Windows-only portable folder in this increment; Linux packaging and CI
  artifacts release workflow remain M5 open items (cannot build Linux artifacts
  on this Windows-only machine).
- WebView2 runtime is assumed present (standard on Windows 10/11); no bundled
  installer/bootstrapper/code signing; SmartScreen may warn on unsigned exe.
- `release/` output is git-ignored (not committed; rebuild with
  `npm run package:windows`).

## Verification

- `npm run package:windows` exit 0; Tauri release build output included CSS
  35.08 KB raw / 6.83 KB gzip, JS 311.26 KB raw / 95.07 KB gzip, HTML 0.99 KB /
  0.49 KB gzip; folder created with `Tabular.exe` (10,793,472 bytes),
  `README.txt` (1,380 bytes), `Create Desktop Shortcut.cmd` (624 bytes); Desktop
  shortcut `Tabular.lnk` created with target/working dir inside
  `release/Tabular`.
- Launched `release/Tabular/Tabular.exe` from clean empty local DB: running
  window 1164 × 444 title `Tabular`, DB created 49 KB; real WebView2 CDP
  verified M3.8 export buttons/footer fit Large 1164×444 and Compact 844×328,
  Tasks tab weekday picker intact, zero console errors; actual Tauri click on
  task export downloaded `tabular-task-2026-12-19-Exercise.md` to Downloads with
  correct Markdown content (then removed test file). Final clean release
  portable binary (PID in HANDOFF) left running from clean DB.
