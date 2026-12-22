/**
 * Enforce the documented production UI bundle budgets.
 *
 *   npm run check:bundle
 *
 * Reads the built `apps/ui/dist/index.html`, measures the entry script(s) and
 * stylesheet(s) it references with gzip level 9, and fails when the initial JS
 * exceeds 100 KB or CSS exceeds 20 KB (decimal KB, matching Vite's report).
 * Lazy-loaded chunks are intentionally excluded from the initial budget.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'apps', 'ui', 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const JS_BUDGET_BYTES = 100_000;
const CSS_BUDGET_BYTES = 20_000;

if (!existsSync(indexHtmlPath)) {
  console.error('[bundle] apps/ui/dist/index.html is missing; run `npm run build:ui` first.');
  process.exit(1);
}

const html = readFileSync(indexHtmlPath, 'utf8');
const assetRefs = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map(
  (match) => match[1],
);
const jsRefs = assetRefs.filter((ref) => ref.endsWith('.js'));
const cssRefs = assetRefs.filter((ref) => ref.endsWith('.css'));
if (jsRefs.length === 0) {
  console.error('[bundle] Could not find an entry JS asset in apps/ui/dist/index.html.');
  process.exit(1);
}

function formatKb(bytes) {
  return `${(bytes / 1000).toFixed(2)} KB`;
}

function measure(label, refs) {
  let rawBytes = 0;
  let gzipBytes = 0;
  for (const ref of refs) {
    const assetPath = path.join(distDir, ref.replace(/^\.\//, ''));
    if (!existsSync(assetPath)) {
      console.error(`[bundle] Missing referenced asset: ${ref}`);
      process.exit(1);
    }
    const source = readFileSync(assetPath);
    const gzipped = gzipSync(source, { level: 9 });
    rawBytes += source.length;
    gzipBytes += gzipped.length;
    console.log(
      `[bundle] ${label} ${path.basename(ref)}: ${formatKb(source.length)} raw / ${formatKb(gzipped.length)} gzip`,
    );
  }
  return { rawBytes, gzipBytes };
}

const initialJs = measure('initial JS', jsRefs);
const initialCss = measure('initial CSS', cssRefs);

let failed = false;

function enforce(label, gzipBytes, budgetBytes) {
  const budgetKb = budgetBytes / 1000;
  if (gzipBytes > budgetBytes) {
    console.error(
      `[bundle] FAIL ${label}: ${formatKb(gzipBytes)} gzip exceeds ${budgetKb} KB budget by ${formatKb(gzipBytes - budgetBytes)}.`,
    );
    failed = true;
  } else {
    console.log(
      `[bundle] PASS ${label}: ${formatKb(gzipBytes)} / ${budgetKb} KB gzip (${formatKb(budgetBytes - gzipBytes)} headroom).`,
    );
  }
}

enforce('initial JS', initialJs.gzipBytes, JS_BUDGET_BYTES);
enforce('initial CSS', initialCss.gzipBytes, CSS_BUDGET_BYTES);
console.log(
  `[bundle] totals: JS ${formatKb(initialJs.rawBytes)} raw / ${formatKb(initialJs.gzipBytes)} gzip; CSS ${formatKb(initialCss.rawBytes)} raw / ${formatKb(initialCss.gzipBytes)} gzip`,
);

if (failed) {
  process.exit(1);
}
