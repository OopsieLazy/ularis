#!/usr/bin/env node
/**
 * Build a drag-and-drop portable Ularis folder for Windows (M5 packaging).
 *
 *   npm run package:windows
 *
 * Steps:
 * 1. Run the Tauri release build without installers (embeds the current UI).
 * 2. Copy the release executable into release/Ularis/Ularis.exe.
 * 3. Write README.txt and a "Create Desktop Shortcut.cmd" helper inside the folder.
 * 4. On Windows create/update a Desktop shortcut to the built Ularis.exe.
 *
 * The folder is self-contained apart from the system WebView2 runtime that
 * current Windows 10/11 already includes. Build output under release/ is
 * git-ignored and can be dragged anywhere (for example an apps folder).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { windowsSigningArgs } from './windows-signing.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const releaseDir = join(root, 'release');
const appDir = join(releaseDir, 'Ularis');
const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const appVersion = rootPackage.version;
if (typeof appVersion !== 'string' || appVersion.length === 0) {
  console.error('package-windows-portable: root package.json has no version');
  process.exit(1);
}
const builtBinary = join(
  root,
  'target',
  'release',
  isWindows ? 'ularis-desktop.exe' : 'ularis-desktop',
);
const appBinaryName = isWindows ? 'Ularis.exe' : 'Ularis';
const appBinaryPath = join(appDir, appBinaryName);

function fail(message) {
  console.error(`package-windows-portable: ${message}`);
  process.exit(1);
}

console.log(`[package] Building Ularis ${appVersion} release app (no installers)...`);
const npm = isWindows ? 'npm.cmd' : 'npm';
const build = spawnSync(
  npm,
  [
    'run',
    'tauri',
    '--workspace',
    '@ularis/desktop',
    '--',
    'build',
    '--no-bundle',
    ...windowsSigningArgs(),
  ],
  { cwd: root, stdio: 'inherit', shell: isWindows },
);
if (build.error) {
  fail(build.error.message);
}
if (build.status !== 0) {
  fail(`tauri build exited with code ${build.status ?? 1}`);
}
if (!existsSync(builtBinary)) {
  fail(`expected release binary at ${builtBinary}`);
}

rmSync(appDir, { recursive: true, force: true });
mkdirSync(appDir, { recursive: true });
copyFileSync(builtBinary, appBinaryPath);
if (!isWindows) {
  chmodSync(appBinaryPath, 0o755);
}
// Built PWA assets power the desktop app's embedded Phone server.
const webSource = join(root, 'apps', 'ui', 'dist');
if (!existsSync(join(webSource, 'index.html'))) {
  fail('built PWA assets missing at apps/ui/dist (run npm run build:ui first)');
}
cpSync(webSource, join(appDir, 'web'), { recursive: true });

const readme = [
  'Ularis — portable build',
  '=========================',
  '',
  `Version ${appVersion}`,
  '',
  'Small wins, one square at a time.',
  '',
  'How to use',
  '----------',
  '1. Drag this whole "Ularis" folder into your apps folder (for example',
  '   C:\\Apps\\Ularis or another folder you like).',
  '2. Double-click Ularis.exe to start.',
  '3. For a Desktop shortcut, run "Create Desktop Shortcut.cmd" inside this',
  '   folder after moving it. It creates "Ularis" on your Desktop pointing at',
  '   this folder. You can also right-click Ularis.exe -> Send to -> Desktop',
  '   (create shortcut).',
  '',
  'Settings menu',
  '-------------',
  '- Secondary actions live in the header "Settings" dropdown: Phone access,',
  '  Day tags, Sync, Always on top, Check for updates, Year overview, Tasks CSV,',
  '  Share card, Backup, and Shortcuts (browser/PWA shows Year overview, Tasks',
  '  CSV, and Share card; Backup is shown in desktop and hosted-server apps and',
  '  hidden in demo).',
  '',
  'Updates (desktop)',
  '-----------------',
  '- Settings -> "Check for updates" checks GitHub Releases for a newer signed',
  '  version and asks before downloading/installing; it never installs on its',
  '  own. On launch Ularis checks once by default; uncheck "Check GitHub',
  '  Releases when Ularis starts" in the updates dialog to turn that off.',
  '- Automatic installation applies to the NSIS-installed desktop app. This',
  '  portable copy is updated manually: download the latest release from',
  '  https://github.com/OopsieLazy/ularis/releases.',
  '',
  'Always on top (desktop)',
  '-----------------------',
  '- Settings -> "Always on top" pins the Ularis widget above ordinary windows',
  '  (meta Off/On). The choice is remembered on this PC in WebView2 localStorage',
  '  and restored on next launch; browser/PWA hides the item and OS fullscreen/',
  '  other always-on-top windows may still cover it.',
  '',
  'Recurring tasks',
  '---------------',
  '- On the Tasks tab, add a recurring task with chosen weekdays and a repeat',
  '  duration: Ongoing, 1 week (7 days), 2 weeks, 1 month, or a custom end date.',
  '  Finite plans stop after their inclusive end date, show an Ended badge, and',
  '  keep their full consistency history. Each active card has rename, schedule',
  '  (weekday picker), and archive actions; editing weekdays updates today\'s',
  '  occurrence and recalculates that routine\'s consistency grid.',
  '',
  'Projects & timeline',
  '--------------------',
  '- The Projects tab splits larger goals into tasks, one level of subtasks,',
  '  and milestones with start/end dates. Project tasks are normal tasks:',
  '  they appear in Today/day details and count on the heatmap. Parent task',
  '  dates/progress roll up from subtasks automatically.',
  '- Schedule & budget: choose working weekdays, add non-working dates, set a',
  '  plain currency label, and give tasks an optional assignee and flat cost.',
  '- Dependencies support FS (finish-to-start), SS (start-to-start), FF',
  '  (finish-to-finish), and SF (start-to-finish) with working-day lag 0-3650;',
  '  later dates move forward automatically, and duplicates/cycles/parent',
  '  connections are rejected.',
  '- Save a baseline to keep planned bars beneath current bars and compare dates.',
  '  The critical path marks zero-float tasks/arrows with Critical badges and',
  '  timeline highlights. The focused timeline shows bars, milestones,',
  '  dependencies, baseline bars, and a Today line with Week/Month zoom; drag a',
  '  bar to move it or its edges to resize (the accessible task table remains',
  '  the keyboard editor).',
  '',
  'Phone access (built-in)',
  '------------------------',
  '- Open Settings -> "Phone access" in the desktop app to start/stop a local',
  '  server for your phone. The dialog shows the address(es) and access token;',
  '  open one on your phone (same Tailscale network or Wi-Fi) and enter the token.',
  '- Keep this folder together: the "web" subfolder contains the built PWA assets',
  '  used by the embedded phone server. The server stops when you close Ularis.',
  '- The token is stored in %APPDATA%\\com.ularis.desktop\\phone-host-token.txt',
  '  (delete it while Ularis is closed to rotate the token).',
  '- For a standalone server host on Windows or Linux instead, run',
  '  "npm run host:pwa" from the repository (builds the PWA + server and prints',
  '  the URLs/token).',
  '',
  'Sync (desktop, optional)',
  '------------------------',
  '- Open Settings -> "Sync" to connect an optional Ularis server',
  '  (URL + access token; use HTTPS or Tailscale/local network). Local changes',
  '  are saved first; "Sync now" and automatic retry merge last-write-wins.',
  '- Settings/token stay on this PC in %APPDATA%\\com.ularis.desktop\\sync-settings.json.',
  '',
  'Physical day tags (desktop, QR + NFC)',
  '-------------------------------------',
  '- Open Settings -> "Day tags": add up to 7 (weekly) or 31 (monthly) reusable tags,',
  '  assign each tag to a day, enter your Phone/public tag URL base, and',
  '  "Download QR labels" for printing or Save as PDF. Tag URLs contain only an',
  '  opaque unique ID (?tag=...), never tasks or tokens.',
  '- Write the same tag URL to an NFC NTAG213/215 card as an NDEF URI (for example',
  '  NFC Tools app) and/or print its QR label. Scanning a tag opens its linked',
  '  day; incomplete past tasks can be completed there.',
  '- Recommended hardware path (deferred until the hardware budget is available):',
  '  phone camera QR or NFC tap into the HTTPS PWA (token saved once), and at the',
  '  PC a USB 2D QR scanner or USB NFC reader that emits the URL as keyboard text',
  '  + Enter into the Tags dialog scan field. An always-open station helper and',
  '  optional in-app NFC writing will be added with that hardware work.',
  '',
  'Moving tasks',
  '------------',
  '- On a task row, click the arrow button (Move "..." to another day) to move a',
  '  one-off task to another day. Title, notes, and completion state stay with',
  '  the task; recurring routine occurrences stay on their scheduled days.',
  '',
  'Waiting on / delegated to',
  '-------------------------',
  '- Click a task title to edit it and fill "Waiting on" with a person or thing',
  '  (up to 120 characters; leave blank to clear). Open tasks show a small',
  '  "Waiting on ..." chip, and the "Waiting on others" button filters the task',
  '  list to open tasks waiting on someone else.',
  '- Waiting-on text is included in task/day Markdown exports, the Year overview',
  '  HTML, the Tasks CSV (waiting_on column), JSON backups and sync.',
  '',
  'Integrity (optional)',
  '--------------------',
  '- SHA256SUMS.txt lists SHA-256 hashes for Ularis.exe and the web/ assets.',
  '  On Windows verify Ularis.exe with:',
  '    certutil -hashfile Ularis.exe SHA256',
  '  or in PowerShell:',
  '    Get-FileHash .\\Ularis.exe -Algorithm SHA256',
  '  In Git Bash/WSL from this folder: sha256sum -c SHA256SUMS.txt',
  '',
  'Requirements',
  '------------',
  '- Windows 10/11 with Microsoft Edge WebView2 Runtime (preinstalled on',
  '  current Windows). No server, browser tab, or installer is needed.',
  '- The folder is portable: you can move or copy it. Your tasks and notes stay',
  '  in your user data folder (%APPDATA%\\com.ularis.desktop\\ularis.db).',
  '',
  'Your data',
  '----------',
  '- Desktop data is local SQLite at %APPDATA%\\com.ularis.desktop\\ularis.db.',
  '- Layout preferences live in the WebView2 localStorage for the app (not the DB).',
  '- To remove the app, close it and delete this folder. Delete the app-data',
  '  folder separately only if you also want to erase your tasks and notes.',
  '- Upgrading from the former working name "Tabular": on first launch, if',
  '  %APPDATA%\\com.ularis.desktop\\ularis.db does not exist yet and the legacy',
  '  %APPDATA%\\com.tabular.desktop\\tabular.db exists, Ularis copies that DB plus',
  '  sync-settings.json and phone-host-token.txt into the new folder. The legacy',
  '  folder is left untouched and an existing new DB is never overwritten.',
  '',
  'Phone / web hosting',
  '--------------------',
  'The same UI can be served by the self-hosted Rust server for phone/PWA use;',
  'see docs/hosting.md in the project repository. Desktop works fully offline.',
  '',
].join('\r\n');
writeFileSync(join(appDir, 'README.txt'), readme, 'utf8');

if (isWindows) {
  const shortcutCmd = [
    '@echo off',
    'setlocal',
    'set "ULARIS_APP=%~dp0Ularis.exe"',
    'set "ULARIS_DIR=%~dp0"',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath(\'Desktop\'); $lnk = $ws.CreateShortcut((Join-Path $desktop \'Ularis.lnk\')); $lnk.TargetPath = $env:ULARIS_APP; $lnk.WorkingDirectory = $env:ULARIS_DIR; $lnk.IconLocation = $env:ULARIS_APP + \',0\'; $lnk.Description = \'Ularis daily task tracker\'; $lnk.Save()"',
    'if errorlevel 1 (echo Could not create the desktop shortcut. & pause & exit /b 1)',
    'echo Created the Ularis shortcut on your Desktop.',
    'pause',
    '',
  ].join('\r\n');
  writeFileSync(join(appDir, 'Create Desktop Shortcut.cmd'), shortcutCmd, 'utf8');

  const ps = `$ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('Desktop'); $lnk = $ws.CreateShortcut((Join-Path $desktop 'Ularis.lnk')); $lnk.TargetPath = $env:ULARIS_APP; $lnk.WorkingDirectory = $env:ULARIS_DIR; $lnk.IconLocation = $env:ULARIS_APP + ',0'; $lnk.Description = 'Ularis daily task tracker'; $lnk.Save()`;
  const shortcut = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps],
    {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        ULARIS_APP: appBinaryPath,
        ULARIS_DIR: appDir,
      },
    },
  );
  if (shortcut.error || shortcut.status !== 0) {
    console.warn(
      'package-windows-portable: could not create the Desktop shortcut automatically; run Create Desktop Shortcut.cmd inside the folder.',
    );
  } else {
    console.log('[package] Desktop shortcut: Ularis.lnk -> ' + appBinaryPath);
  }
}

// Write a portable-folder manifest so users can verify the executable and PWA
// assets after copying/downloading. Exclude the manifest itself; sort paths for
// stable output across runs and machines.
function listPortableFiles(directory, prefix = '') {
  const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const files = [];
  for (const entry of entries) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listPortableFiles(fullPath, relativePath));
    } else if (entry.isFile() && relativePath !== 'SHA256SUMS.txt') {
      if (!statSync(fullPath).isFile()) {
        continue;
      }
      files.push(relativePath);
    }
  }
  return files;
}

const portableFiles = listPortableFiles(appDir);
const checksumLines = portableFiles.map((relativePath) => {
  const hash = createHash('sha256')
    .update(readFileSync(join(appDir, ...relativePath.split('/'))))
    .digest('hex');
  return `${hash}  ${relativePath}`;
});
writeFileSync(join(appDir, 'SHA256SUMS.txt'), `${checksumLines.join('\n')}\n`, 'utf8');
const executableChecksum = checksumLines
  .find((line) => line.endsWith(`  ${appBinaryName}`))
  ?.slice(0, 64);
console.log(
  `[package] SHA256SUMS.txt: ${checksumLines.length} files (${appBinaryName} ${executableChecksum ?? 'hash missing'})`,
);

console.log(`[package] Portable folder ready: ${appDir}`);
console.log('[package] Drag this folder into your apps folder, then run the shortcut.');
