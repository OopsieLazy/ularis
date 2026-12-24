# ADR 0018 — Desktop idle memory budget revision for Windows WebView2

- **Status:** Accepted (2026-12-23; owner-selected follow-up to v0.30.0)
- **Deciders:** Owner (selected **Revise desktop memory budget** from the
  next-step options on 2026-12-23); Agent (measurement, options, documentation)
- **Related:** `deepseek.md` §5 performance budgets (local owner rules, updated
  with this decision), `docs/performance-a11y-evidence.md`, v0.30.0 review
  `docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`,
  `docs/roadmap.md` M6, `docs/maintenance-audit.md`, `docs/HANDOFF.md`

## Context

The original performance-budget table set **Idle desktop memory ≤ 120 MB
(WebView included)** before the app was measured. The v0.30.0 M6 evidence pass
measured the clean release portable on the available reference machine
(Ryzen 5 2600, 16 GB RAM, Windows 10 Home 22H2 build 19045, WebView2
159.0.4402.72, warm OS cache):

- 6 s after launch: **333.9 MB summed working set / 213.7 MB private commit**
- 20 s after launch: **334.3 MB summed working set / 187.4 MB private commit**
- Process tree: 7 processes (Tauri `Ularis.exe` + WebView2 browser, GPU,
  renderer and utility/crashpad children)

The same pass showed all other budgets passing: cold fresh-profile startup
625.1 ms (≤1.5 s), warm median 521.9 ms (≤800 ms), initial JS 97.81 KB Vite /
96.65 KB check (≤100 KB), CSS 8.02/7.94 KB (≤20 KB), server idle RSS 10.16 MB
(≤30 MB), and click-to-heatmap update 4.6 ms. Windows performance-counter
classes for private working set were unavailable on this machine, so evidence
recorded summed working set (`WorkingSet64`; double-counts shared pages across
WebView2 processes) and private commit (`PrivateMemorySize64`; a stricter
private metric).

The 120 MB figure is not achievable with the Windows 10/11 WebView2 runtime on
this machine without a major runtime or architecture change. The owner chose
between funding further optimization or formally revising the budget.

## Decision

Revise the desktop idle-memory budget (owner decision 2026-12-23) to:

> **Idle desktop memory ≤ 350 MB summed process-tree working set and ≤ 250 MB
> private commit on the Windows 10/11 WebView2 reference (Tauri host + all
> WebView2 child processes, clean release after 20 s idle).**

- **Scope/metrics:** the measured process tree includes the Tauri host and all
  WebView2 child processes; primary metric is summed working set, with private
  commit as a guardrail because working set double-counts shared DLL/OS pages.
- **Measured result:** 334.3 MB working set / 187.4 MB private commit at 20 s
  (333.9 / 213.7 MB at 6 s) passes with ~15.7 MB working-set headroom and
  ~62.6 MB private-commit headroom at 20 s. The 6 s private sample also remains
  below 250 MB.
- **Other budgets unchanged:** desktop cold ≤1.5 s, warm ≤800 ms, JS ≤100 KB,
  CSS ≤20 KB, server idle RSS ≤30 MB, heatmap-toggle instant remain as
  originally approved.
- **Linux desktop:** this revision covers the Windows 10/11 WebView2 reference
  where measurements exist; a real Linux desktop/WebKitGTK memory measurement
  remains part of the M5 real-Linux check and may get its own documented budget
  if needed.
- The local-only `deepseek.md` budget row was updated to the revised wording;
  no runtime code, dependency, schema, or artifact changed.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Keep 120 MB and fund optimization/remeasure chain | Could find memory savings | Windows WebView2 baseline (~334 MB sum WS / ~187 MB private commit) is mostly runtime; achieving 120 MB likely needs a different runtime/architecture; delays v1 and may not succeed | Owner selected revision; no evidence a modest UI change closes a ~214 MB gap |
| Revise budget to 350 MB working set / 250 MB private commit (chosen) | Reflects measured WebView2 baseline with guardrails and modest headroom; keeps a concrete regression gate; immediately unblocks M6 budget criterion | Higher absolute ceiling; summed working set double-counts shared memory so cross-machine comparability is approximate | Matches the owner's chosen option and current measured evidence |
| Revise to measured numbers only (334 / 187 MB) | Tightest tracking | Too little headroom for normal runtime variance and app growth; private at 6 s already 213.7 MB | Would make the gate flaky and block harmless changes |
| Switch runtime/architecture (e.g., non-WebView2 shell) | Could radically reduce memory | Major rewrite, new dependencies/platform risks, against "boring proven technology" | Out of scope for M6/v1 |

## Consequences

- **Positive:** all §5 performance budgets are now measured and pass on the
  Windows reference machine under explicit methods; M6 no longer blocked on the
  desktop memory budget; the process-tree/metric definitions are recorded in
  `docs/performance-a11y-evidence.md` for repeatable checks.
- **Trade-offs / guardrails:** working-set headroom is modest (~15.7 MB), so UI
  additions should stay lazy/small (`check:bundle` plus periodic re-measure of
  desktop memory); future measurements on another Windows version/WebView2
  build should use the same tree/metrics and record environment differences.
- **Follow-ups:** run the manual native screen-reader/contrast pass, real Linux
  desktop compositor/clean-VM checks (including a Linux memory measurement),
  native-mobile vs PWA decision, final known-issues list, then v1.0.0 tag.

## Verification

- Measurements in `docs/performance-a11y-evidence.md` and v0.30.0 review:
  334.3 MB summed working set / 187.4 MB private commit at 20 s; 333.9 / 213.7
  MB at 6 s; 7-process tree; all other budgets passing.
- `deepseek.md` §5 row updated to the revised budget wording (local-only file)
  and `docs/performance-a11y-evidence.md`, README, roadmap, maintenance audit,
  UX, development, product research, release, and HANDOFF updated to record
  the resolved decision and revised status.
- No code/artifact changes; v0.30.0 release artifacts remain verified
  (`release:verify`) and clean app stayed running PID 12844.
