import {describe, expect, test} from 'vitest';
import * as themeModule from './theme';
import {m3Tokens} from './theme';

function parseDeclarations(block: string): string[] {
  return block
    .split(';')
    .map((decl) => decl.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

describe('theme', () => {
  test('exports only m3Tokens', () => {
    expect(Object.keys(themeModule)).toEqual(['m3Tokens']);
  });

  test('emits identical dark-mode declarations for explicit and system dark modes', () => {
    const cssText = m3Tokens.cssText;

    const explicitDarkMatch = cssText.match(
      /:host\(\[color-mode='dark'\]\)\s*\{([^}]*)\}/,
    );
    const systemDarkMatch = cssText.match(
      /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:host\(\[color-mode='system'\]\)\s*\{([^}]*)\}\s*\}/,
    );

    expect(explicitDarkMatch).not.toBeNull();
    expect(systemDarkMatch).not.toBeNull();

    const explicitDecls = parseDeclarations(explicitDarkMatch![1]);
    const systemDecls = parseDeclarations(systemDarkMatch![1]);

    expect(explicitDecls).toEqual(systemDecls);
    expect(explicitDecls).toHaveLength(37);
    expect(explicitDecls).toContain('color-scheme: dark');
    expect(explicitDecls).toContain('--md-sys-color-primary: #adc6ff');
    expect(explicitDecls).toContain('--md-sys-color-surface: #1b1b1f');
    expect(explicitDecls).toContain('--md-sys-color-background: #131316');
    expect(explicitDecls).toContain(
      '--lit-flow-edge-hover-stroke: var(--md-sys-color-primary)',
    );
    expect(explicitDecls).toContain(
      '--lit-flow-status-success-text: var(--lit-flow-connection-valid, #4ade80)',
    );
  });

  test('preserves cascade order with forced-colors after dark-mode rules', () => {
    const cssText = m3Tokens.cssText;
    const explicitDarkIndex = cssText.indexOf(":host([color-mode='dark'])");
    const systemDarkIndex = cssText.indexOf(
      '@media (prefers-color-scheme: dark)',
    );
    const forcedColorsIndex = cssText.indexOf('@media (forced-colors: active)');

    expect(explicitDarkIndex).toBeGreaterThan(0);
    expect(systemDarkIndex).toBeGreaterThan(explicitDarkIndex);
    expect(forcedColorsIndex).toBeGreaterThan(systemDarkIndex);
  });
});
