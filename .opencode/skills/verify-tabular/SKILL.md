---
name: verify-tabular
description: Use after any code or config change in Tabular (before committing or ending a work chunk) to run the full UI + Rust checks, build the embedded desktop binary, smoke-test real persistence, and record honest evidence in the handoff/review.
---

# Verify Tabular

This skill captures the verification routine proven in Milestones 0 and 1.
It does not replace `deepseek.md`; if anything here conflicts with it, `deepseek.md` wins.

## 1. Run the full automated gate

From the repository root:

```bash
npm run check
```

Expected:
- ESLint: 0 problems
- `tsc -b`: clean
- Vitest: all tests pass (29 as of M1)
- Vite production build: check JS gzip ≤ 100 KB and CSS gzip ≤ 20 KB
- `cargo fmt --all --check`: pass
- `cargo clippy --workspace --all-targets -- -D warnings`: pass
- `cargo test --workspace`: pass (as of M1: 33 core + 5 desktop + 3 server + 2 doctests)

If anything fails, fix it before going further. Never write "passes" for a command you did not run.

## 2. Build the real desktop binary (no installers)

```bash
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
```

Expected tail: `Built application at: .../target/debug/tabular-desktop.exe`
(Windows) or `target/debug/tabular-desktop` (Linux).

This verifies the production UI build, embedded assets, CSP, icons, and Tauri config.

## 3. Desktop smoke test (real SQLite)

Only needed when task UI, Tauri commands, storage, or window sizing changed.
Use the checklist in `docs/development.md` → "Manual desktop smoke checklist".
Minimum for a task-flow change:

1. Back up or remove `%APPDATA%\com.tabular.desktop\tabular.db` if you need a clean
   test (it is local-only and git-ignored). Never delete a real user's data unknowingly.
2. Launch `target/debug/tabular-desktop.exe`.
3. Confirm there is **no** "Demo · not saved" badge (real backend is active).
4. Add two tasks with Enter; the input must stay focused for the second task.
5. Complete one task; confirm today's square turns green and the footer updates.
6. Toggle the Today panel; confirm the window shrinks to 820 × 304 and returns to
   1140 × 340 (outer sizes on Windows at 100% scale: 836 × 343 / 1156 × 379).
7. Close and relaunch; confirm tasks and completion state persisted.

On Windows you can drive this with `WScript.Shell.SendKeys` plus `user32.dll`
mouse clicks, or do it manually. If you automate it, crop window-frame borders
before saving documentation screenshots (UI content area = outer size minus
8 px borders on each side and the title bar).

## 4. Clean up smoke-test artifacts

- Remove test `tabular.db` from `%APPDATA%\com.tabular.desktop` if you created it
  only for verification, unless the owner wants to keep the sample data.
- Do not leave temporary screenshots or logs in the repository; docs images go
  in `docs/assets/`.

## 5. Record evidence

Before committing or ending the work chunk:

1. Add/update a senior-developer review in `docs/reviews/` (see `deepseek.md` §8).
2. Update `docs/HANDOFF.md`: what changed, exact verification results, what was
   NOT verified, next step, new gotchas.
3. Update `docs/roadmap.md` checkboxes/status only for genuinely completed items.
4. Update affected docs/screenshots (architecture, UX, development, README).
5. Make small conventional commits so the history stays readable when a remote
   is added.
