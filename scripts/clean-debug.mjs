/**
 * Trim build/debug artifacts that pile up under `target/`.
 *
 * Keeps deliverables on purpose:
 * - `release/` (portable app, Linux packages, checksums)
 * - top-level release executables and `target/release/bundle/` (NSIS installer)
 * - `node_modules/`, source, docs, and git metadata
 *
 * Removes:
 * - `target/debug/` (debug executables, incremental state, debug symbols)
 * - `target/release/build/` (repeated hashed build-script outputs)
 * - `target/release/incremental/`
 * - `target/release/*.pdb`
 * - old working-name `tabular-*` / `libtabular_*` artifacts
 *
 * Usage: `npm run clean:debug` (or `node scripts/clean-debug.mjs --dry-run`).
 */
import { existsSync, lstatSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.includes('--dry-run');

function formatBytes(bytes) {
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  }
  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function pathSize(target) {
  let stat;
  try {
    stat = lstatSync(target);
  } catch {
    return 0;
  }
  if (!stat.isDirectory()) {
    return stat.size;
  }
  let total = 0;
  for (const name of readdirSync(target)) {
    total += pathSize(path.join(target, name));
  }
  return total;
}

const removed = [];

function removePath(target, reason) {
  if (!existsSync(target)) {
    return;
  }
  const bytes = pathSize(target);
  if (!dryRun) {
    rmSync(target, { recursive: true, force: true });
  }
  removed.push({ path: path.relative(root, target), reason, bytes });
}

removePath(path.join(root, 'target', 'debug'), 'debug builds');
removePath(path.join(root, 'target', 'release', 'build'), 'release build caches');
removePath(
  path.join(root, 'target', 'release', 'incremental'),
  'release incremental cache',
);

const releaseDir = path.join(root, 'target', 'release');
if (existsSync(releaseDir)) {
  for (const entry of readdirSync(releaseDir, { withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }
    const name = entry.name;
    if (
      name.endsWith('.pdb') ||
      name.startsWith('tabular-') ||
      name.startsWith('libtabular_')
    ) {
      removePath(
        path.join(releaseDir, name),
        name.endsWith('.pdb') ? 'debug symbols' : 'legacy working-name artifact',
      );
    }
  }
}

const total = removed.reduce((sum, item) => sum + item.bytes, 0);
if (removed.length === 0) {
  console.log('[clean] Nothing to remove under target/.');
} else {
  for (const item of removed) {
    console.log(
      `[clean] ${dryRun ? 'would remove' : 'removed'} ${item.path} (${formatBytes(item.bytes)}; ${item.reason})`,
    );
  }
  console.log(
    `[clean] ${dryRun ? 'Would free' : 'Freed'} ${formatBytes(total)} across ${removed.length} path(s). Kept \`release/\`, target/release artifacts, and the NSIS installer.`,
  );
}
