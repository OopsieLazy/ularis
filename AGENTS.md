# Agent entry point

Before doing anything in this repository, read **`deepseek.md`** in full. It is the
authoritative set of operating rules for every human and AI contributor.

Then read, in order:

1. `docs/HANDOFF.md` — current state and next step
2. `docs/roadmap.md` — what is approved to work on
3. `docs/ARCHITECTURE.md` and the relevant ADRs in `docs/decisions/`

If anything conflicts with `deepseek.md`, `deepseek.md` wins. Another agent must be
able to continue from the docs alone, without this chat history.

Repo-scoped skills, when present, live in `.opencode/skills/<name>/SKILL.md`
and are indexed in `docs/skills.md`. Under `deepseek.md` §6, agents may create
and maintain these skills when they genuinely improve the workflow or build.
