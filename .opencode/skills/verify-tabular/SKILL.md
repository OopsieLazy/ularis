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

Expected (as of M2):
- ESLint: 0 problems
- `tsc -b`: clean
- Vitest: all tests pass (66 across 7 files; two axe-core scans print a harmless
  jsdom "HTMLCanvasElement getContext not implemented" notice — not a failure)
- Vite production build: check JS gzip ≤ 100 KB and CSS gzip ≤ 20 KB
  (M2: 78.04 KB JS / 4.31 KB CSS gzip)
- `cargo fmt --all --check`: pass
- `cargo clippy --workspace --all-targets -- -D warnings`: pass
- `cargo test --workspace`: pass (46 core + 5 desktop + 3 server + 2 doctests)

If anything fails, fix it before going further. Never write "passes" for a command you did not run.

## 2. Build the real desktop binary (no installers)

```bash
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
```

Expected tail: `Built application at: .../target/debug/tabular-desktop.exe`
(Windows) or `target/debug/tabular-desktop` (Linux).

This verifies the production UI build, embedded assets, CSP, icons, and Tauri config.

## 3. Desktop smoke test (real SQLite)

Only needed when task/note UI, Tauri commands, storage, or window sizing
changed. Use the checklist in `docs/development.md` → "Manual desktop smoke
checklist". Minimum for a task/note-flow change:

1. Back up or remove `%APPDATA%\com.tabular.desktop\tabular.db` if you need a clean
   test (it is local-only and git-ignored). Never delete a real user's data unknowingly.
2. Launch `target/debug/tabular-desktop.exe`.
3. Confirm there is **no** "Demo · not saved" badge (real backend is active).
4. Add two tasks with Enter; the input must stay focused for the second task.
5. Complete one task; confirm today's square turns green and the footer updates.
6. Expand **Daily note**, type, wait ~0.5 s for "Saved"; collapse and confirm the
   preview shows the text.
7. Focus the heatmap grid (Tab to today's cell), use arrows / Home / End to move,
   Enter to open a day in the panel. Confirm the custom tooltip follows focus,
   the day-detail header has a "‹ Today" back pill, and the task list is
   read-only. Leave a note on that day, click Back to Today, and confirm it
   returns to the Today view.
8. Toggle the header **Today** panel button; confirm the window shrinks to
   820 × 304 and returns to **1140 × 420** (outer sizes on Windows at 100%
   scale: 836 × 343 / 1156 × 459).
9. Close and relaunch; confirm tasks and both notes persisted.

On Windows you can drive this manually, with `WScript.Shell.SendKeys` +
`user32.dll` mouse clicks, or with `PrintWindow(hwnd, hdc, 2)` for clean
screenshots of windows that are not foreground. Only send synthetic keys when
you know Tabular is the foreground window — never while another app has focus.
For visual-only checks of layout/interactions, headless Edge with CDP against
`vite preview` is a safe alternative (demo backend, clearly badged). PrintWindow
captures the outer window incl. title bar and borders; for CopyFromScreen crops
the content area is the outer size minus ~8 px borders each side and the title bar.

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
   When the owner asks to leave the app running for playtest, launch the freshly
   built binary at the end and do **not** stop it.
5. Make small conventional commits so the history stays readable when a remote
   is added.
