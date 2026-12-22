/**
 * Run dependency advisory checks for JavaScript and Rust dependencies.
 *
 *   npm run audit:deps
 *
 * - JavaScript: `npm audit --omit=dev --audit-level=high`.
 * - Rust: `cargo audit` when installed; otherwise prints the install command
 *   and skips the RustSec scan so local checks still surface npm issues.
 */
import { spawnSync } from 'node:child_process';

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(label, command, args) {
  console.log(`\n[audit] ${label}: ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) {
    console.error(`[audit] Could not run ${command}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

let failed = false;

if (run('npm production audit', npmCommand, ['audit', '--omit=dev', '--audit-level=high']) !== 0) {
  failed = true;
}

const probe = spawnSync('cargo', ['audit', '--version'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
if (probe.status === 0) {
  if (run('RustSec cargo audit', 'cargo', ['audit']) !== 0) {
    failed = true;
  }
} else {
  console.log(
    '\n[audit] cargo-audit is not installed; RustSec scan skipped. Install with:\n' +
      '  cargo install cargo-audit --locked\n' +
      'Then run `npm run audit:deps` again.',
  );
}

if (failed) {
  console.error('\n[audit] One or more dependency audits failed.');
  process.exit(1);
}
console.log('\n[audit] Dependency audit checks passed/skipped as reported above.');
