#!/usr/bin/env node
/**
 * Verify every Ularis manifest uses the single version from root package.json.
 *
 *   npm run version:check
 *
 * Version 0.18.0 is the first release where package manifests, the Cargo
 * workspace, the Tauri app config, package-lock, and CHANGELOG are all kept in
 * lockstep. Keeping this check in `npm run check` and CI prevents shipping a
 * desktop installer whose version differs from the server's `/api/v1/health`
 * version or the changelog/release tag.
 *
 * The script only reads files and exits non-zero with a clear list of mismatches.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const semverPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const mismatches = [];

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

function readJson(relativePath) {
  try {
    return JSON.parse(read(relativePath));
  } catch (error) {
    mismatches.push(`${relativePath}: could not parse JSON (${error.message})`);
    return null;
  }
}

function expectVersion(label, actual) {
  if (actual !== expected) {
    mismatches.push(`${label}: expected ${expected}, found ${actual ?? 'missing'}`);
  }
}

const rootPackage = readJson('package.json');
if (!rootPackage) {
  console.error(mismatches.join('\n'));
  process.exit(1);
}
const expected = rootPackage.version;
if (typeof expected !== 'string' || !semverPattern.test(expected)) {
  console.error(`package.json: version must be semver, found ${JSON.stringify(expected)}`);
  process.exit(1);
}

for (const manifest of [
  'apps/ui/package.json',
  'apps/desktop/package.json',
]) {
  const json = readJson(manifest);
  if (json) {
    expectVersion(`${manifest} version`, json.version);
  }
}

const tauriConfig = readJson('apps/desktop/src-tauri/tauri.conf.json');
if (tauriConfig) {
  expectVersion('apps/desktop/src-tauri/tauri.conf.json version', tauriConfig.version);
}

// Read only the [workspace.package] table so dependency versions cannot match by
// accident. Member crates inherit this with `version.workspace = true`.
const cargoToml = read('Cargo.toml');
const workspaceTable = cargoToml.match(
  /\[workspace\.package\][\s\S]*?(?=\r?\n\[|$)/,
)?.[0];
const cargoVersion = workspaceTable?.match(/^\s*version\s*=\s*"([^"]+)"/m)?.[1];
expectVersion('Cargo.toml [workspace.package] version', cargoVersion);

// Member crates must inherit the workspace version instead of hardcoding one.
for (const memberManifest of [
  'crates/core/Cargo.toml',
  'crates/server/Cargo.toml',
  'apps/desktop/src-tauri/Cargo.toml',
]) {
  const memberToml = read(memberManifest);
  if (!/^\s*version\.workspace\s*=\s*true\s*$/m.test(memberToml)) {
    mismatches.push(`${memberManifest}: must inherit version via "version.workspace = true"`);
  }
}

// Cargo.lock records the resolved workspace member versions too; catch drift
// before a release build silently rewrites the lock file.
const cargoLock = read('Cargo.lock');
for (const crateName of ['ularis-core', 'ularis-server', 'ularis-desktop']) {
  const pattern = new RegExp(`name = "${crateName}"\\r?\\nversion = "([^"]+)"`);
  expectVersion(`Cargo.lock ${crateName} version`, cargoLock.match(pattern)?.[1]);
}

// package-lock mirrors the npm workspaces; keep top-level, root package, and
// workspace entries aligned so `npm ci` and release scripts read the same value.
const lock = readJson('package-lock.json');
if (lock) {
  expectVersion('package-lock.json version', lock.version);
  expectVersion('package-lock.json packages[""] version', lock.packages?.['']?.version);
  expectVersion(
    'package-lock.json packages["apps/ui"] version',
    lock.packages?.['apps/ui']?.version,
  );
  expectVersion(
    'package-lock.json packages["apps/desktop"] version',
    lock.packages?.['apps/desktop']?.version,
  );
  if (lock.name !== rootPackage.name) {
    mismatches.push(`package-lock.json name: expected ${rootPackage.name}, found ${lock.name}`);
  }
  if (lock.packages?.['']?.name !== rootPackage.name) {
    mismatches.push(
      `package-lock.json packages[""] name: expected ${rootPackage.name}, found ${lock.packages?.['']?.name}`,
    );
  }
}

// A release version must have a matching changelog heading, e.g. `## [0.18.0]`.
const changelog = read('CHANGELOG.md');
if (!new RegExp(`^## \\[${expected.replace(/\./g, '\\.')}\\]`, 'm').test(changelog)) {
  mismatches.push(`CHANGELOG.md: missing heading "## [${expected}]"`);
}

// Keep the public open-source license metadata and root LICENSE file present.
if (rootPackage.license !== 'MIT') {
  mismatches.push(`package.json license: expected MIT, found ${rootPackage.license ?? 'missing'}`);
}
if (!existsSync(join(root, 'LICENSE'))) {
  mismatches.push('LICENSE: root license file is missing');
}

if (mismatches.length > 0) {
  console.error('[version] inconsistent version metadata:');
  for (const mismatch of mismatches) {
    console.error(`  - ${mismatch}`);
  }
  process.exit(1);
}

console.log(
  `[version] ${expected} matches package workspaces, Cargo workspace, Cargo.lock, Tauri config, package-lock, and CHANGELOG.md`,
);
