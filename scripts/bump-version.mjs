#!/usr/bin/env node
/**
 * Bump Ularis's single-source version across manifests, locks, Cargo, Tauri,
 * and prepend a CHANGELOG section heading.
 *
 *   npm run version:bump -- 0.26.0
 *   node scripts/bump-version.mjs 0.26.0 --date 2026-12-22 --dry-run
 *
 * It intentionally does not write release notes or docs evidence; the
 * maintainer fills CHANGELOG details and runs `npm run version:check`,
 * `npm run check`, packaging, and `npm run release:verify`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const semverPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const dateFlagIndex = args.indexOf('--date');
const explicitDate = dateFlagIndex >= 0 ? args[dateFlagIndex + 1] : undefined;
const versionArg = args.find(
  (arg, index) => !arg.startsWith('--') && index !== dateFlagIndex + 1,
);

function localIsoDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const date = explicitDate ?? localIsoDate();
if (!versionArg || !semverPattern.test(versionArg)) {
  console.error('Usage: node scripts/bump-version.mjs <semver-version> [--date YYYY-MM-DD] [--dry-run]');
  process.exit(1);
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error(`Invalid --date value "${date}"; expected YYYY-MM-DD.`);
  process.exit(1);
}

const currentVersion = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
if (versionArg === currentVersion) {
  console.error(`[version] Already at ${currentVersion}; choose a new version.`);
  process.exit(1);
}

const changed = [];

function writeIfChanged(relativePath, before, after) {
  if (before === after) {
    return;
  }
  changed.push(relativePath);
  if (!dryRun) {
    writeFileSync(path.join(root, relativePath), after, 'utf8');
  }
}

function updateJson(relativePath, mutate) {
  const file = path.join(root, relativePath);
  const before = readFileSync(file, 'utf8');
  const data = JSON.parse(before);
  mutate(data, relativePath);
  writeIfChanged(relativePath, before, `${JSON.stringify(data, null, 2)}\n`);
}

for (const relativePath of ['package.json', 'apps/ui/package.json', 'apps/desktop/package.json']) {
  updateJson(relativePath, (data) => {
    data.version = versionArg;
  });
}

updateJson('apps/desktop/src-tauri/tauri.conf.json', (data) => {
  data.version = versionArg;
});

updateJson('package-lock.json', (data) => {
  data.version = versionArg;
  if (!data.packages?.['']) {
    throw new Error('package-lock.json is missing packages[""]');
  }
  data.packages[''].version = versionArg;
  for (const workspace of ['apps/ui', 'apps/desktop']) {
    if (!data.packages?.[workspace]) {
      throw new Error(`package-lock.json is missing packages["${workspace}"]`);
    }
    data.packages[workspace].version = versionArg;
  }
});

const cargoTomlPath = 'Cargo.toml';
const cargoTomlBefore = readFileSync(path.join(root, cargoTomlPath), 'utf8');
const workspaceVersionPattern =
  /(\[workspace\.package\][\s\S]*?^version\s*=\s*")[^"]+(")/m;
if (!workspaceVersionPattern.test(cargoTomlBefore)) {
  console.error('[version] Could not find [workspace.package] version in Cargo.toml.');
  process.exit(1);
}
const cargoTomlAfter = cargoTomlBefore.replace(
  workspaceVersionPattern,
  `$1${versionArg}$2`,
);
writeIfChanged(cargoTomlPath, cargoTomlBefore, cargoTomlAfter);

const cargoLockPath = 'Cargo.lock';
const cargoLockBefore = readFileSync(path.join(root, cargoLockPath), 'utf8');
let cargoLockAfter = cargoLockBefore;
for (const crateName of ['ularis-core', 'ularis-server', 'ularis-desktop']) {
  const pattern = new RegExp(`(name = "${crateName}"\\r?\\nversion = ")[^"]+(")`);
  if (!pattern.test(cargoLockAfter)) {
    console.error(`[version] Could not find ${crateName} in Cargo.lock.`);
    process.exit(1);
  }
  cargoLockAfter = cargoLockAfter.replace(pattern, `$1${versionArg}$2`);
}
writeIfChanged(cargoLockPath, cargoLockBefore, cargoLockAfter);

const changelogPath = 'CHANGELOG.md';
const changelogBefore = readFileSync(path.join(root, changelogPath), 'utf8');
let changelogAfter = changelogBefore;
if (!new RegExp(`^## \\[${versionArg.replace(/\./g, '\\.')}\\]`, 'm').test(changelogAfter)) {
  const firstHeading = changelogAfter.search(/^## \[/m);
  if (firstHeading < 0) {
    console.error('[version] Could not find a release heading in CHANGELOG.md.');
    process.exit(1);
  }
  const heading = `## [${versionArg}] - ${date}\n\n`;
  changelogAfter = changelogAfter.slice(0, firstHeading) + heading + changelogAfter.slice(firstHeading);
}
writeIfChanged(changelogPath, changelogBefore, changelogAfter);

const verb = dryRun ? 'Would update' : 'Updated';
console.log(
  `[version] ${verb} ${changed.length} file(s): ${currentVersion} -> ${versionArg} (${date})`,
);
for (const relativePath of changed) {
  console.log(`  - ${relativePath}`);
}
if (!existsSync(path.join(root, 'CHANGELOG.md'))) {
  console.error('[version] CHANGELOG.md disappeared unexpectedly.');
  process.exit(1);
}
console.log(
  `[version] Next: fill the CHANGELOG section, then run \`npm run version:check\` and \`npm run check\`.`,
);
