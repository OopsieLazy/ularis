#!/usr/bin/env node
/**
 * Local preview server for the built static app hub (`hub/dist`).
 * Loopback only; no build step. Use `npm run build:hub` first.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'hub', 'dist');
const port = Number(process.env.PORT ?? 4184);
const host = process.env.HOST ?? '127.0.0.1';

if (!existsSync(join(outDir, 'index.html'))) {
  console.error('[hub] hub/dist is missing; run `npm run build:hub` first.');
  process.exit(1);
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', `http://${host}:${port}`).pathname);
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad request');
    return;
  }

  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let filePath = normalize(join(outDir, relativePath));
  const rootPrefix = normalize(outDir) + '\\';
  // Allow both Windows (`\`) and POSIX-style normalized paths.
  if (filePath !== normalize(outDir) && !filePath.startsWith(rootPrefix) && !filePath.startsWith(`${normalize(outDir)}/`)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return;
  }
  if (!existsSync(filePath)) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  if (statSync(filePath).isDirectory()) {
    const index = join(filePath, 'index.html');
    if (!existsSync(index)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    if (!pathname.endsWith('/')) {
      response.writeHead(302, { Location: `${pathname}/` });
      response.end();
      return;
    }
    filePath = index;
  }
  response.writeHead(200, {
    'Content-Type': mime[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  response.end(readFileSync(filePath));
});

server.listen(port, host, () => {
  console.log(`[hub] Previewing hub/dist at http://${host}:${port}/ (Ctrl+C to stop).`);
});
