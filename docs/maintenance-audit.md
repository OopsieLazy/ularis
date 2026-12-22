# Maintenance audit — human-intervention burden and failure risks

- **Date:** 2026-12-22 (audit at v0.24.0)
- **Scope:** What a maintainer must do to keep Ularis healthy, what is likely to
  break or drift, and how to streamline recurring human work. No runtime behavior
  is changed by this audit.
- **Overall finding:** the product/code hygiene is strong for a solo open-source
  project (single-source version check, 145 UI + 110 Rust tests, offline first,
  documented release/install/hosting, MIT, manual JSON backup). The biggest
  maintenance risks are **manual release/dependency work**, **schema/backup
  compatibility across future changes**, **absence of automatic scheduled
  backups**, **local-only CI/audit workflows**, and **unverified real
  Linux-desktop/clean-VM packaging**. A compact calendar + a few small scripts/
  policies reduce most of the recurring burden.

## 1. What maintenance exists today

| Surface | Current mechanism | Manual effort / fragility |
| --- | --- | --- |
| Version bump/release | `scripts/check-version.mjs` (`npm run version:check`), `CHANGELOG.md`, scripts for Windows portable/NSIS/Linux, docs checklists, manual hashes/evidence in HANDOFF/release/review | Must edit 5+ manifests/locks + CHANGELOG, rebuild artifacts, verify hashes, update Desktop shortcut, update docs/roadmap/reviews manually; easy to forget a step (e.g., a code-only v0.20 commit failed `version:check` because CHANGELOG heading landed in the later docs commit) |
| Tests/checks | `npm run check` = version + UI lint/typecheck/Vitest/build + Rust fmt/clippy/tests; manual verification + CDP in handoff | Requires local Node/Rust; no automatic PR/push CI; UI suite takes ~30–55s; time/locale/async races have caused flakes (fixed in v0.20/v0.22) |
| Dependency/security updates | Locked `package-lock.json`/`Cargo.lock`; `npm audit --omit=dev`; optional RustSec `cargo audit`; GitHub/workflow files are local-only/git-ignored | No Dependabot/Renovate or automatic advisory alerts in the public repo; Rust toolchain/Node/WebView/WebKitGTK updates are manual; `cargo audit` not run locally by default |
| Data/storage | SQLite schema migrations 0001–0004; sync/backup snapshot `SYNC_SCHEMA_VERSION = 4`; manual JSON backup/restore (v0.23.0) in Settings -> Backup | No automatic/rolling/scheduled backups or restore reminders; backups are plain JSON (not encrypted); single-file DB corruption has no guided recovery UI; schema bump will need a compatibility/migration policy for old backup files and old clients |
| Legacy rename compatibility | Desktop copies legacy `com.tabular.desktop` once; server `TABULAR_*`/`tabular.db` fallbacks; UI `tabular.*` localStorage migration | Compatibility code/tests live indefinitely unless an owner-approved cleanup date is set; old personal data remains in older git history |
| Windows packaging | `npm run package:windows` portable exe + `.cmd` + Desktop `Ularis.lnk` + `SHA256SUMS.txt`; `package:windows:installer` NSIS current-user installer (unsigned) | Local release build + hash/manual verification; NSIS v0.21+ rebuilt but not reinstalled each time; unsigned SmartScreen warning; no MSI/auto-update/signing/clean-VM check |
| Linux packaging | WSL Ubuntu 24.04: `npm run package:linux` builds `.deb`/AppImage; clean Linux `PATH` needed for `linuxdeploy`; launch smoke under Xvfb+openbox | No real Linux desktop compositor/frameless/resize check, no clean-VM `apt install`, no CI runner; WSL setup (Node/Rust/WebKitGTK deps) is machine-specific and not reproducible from repo alone |
| Server/hosting | Rust Axum server, token auth, rate limit, 4 MiB `/sync` and `/backup` routes, static PWA; deploy templates/tutorials | Shared token/no per-device revocation; no automated server backups/rotation; global rate limit; HTTP allowed over trusted LAN/VPN; TLS/systemd reverse proxy is owner ops |
| CI/audits | `.github/workflows/` exists only locally and is git-ignored (repo purity decision 2026-12-21) | **No GitHub Actions/checks/security scans run on push.** A contributor cloning the public repo has no workflow files and must run `npm run check` manually; CI comes back only if owner wires local workflow files to a repo/private runner |
| Docs/agent handoff | README, CHANGELOG, docs/development, release, install, hosting, roadmap, HANDOFF, product-research, reviews, ADRs, skill (local-only) | Very high documentation volume; repeated stale facts (PIDs/paths/hashes) previously; every release touches many docs; handoff history is long; public repo has no CONTRIBUTING guide (now added) |
| Bundle budget | Initial JS 97.03 KB gzip / 100 KB (~2.97 KB headroom); CSS 7.90/20 KB; new UI lazy-loaded (backup/share/dialogs/builders) | New UI must be lazily split or budget re-negotiated; easy to exceed with one more eager import; bundle budget only enforced by manual test/build output, not an automated fail? (`npm run check`/build shows sizes; budget check is manual) |
| Security posture | CSP/COOP/CORP/security headers, constant-time token check, Origin guard, rate limit, local DB validation; security audit/review docs | Residual risks from security audit (global rate limit, shared token, plain HTTP option, no external scan auto); dependency vulnerabilities rely on manual audits; backup files contain plaintext notes/tasks |
| Repo hygiene | `release/`, `target/`, `node_modules/`, DBs, `.env`, local agent/workflow files ignored; MIT license; GitHub repo public | History still contains earlier personal paths/private IPs (sanitized in HEAD only); local ignored `.opencode`/AGENTS/deepseek not in public repo so future contributors can't read original agent rules; future contributors may add secrets by mistake without pre-commit scans |

## 2. Problems that may arise (and what to do)

| Risk | What could happen | Current mitigation | Streamlining / next action |
| --- | --- | --- | --- |
| **Schema/backup compatibility drift** (High) | Adding a task field/sync schema v5 makes v0.23 backups (schemaVersion 4) fail restore and old clients fail sync; silent data loss if someone assumes restore merges/upgrades. | `SYNC_SCHEMA_VERSION = 4` exact check; restore rejects mismatched versions atomically; tests cover invalid rows. | Define a **backup/sync compatibility policy**: keep a checked-in v4 fixture backup; on schema bump implement migration or explicitly version backup export (`formatVersion` + snapshot schema) and test old→new conversion; never delete old schema converters without a deprecation window. |
| **No automatic backups / data loss** (High) | User's `%APPDATA%/.../ularis.db` is corrupted/deleted, disk fails, or wrong machine restored; only Manual `Settings -> Backup` exists; users may never click it. | Manual JSON backup/restore (v0.23.0); soft deletes; handoff documents DB path. | Add **rolling local backups** (on launch/exit, keep N daily copies with safe checkpoint/copy), a backup reminder/status (last backup age), restore guidance in app/docs, and optional scheduled backup on server; test restore→wipe→import path periodically. |
| **Public repo has no CI** (High/Medium) | A breaking change or vulnerable dependency lands because no GitHub Actions checks run; contributor has no workflow file; only maintainer local `npm run check` catches issues. | Local `npm run check` + manual audits; workflows exist locally ignored. | Keep public repo pure per owner, but document the **local gate** in `CONTRIBUTING.md` (done); add optional pre-push hook/script; if automation is desired later, use a separate private CI repo or explicitly re-track a minimal workflow. Never assume GitHub green. |
| **Manual version/release drift** (Medium) | Version mismatch, stale CHANGELOG heading, wrong hash, old NSIS/Linux artifact left in `target/release/bundle`, Desktop shortcut pointing old folder, release notes wrong. | `check-version.mjs`, CHANGELOG requirement, package scripts, release checklist, handoff evidence. | Add a `scripts/bump-version.mjs`/release-prep script updating manifests/locks/CHANGELOG heading in one command; add a `scripts/verify-release-artifacts.mjs` (hash list/version/FileVersion checks) and run before tagging/uploading. |
| **Node/toolchain lifecycle** (Medium) | Windows dev machine uses Node 20.20.2 while Node 20 is past LTS/EOL (Apr 2026); new Vite/Tauri/Rust may require Node 22+ or newer Rust; WSL and Windows have different Node versions. | `engines.node >= 20.19.0`; README/development document minimums; lockfiles pin deps; Rust 1.92 MSRV. | Raise `engines.node` to 22 LTS after installing/verifying Node 22 locally; document a single toolchain file (`.nvmrc`/`.node-version` or mise/asdf notes) and periodic `cargo update`/`npm outdated` review; keep Rust MSRV note synced. |
| **Dependency/security advisory blind spots** (Medium) | Vulnerable transitive npm/Rust crate or Tauri/WebKit update ships unnoticed; `cargo audit` not installed locally; no Dependabot alerts in repo. | `npm audit --omit=dev`; optional `cargo audit`; locked dependencies; CSP/headers. | Add `npm run audit:deps` (npm prod audit + instructions/check for cargo-audit); run monthly/quarterly with `npm outdated`/`cargo update` in a branch + full check; review RustSec advisories manually; document cadence in calendar below. |
| **Test/workflow flakiness** (Medium) | UI tests depend on real `new Date()`/local timezone/midnight; async panel refresh races; timestamp-truncation races in core sync tests; current UI suite ~30–55s on a busy machine. | 145 UI/15 files + unit tests; previous flakes fixed (`waitFor`, 3 ms sleep past ms truncation); axe scans; deterministic in-memory demo backend. | Inject a clock/date helper into tests or run with fixed TZ; audit `new Date()` in tests for year boundary/midnight; keep explicit waits around async refreshes; track flake frequency; add timeout/CI-safe sleep helper for timestamp tests. |
| **Bundle budget exceeded** (Medium) | Only ~2.97 KB initial JS headroom; next UI improvement imported eagerly pushes >100 KB; CSS also grows. | Lazy dialogs (`ShareCardDialog`, `BackupDialog`, `ShortcutsDialog`, builders), Vite chunk report, manual budget check. | Add an explicit **bundle budget check** in `scripts/check-version.mjs` or a small `scripts/check-bundle-budget.mjs` run after build; keep new UI lazy; trim/revisit budget with owner when needed. |
| **Linux/desktop packaging reality gap** (Medium) | Linux `.deb`/AppImage works in WSL Xvfb/openbox smoke only; real compositor frameless/transparency/resize, tray/desktop integration, clean VM install, or future WebKitGTK updates may fail; WSL `linuxdeploy` PATH gotcha; AppImage FUSE/exec permission. | Built/tested in WSL Ubuntu 24.04; docs/install + review document limits; clean PATH note. | Test on a real Linux VM/desktop once (compositor + `apt install ./*.deb`), record result; add a small Linux smoke script/README; watch Tauri/WebKitGTK release notes; decide signing/auto-update later. |
| **Windows installer trust/support** (Medium) | Unsigned NSIS triggers SmartScreen; users question warnings; no auto-update means manual upgrades; clean-VM/interactive wizard visual not tested; installer rebuilt each release but only v0.20 was installed/uninstalled. | NSIS currentUser, embedded WebView2 bootstrapper, license page, publisher `Ularis`, silent flow verified v0.20; portable exe provides fallback. | Decide on code signing (cost) or clearly label unsigned in release notes; re-run silent install/upgrade/uninstall on clean VM before v1; document upgrade steps in install/release docs. |
| **Server ops/data risk** (Medium) | Self-hosted server disk/database lost, token leaked, exposed over plain HTTP, or Token rotation breaks sync/phone; no automatic server backups. | Token auth (min 16 chars), rate limit, Origin guard, CSP/headers, sync/backup routes 4 MiB limit, hosting docs/systemd/nginx/Caddy templates. | Add documented server backup command/script (use `GET /api/v1/backup` with token or copy DB safely), token rotation + per-device token follow-ups, HSTS/reverse proxy checklist, periodic restore drill. |
| **Docs/handoff drift & volume** (Medium) | Conflicting “current” facts across README/roadmap/HANDOFF/release/reviews; stale PIDs/hashes/old gaps; a new contributor or maintainer can't tell canonical current state from history; heavy editing per release. | HANDOFF/release/roadmap updates, changelog; `CONTRIBUTING.md` now documents public workflow; product-research/maintenance docs. | Keep **one canonical current-state page** (`HANDOFF` or trimmed `README` pointers), archive old handoff rows/reviews out of day-to-day docs, move version-specific hashes to release notes only, add a “last verified” date/evidence table, and use scripted release evidence to avoid manual copy errors. |
| **Single-maintainer / bus factor** (Medium) | Owner unavailable or forgets yearly/quarterly tasks; release/signing keys (future) lost; community contributions have no review guide. | MIT license, thorough docs, skill/rules (local), deterministic checks, tests, simple architecture. | Add public `CONTRIBUTING.md` (done), issue/PR templates, documented maintainer calendar (below), shared/escrowed signing credentials if ever used, keep architecture/ADR decisions up to date; consider a second maintainer/contributor review for security-sensitive changes. |
| **Legacy Tabular compatibility cleanup** (Low/Medium) | Old migration/fallback code/tests linger forever; new contributors confused why `com.tabular.desktop`/`TABULAR_*` exist; security surface (legacy tokens/paths). | Documented v0.19 migration; tests; legacy database untouched; fallbacks only when new names absent. | Set a deprecation/cleanup milestone (e.g., v1.x or after 6–12 months of v0.19+ use) and document criteria; keep a legacy fixture test until removal. |
| **License/compliance/website drift** (Low) | GitHub Pages/Cloudflare site violates hosting terms or misses license/attribution; third-party name/domain concerns. | MIT `LICENSE` + metadata in manifests/Cargo/Tauri; `docs/name-research.md`; GitHub Pages terms researched in `docs/product-research.md`. | Keep donation/open-source hub on Cloudflare Pages if any commercial/SaaS idea appears; keep MIT notice in downloads/website; avoid trademark claims; include license in any hosted static app. |
| **Backup privacy/handling** (Low/Medium) | JSON backups contain plaintext tasks/notes; user shares/leaves them in cloud storage; backups include tombstones but not tokens/settings. | Dialog explains restore; review documents plain JSON/no tokens; backup stays local on download. | Add “keep private / not encrypted” warning in docs/onboarding; future optional encrypted backup; document where desktop backup file goes and retention guidance. |

## 3. Recurring maintenance calendar (lightweight)

| Cadence | Task | Commands / artifacts |
| --- | --- | --- |
| **Every change** | Run full gate, update CHANGELOG if user-visible, keep new UI lazy; no secrets/local data staged | `npm run check`; `git diff --check`; `git status` |
| **Every release** | Bump versions/locks + CHANGELOG, rebuild portable/NSIS/Linux, verify hashes + Desktop shortcut + runtime smoke, update HANDOFF/release notes/roadmap/review | `npm run version:check`; `npm run package:windows`; `npm run package:windows:installer`; WSL `npm run package:linux`; checksum verify |
| **Monthly** | Dependency/security audit; inspect `npm outdated`/`cargo outdated`-equivalent; check open GitHub issues; verify backup/restore once with a test DB | `npm audit --omit=dev --audit-level=high`; RustSec `cargo audit` if available; manual Settings → Backup roundtrip |
| **Quarterly** | Update Node/Rust/Tauri/WebKitGTK on a branch; run full checks + Windows/Linux artifact smoke; review roadmap; prune stale handoff notes/docs claims | Branch + `npm run check` + package builds; update `maintenance-audit.md` if process changes |
| **Before v1 / yearly** | Clean-VM Windows install/uninstall/wizard visual; real Linux VM/compositor/package-manager test; restore drill from backup; review license/security/threat model; decide signing/auto-update/hosted sync | Release checklist in `docs/release.md`; record evidence in `docs/HANDOFF.md` + review |

## 4. Streamlining recommendations (priority order)

1. **Backup durability (High, small-medium):** add automatic rolling local
   backups (retain last N daily SQLite copies safely via SQLite backup/checkpoint
   or `VACUUM INTO`) + a visible “last backup” indicator/reminder; add a server
   backup command/doc and a periodic restore drill. (Manual JSON backup exists
   since v0.23.0.)
2. **Schema/backup compatibility policy (High, small):** write down the
   deprecation/migration rule for `SYNC_SCHEMA_VERSION` and backup files; keep a
   v4 fixture backup in tests; require tests for old→new restore when bumping.
3. **Local CI/audit helper (High, small):** add one explicit `npm run audit:deps`
   (npm prod audit + cargo audit guidance) and optional git pre-push hook
   calling `npm run check`; keep public repo workflow-free but document that
   GitHub Actions does not run. Add an automated initial-JS gzip budget check in
   `scripts/` (fails >100 KB or reports headroom) so the manual budget isn't
   forgotten.
4. **Release automation (Medium, small):** add `scripts/bump-version.mjs`
   (edits manifests/Cargo/Tauri/locks/CHANGELOG heading; leaves review docs to a
   human) and `scripts/verify-release-artifacts.mjs` (checks exe version,
   `SHA256SUMS.txt`, NSIS/Linux artifact names/hashes, shortcut target). This
   eliminates repeated version/hash copy mistakes.
5. **Toolchain currency (Medium, small-medium):** move `engines.node`/docs to
   Node 22 LTS after verifying locally; add `.nvmrc`/toolchain note; schedule
   dependency bumps + full checks. Document current verified versions in one
   place.
6. **Test determinism (Medium, small):** inject/freeze “today” in tests and run
   with fixed timezone; replace real sleeps where possible with deterministic
   callbacks or keep the 3 ms truncation margin; review date-boundary tests
   (New Year/midnight/DST) before releases.
7. **Real-platform verification (Medium, medium):** run a clean Windows VM
   NSIS install/upgrade/uninstall + interactive wizard check and a real Linux
   desktop/VM `.deb`+AppImage test; record results; then mark M5 complete.
8. **Docs simplification (Medium, small):** keep README/install/development
   concise and current; archive old detailed handoff rows/reviews into
   `docs/reviews/archive/` or trim when they hinder finding current state;
   keep release hashes in release notes/HANDOFF only; add a tiny “current
   state” index. Continue `CONTRIBUTING.md` as the public maintenance entry
   point.
9. **Server hardening follow-ups (Medium, medium/large):** per-IP rate limit,
   per-device tokens/revocation, backup script/systemd timer, log redaction
   check, HTTPS/Tailscale deployment checklist. (Tracked from security audit.)
10. **Owner decisions before v1 (Medium):** code signing / auto-update (cost vs
    SmartScreen), hosted sync/SaaS vs free+donations (see
    `docs/product-research.md`), native mobile wrapper vs PWA, domain/hosting
    under nottco/Cloudflare.

## 5. Immediate low-risk checklist for the next work chunks

- [x] Document maintenance calendar/risks (`docs/maintenance-audit.md`) and
  public contributor guide (`CONTRIBUTING.md`).
- [x] Keyboard shortcut sheet + global shortcuts (v0.24.0) with input/dialog
  guards.
- [ ] Add automated initial-JS gzip budget check + `audit:deps` script.
- [ ] Add rolling local backups + backup reminder.
- [ ] Add backup/sync schema compatibility fixture + policy.
- [ ] Add `bump-version` / `verify-release-artifacts` scripts.
- [ ] Node 22 LTS verification + toolchain file.
- [ ] Clean Windows VM + real Linux desktop/package-manager smoke tests.
- [ ] Decide release signing/auto-update and hosted-sync model before v1.
