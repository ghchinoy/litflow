import fs from 'node:fs';
import path from 'node:path';
import {describe, it, expect} from 'vitest';
import {validateCemSchema} from '../scripts/check-cem.mjs';

const rootDir = path.resolve(process.cwd());
const manifestPath = path.join(rootDir, 'custom-elements.json');
const pkgPath = path.join(rootDir, 'package.json');
const themePath = path.join(rootDir, 'src', 'theme.ts');

const ALL_16_ELEMENTS = [
  'lit-flow',
  'lit-node',
  'lit-group-node',
  'lit-node-resizer',
  'lit-node-toolbar',
  'lit-edge',
  'lit-handle',
  'lit-controls',
  'lit-minimap',
  'lit-background',
  'lit-panel',
  'lit-sidebar',
  'lit-gemini-prompt-node',
  'lit-gemini-image-node',
  'lit-schema-node',
  'lit-chiclet',
] as const;

const SIGNAL_LIT_SUBCLASSES = [
  'lit-flow',
  'lit-node',
  'lit-controls',
  'lit-minimap',
  'lit-background',
] as const;

describe('Custom Elements Manifest (custom-elements.json)', () => {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  const declByTag = new Map<string, any>();
  for (const mod of manifest.modules ?? []) {
    for (const decl of mod.declarations ?? []) {
      if (decl.customElement && decl.tagName) {
        declByTag.set(decl.tagName, decl);
      }
    }
  }

  it('passes official Custom Elements Manifest JSON schema validation', () => {
    const result = validateCemSchema(manifest);
    expect(result.valid, JSON.stringify(result.errors)).toBe(true);
  });

  it('is exposed via package.json customElements, exports, and files', () => {
    expect(pkg.customElements).toBe('./custom-elements.json');
    expect(pkg.exports['./custom-elements.json']).toBe(
      './custom-elements.json',
    );
    expect(pkg.files).toContain('custom-elements.json');
  });

  it('includes all 16 custom elements with non-empty descriptions and preserves LitEdge @deprecated', () => {
    expect(declByTag.size).toBe(16);
    for (const tag of ALL_16_ELEMENTS) {
      const decl = declByTag.get(tag);
      expect(decl, `Missing <${tag}>`).toBeDefined();
      expect(
        decl.description?.trim().length,
        `<${tag}> description should be non-empty`,
      ).toBeGreaterThan(0);
    }

    const litEdge = declByTag.get('lit-edge');
    expect(litEdge.deprecated).toBeTruthy();
  });

  it('resolves SignalLitElement superclass inheritance cleanly', () => {
    const sigMod = manifest.modules.find(
      (m: any) => m.path === 'src/signal-lit-element.ts',
    );
    expect(sigMod).toBeDefined();
    const sigDecl = sigMod.declarations.find(
      (d: any) => d.name === 'SignalLitElement',
    );
    expect(sigDecl).toMatchObject({
      kind: 'class',
      name: 'SignalLitElement',
      superclass: {name: 'LitElement', package: 'lit'},
    });

    for (const tag of SIGNAL_LIT_SUBCLASSES) {
      const decl = declByTag.get(tag);
      expect(decl.superclass).toEqual({
        name: 'SignalLitElement',
        module: 'src/signal-lit-element.ts',
      });
    }
  });

  it('documents all reactive attributes, slots, shadow parts, events, and theme CSS tokens', () => {
    let attrCount = 0;
    let slotCount = 0;
    let partCount = 0;
    const allCssProps = new Set<string>();

    for (const decl of declByTag.values()) {
      for (const attr of decl.attributes ?? []) {
        attrCount++;
        expect(
          attr.description?.trim().length,
          `<${decl.tagName}> attribute "${attr.name}" missing description`,
        ).toBeGreaterThan(0);
      }
      for (const ev of decl.events ?? []) {
        expect(
          ev.description?.trim().length,
          `<${decl.tagName}> event "${ev.name}" missing description`,
        ).toBeGreaterThan(0);
      }
      slotCount += (decl.slots ?? []).length;
      partCount += (decl.cssParts ?? []).length;
      for (const cp of decl.cssProperties ?? []) {
        allCssProps.add(cp.name);
      }
    }

    expect(attrCount).toBe(151);
    expect(slotCount).toBe(5);
    expect(partCount).toBe(8);

    // Spot-check key requirements
    const handleEvents = (declByTag.get('lit-handle').events ?? []).map(
      (e: any) => e.name,
    );
    expect(handleEvents).toContain('handle-activate');
    expect(handleEvents).toContain('handle-pointer-down');

    const groupParts = (declByTag.get('lit-group-node').cssParts ?? []).map(
      (p: any) => p.name,
    );
    expect(groupParts).toEqual(
      expect.arrayContaining([
        'container',
        'header',
        'label',
        'toggle',
        'collapsed-label',
      ]),
    );

    // Verify all --lit-flow-* tokens from src/theme.ts are documented
    const themeTxt = fs.readFileSync(themePath, 'utf8');
    const themeTokens = [
      ...new Set(
        [...themeTxt.matchAll(/(--lit-flow-[a-z0-9-]+)\s*:/g)].map((m) => m[1]),
      ),
    ];
    for (const token of themeTokens) {
      expect(
        allCssProps.has(token),
        `Theme token ${token} missing from custom-elements.json`,
      ).toBe(true);
    }
  });

  it('registers all 16 elements in HTMLElementTagNameMap', () => {
    // Compile-time + runtime check that all 16 tag names are keys of HTMLElementTagNameMap
    const tagMapCheck: Record<(typeof ALL_16_ELEMENTS)[number], true> = {
      'lit-flow': true,
      'lit-node': true,
      'lit-group-node': true,
      'lit-node-resizer': true,
      'lit-node-toolbar': true,
      'lit-edge': true,
      'lit-handle': true,
      'lit-controls': true,
      'lit-minimap': true,
      'lit-background': true,
      'lit-panel': true,
      'lit-sidebar': true,
      'lit-gemini-prompt-node': true,
      'lit-gemini-image-node': true,
      'lit-schema-node': true,
      'lit-chiclet': true,
    };
    const typedCheck: {
      [
        K in (typeof ALL_16_ELEMENTS)[number]
      ]: HTMLElementTagNameMap[K] extends HTMLElement ? true : never;
    } = tagMapCheck;
    expect(Object.keys(typedCheck)).toHaveLength(16);
  });
});
