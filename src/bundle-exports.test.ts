/// <reference types="node" />
import {readFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, test} from 'vitest';

const repoRoot = resolve(import.meta.dirname, '..');
const distDir = resolve(repoRoot, 'dist');
const litflowBundlePath = resolve(distDir, 'litflow.js');

function readStaticBundleGraph(entryPath: string): string {
  const visited = new Set<string>();
  const chunks: string[] = [];

  const visit = (filePath: string) => {
    const normalized = resolve(filePath);
    if (visited.has(normalized)) return;
    visited.add(normalized);

    const content = readFileSync(normalized, 'utf8');
    chunks.push(content);

    const staticImportRe =
      /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?["'](\.[^"']+)["']/g;
    for (const match of content.matchAll(staticImportRe)) {
      const specifier = match[1];
      const nextPath = resolve(normalized, '..', specifier);
      if (existsSync(nextPath)) {
        visit(nextPath);
      }
    }
  };

  visit(entryPath);
  return chunks.join('\n');
}

describe('Package subpath exports and bundle regression checks', () => {
  test('importing each optional subpath registers its custom element(s) and required children', async () => {
    await import('./lit-sidebar');
    expect(customElements.get('lit-sidebar')).toBeDefined();

    await import('./lit-node-toolbar');
    expect(customElements.get('lit-node-toolbar')).toBeDefined();

    await import('./lit-chiclet');
    expect(customElements.get('lit-chiclet')).toBeDefined();

    await import('./lit-edge');
    expect(customElements.get('lit-edge')).toBeDefined();

    await import('./lit-schema-node');
    expect(customElements.get('lit-schema-node')).toBeDefined();
    expect(customElements.get('lit-handle')).toBeDefined();
    expect(customElements.get('lit-chiclet')).toBeDefined();

    await import('./nodes/gemini');
    expect(customElements.get('lit-gemini-prompt-node')).toBeDefined();
    expect(customElements.get('lit-gemini-image-node')).toBeDefined();
    expect(customElements.get('lit-handle')).toBeDefined();
  });

  test('dist/litflow.js excludes optional components, decorator metadata, and static D3 imports', () => {
    expect(
      existsSync(litflowBundlePath),
      'dist/litflow.js must exist (run pnpm run build before tests)',
    ).toBe(true);

    const bundle = readStaticBundleGraph(litflowBundlePath);

    // No unused TypeScript decorator metadata calls
    expect(bundle).not.toMatch(/design:type|design:paramtypes/);

    // No top-level static imports of d3-force or d3-hierarchy
    expect(bundle).not.toMatch(
      /\bimport\s+[^;]*?\bfrom\s*["']d3-(?:force|hierarchy)["']/,
    );
    expect(bundle).not.toMatch(/\bimport\s*["']d3-(?:force|hierarchy)["']/);

    // Dynamic lazy imports for d3-force and d3-hierarchy must be present
    expect(bundle).toMatch(/import\(\s*["']d3-force["']\s*\)/);
    expect(bundle).toMatch(/import\(\s*["']d3-hierarchy["']\s*\)/);

    // None of the seven optional/unused custom elements should be defined in dist/litflow.js
    const excludedTags = [
      'lit-schema-node',
      'lit-gemini-prompt-node',
      'lit-gemini-image-node',
      'lit-sidebar',
      'lit-chiclet',
      'lit-edge',
      'lit-node-toolbar',
    ];
    for (const tag of excludedTags) {
      // Check decorator registration call (e.g. e("lit-sidebar") / customElement("lit-sidebar"))
      // and class definitions rather than querySelector strings
      const customElDefRe = new RegExp(
        `\\b[a-zA-Z_$][\\w$]*\\(\\s*["']${tag}["']\\s*\\)\\s*\\],`,
      );
      expect(bundle, `dist/litflow.js must not register <${tag}>`).not.toMatch(
        customElDefRe,
      );
    }

    // Extra strict check: these 6 tags should not appear at all in dist/litflow.js
    for (const tag of [
      'lit-schema-node',
      'lit-gemini-prompt-node',
      'lit-gemini-image-node',
      'lit-sidebar',
      'lit-chiclet',
      'lit-edge',
    ]) {
      expect(bundle).not.toContain(tag);
    }

    // Validation engine and JSON Schema generator must not be in dist/litflow.js's static-import graph
    const litflowEntryContent = readFileSync(litflowBundlePath, 'utf8');
    expect(litflowEntryContent).not.toMatch(
      /\bexport\s*\{[^}]*\bvalidateFlow\b/,
    );
    expect(litflowEntryContent).not.toMatch(
      /\bexport\s*\{[^}]*\bgenerateFlowSchemas\b/,
    );
    expect(litflowEntryContent).not.toMatch(
      /\bexport\s*\{[^}]*\bvalidateJsonSchemaDraft202012\b/,
    );
    expect(bundle).not.toContain('FLOW_MISSING_NODES');
    expect(bundle).not.toContain('NODE_DISALLOWED_STYLE_PROP');
    expect(bundle).not.toContain('generateFlowSchemas');
    expect(bundle).not.toContain('validateJsonSchemaDraft202012');
    expect(bundle).not.toContain(
      'https://json-schema.org/draft/2020-12/schema',
    );
    // Dynamic lazy import for ./validate must be present for fromObjectValidated()
    expect(bundle).toMatch(/import\(\s*["']\.\/validate[^"']*["']\s*\)/);

    // dist/validate.js must also exclude build-time schema generation
    const validateBundlePath = resolve(distDir, 'validate.js');
    expect(existsSync(validateBundlePath)).toBe(true);
    const validateBundle = readStaticBundleGraph(validateBundlePath);
    expect(validateBundle).not.toContain('generateFlowSchemas');
    expect(validateBundle).not.toContain('validateJsonSchemaDraft202012');
    expect(validateBundle).not.toContain(
      'https://json-schema.org/draft/2020-12/schema',
    );
  });

  test('every package.json subpath export has emitted JS and .d.ts files in dist/', () => {
    const pkg = JSON.parse(
      readFileSync(resolve(repoRoot, 'package.json'), 'utf8'),
    ) as {
      exports: Record<string, string | {types?: string; import?: string}>;
    };

    const expectedSubpaths = [
      '.',
      './theme',
      './validate',
      './all',
      './sidebar',
      './node-toolbar',
      './nodes/schema',
      './nodes/gemini',
      './chiclet',
      './edge',
    ];

    for (const subpath of expectedSubpaths) {
      const entry = pkg.exports[subpath];
      expect(entry, `Missing export entry for ${subpath}`).toBeDefined();
      if (typeof entry === 'object' && entry !== null) {
        expect(entry.import).toBeDefined();
        expect(entry.types).toBeDefined();
        expect(
          existsSync(resolve(repoRoot, entry.import!)),
          `Missing built JS file for ${subpath}: ${entry.import}`,
        ).toBe(true);
        expect(
          existsSync(resolve(repoRoot, entry.types!)),
          `Missing built .d.ts file for ${subpath}: ${entry.types}`,
        ).toBe(true);
      }
    }
  });
});
