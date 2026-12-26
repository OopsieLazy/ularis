#!/usr/bin/env node
/**
 * Verify local release artifacts for the current single-source version.
 *
 *   npm run release:verify
 *   npm run release:verify -- --allow-missing-installer
 *
 * Checks the portable folder (`release/Ularis`): SHA-256 manifest for every
 * file, README version string, Windows exe FileVersion/ProductVersion, and
 * Desktop shortcut target. Also verifies the current NSIS installer exists and
 * checks `release/linux/SHA256SUMS.txt` when present. Missing current Linux
 * artifacts are reported as a note; pass `--require-linux` to require them.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const allowMissingInstaller = args.includes('--allow-missing-installer');
const requireLinux = args.includes('--require-linux');
const requireSigned = args.includes('--require-signed') || process.env.ULARIS_REQUIRE_SIGNED === '1';
const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const errors = [];
const notes = [];

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

/** Report Authenticode signature state for Windows artifacts (requires one with --require-signed). */
function verifyWindowsSignature(label, filePath) {
  try {
    const script = `$sig=Get-AuthenticodeSignature -LiteralPath '${filePath.replace(/'/g, "''")}'; [pscustomobject]@{Status=[string]$sig.Status;Message=[string]$sig.StatusMessage} | ConvertTo-Json -Compress`;
    const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
      encoding: 'utf8',
    }).trim();
    const info = JSON.parse(output);
    if (info.Status === 'Valid') {
      console.log(`[release] signing: ${label} Authenticode Valid`);
    } else {
      const details =
        info.Status === 'NotSigned' ? ' (unsigned)' : info.Message ? ` (${info.Message})` : '';
      const message = `${label}: Authenticode ${info.Status}${details}`;
      if (requireSigned) {
        errors.push(message);
      } else {
        notes.push(message);
      }
    }
  } catch (error) {
    const message = `${label}: could not verify Authenticode signature (${error.message})`;
    if (requireSigned) {
      errors.push(message);
    } else {
      notes.push(message);
    }
  }
}

function verifyChecksumManifest(directory, manifestPath, label) {
  if (!existsSync(manifestPath)) {
    errors.push(`${label}: missing ${path.relative(root, manifestPath)}`);
    return 0;
  }
  const lines = readFileSync(manifestPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let verified = 0;
  for (const line of lines) {
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
    if (!match) {
      errors.push(`${label}: invalid checksum line: ${line}`);
      continue;
    }
    const expected = match[1].toLowerCase();
    const relativeFile = match[2].trim();
    const target = path.resolve(directory, relativeFile);
    const directoryRoot = `${path.resolve(directory)}${path.sep}`;
    if (!target.startsWith(directoryRoot)) {
      errors.push(`${label}: checksum path escapes folder: ${relativeFile}`);
      continue;
    }
    if (!existsSync(target)) {
      errors.push(`${label}: missing file listed in manifest: ${relativeFile}`);
      continue;
    }
    if (sha256(target) !== expected) {
      errors.push(`${label}: SHA-256 mismatch for ${relativeFile}`);
      continue;
    }
    verified += 1;
  }
  console.log(`[release] ${label}: ${verified}/${lines.length} file(s) verified in ${path.relative(root, manifestPath)}`);
  return verified;
}

const portableDir = path.join(root, 'release', 'Ularis');
const exePath = path.join(portableDir, 'Ularis.exe');
if (!existsSync(exePath)) {
  errors.push('portable: release/Ularis/Ularis.exe is missing; run `npm run package:windows`.');
}
const portableVerified = verifyChecksumManifest(
  portableDir,
  path.join(portableDir, 'SHA256SUMS.txt'),
  'portable',
);
if (portableVerified > 0 && !readFileSync(path.join(portableDir, 'SHA256SUMS.txt'), 'utf8').includes('Ularis.exe')) {
  errors.push('portable: SHA256SUMS.txt does not include Ularis.exe');
}
const readmePath = path.join(portableDir, 'README.txt');
if (existsSync(readmePath)) {
  const readme = readFileSync(readmePath, 'utf8');
  if (!readme.includes(version)) {
    errors.push(`portable: README.txt does not mention version ${version}`);
  }
} else {
  errors.push('portable: release/Ularis/README.txt is missing');
}

if (process.platform === 'win32' && existsSync(exePath)) {
  try {
    const script = `$info=(Get-Item -LiteralPath '${exePath.replace(/'/g, "''")}').VersionInfo; [pscustomobject]@{FileVersion=$info.FileVersion;ProductVersion=$info.ProductVersion} | ConvertTo-Json -Compress`;
    const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
      encoding: 'utf8',
    }).trim();
    const info = JSON.parse(output);
    for (const field of ['FileVersion', 'ProductVersion']) {
      if (info[field] !== version) {
        errors.push(`portable: Ularis.exe ${field} is ${info[field]}, expected ${version}`);
      }
    }
    console.log(`[release] portable: Ularis.exe FileVersion/ProductVersion ${info.FileVersion}/${info.ProductVersion}`);
  } catch (error) {
    errors.push(`portable: could not read exe version metadata (${error.message})`);
  }
  verifyWindowsSignature('portable Ularis.exe', exePath);

  const shortcutPath = path.join(process.env.USERPROFILE ?? '', 'Desktop', 'Ularis.lnk');
  if (existsSync(shortcutPath)) {
    try {
      const script = `$w=New-Object -ComObject WScript.Shell; $w.CreateShortcut('${shortcutPath.replace(/'/g, "''")}').TargetPath`;
      const target = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
        encoding: 'utf8',
      }).trim();
      if (path.resolve(target).toLowerCase() !== path.resolve(exePath).toLowerCase()) {
        errors.push(`shortcut: Ularis.lnk points to ${target}, expected ${exePath}`);
      } else {
        console.log(`[release] shortcut: Ularis.lnk -> ${target}`);
      }
    } catch (error) {
      errors.push(`shortcut: could not read Ularis.lnk (${error.message})`);
    }
  } else {
    notes.push(`Desktop shortcut not found at ${shortcutPath}; run package:windows to create it.`);
  }
}

const nsisDir = path.join(root, 'target', 'release', 'bundle', 'nsis');
const installerName = `Ularis_${version}_x64-setup.exe`;
const installerPath = path.join(nsisDir, installerName);
if (existsSync(installerPath)) {
  console.log(`[release] NSIS: ${installerName} (${readFileSync(installerPath).length} bytes, SHA-256 ${sha256(installerPath)})`);
  verifyWindowsSignature('NSIS installer', installerPath);
  const nsisSignature = `${installerPath}.sig`;
  if (existsSync(nsisSignature)) {
    const signature = readFileSync(nsisSignature, 'utf8').trim();
    if (signature.length === 0) {
      errors.push(`NSIS: updater signature file is empty: ${path.basename(nsisSignature)}`);
    } else {
      console.log(`[release] updater: NSIS signature present (${path.basename(nsisSignature)}, ${signature.length} chars)`);
    }
  } else {
    notes.push(
      `NSIS: updater signature ${path.basename(nsisSignature)} not found; build with TAURI_SIGNING_PRIVATE_KEY to sign auto-update artifacts.`,
    );
  }
  if (existsSync(nsisDir)) {
    const staleInstallers = readdirSync(nsisDir).filter(
      (name) => name.startsWith('Ularis_') && name.endsWith('_x64-setup.exe') && name !== installerName,
    );
    for (const stale of staleInstallers) {
      notes.push(`NSIS: stale installer remains: ${stale}`);
    }
  }
} else if (!allowMissingInstaller) {
  errors.push(`NSIS: missing target/release/bundle/nsis/${installerName}; run \`npm run package:windows:installer\` or pass --allow-missing-installer.`);
}

const linuxDir = path.join(root, 'release', 'linux');
const linuxManifest = path.join(linuxDir, 'SHA256SUMS.txt');
if (existsSync(linuxManifest)) {
  verifyChecksumManifest(linuxDir, linuxManifest, 'linux');
  const linuxNames = existsSync(linuxDir) ? readdirSync(linuxDir) : [];
  const currentLinux = linuxNames.filter((name) => name.includes(version));
  if (currentLinux.length === 0) {
    const message = `linux: no v${version} artifacts in release/linux/ (current files: ${linuxNames.filter((name) => name !== 'SHA256SUMS.txt').join(', ') || 'none'})`;
    if (requireLinux) {
      errors.push(message);
    } else {
      notes.push(message);
    }
  }
} else if (requireLinux) {
  errors.push('linux: release/linux/SHA256SUMS.txt is missing');
} else {
  notes.push('linux: no release/linux/SHA256SUMS.txt; skipped Linux artifact verification.');
}

for (const note of notes) {
  console.log(`[release] NOTE ${note}`);
}
if (errors.length > 0) {
  console.error('\n[release] Verification failed:');
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}
console.log(`\n[release] Release artifacts verified for Ularis ${version}.`);
