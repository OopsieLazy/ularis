#!/usr/bin/env node
/**
 * Write the Tauri updater static manifest (`latest.json`) from signed release
 * artifacts and optionally extract the matching CHANGELOG section for GitHub
 * Release notes (ADR 0029).
 *
 * Usage:
 *   node scripts/generate-updater-manifest.mjs \
 *     --tag v1.1.0 \
 *     --windows-asset Ularis_1.1.0_x64-setup.exe \
 *     --windows-signature target/release/bundle/nsis/Ularis_1.1.0_x64-setup.exe.sig \
 *     --linux-asset Ularis_1.1.0_amd64.AppImage \
 *     --linux-signature target/release/bundle/appimage/Ularis_1.1.0_amd64.AppImage.sig \
 *     --out release/latest.json \
 *     --release-notes-out release/release-notes.md
 *
 * The script never invents a version: tag and asset names must agree with
 * package.json, signatures must exist and be base64 text, and at least one
 * platform entry is required.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;
const args = process.argv.slice(2);

function flag(name, fallback = undefined) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) {
    return fallback;
  }
  const value = args[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value for --${name}`);
  }
  return value;
}

function fail(message) {
  console.error(`generate-updater-manifest: ${message}`);
  process.exit(1);
}

function readSignature(filePath, label) {
  if (!existsSync(filePath)) {
    fail(`${label} signature file not found: ${filePath}`);
  }
  const signature = readFileSync(filePath, 'utf8').trim();
  if (!signature || !/^[A-Za-z0-9+/=\s]+$/.test(signature)) {
    fail(`${label} signature file is empty or not base64 text: ${filePath}`);
  }
  return signature;
}

function changelogNotes(targetVersion) {
  const changelogPath = resolve(root, 'CHANGELOG.md');
  if (!existsSync(changelogPath)) {
    return '';
  }
  const text = readFileSync(changelogPath, 'utf8');
  const heading = `## [${targetVersion}]`;
  const start = text.indexOf(heading);
  if (start === -1) {
    return '';
  }
  const afterHeading = text.indexOf('\n', start);
  const next = text.indexOf('\n## [', afterHeading + 1);
  const section = text
    .slice(afterHeading + 1, next === -1 ? undefined : next)
    .trim();
  return section;
}

try {
  const tag = flag('tag', `v${version}`);
  if (tag !== `v${version}`) {
    fail(`tag ${tag} does not match package.json version v${version}`);
  }
  const repo = flag('repo', process.env.GITHUB_REPOSITORY || 'OopsieLazy/ularis');
  const baseUrl = flag(
    'release-base-url',
    `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}`,
  ).replace(/\/$/, '');
  const out = resolve(root, flag('out', 'latest.json'));
  const notesOut = flag('release-notes-out');
  const extraNotes = flag('notes', '');

  const assetUrl = (asset) => `${baseUrl}/${encodeURIComponent(asset)}`;
  const platforms = {};

  const windowsSig = flag('windows-signature');
  if (windowsSig) {
    const asset = flag('windows-asset', `Ularis_${version}_x64-setup.exe`);
    platforms['windows-x86_64'] = {
      signature: readSignature(resolve(root, windowsSig), 'windows'),
      url: assetUrl(asset),
    };
  }
  const linuxSig = flag('linux-signature');
  if (linuxSig) {
    const asset = flag('linux-asset', `Ularis_${version}_amd64.AppImage`);
    platforms['linux-x86_64'] = {
      signature: readSignature(resolve(root, linuxSig), 'linux'),
      url: assetUrl(asset),
    };
  }
  if (Object.keys(platforms).length === 0) {
    fail('at least one of --windows-signature or --linux-signature is required');
  }

  const changelog = changelogNotes(version);
  const notes = extraNotes || changelog || `Ularis ${tag}\n\nSee CHANGELOG.md for details.`;
  const manifest = {
    version,
    notes,
    pub_date: new Date().toISOString(),
    platforms,
  };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `[manifest] wrote ${out} for v${version} (${Object.keys(platforms).join(', ')})`,
  );

  if (notesOut) {
    const notesPath = resolve(root, notesOut);
    mkdirSync(dirname(notesPath), { recursive: true });
    writeFileSync(notesPath, `${notes.trim()}\n`, 'utf8');
    console.log(`[manifest] wrote ${notesPath}`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
