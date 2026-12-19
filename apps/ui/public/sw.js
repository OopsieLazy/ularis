/*
 * Tabular PWA service worker (app-shell caching + offline fallback).
 *
 * Scope-relative: URLs are resolved from `self.registration.scope`, so the same
 * build works at the origin root (https://host/) or a unique path behind a
 * reverse proxy (https://host/tabular/) without colliding with other apps.
 *
 * Strategy:
 * - Never touch non-GET requests or the app's `api/` prefix; task/note data is
 *   always live so the UI's normal error/retry behaviour handles network loss
 *   honestly.
 * - Navigations: network-first. A fresh index.html is cached on success; if the
 *   network fails, serve the cached app shell, or offline.html if this device
 *   has never completed a load.
 * - Static assets (hashed JS/CSS, icons, manifest): cache-first, storing
 *   successful same-origin responses the first time they are fetched. Because
 *   Vite hashes asset filenames, a new deployment simply caches new files; the
 *   network-first navigation picks up the new index.html referencing them.
 *
 * When shipping a breaking shell change, bump SHELL_CACHE so `activate` removes
 * the previous cache.
 */
const SHELL_CACHE = 'tabular-shell-v2';
const scopeUrl = new URL(self.registration.scope);
const scopedUrl = (path) => new URL(path, scopeUrl).href;
const SHELL_ASSETS = [
  '',
  'index.html',
  'offline.html',
  'manifest.webmanifest',
  'favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
].map(scopedUrl);
const INDEX_URL = scopedUrl('index.html');
const OFFLINE_URL = scopedUrl('offline.html');
const API_PREFIX = new URL('api/', scopeUrl).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith(API_PREFIX) ||
    !url.pathname.startsWith(scopeUrl.pathname)
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(INDEX_URL, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cachedShell = await caches.match(INDEX_URL);
          if (cachedShell) {
            return cachedShell;
          }
          const offline = await caches.match(OFFLINE_URL);
          return offline || Response.error();
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => Response.error());
    }),
  );
});
