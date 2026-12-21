#!/usr/bin/env node
/**
 * Build and host the Tabular PWA + API from source on Windows or Linux.
 *
 *   npm run host:pwa
 *
 * This is the standalone cross-platform companion to the desktop app's
 * built-in Phone button:
 * 1. Builds the shared React UI/PWA (`apps/ui/dist`).
 * 2. Builds the release `tabular-server` binary.
 * 3. Creates/loads the same per-user token file used by the desktop Phone
 *    button (or respects TABULAR_AUTH_TOKEN from the environment) and starts
 *    the server on 0.0.0.0:4173 with the desktop app's local database path.
 * 4. Prints the addresses to open on a phone (Tailscale/LAN/localhost) + token.
 *
 * For a real public/HTTPS deployment, use docs/hosting.md and deploy/ templates
 * (Caddy/nginx + systemd) instead of this development/host helper.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const appDataDir = isWindows
  ? join(process.env.APPDATA || join(process.env.USERPROFILE || root, 'AppData', 'Roaming'), 'com.tabular.desktop')
  : join(process.env.XDG_DATA_HOME || join(process.env.HOME || root, '.local', 'share'), 'com.tabular.desktop');
const dbPath = process.env.TABULAR_DB_PATH || join(appDataDir, 'tabular.db');
const tokenPath = join(appDataDir, 'phone-host-token.txt');
const webDir = join(root, 'apps', 'ui', 'dist');
const serverBinary = join(root, 'target', 'release', isWindows ? 'tabular-server.exe' : 'tabular-server');
const bind = process.env.TABULAR_BIND || '0.0.0.0:4173';
const port = Number(bind.split(':').pop()) || 4173;

function fail(message) {
  console.error(`host-pwa: ${message}`);
  process.exit(1);
}

function runBuild(command, args, label) {
  console.log(`[host] ${label}...`);
  const npm = isWindows ? 'npm.cmd' : 'npm';
  const result = spawnSync(command === 'npm' ? npm : command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: isWindows && command === 'npm',
  });
  if (result.error) fail(result.error.message);
  if (result.status !== 0) fail(`${label} failed (exit ${result.status ?? 1})`);
}

if (!process.argv.includes('--no-build')) {
  runBuild('npm', ['run', 'build:ui'], 'Building PWA/UI');
  runBuild('cargo', ['build', '--release', '-p', 'tabular-server'], 'Building release Tabular server');
}
if (!existsSync(join(webDir, 'index.html'))) fail('apps/ui/dist/index.html is missing; run npm run build:ui');
if (!existsSync(serverBinary)) fail(`server binary missing: ${serverBinary}`);

mkdirSync(appDataDir, { recursive: true });
let token = (process.env.TABULAR_AUTH_TOKEN || '').trim();
if (token.length < 16) {
  try {
    const saved = readFileSync(tokenPath, 'utf8').trim();
    if (saved.length >= 16) token = saved;
  } catch {
    // create below
  }
}
if (token.length < 16) {
  token = randomBytes(32).toString('hex');
  writeFileSync(tokenPath, token, { encoding: 'utf8', mode: 0o600 });
  try {
    chmodSync(tokenPath, 0o600);
  } catch {
    // Windows ignores POSIX modes; app-data folder is per-user.
  }
  console.log(`[host] Generated access token at ${tokenPath}`);
}

function urlsFor(portNumber) {
  const found = [];
  const interfaces = networkInterfaces();
  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses || []) {
      if (address.family === 'IPv4' && !address.internal) found.push(address.address);
    }
  }
  const sorted = [...new Set(found)].sort((left, right) => {
    const leftTail = left.startsWith('100.') ? 0 : 1;
    const rightTail = right.startsWith('100.') ? 0 : 1;
    return leftTail - rightTail;
  });
  return [...sorted.map((ip) => `http://${ip}:${portNumber}/`), `http://127.0.0.1:${portNumber}/`];
}

const urls = urlsFor(port);
console.log('');
console.log('[host] Tabular PWA server starting (Ctrl+C to stop)');
console.log(`[host] Web assets: ${webDir}`);
console.log(`[host] Database:   ${dbPath}`);
console.log(`[host] Bind:       ${bind} (token required on every API call)`);
for (const url of urls) console.log(`[host] Open on phone/PC: ${url}`);
console.log(`[host] Access token: ${token}`);
console.log('[host] If using Tailscale, open the 100.x address above on your phone (same tailnet).');
console.log('');

const child = spawn(serverBinary, [], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    TABULAR_BIND: bind,
    TABULAR_DB_PATH: dbPath,
    TABULAR_WEB_DIR: webDir,
    TABULAR_AUTH_TOKEN: token,
    RUST_LOG: process.env.RUST_LOG || 'info',
  },
});
child.on('error', (error) => fail(error.message));
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
