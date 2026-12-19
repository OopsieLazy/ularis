/*
 * Tabular PWA service worker (app-shell caching + offline fallback).
 *
 * Strategy:
 * - Never touch non-GET requests or `/api/*`; task/note data is always live so
 *   the UI's normal error/retry behaviour handles network loss honestly.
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
const SHELL_CACHE = 'tabular-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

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
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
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
              .then((cache) => cache.put('/index.html', copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cachedShell = await caches.match('/index.html');
          if (cachedShell) {
            return cachedShell;
          }
          const offline = await caches.match('/offline.html');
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
