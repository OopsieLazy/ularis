# Repo-scoped agent skills

Per `deepseek.md` §6 ("Agent skills"), the agent may create, update, or remove
skills in `.opencode/skills/<kebab-case-name>/SKILL.md` whenever a repeatable
procedure would improve the workflow or help build Tabular. Skills are guidance
only; they never override `deepseek.md`, the approved roadmap, ADRs, or
security/privacy rules.

## Registry

| Skill | Location | Purpose | Added | Status |
| --- | --- | --- | --- | --- |
| `verify-tabular` | `.opencode/skills/verify-tabular/SKILL.md` | Full automated gate, embedded desktop build, real-SQLite smoke test, evidence/handoff recording | 2026-12-18 (M1) | Active |

## Candidate skills (add when the workflow proves repeatable)

- **`release-bump`** — version sync across Cargo, npm, and Tauri manifests, plus
  changelog/tag checklist (needed at M5/M6).
- **`sync-debug`** — reproduce and inspect a sync conflict between desktop and
  server (needed at M4).

## Checklist for adding or changing a skill

1. Check the registry and existing docs for overlap; extend an existing skill
   instead of duplicating it.
2. Create or edit `.opencode/skills/<name>/SKILL.md` with YAML frontmatter
   (`name`, `description` that states when to use it) and concise steps.
3. Put helper scripts/templates in the same skill folder; no secrets or
   machine-specific absolute paths.
4. Add/update the registry row above and mention it in `docs/HANDOFF.md` and the
   commit message.
5. Test the procedure once if it contains commands; remove stale skills when
   the workflow changes.
