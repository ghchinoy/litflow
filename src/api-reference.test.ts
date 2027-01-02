/// <reference types="node" />
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, it, expect, afterEach} from 'vitest';

interface ApiReferenceMetadata {
  customElements: Array<{
    tag: string;
    className: string;
    file: string;
    description: string;
  }>;
  properties: Array<{
    name: string;
    attribute: string;
    type: string;
    defaultValue: string;
    description: string;
  }>;
  methods: Array<{
    name: string;
    arguments: string;
    description: string;
  }>;
  events: Array<{
    name: string;
    source: string;
    detail: string;
    description: string;
  }>;
}

interface SyncResult {
  ok: boolean;
  changed: boolean;
  metadata: ApiReferenceMetadata;
  current: string;
  next: string;
}

interface GeneratorModule {
  extractApiMetadata: (srcDir?: string) => ApiReferenceMetadata;
  renderApiReference: (
    existingMarkdown: string,
    metadata: ApiReferenceMetadata,
  ) => string;
  syncApiReference: (options?: {
    srcDir?: string;
    referencePath?: string;
    check?: boolean;
  }) => SyncResult;
}

const generatorPath = '../scripts/generate-api-reference.mjs';

async function loadGenerator(): Promise<GeneratorModule> {
  return (await import(generatorPath)) as GeneratorModule;
}

describe('API reference generator and parity check', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('extracts all runtime custom elements, <lit-flow> properties, public methods, and events from src/', async () => {
    const {extractApiMetadata} = await loadGenerator();
    const metadata = extractApiMetadata();

    const tags = metadata.customElements.map((c) => c.tag);
    expect(tags.length).toBeGreaterThanOrEqual(16);
    expect(tags).toEqual(
      expect.arrayContaining([
        'lit-background',
        'lit-group-node',
        'lit-node-resizer',
        'lit-panel',
        'lit-flow',
        'lit-node',
        'lit-node-toolbar',
      ]),
    );

    const propNames = metadata.properties.map((p) => p.name);
    expect(propNames.length).toBeGreaterThanOrEqual(53);
    expect(propNames).toEqual(
      expect.arrayContaining([
        'edgeTypes',
        'edgesReconnectable',
        'translateExtent',
        'nodeExtent',
        'layoutAdapters',
        'focusMode',
        'edgeRouting',
        'highlightedNodeIds',
        'highlightedEdgeIds',
        'controlsPosition',
        'minimapPosition',
      ]),
    );

    const methodNames = metadata.methods.map((m) => m.name);
    expect(methodNames.length).toBeGreaterThanOrEqual(40);
    expect(methodNames).toEqual(
      expect.arrayContaining([
        'focusSubgraph',
        'clearEmphasis',
        'toggleGroup',
        'expandAllGroups',
        'collapseAllGroups',
        'addNodeFromPalette',
      ]),
    );

    const eventNames = metadata.events.map((e) => e.name);
    expect(eventNames.length).toBeGreaterThanOrEqual(29);
    expect(eventNames).toEqual(
      expect.arrayContaining([
        'flow-error',
        'connect-start',
        'connect-end',
        'reconnect',
        'reconnect-start',
        'reconnect-end',
        'node-click',
        'node-dblclick',
        'node-mouseenter',
        'node-mouseleave',
        'node-contextmenu',
        'edge-click',
        'edge-dblclick',
        'edge-mouseenter',
        'edge-mouseleave',
        'edge-contextmenu',
        'pane-click',
        'pane-dblclick',
        'pane-contextmenu',
      ]),
    );
  });

  it('passes parity check on the repository docs/src/reference/index.md', async () => {
    const {syncApiReference} = await loadGenerator();
    const result = syncApiReference({check: true});
    expect(result.ok).toBe(true);
    expect(result.changed).toBe(false);
  });

  it('produces deterministic, idempotent output across repeated renders', async () => {
    const {extractApiMetadata, renderApiReference} = await loadGenerator();
    const metadata = extractApiMetadata();
    const refContent = fs.readFileSync(
      path.resolve('docs/src/reference/index.md'),
      'utf8',
    );
    const first = renderApiReference(refContent, metadata);
    const second = renderApiReference(first, metadata);
    expect(second).toBe(first);
  });

  it('detects stale or missing symbols in --check mode without mutating the file', async () => {
    const {syncApiReference} = await loadGenerator();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'litflow-api-ref-'));
    tempDirs.push(tmpDir);

    const refCopy = path.join(tmpDir, 'index.md');
    const original = fs.readFileSync(
      path.resolve('docs/src/reference/index.md'),
      'utf8',
    );
    const stale = original.replace(/^\| `flow-error` .*$/m, '');
    fs.writeFileSync(refCopy, stale, 'utf8');

    const checkResult = syncApiReference({
      referencePath: refCopy,
      check: true,
    });
    expect(checkResult.ok).toBe(false);
    expect(checkResult.changed).toBe(true);
    // File must remain unmodified in check mode
    expect(fs.readFileSync(refCopy, 'utf8')).toBe(stale);

    // Write mode restores parity
    const writeResult = syncApiReference({
      referencePath: refCopy,
      check: false,
    });
    expect(writeResult.changed).toBe(true);
    expect(syncApiReference({referencePath: refCopy, check: true}).ok).toBe(
      true,
    );
  });

  it('throws a clear error when bounded markers are missing', async () => {
    const {extractApiMetadata, renderApiReference} = await loadGenerator();
    const metadata = extractApiMetadata();
    expect(() =>
      renderApiReference('# Reference\nNo markers\n', metadata),
    ).toThrow(/Missing or malformed marker pair/);
  });
});
