#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const siteDir = path.resolve('docs/_site');

const OPTED_IN_PAGES = new Set([
  'tutorials/index.html',
  'guides/index.html',
  'explanation/index.html',
  'reference/index.html',
]);

function readHtml(relPath) {
  const fullPath = path.join(siteDir, relPath);
  assert.ok(fs.existsSync(fullPath), `Expected built HTML file: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf8');
}

function collectDocsHtml(dir, prefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Skip standalone synced example directories under examples/<name>/
      if (prefix === 'examples') continue;
      results.push(...collectDocsHtml(full, rel));
    } else if (entry.name.endsWith('.html')) {
      results.push(rel);
    }
  }
  return results;
}

assert.ok(
  fs.existsSync(siteDir),
  'docs/_site does not exist. Run `pnpm docs:build` first.',
);

// 1. Verify opted-in diagram pages include importmap and LitFlow module import
for (const relPath of OPTED_IN_PAGES) {
  const html = readHtml(relPath);
  assert.ok(
    html.includes('type="importmap"'),
    `${relPath} must include an importmap`,
  );
  assert.ok(
    html.includes('public/litflow.js'),
    `${relPath} must reference public/litflow.js`,
  );
  assert.ok(
    html.includes("import '@ghchinoy/litflow'"),
    `${relPath} must import @ghchinoy/litflow`,
  );
}

// 2. Verify examples gallery index omits LitFlow scripts
const examplesIndexHtml = readHtml('examples/index.html');
assert.ok(
  !examplesIndexHtml.includes('public/litflow.js'),
  'examples/index.html must omit public/litflow.js',
);
assert.ok(
  !examplesIndexHtml.includes('type="importmap"'),
  'examples/index.html must omit importmap',
);
assert.ok(
  !examplesIndexHtml.includes('esm.sh'),
  'examples/index.html must omit esm.sh references',
);

// 3. Verify landing page omits LitFlow scripts and lazy-loads Designer iframe
const landingHtml = readHtml('index.html');
assert.ok(
  !landingHtml.includes('public/litflow.js'),
  'index.html must omit public/litflow.js',
);
assert.ok(
  !landingHtml.includes('type="importmap"'),
  'index.html must omit importmap',
);
assert.ok(
  !landingHtml.includes('esm.sh'),
  'index.html must omit esm.sh references',
);
assert.match(
  landingHtml,
  /<iframe\b[^>]*\bsrc="examples\/designer\/index\.html"[^>]*\bloading="lazy"[^>]*>/i,
  'index.html must set loading="lazy" on the Designer iframe',
);

// 4. Verify all other non-opted-in docs pages omit LitFlow scripts
const allDocsHtml = collectDocsHtml(siteDir);
for (const relPath of allDocsHtml) {
  if (OPTED_IN_PAGES.has(relPath)) continue;
  const html = readHtml(relPath);
  assert.ok(
    !html.includes('public/litflow.js'),
    `${relPath} must omit public/litflow.js`,
  );
  assert.ok(
    !html.includes('type="importmap"'),
    `${relPath} must omit importmap`,
  );
}

// 5. Verify standalone Designer demo still has its own injected importmap
const designerHtml = readHtml('examples/designer/index.html');
assert.ok(
  designerHtml.includes('type="importmap"'),
  'examples/designer/index.html must retain its standalone importmap',
);

console.log(
  `✅ Verified ${allDocsHtml.length} docs pages (${OPTED_IN_PAGES.size} opted-in with LitFlow, ${allDocsHtml.length - OPTED_IN_PAGES.size} gated) and lazy Designer iframe.`,
);
