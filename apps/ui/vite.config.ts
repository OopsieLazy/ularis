import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Tauri sets TAURI_DEV_HOST when developing against a physical mobile device.
// On desktop it is undefined and Vite binds to localhost only.
const tauriDevHost = process.env.TAURI_DEV_HOST;

/**
 * Vite powers both the standalone web/PWA build and the UI embedded in Tauri.
 * Port 1420 is fixed because `apps/desktop/src-tauri/tauri.conf.json` points
 * its dev window at it; strictPort makes a conflict fail loudly instead of
 * silently opening the wrong port.
 */
export default defineConfig({
  plugins: [react()],
  // Relative asset URLs let the same production build be hosted at a unique URL
  // path behind a reverse proxy (e.g. https://apps.example.com/tabular/) as
  // well as at the origin root and inside the Tauri webview (ADR 0011).
  base: './',
  // Tauri's CLI owns the terminal; don't wipe its messages.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: tauriDevHost || false,
    hmr: tauriDevHost
      ? { protocol: 'ws' as const, host: tauriDevHost, port: 1421 }
      : undefined,
    watch: {
      // The Rust shell has its own watcher via `tauri dev`.
      ignored: ['**/src-tauri/**'],
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    // Full-app tests render 365 heatmap buttons plus axe-core accessibility
    // scans; allow headroom on busy CI machines without hiding real hangs.
    testTimeout: 20_000,
  },
});
