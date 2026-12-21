# Senior-developer review — M3.9 built-in desktop Phone host & standalone host script

- **Date:** 2026-12-20
- **Scope:** embedded Axum PWA/API server toggled by desktop Phone button, token
  handling/URL detection/ports, accessible dialog/fit, portable `web/` assets,
  standalone `npm run host:pwa` cross-platform script, ADR 0013
- **Verdict:** **Approved.** Verified end-to-end on release portable app with
  real Tailscale IP; M4 Sync (ADR 0014) and remaining M5/M6 still pending.

## Findings/resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Embedded server reuse | Could duplicate API/routes or spawn external binary. | Desktop depends on `tabular-server` and `axum`/`tokio`, reuses tested router/auth/static hosting; thin commands `start_phone_host`/`stop_phone_host`/`get_phone_host_status`; no new capability permissions. |
| Auth/security | Binding all interfaces for Tailscale could expose data. | Always creates `tabular_server::AppState` with persistent 64-hex random token (`phone-host-token.txt`, 32 random bytes via UUIDv4s, POSIX 600; rotate by deleting file closed); token required on API (health public only), existing rate-limit/Origin/CSP/no-store apply; plain HTTP note documented (Tailscale tunnel or HTTPS proxy for PWA install). |
| Network/bind/URLs | Fixed port can collide; Tailscale IP must be discoverable. | Binds first free port 4173–4182 on `0.0.0.0`; UDP route probes to Tailscale MagicDNS `100.100.100.100:53` then `1.1.1.1:80` find 100.x/LAN IPv4s, dedupe, append localhost; on this PC URL list started with `http://100.117.108.127:4173/`, then LAN, localhost. Stop signals graceful shutdown; verified port unreachable after Stop. |
| PWA assets in portable folder | Release exe had no on-disk `web/` to serve. | `package:windows` copies `apps/ui/dist` to `release/Tabular/web/`; desktop resolves `web/` beside exe then dev `apps/ui/dist`; missing assets show clear error. README updated; folder stays drag-dropable. |
| UI fit/a11y | Adding Phone button could overflow compact header; dialog must be keyboard/labelled. | Matching pill in header before window controls; Compact 844×328 measured actions x155..814 width 659, brand gap 27, headerFits/docWidth 844. Modal `role=dialog aria-modal`, labelled title, autofocus close, select-all token input, Copy/Stop/Close native buttons, Escape? backdrop/close buttons; browser path has no button/dialog; 125 UI tests incl. desktop-shell presence/no-op assertions and axe scans pass. |
| Standalone host script | Owner also requested Windows/Linux build/host script. | `scripts/host-pwa.mjs` + `npm run host:pwa` builds UI+release server (`--no-build` option), shares app-data DB/token or env overrides, binds 0.0.0.0:4173, prints Tailscale/LAN/localhost URLs+token, forwards Ctrl+C; verified full build, health/token tasks, clean stop. |
| Verification/docs | Need real runtime proof and honest limits. | Full `npm run check` pass: 125 UI/12 files, 67 core + 6 desktop + 14 server + 3 doctests; build CSS 38.00/7.21 gzip, JS 314.91/95.97 gzip (~4.0 KB JS headroom), HTML 0.99/0.50 gzip; release portable rebuilt (12,646,912 bytes + web/) shortcut verified; real CDP dialog URLs/token/pressed/no console errors, HTTP 401/200/static/Tailscale health, Stop port closed; desktop screenshots refreshed; final clean release PID 7372 running; ADR 0013, roadmap v0.12/M3.9, README/ARCH/UX/development/hosting/HANDOFF/skill updated. |
| Known limits | Honest boundaries | Plain HTTP built-in server (token + tailnet encryption; PWA install/offline requires HTTPS proxy); desktop UI doesn't live-refresh phone writes until M4 sync; phone hardware remote/Tailscale mesh test not performed (localhost+Tailscale IP interface tested); Windows firewall may prompt; M4 sync/remaining M5/m6 not done. |
