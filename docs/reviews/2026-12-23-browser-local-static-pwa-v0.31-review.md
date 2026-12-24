# Senior-developer review — v0.31.0 browser-local IndexedDB static PWA

- **Date:** 2026-12-23
- **Scope:** static PWA/browser-local storage (`browser` backend mode),
  lazy-loaded `browserLocalBackend.ts`, browser-mode selection in `Root.tsx`
  (`?local=1`/`?local=0`, remembered preference, explicit "Use this browser
  only" fallback), browser-only badge + Backup dialog copy, schema-v4 backup
  import/export, tests/docs, and v0.31.0 Windows artifacts.
- **Related:** ADR 0019, `docs/HANDOFF.md`, `docs/roadmap.md` M6 + backlog
  (including owner-added **Disability accessibility pass** item)
- **Verdict:** **Accepted.** Browser-local mode is durable, validated,
  lazy-loaded, local-only, and verified in a real Chrome static/offline smoke
  with zero axe violations. Budgets pass and desktop behavior is unchanged.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Bundle budget | IndexedDB/snapshot code in the entry chunk would blow the ~2.2 KB headroom. | Backend lives in `browserLocalBackend.ts`, dynamically imported by `Root.tsx` only in browser-local mode. Entry JS is **98.33 KB Vite / 97.15 KB `check:bundle`** (2.85 KB check / 1.67 KB Vite headroom), CSS unchanged **8.02/7.94 KB**; lazy chunk **5.11 KB gzip** (`browserLocalBackend-H9ODTf9B.js`). |
| Data-loss / storage atomicity | Partial writes, failed quota writes, or corrupt stored JSON could leave UI and saved data inconsistent. | Mutations run through a serialized promise queue; each validates input, works on a draft snapshot, commits one canonical `kv:snapshot` IndexedDB transaction, and swaps in-memory state only after commit success. Failed writes throw `storage` and leave state unchanged (tested). Corrupt saved JSON fails safely with recovery guidance instead of silently wiping. |
| Import/backup trust boundary | A backup file is user-supplied JSON and could have malformed rows, duplicates, invalid dates/UUIDs, empty active notes, overlong text, or wrong schema. | `importBackup` validates schemaVersion 4, required fields, UUIDs, dates/timestamps, weekday masks, titles/notes/day-note limits, day-tag labels/control chars, duplicates, and active-empty-note rule before replacing data. Core `backup-v4.json` fixture imports and round-trips exactly (canonical sorted order, tombstones, blanked deleted note bodies). Invalid imports leave existing data untouched (tested). |
| Static-mode selection / split-store risk | Silently falling back when a server is down could make users think server data vanished and write into a separate local store. | Unreachable gate keeps Retry and adds an explicit **Use this browser only** button with separate-data warning; `?local=1`/`?local=0` and localStorage preference make static providers usable; Tauri ignores the browser preference; `?demo=1` stays in-memory. Desktop never shows the browser badge and keeps local SQLite. |
| Accessibility | New gate/choice/button/badge/backup copy could regress a11y or label clarity. | Gate uses existing accessible headings/buttons/form classes; badge title explains backup; Backup dialog copy is browser-specific; 5 existing jsdom axe scans plus new Root/App flows pass. Real Chrome local-mode axe: **0 violations** (28 passes; contrast/label-name incomplete in synthetic check); rebuilt desktop release live axe **0 violations** across Overview/Settings/Backup. Owner-added **Disability accessibility pass** is on roadmap/HANDOFF. |
| Offline behavior | Static PWA still needed server for data; offline reload could break. | Real Chrome static smoke confirmed service worker shell + IndexedDB persisted task on offline reload (`offline: {loaded: true, taskVisible: true}`). |
| Compatibility / architecture | Desktop/server sync schema could be disturbed or new dependency needed. | No new dependency, schema migration, sync wire change, or Rust change. Snapshot is schema v4 (`SYNC_SCHEMA_VERSION = 4`); desktop/server behavior preserved. Browser-local has no server sync (documented future) and tag provisioning remains desktop-only; imported tags resolve for `?tag=`. |
| Docs/roadmap accuracy | README/research said Ularis was "not a full static web app" and docs listed browser-local as future. | Updated CHANGELOG/README/ARCHITECTURE/UX/development/release/install/maintenance-audit/product-research/roadmap/HANDOFF/ADR 0019 + this review; added owner-requested **Disability accessibility pass** to the roadmap/backlog lists. |

## Verification evidence

- **`npm run check` exit 0 at version 0.31.0** on Windows:
  - `version:check` passes across package workspaces, Cargo workspace,
    Cargo.lock, Tauri config, package-lock, CHANGELOG.
  - UI lint + `tsc -b` clean; **163 UI tests / 17 files**:
    - `browserLocalBackend.test.ts` (7): persistence across reloads, shared v4
      fixture import + canonical tombstone export + exact restore, invalid
      backup rejection with unchanged state, storage-write failure rollback,
      8 concurrent creates retained, routine schedule/archive semantics,
      corrupt saved JSON + daily-note clear/revive.
    - `browserMode.test.ts` (1): `?local=1` / stored / `?local=0` precedence.
    - `Root.test.tsx` (+3): unreachable server -> Use this browser only ->
      remembered; `?local=1` skips server probe; saved preference skips probe
      and `?local=0` clears it.
    - `App.test.tsx` (+1): browser-local **Browser only** badge + Backup dialog
      browser copy, no demo badge.
  - `check:bundle` PASS: entry JS **97.15 KB / 100 KB** gzip level-9
    (`index-BUDmocR-.js`, raw 327.10 KB; 2.85 KB headroom), CSS **7.94 KB /
    20 KB** (`index-B76EYM4G.css`, raw 42.51 KB; 12.06 KB headroom), HTML
    0.49 KB. Vite report: JS 98.33 KB, CSS 8.02 KB. Lazy chunks:
    `browserLocalBackend-H9ODTf9B.js` 5.11 KB, `builders-BbqRtbK4.js` 4.63 KB,
    `ShareCardDialog-CFuiT9F5.js` 3.88, `TagsDialog-BwQowv8D.js` 3.18,
    `BackupDialog-BhDVIrq7.js` 1.78, `MoveTaskDialog-CXEJ66Iv.js` 1.02,
    `ShortcutsDialog-CxoEczV9.js` 0.80 KB gzip.
  - Rust unchanged, all passing: 77 core unit + 2 core `backup_compat`
    integration + 14 desktop + 23 server lib + 1 server main + 3 doctests;
    fmt/clippy clean.
- **Real Chrome static smoke** (production build served by `vite preview`,
  `C:\Users\znott\AppData\Local\Temp\opencode\smoke-v031-browser-results.json`):
  - static root with no server offered Use this browser only; clicked;
    Browser only badge appeared; preference stored.
  - created `Static smoke task`; reload used browser-local preference and task
    persisted.
  - Settings -> Backup downloaded `ularis-backup-2026-12-23.json`, schema v4,
    1 task.
  - axe-core 4.14.1: **0 violations**, 28 passes (incomplete: synthetic
    `aria-valid-attr-value`, `color-contrast`, `label-content-name-mismatch`
    checks); 0 browser exceptions.
  - service worker + offline mode: reload served cached shell and task visible.
- **Rebuilt Windows artifacts** (`npm run package:windows`,
  `npm run package:windows:installer`):
  - portable `release/Ularis/Ularis.exe` **16,981,504 bytes** SHA-256
    `0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db`
    (`SHA256SUMS.txt` **19/19** verified, FileVersion/ProductVersion 0.31.0;
    new `web/assets/browserLocalBackend-H9ODTf9B.js` included); Desktop
    `Ularis.lnk` verified.
  - NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256
    `573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b`
    (unsigned; old 0.30 installer removed).
  - `npm run release:verify` passed; Linux v0.31 not rebuilt (WSL removed;
    `release/linux/` remains v0.24 manifest 2/2 with expected no-v0.31 note).
- **Desktop release smoke** (CDP on rebuilt portable, clean temp appdata
  backed up/restored): title `Ularis — daily consistency tracker`, no mode
  badge, Overview empty + Settings menu + Backup dialog desktop copy
  (`on this device/server`) verified; live axe **0 violations** in all three
  states; zero exceptions.
- `npm run clean:debug` freed **6.51 GB** after final builds (preserved
  `release/` and NSIS installer); `release:verify` re-verified afterwards.
- Temp profile/download/appdata copies cleaned; scripts/results remain under
  `%TEMP%\opencode` only.

## Limits / follow-ups

- Browser-local data is per browser profile/origin; clearing site data erases
  it (Backup dialog warns). No automatic off-device backup, encryption, or
  browser-to-server sync yet; optional self-hosted sync from static mode and
  static app hub deployment remain later work.
- Whole-snapshot write strategy suitable for personal scale; revisit
  per-entity IndexedDB stores if data volume grows.
- Real Linux packaging/desktop checks still pending (WSL removed); manual
  native screen-reader/contrast + owner-added **Disability accessibility pass**
  remain before v1.0.0. Desktop budgets from v0.30.0 still apply; initial JS
  now 98.33 KB Vite / 97.15 KB check (still passing).
