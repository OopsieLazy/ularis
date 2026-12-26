#!/usr/bin/env node
/**
 * Structural checks for the built static app hub (`hub/dist`).
 * Run after `npm run build:hub` (and as part of `npm run check`).
 *
 * This is intentionally dependency-free and checks the built output, not just
 * source: canonical URL injection, local links/assets/app outputs, no scripts
 * or remote assets, image alt/dimensions, one h1, landmark/skip link, and the
 * configured donation state.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hubDir = join(root, 'hub');
const outDir = join(hubDir, 'dist');
const errors = [];
const notes = [];

function check(condition, message) {
  if (!condition) errors.push(message);
}

function escapeHtmlAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

let config;
try {
  config = JSON.parse(readFileSync(join(hubDir, 'site.json'), 'utf8'));
} catch (error) {
  console.error(`[hub-check] could not read hub/site.json: ${error.message}`);
  process.exit(1);
}

const indexPath = join(outDir, 'index.html');
if (!existsSync(indexPath)) {
  console.error('[hub-check] hub/dist/index.html missing; run `npm run build:hub` first');
  process.exit(1);
}

const html = readFileSync(indexPath, 'utf8');
const cssPath = join(outDir, 'styles.css');
const css = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';
check(existsSync(cssPath), 'hub/dist/styles.css is missing');

const siteUrl = String(config.siteUrl ?? '');
check(siteUrl.startsWith('https://'), 'siteUrl must be https://');
check(siteUrl.endsWith('/'), 'siteUrl must end with "/"');
check(html.includes(`<link rel="canonical" href="${escapeHtmlAttr(siteUrl)}" />`), 'canonical URL is not injected from site.json');
check(html.includes(`<meta property="og:url" content="${escapeHtmlAttr(siteUrl)}" />`), 'og:url is not injected from site.json');
check(!/\{\{[^}]+\}\}/.test(html), 'unresolved template token remains in hub/dist/index.html');

// The hub landing page intentionally ships no JS, no inline handlers, no
// remote scripts/fonts/styles, and no http:// assets.
check(!/<script\b/i.test(html), 'hub page must not include <script> tags');
check(!/\son[a-z]+\s*=/i.test(html), 'hub page must not include inline event handlers');
check(!/javascript:/i.test(html), 'hub page contains a javascript: URL');
check(!/http:\/\//i.test(html), 'hub page contains an insecure http:// URL');
check(!/<link[^>]+rel="stylesheet"[^>]+href="https?:\/\//i.test(html), 'hub page loads a remote stylesheet');
check(!/<img[^>]+src="https?:\/\//i.test(html), 'hub page loads a remote image');
check(!/@import\b/i.test(css), 'hub CSS uses @import');
check(!/url\(\s*['"]?https?:\/\//i.test(css), 'hub CSS references a remote URL');

// Core structure/accessibility basics.
check(/<html lang="en">/.test(html), 'missing <html lang="en">');
check(/<meta name="viewport"/.test(html), 'missing viewport meta');
check(/<a class="skip-link" href="#main">/.test(html), 'missing skip link');
check(/<main id="main">/.test(html), 'missing main landmark');
check((html.match(/<h1\b/g) ?? []).length === 1, 'expected exactly one <h1>');
check(/<nav class="site-nav" aria-label="Primary">/.test(html), 'missing labelled primary nav');
check(/href="\.\/ularis\/\?local=1"/.test(html), 'missing Browser only (?local=1) link');
check(/href="\.\/ularis\/\?demo=1"/.test(html), 'missing Demo (?demo=1) link');
check(html.includes('https://github.com/OopsieLazy/ularis/releases'), 'missing GitHub Releases link');
check(html.includes('https://github.com/OopsieLazy/ularis'), 'missing GitHub source link');
check(html.includes('https://github.com/OopsieLazy/ularis/blob/main/docs/install.md'), 'missing install guide link');

// Images need non-empty alt text plus width/height to avoid layout shifts.
for (const img of html.match(/<img\b[^>]*>/g) ?? []) {
  check(/\balt="[^"]+"/.test(img), `image missing non-empty alt text: ${img.slice(0, 80)}`);
  check(/\bwidth="\d+"/.test(img) && /\bheight="\d+"/.test(img), `image missing width/height: ${img.slice(0, 80)}`);
}

// Donation config slot: hidden by default, rendered only for a real URL.
const donationUrl =
  typeof config.donationUrl === 'string' && config.donationUrl.trim()
    ? config.donationUrl.trim()
    : null;
if (donationUrl) {
  check(donationUrl.startsWith('https://'), 'donationUrl must use https://');
  check(html.includes(`class="support-link" href="${escapeHtmlAttr(donationUrl)}"`), 'configured donation link was not rendered');
} else {
  check(!html.includes('class="support-link"'), 'donation slot should be hidden when donationUrl is null');
}

// Resolve every local href/src in the built page against hub/dist.
const localRefs = [];
for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  const raw = match[1];
  if (
    raw.startsWith('#') ||
    raw.startsWith('https://') ||
    raw.startsWith('http://') ||
    raw.startsWith('mailto:') ||
    raw.startsWith('tel:') ||
    raw.startsWith('data:')
  ) {
    continue;
  }
  localRefs.push(raw);
}
for (const ref of localRefs) {
  const pathOnly = ref.split(/[?#]/)[0] || './';
  const target = resolve(outDir, pathOnly);
  if (!target.startsWith(resolve(outDir))) {
    errors.push(`local reference escapes hub/dist: ${ref}`);
    continue;
  }
  if (!existsSync(target)) {
    errors.push(`local reference target missing: ${ref}`);
    continue;
  }
  if (statSync(target).isDirectory() && !existsSync(join(target, 'index.html'))) {
    errors.push(`local directory reference has no index.html: ${ref}`);
  }
}

// Configured apps must be present in built output.
check(Array.isArray(config.apps) && config.apps.length > 0, 'site.json apps is empty');
for (const app of config.apps ?? []) {
  const appIndex = join(outDir, String(app.path), 'index.html');
  check(existsSync(appIndex), `built app missing: ${app.path}index.html`);
  if (app.id === 'ularis') {
    check(existsSync(join(outDir, String(app.path), 'manifest.webmanifest')), 'Ularis manifest.webmanifest missing from hub/dist');
    check(existsSync(join(outDir, String(app.path), 'sw.js')), 'Ularis service worker missing from hub/dist');
  }
}

const assetCount = existsSync(join(outDir, 'assets'))
  ? readdirSync(join(outDir, 'assets')).length
  : 0;
check(assetCount > 0, 'hub/dist/assets is empty');
notes.push(`local refs checked: ${new Set(localRefs).size}`);
notes.push(`apps built: ${(config.apps ?? []).map((app) => `${app.id}@/${app.path}`).join(', ')}`);
notes.push(`assets copied: ${assetCount}`);
notes.push(`donation slot: ${donationUrl ? 'rendered' : 'hidden (null config)'}`);

if (errors.length > 0) {
  console.error(`[hub-check] FAIL (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(`[hub-check] PASS hub/dist (${notes.join('; ')}).`);
