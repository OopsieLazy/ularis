# Senior-developer review — desktop idle-memory budget revision (v0.30.0 follow-up)

- **Date:** 2026-12-23
- **Scope:** Owner decision to revise the desktop idle-memory budget from
  120 MB (pre-measurement) to **≤ 350 MB summed process-tree working set and
  ≤ 250 MB private commit on the Windows 10/11 WebView2 reference** (ADR 0018),
  updating `deepseek.md` §5, `docs/performance-a11y-evidence.md`, roadmap,
  maintenance audit, README/UX/development/release/product-research/HANDOFF.
  Documentation/policy change only; no runtime code, dependencies or artifacts.
- **Verdict:** **Accepted for the verified scope.** The revision is grounded in
  the v0.30.0 release measurements, keeps a concrete regression guardrail with
  documented metrics, and closes the only failing performance budget. The
  original 120 MB number was set before any WebView2 measurement and is not
  realistically reachable on Windows 10/11 WebView2 (~334 MB summed working
  set, ~187 MB private commit at idle) without changing runtime architecture.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Budget credibility | Silently relaxing a budget after failing it would hide a problem. | Owner explicitly selected **Revise desktop memory budget** from the next-step options; ADR 0018 preserves old value, measured numbers, metric caveats, rejected options and chosen thresholds. `deepseek.md` row updated with the new definition. |
| Threshold choice | Too tight causes flaky failures; too loose hides regressions. | Chosen 350 MB working set / 250 MB private commit against 334.3 / 187.4 MB at 20 s and 333.9 / 213.7 MB at 6 s: ~15.7 MB working-set headroom, ~62.6 MB private headroom at 20 s, 6 s private sample still under 250. Other budgets untouched. |
| Metric ambiguity | Working set double-counts shared WebView2 pages; private working set counters unavailable. | Both summed working set and private commit are recorded for the full 7-process tree with measurement method; working set is primary, private commit guardrail. Linux WebKitGTK measurement remains future M5 real-Linux work. |
| Docs consistency | Scattered docs/reviews still say budget "not met" or "decision needed." | Current-state docs (README, performance evidence, roadmap M6, maintenance audit, UX, development, release, product-research, HANDOFF) updated to resolved/revised status; the v0.30.0 review gets a follow-up note; historical v0.30 release evidence retained. |
| Version/artifacts | Docs-only policy change could look like an unreleased code change. | No version bump or rebuild: v0.30.0 artifacts remain current and were re-verified; working tree commit records ADR 0018 + docs only. |

## Verification

- `npm run version:check` and `npm run release:verify` pass (v0.30.0 manifests
  and Windows artifacts unchanged; Linux v0.24 manifest 2/2 with expected
  no-v0.30 note).
- `git diff --check` clean; clean v0.30.0 release app remains running **PID
  12844** with 61,440-byte schema-v4 DB + two 89-byte auto backups.
- No runtime/test code changed; full `npm run check` had passed on the final
  v0.30.0 code (151 UI/15 files, 77 core + 2 integration + 14 desktop + 23
  server lib + 1 server main + 3 doctests).

## Limits / follow-ups

- Linux real-desktop memory has not been measured; add it to the M5 real Linux
  desktop check.
- Remaining v1 work: manual native screen-reader/contrast pass, real Linux
  compositor/clean-VM and NSIS interactive wizard checks, native-mobile vs PWA
  decision, final known-issues list, v1.0.0 tag/publish decision.
