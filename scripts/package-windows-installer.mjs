#!/usr/bin/env node
/**
 * Build the Windows NSIS installer (with optional Authenticode signing and
 * Tauri updater signature artifacts, ADR 0029).
 *
 *   npm run package:windows:installer
 *
 * Optional signing environment variables (see scripts/windows-signing.mjs):
 *   WINDOWS_CERTIFICATE_THUMBPRINT / WINDOWS_SIGN_COMMAND
 * Tauri updater artifact signing (for latest.json):
 *   TAURI_SIGNING_PRIVATE_KEY / TAURI_SIGNING_PRIVATE_KEY_PASSWORD
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { windowsSigningArgs } from './windows-signing.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';
const args = [
  'run',
  'tauri',
  '--workspace',
  '@ularis/desktop',
  '--',
  'build',
  '--bundles',
  'nsis',
  ...windowsSigningArgs(),
];

const result = spawnSync(npm, args, { cwd: root, stdio: 'inherit', shell: isWindows });
if (result.error) {
  console.error(`package-windows-installer: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`package-windows-installer: tauri build exited with code ${result.status ?? 1}`);
  process.exit(result.status ?? 1);
}
