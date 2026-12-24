# Senior-developer review — v0.30.0 performance & accessibility evidence + Settings menu a11y fix

- **Date:** 2026-12-23
- **Scope:** M6 measured-evidence pass (`docs/performance-a11y-evidence.md`),
  live axe-core audit of the release WebView2 UI, Settings menu WCAG 2.1
  2.5.3 label-in-name fix (`apps/ui/src/App.tsx`), menu accessible-name tests
  (`App.test.tsx`, `SyncControls.test.tsx`, new `a11y.test.tsx` test), version
  bump/artifacts, and docs/handoff updates.
- **Verdict:** **Approved for the verified scope.** Bundle, server RSS, startup
  and heatmap-toggle budgets pass on the available reference machine; the live
  accessibility audit found and fixed a real serious label-in-name violation
  with 0 violations after the fix. The desktop idle-memory budget (120 MB)
  **does not pass**; exact metrics and options are recorded for the owner to
  optimize or formally revise the budget.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Evidence honesty / methodology | Startup numbers can be inflated by DevTools attach overhead; memory metric names can be misleading; hardware/OS qualifiers matter. | Recorded OS/CPU/RAM/WebView2/Node details, warm-vs-fresh-profile definitions, spawn-to-`timeOrigin` + `loadEventEnd` method (instead of raw CDP attach wall time), working-set vs private-commit definitions, and all single-run/cache caveats in `docs/performance-a11y-evidence.md`. |
| Desktop idle memory budget | 120 MB budget may not be achievable with Windows 10 + WebView2 159. | Measured clean release tree (7 processes) at 6 s/20 s idle: 333.9-334.3 MB summed working set and 187.4-213.7 MB private commit; clearly above 120 MB on both metrics. Not rubber-stamped; recorded as **not met** with owner options (revise budget to measured WebView2 baseline or fund optimization + remeasure). No budget silently changed in `deepseek.md`. |
| Startup/toggle/server/bundle budgets | Regressions or unmeasured claims before v1. | Cold fresh-profile spawn-to-load 625.1 ms (<=1.5 s); warm 5-run median 521.9 ms, max 584.5 ms (<=800 ms); release server idle working set 10.16 MB (<=30 MB); click-to-heatmap `data-level` update 4.6 ms; JS 97.81 KB Vite / 96.65 KB check (<=100 KB), CSS 8.02/7.94 KB (<=20 KB). |
| Accessibility label-in-name | Settings menu items had custom `aria-label`s missing the visible metadata text (`Off`, `QR / NFC`, `HTML · print to PDF`, etc.). Live axe flagged 7 serious `label-content-name-mismatch` nodes. | Accessible names now include visible label + metadata with explicit whitespace text nodes (`{' '}`), visible meta kept; unconfigured Sync meta changed to `Off` (`Sync Off`); tests updated and new desktop menu axe/name test added; live axe after fix reports **0 violations across all 6 views**. |
| Accessibility audit coverage | jsdom axe cannot evaluate color contrast or real layout; hidden status text can be lost to screen readers. | Ran axe-core against the rebuilt release WebView2 page for Overview (empty/task), Settings menu, Backup dialog, Tasks routine card, Shortcuts dialog; recorded pass/incomplete counts and remaining manual screen-reader limit. |
| Bundle/test drift | Adding explicit spaces/labels changed chunk hashes and test names. | Full `npm run check` exit 0: **151 UI tests / 15 files**, 77 core + 2 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; new initial JS `index-Bs_B4At_.js` 97.81 KB Vite / 96.65 KB check (3.35 KB headroom), CSS unchanged; lazy chunk hashes refreshed. |
| Docs/roadmap accuracy | M6 progress, budget status, menu copy, and artifact hashes would be stale or overclaim v1 readiness. | Updated CHANGELOG/README/ARCHITECTURE/UX/development/release/install/maintenance-audit/product-research/roadmap/HANDOFF and added the evidence doc + this review. M6 remains partial pending the desktop memory decision, manual screen-reader pass, native-mobile decision and v1 tag. |

## Verification evidence

- `npm run check` exit 0 at version **0.30.0** on Windows:
  - version/Cargo.lock/Cargo workspace/Tauri/package-lock/CHANGELOG pass
  - UI lint/typecheck/build pass; **151 UI tests / 15 files** (new desktop
    Settings menu accessible-name + axe test; App/SyncControls menu queries
    updated to the new visible-label-inclusive names)
  - `check:bundle` PASS: entry JS **96.65 KB gzip** (324.77 KB raw,
    `index-Bs_B4At_.js`, 3.35 KB headroom); Vite 97.81 KB gzip; CSS 7.94 KB
    check / 8.02 KB Vite (`index-B76EYM4G.css`), HTML 0.50 KB; lazy
    `builders-Bhf2SKTE.js` 4.63 KB, `ShareCardDialog-Bu4PJyBh.js` 3.87 KB,
    `TagsDialog-CoPJ_tao.js` 3.18 KB, `BackupDialog-DXRV8PUk.js` 1.70 KB,
    `MoveTaskDialog-w-JDAp0Z.js` 1.02 KB, `ShortcutsDialog-CPtZyUVC.js` 0.80 KB
  - Rust fmt/clippy clean; 77 core unit + 2 core `backup_compat` integration +
    14 desktop + 23 server lib + 1 server main + 3 doctests.
- Performance evidence (`docs/performance-a11y-evidence.md`): cold 625.1 ms;
  warm median 521.9 ms (5 runs); server 10.16 MB working set / 1.79 MB private;
  bundle as above; toggle 4.6 ms; desktop idle memory 334.3 MB working set /
  187.4 MB private commit at 20 s -> **budget not met, owner decision needed**.
- Live axe-core on rebuilt release WebView2: before fix 1 serious
  `label-content-name-mismatch` on 7 Settings menu items; after fix **0
  violations** across Overview empty/task, Settings menu, Backup dialog, Tasks
  routine card, Shortcuts dialog; zero exceptions.
- Rebuilt Windows artifacts & `npm run release:verify` pass:
  - portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256
    `59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a`
    (18/18 checksums, FileVersion/ProductVersion 0.30.0), Desktop shortcut
    verified
  - NSIS `Ularis_0.30.0_x64-setup.exe` **6,548,977 bytes** SHA-256
    `888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0`
    (unsigned; old 0.29 removed)
  - Linux manifest v0.24 2/2 verified with expected no-v0.30 note; WSL removed.
- `npm run clean:debug` freed **6.72 GB** after final builds; clean v0.30.0
  release launched without CDP and left running **PID 12844** (`Ularis`,
  responding) with 61,440-byte schema-v4 DB + 89-byte auto backups for
  2026-12-22 and 2026-12-23.

## Limits / follow-ups

- Desktop idle-memory budget is **not met** (334 MB working set / 187 MB private
  commit vs 120 MB); needs owner decision to revise the budget or fund
  optimization plus re-measurement.
- No native screen-reader manual session, no physical phone/TalkBack/VoiceOver
  pass, no real Linux compositor/clean-VM test; axe incomplete contrast entries
  are covered by the measured token table and visual checks rather than automated
  verification.
- Reference machine is a 2018-era Ryzen 5 2600 desktop running Windows 10 22H2
  with warm OS caches, not a modern-laptop cold-boot benchmark.
- **Follow-up (2026-12-23, same day):** owner selected **Revise desktop memory
  budget**; ADR 0018 revised the budget to ≤ 350 MB summed process-tree working
  set and ≤ 250 MB private commit on the Windows 10/11 WebView2 reference
  (`deepseek.md` updated; measured 334.3 MB / 187.4 MB at 20 s passes). See
  `docs/decisions/0018-desktop-idle-memory-budget-revision.md` and
  `docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`. The
  historical "not met" finding above refers to the original 120 MB budget.
- Remaining M6/backlog: owner budget decision, manual screen reader/contrast
  evidence, native-mobile vs PWA decision, final known-issues list and v1.0 tag;
  simple-improvement backlog (reminders/tray/hotkey, waiting-on/delegated-to,
  QR pairing, offline writes, CSV import/daily notes, static IndexedDB app hub,
  OpenCode agent integration) remains future.
