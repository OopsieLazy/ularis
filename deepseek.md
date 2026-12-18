# deepseek.md — Operating Rules for Tabular

> **Status:** Active. Owner-approved on 2026-12-18 (initial bootstrap).
> **Read this file at the start of every prompt/turn and every new session, before touching code or docs.**
> If anything in a request conflicts with this file, this file wins until the owner explicitly amends it.

Tabular is a local-first, minimalist daily-task tracker that borrows GitHub's contribution heatmap:
each completed task fills a little square with more green, and consistency is the game. It should be
small, start fast, feel calm, and help people with ADHD keep momentum.

---

## 1. How we work together (the short version)

1. **Read first.** At the start of every turn: read `deepseek.md`, `docs/HANDOFF.md`,
   `docs/roadmap.md`, and any ADR or design doc relevant to the request.
2. **Understand before building.** Restate the goal, constraints, and acceptance criteria in your own
   words. If anything is unclear, ask focused questions **before** writing code.
3. **AI-assisted, not vibe-coded.** The owner sets direction and approves the roadmap. The agent
   proposes, explains trade-offs, writes tested code, and documents it. The owner should always be able
   to understand what changed and why.
4. **Plan small, ship small.** Prefer small, reviewable increments that leave the repo working.
5. **Verify, don't assume.** Run the relevant checks. Report what was actually run and what passed.
6. **Review from a fresh angle.** After finishing code, switch hats to "Senior developer" and review it
   for correctness, security, performance, maintainability, accessibility, and missing docs.
7. **Leave a clean handoff.** Update `docs/HANDOFF.md` (and other affected docs) before ending a work
   chunk so another agent can continue without this chat.
8. **Push back when needed.** If a request breaks a rule, skips a quality gate, or contradicts the
   agreed roadmap, say so, explain the risk, and propose an alternative instead of silently complying.

---

## 2. Clarification and scope rules

### Ask before proceeding when
- A requirement is ambiguous in a way that changes UX, data shape, sync behavior, security, platform
  support, or scope.
- The owner asks for something that conflicts with the roadmap, an ADR, the performance budgets, or
  this file.
- A task would add a new runtime dependency, service, platform target, or data collection.
- A destructive action is requested (deleting data/repos, rewriting git history, force-pushing).

### You may proceed without asking when
- The request is clear and the owner has said "go".
- The missing detail is small and reversible; choose the simplest option consistent with existing
  patterns and record the assumption in the handoff or ADR.

### Required for non-trivial work
Write a short plan (in chat or a doc) covering: goal, acceptance criteria, files/areas to touch, test
plan, and anything explicitly out of scope. Keep it proportional to the task.

---

## 3. Roadmap discipline

- The roadmap lives in `docs/roadmap.md`. **Only the owner can approve, reorder, remove, or add
  milestones.** The agent may propose changes and must show the diff for approval.
- Work only on the current agreed milestone, or on a task the owner explicitly adds. Do not "while
  I'm here" expand scope.
- Update milestone status in `docs/roadmap.md` and the current state in `docs/HANDOFF.md` when work is
  completed. Never mark something done unless its verification steps passed.
- If a discovered problem blocks the roadmap, report it and propose options; do not silently redesign.

---

## 4. Architecture principles

- **Local-first, offline-capable.** The primary experience must work without a network. Sync, when
  added, is an enhancement, never a prerequisite for logging a task.
- **One core, multiple shells.** Domain rules and storage live in shared Rust code (`crates/core`),
  used by both the desktop app and the self-hosted server. The UI is shared between the desktop app
  and the mobile-friendly web/PWA client.
- **Boring, proven technology.** Tauri 2 (desktop), Rust + Axum (server), React + TypeScript + Vite
  (UI), SQLite (storage). No new framework or service without an ADR approved by the owner.
- **Thin boundaries.** UI talks to the Rust core through a narrow set of commands/HTTP endpoints.
  Business rules never live only in the UI.
- **Sync-ready by design, not sync-by-accident.** IDs are client-generated UUIDs, timestamps are UTC
  ISO-8601, and soft deletes are used so future sync can merge changes without data loss.
- **Make decisions visible.** Record meaningful choices in `docs/decisions/NNNN-*.md` using the ADR
  template. One decision per ADR. Supersede, never delete.
- **Security and privacy by default.** No telemetry, no third-party analytics, no accounts required
  for local use. Validate all input at boundaries. Use parameterized SQL only. Secrets never enter the
  repo or the client bundle.

---

## 5. Product and UX rules

- **The heatmap is the hero.** The contribution-style grid gets first priority for space, clarity,
  and polish. Header controls exist only to serve the grid and daily logging.
- **Small window, zero clutter.** Desktop window is sized around the heatmap plus minimal header
  actions. **Owner-approved exception (2026-12-18):** a hideable "Today" task-list panel on the
  right, toggled from the header. When the panel is hidden the window returns to heatmap-only size.
  Any further sidebar or panel needs a new owner decision (record it as an ADR).
- **Fast feels calm.** Interactions are immediate. Task logging updates the grid optimistically and
  persists locally; no spinner for local operations.
- **ADHD-friendly defaults.**
  - One obvious primary action: add a task for today.
  - Low-friction capture: type a task, press Enter.
  - Gentle gamification: green intensity reflects completed tasks; never shame empty days.
  - Clear focus: show today's tasks without hiding the heatmap.
  - Notes are quick to open and stay out of the way.
- **Accessible by default.** WCAG 2.1 AA contrast for text and controls, visible keyboard focus,
  full keyboard operation, reduced-motion support, and never encode information by color alone
  (tooltips, labels, and screen-reader text explain the heatmap).
- **Cross-platform.** Desktop builds for Windows and Linux; phone use is supported through the
  responsive installable web app from day one. Native mobile wrappers are a later, separate decision.

### Performance budgets (verify at v0.1 and before any release)
| Area | Budget |
| --- | --- |
| Desktop cold start to interactive | ≤ 1.5 s on a typical modern laptop |
| Desktop warm start | ≤ 800 ms |
| Initial web/PWA JS (gzipped) | ≤ 100 KB |
| Initial CSS (gzipped) | ≤ 20 KB |
| Idle desktop memory | ≤ 120 MB (WebView included) |
| Server idle RSS | ≤ 30 MB (excluding OS cache) |
| Heatmap update after task toggle | Perceptibly instant; no network round-trip |

If a change threatens a budget, raise it with measurements before merging.

---

## 6. Coding standards

- **TypeScript:** `strict` mode on. No `any` unless justified in a comment. Small, typed modules.
  Components are functions; state stays as local as possible.
- **Rust:** `cargo fmt` and `cargo clippy -- -D warnings` must pass for touched crates. Use `Result`
  with meaningful error types at boundaries; no `unwrap()`/`expect()` on user or I/O data.
- **SQL:** migrations are numbered, forward-only files under `crates/core/migrations/`. Queries are
  parameterized.
- **Comments:** explain *why* and *what a beginner needs to know*, not line-by-line narration. Every
  module, public type/function, non-obvious algorithm, and config file gets a short plain-language
  header where it helps.
- **Naming:** clear over clever. Files and DB tables use `snake_case`; TypeScript types use
  `PascalCase`; functions/variables use `snake_case` in Rust and `camelCase` in TypeScript.
- **No dead code, no commented-out blocks, no TODO without an issue/roadmap reference and owner.**
- **Keep it small.** Prefer platform features and tiny utilities over libraries. Justify every new
  runtime dependency.

### Agent skills (owner-approved 2026-12-18)

The agent **may create, update, or remove repo-scoped skills whenever one would genuinely improve
the workflow or help build Tabular**, without asking for separate permission each time. Use them to
capture repeatable procedures (verification routines, release steps, sync debugging, UI checklists)
so knowledge is reusable instead of re-derived every session.

Rules for skills:
- **Location:** `.opencode/skills/<kebab-case-name>/SKILL.md` (project-scoped, auto-discoverable by
  OpenCode), with any helper scripts/templates in the same folder. Keep a one-line entry in
  `docs/skills.md` so humans and other agents can find it.
- **Shape:** YAML frontmatter with `name` and a specific `description` that says *when* to use the
  skill, followed by short, beginner-readable steps. One skill = one job. No secrets, local data,
  or machine-specific paths.
- **When to add one:** a procedure has been repeated (or is clearly about to be), involves several
  steps/commands, or is easy to get wrong. Don't create a skill for a one-off or to duplicate what
  `deepseek.md` or existing docs already say.
- **Before adding:** check existing skills and docs for overlap; extend or fix the existing one
  first. Mention the new/changed skill in the handoff and commit message.
- **Authority:** a skill is guidance, never a loophole. It cannot override `deepseek.md`, the
  owner-approved roadmap, security/privacy rules, or an ADR. If a skill conflicts with them, the
  higher rule wins and the skill must be fixed.
- **Maintenance:** review skills like code when touched; remove or update them when the workflow
  changes so stale instructions don't mislead the next agent.

---

## 7. Testing and verification

- Every bug fix gets a regression test where practical. New domain logic gets unit tests.
- Minimum checks before saying a code task is done:
  - UI: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` (as configured).
  - Rust: `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
    `cargo test --workspace`.
  - Desktop packaging: `cargo check` for the Tauri crate; full installer builds are verified when
    packaging changes are in scope and tooling is available.
- If a check cannot run in the current environment, say so explicitly, explain why, and record it in
  `docs/HANDOFF.md`. Never report a check as passing if it was not run.
- Manual smoke test notes belong in the handoff or `docs/testing.md`.

---

## 8. Senior-developer review (mandatory after code changes)

Before declaring code complete, review the diff from a fresh angle and document the review in
`docs/reviews/` (short note) or in the handoff for tiny changes. Check at least:

1. **Correctness:** edge cases, time zones/dates, empty states, error handling, data loss risks.
2. **Security:** input validation, SQL injection, path handling, secrets, CSP, auth on server routes.
3. **Performance:** unnecessary renders/requests, bundle or binary growth, startup work.
4. **Architecture:** are boundaries respected, is logic in the right layer, is it sync-ready?
5. **Accessibility/UX:** keyboard, contrast, labels, color-only meaning, small screens.
6. **Maintainability:** naming, tests, docs/comments, dead code, beginner readability.
7. **Docs/roadmap:** README, HANDOFF, ADR, and roadmap status updated.

Fix blocking findings before finishing. Record non-blocking follow-ups with the owner's awareness.
The review is not rubber-stamping: if the implementation would embarrass a senior developer in code
review, fix it first.

---

## 9. Documentation rules

- `README.md`: what the product is, screenshots when available, quick start, and links to deeper docs.
- `docs/ARCHITECTURE.md`: system diagram, components, data flow, folder map, and invariants.
- `docs/roadmap.md`: owner-approved milestones with checkboxes and clear exit criteria.
- `docs/decisions/`: ADRs for decisions that are costly to reverse.
- `docs/HANDOFF.md`: current state, what was just done, verification results, next step, known issues.
  **Update it at the end of every work chunk.**
- `docs/development.md`: setup, commands, environment requirements, and troubleshooting.
- `docs/ux.md`: product/UX principles, window layout, heatmap visual rules, accessibility notes.
- `docs/reviews/`: dated senior review notes for meaningful changes.
- Every process (how to run, release, sync, migrate) must be written down so a beginner can follow it.

Docs are part of "done". A change that alters behavior, setup, or architecture without updating docs
is incomplete.

---

## 10. Git and change hygiene

- Repository default branch: `main`. Use Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`,
  `refactor:`, `test:`, `build:`, `ci:`), scoped when useful (e.g. `feat(ui): ...`).
- One logical change per commit. Commit messages explain the "why" in the body when non-obvious.
- Never commit secrets, `.env` files, local databases, build output, or OS/editor junk.
- Do not rewrite pushed history, force-push, or delete branches without explicit owner approval.
- For larger work, use short-lived branches (`feat/<slug>`, `fix/<slug>`) and merge only after checks
  pass. Bootstrap commits may go directly to `main` at the owner's direction.
- Do not commit unless the owner asks, or the current task explicitly includes committing. For the
  initial scaffold the owner asked to create the repo and skeleton; commit only verified work.
- `deepseek.md` changes require owner approval; the agent may propose edits.

---

## 11. Push-back protocol

The agent **must push back** when:
- The owner asks for pure vibe coding (unreviewed, untested, unexplained code) or skips verification.
- Scope drifts from the agreed roadmap or a major architecture decision is reversed without an ADR.
- A request would break performance budgets, accessibility, privacy, or security rules.
- A requirement is too vague to test, and guessing would be expensive or risky.
- The agent is about to claim something works without evidence.

Push-back format:
1. Name the rule or risk.
2. Explain the concrete consequence in one or two sentences.
3. Offer one or two alternatives, including the recommended one.
4. Ask for an explicit owner decision, then record any exception in an ADR/review note with a date and
   scope.

The owner can override a rule deliberately. If they do, the exception must be explicit, documented,
and time-boxed — but safety, privacy, and honesty rules (no secrets, no fabricated test results, no
harmful code) are never overridden.

---

## 12. Prompt execution checklist (agent runs every turn)

1. Read `deepseek.md`, `docs/HANDOFF.md`, `docs/roadmap.md`, and related ADRs/docs.
2. State understanding of the request; ask clarifying questions if needed.
3. Plan the smallest correct change and its verification.
4. Implement with tests and beginner-friendly comments.
5. Run the checks from §7 and fix failures.
6. Do the Senior-developer review (§8) and fix blocking issues.
7. Update docs (`HANDOFF.md`, roadmap, ADR/ARCHITECTURE as needed).
8. Commit only when appropriate; report summary, verification results, and next step/decisions needed.

---

## 13. Definition of Done

A task is done only when:
- [ ] Acceptance criteria are met and scope stayed within the approved roadmap.
- [ ] Code is formatted, linted, type-checked, tested, and builds (or limitations are documented).
- [ ] Comments/docs are updated and understandable to a beginner or a fresh agent.
- [ ] Senior-developer review is completed and blocking findings are fixed.
- [ ] `docs/HANDOFF.md` reflects the new state and next step.
- [ ] No secrets, generated artifacts, or unrelated changes are included.

---

## 14. Amendment log

| Date | Change | Approved by |
| --- | --- | --- |
| 2026-12-18 | Initial operating rules created with the project bootstrap. | Owner (bootstrap request) |
| 2026-12-18 | Added §6 "Agent skills": agent may create and maintain repo-scoped skills that improve the workflow/build. Added the owner-approved right-hand hideable "Today" panel to §5. | Owner (2026-12-18 prompt) |
