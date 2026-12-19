import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root';
import { isTauriRuntime } from './data/tauriBackend';
import './styles.css';

// Fail loudly during development if index.html ever loses its mount point.
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Tabular could not start: #root element is missing.');
}

// Mark the Tauri desktop shell synchronously (before React paints) so the
// transparent window shows the rounded widget frame rather than a page
// background flash (ADR 0008). Browser/PWA builds never get this class.
if (isTauriRuntime()) {
  document.documentElement.classList.add('desktop-shell');
}

createRoot(rootElement).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

// Register the PWA service worker in production browser builds only. Tauri
// embeds its own assets and does not use a service worker; Vite dev skips it so
// hot reload is never served stale files.
if (
  import.meta.env.PROD &&
  !isTauriRuntime() &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    // Resolve relative to the current document so path-hosted deployments
    // (https://host/tabular/) get a worker scoped to that app path only.
    const swUrl = new URL('sw.js', document.baseURI).href;
    navigator.serviceWorker.register(swUrl).catch(() => {
      // Registration failures (for example plain HTTP on a LAN IP) simply mean
      // the app runs online without offline shell caching.
    });
  });
}
