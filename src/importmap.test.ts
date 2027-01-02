import {describe, it, expect} from 'vitest';
import {
  buildImportMap,
  getImportMap,
  stripVersionRange,
} from '../scripts/importmap.mjs';

const FULL_DEPS = {
  lit: '^3.3.3',
  '@lit-labs/signals': '~0.3.0',
  '@xyflow/system': '^1.0.2',
  'd3-drag': '3.0.1',
  'd3-force': '^3.0.1',
  'd3-hierarchy': '^3.1.3',
  'd3-interpolate': '>=3.0.2',
  'd3-selection': '=3.0.1',
  'd3-zoom': '^3.0.1',
};

describe('importmap generator', () => {
  it('derives all ten canonical esm.sh entries from the repository manifest', () => {
    const imports = getImportMap();

    expect(Object.keys(imports)).toEqual([
      'lit',
      'lit/',
      '@lit-labs/signals',
      '@xyflow/system',
      'd3-drag',
      'd3-force',
      'd3-hierarchy',
      'd3-interpolate',
      'd3-selection',
      'd3-zoom',
    ]);

    expect(imports).toEqual({
      lit: 'https://esm.sh/lit@3.3.3',
      'lit/': 'https://esm.sh/lit@3.3.3/',
      '@lit-labs/signals':
        'https://esm.sh/@lit-labs/signals@0.3.0?external=lit',
      '@xyflow/system': 'https://esm.sh/@xyflow/system@1.0.2',
      'd3-drag': 'https://esm.sh/d3-drag@3.0.1',
      'd3-force': 'https://esm.sh/d3-force@3.0.1',
      'd3-hierarchy': 'https://esm.sh/d3-hierarchy@3.1.3',
      'd3-interpolate': 'https://esm.sh/d3-interpolate@3.0.2',
      'd3-selection': 'https://esm.sh/d3-selection@3.0.1',
      'd3-zoom': 'https://esm.sh/d3-zoom@3.0.1',
    });
  });

  it('strips semver range prefixes and reflects updated package.json versions', () => {
    const imports = buildImportMap({
      dependencies: {
        ...FULL_DEPS,
        lit: '^3.4.0-rc.1',
        '@lit-labs/signals': '~0.4.2',
        '@xyflow/system': '^1.1.0',
      },
    });

    expect(imports.lit).toBe('https://esm.sh/lit@3.4.0-rc.1');
    expect(imports['lit/']).toBe('https://esm.sh/lit@3.4.0-rc.1/');
    expect(imports['@lit-labs/signals']).toBe(
      'https://esm.sh/@lit-labs/signals@0.4.2?external=lit',
    );
    expect(imports['@xyflow/system']).toBe(
      'https://esm.sh/@xyflow/system@1.1.0',
    );
    expect(imports['d3-interpolate']).toBe(
      'https://esm.sh/d3-interpolate@3.0.2',
    );
    expect(imports['d3-selection']).toBe('https://esm.sh/d3-selection@3.0.1');
  });

  it('resolves transitive d3-* packages from pnpm-lock.yaml when absent from package.json', () => {
    const mockLockfile = [
      'snapshots:',
      "  '@xyflow/system@1.0.2':",
      '    dependencies:',
      '      d3-drag: 3.0.1',
      '      d3-interpolate: 3.0.2',
      '      d3-selection: 3.0.1',
      '      d3-zoom: 3.0.1',
    ].join('\n');

    const imports = buildImportMap(
      {
        dependencies: {
          lit: '^3.3.3',
          '@lit-labs/signals': '^0.3.0',
          '@xyflow/system': '^1.0.2',
          'd3-force': '^3.0.1',
          'd3-hierarchy': '^3.1.3',
        },
      },
      {lockfileText: mockLockfile},
    );

    expect(imports['d3-drag']).toBe('https://esm.sh/d3-drag@3.0.1');
    expect(imports['d3-interpolate']).toBe(
      'https://esm.sh/d3-interpolate@3.0.2',
    );
    expect(imports['d3-selection']).toBe('https://esm.sh/d3-selection@3.0.1');
    expect(imports['d3-zoom']).toBe('https://esm.sh/d3-zoom@3.0.1');
  });

  it('throws a clear error when a required dependency is missing', () => {
    const missingLit = {...FULL_DEPS};
    delete (missingLit as Record<string, string>).lit;
    expect(() => buildImportMap({dependencies: missingLit})).toThrow(
      /Missing required dependency "lit"/,
    );

    expect(() => buildImportMap({})).toThrow(/Missing "dependencies" object/);
  });

  it('throws a clear error on malformed dependency versions', () => {
    for (const badVersion of [
      '',
      '   ',
      '*',
      'latest',
      'workspace:*',
      '^3.x',
    ]) {
      expect(() =>
        buildImportMap({
          dependencies: {...FULL_DEPS, lit: badVersion},
        }),
      ).toThrow(/Invalid .*version.*lit/i);
    }

    expect(() => stripVersionRange(undefined, 'lit')).toThrow(
      /Invalid version for "lit"/,
    );
  });
});
