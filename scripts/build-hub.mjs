#!/usr/bin/env node
/**
 * Build the static app hub into `hub/dist`.
 *
 * Output layout:
 *   hub/dist/index.html       landing page (from hub/index.html template)
 *   hub/dist/styles.css       hub styles
 *   hub/dist/assets/          hub icons/screenshots
 *   hub/dist/<app.path>/      production build of each configured app
 *
 * Configure canonical URL, optional donation link, and app outputs in
 * `hub/site.json`. No network access, no runtime dependencies, no scripts are
 * added to the hub page.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hubDir = join(root, 'hub');
const configPath = join(hubDir, 'site.json');
const templatePath = join(hubDir, 'index.html');
const outDir = join(hubDir, 'dist');

function fail(message) {
  console.error(`[hub] ${message}`);
  process.exit(1);
}

function escapeHtmlAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function parseHttpsUrl(value, label) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`${label} is not a valid URL: ${value}`);
  }
  if (url.protocol !== 'https:') {
    fail(`${label} must use https:// (got ${value})`);
  }
  return url;
}

function safeRelativePath(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${label} must be a non-empty relative path`);
  }
  const normalized = value.replaceAll('\\', '/');
  if (
    normalized.startsWith('/') ||
    normalized.includes('..') ||
    normalized.includes(':')
  ) {
    fail(`${label} must stay inside the repo: ${value}`);
  }
  return normalized;
}

if (!existsSync(configPath)) fail('missing hub/site.json');
if (!existsSync(templatePath)) fail('missing hub/index.html');

let config;
try {
  config = JSON.parse(readFileSync(configPath, 'utf8'));
} catch (error) {
  fail(`invalid hub/site.json: ${error.message}`);
}

const siteUrl = String(config.siteUrl ?? '');
const parsedSite = parseHttpsUrl(siteUrl, 'siteUrl');
if (!siteUrl.endsWith('/')) {
  fail('siteUrl must end with "/" so relative app links resolve predictably');
}
if (config.donationUrl !== null && config.donationUrl !== undefined) {
  parseHttpsUrl(String(config.donationUrl), 'donationUrl');
}
if (!Array.isArray(config.apps) || config.apps.length === 0) {
  fail('site.json apps must contain at least one app');
}

const seenIds = new Set();
const seenPaths = new Set();
const apps = config.apps.map((app, index) => {
  const label = `apps[${index}]`;
  if (!app || typeof app !== 'object') fail(`${label} must be an object`);
  if (typeof app.id !== 'string' || !/^[a-z0-9-]+$/.test(app.id)) {
    fail(`${label}.id must be lowercase letters/numbers/dashes`);
  }
  if (seenIds.has(app.id)) fail(`duplicate app id: ${app.id}`);
  seenIds.add(app.id);
  const appPath = safeRelativePath(app.path, `${label}.path`);
  if (!appPath.endsWith('/')) fail(`${label}.path must end with "/"`);
  if (seenPaths.has(appPath)) fail(`duplicate app path: ${appPath}`);
  seenPaths.add(appPath);
  const distPath = safeRelativePath(app.dist, `${label}.dist`);
  const sourceDir = resolve(root, distPath);
  const relativeSource = relative(root, sourceDir);
  if (relativeSource.startsWith('..') || relativeSource.includes(`..${sep}`)) {
    fail(`${label}.dist escapes the repo: ${app.dist}`);
  }
  if (!existsSync(join(sourceDir, 'index.html'))) {
    fail(
      `missing ${app.dist}/index.html for ${app.name ?? app.id}; run \`npm run build:ui\` first`,
    );
  }
  const targetDir = resolve(outDir, appPath);
  const relativeTarget = relative(outDir, targetDir);
  if (relativeTarget.startsWith('..') || relativeTarget.includes(`..${sep}`)) {
    fail(`${label}.path escapes hub/dist: ${app.path}`);
  }
  return {
    id: app.id,
    name: String(app.name ?? app.id),
    appPath,
    sourceDir,
    targetDir,
  };
});

const siteHost = parsedSite.host;
let html = readFileSync(templatePath, 'utf8');
const donationUrl =
  typeof config.donationUrl === 'string' && config.donationUrl.trim()
    ? config.donationUrl.trim()
    : null;
const donationBlock = donationUrl
  ? `<a class="support-link" href="${escapeHtmlAttr(donationUrl)}" rel="noopener">Support this project</a>`
  : '';

html = html
  .replaceAll('{{SITE_URL}}', escapeHtmlAttr(siteUrl))
  .replaceAll('{{SITE_HOST}}', escapeHtmlAttr(siteHost))
  .replaceAll('{{DONATION_BLOCK}}', donationBlock);

const unresolved = html.match(/\{\{[^}]+\}\}/);
if (unresolved) fail(`unresolved template token in hub/index.html: ${unresolved[0]}`);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

writeFileSync(join(outDir, 'index.html'), html, 'utf8');
cpSync(join(hubDir, 'styles.css'), join(outDir, 'styles.css'));
if (!existsSync(join(hubDir, 'assets'))) fail('missing hub/assets directory');
cpSync(join(hubDir, 'assets'), join(outDir, 'assets'), { recursive: true });

for (const app of apps) {
  cpSync(app.sourceDir, app.targetDir, { recursive: true });
}

console.log(
  `[hub] Built hub/dist/ for ${siteUrl} (hub at /; ${apps
    .map((app) => `${app.name} -> /${app.appPath}`)
    .join(', ')}; donations ${donationUrl ? 'enabled' : 'hidden'}).`,
);
