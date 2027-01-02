// @vitest-environment node
import {describe, expect, test} from 'vitest';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_EDGE_STYLE_PROPS,
  ALLOWED_NODE_STYLE_PROPS,
  BUILT_IN_EDGE_TYPES,
  BUILT_IN_MARKER_TYPES,
  CUSTOM_ELEMENT_TAG_RE,
  DEFAULT_NODE_TYPES,
  validateFlow,
} from '../src/validate';

const VALID_FLOW = {
  nodes: [
    {
      id: 'group-1',
      type: 'group',
      position: {x: 0, y: 0},
      data: {label: 'Group'},
      width: 400,
      height: 300,
      style: {backgroundColor: '#f5f5f5', borderRadius: 12},
    },
    {
      id: 'n1',
      type: 'input',
      parentId: 'group-1',
      position: {x: 20, y: 40},
      data: {label: 'Start'},
      className: 'custom-node active_node',
      handles: [{id: 'out-a', type: 'source', position: 'right'}],
      style: {width: 180, color: '#111111', opacity: 0.95},
    },
    {
      id: 'n2',
      type: 'output',
      parentId: 'group-1',
      position: {x: 240, y: 40},
      data: {label: 'End'},
      handles: [{id: 'in-b', type: 'target', position: 'left'}],
    },
  ],
  edges: [
    {
      id: 'e1-2',
      source: 'n1',
      sourceHandle: 'out-a',
      target: 'n2',
      targetHandle: 'in-b',
      type: 'smoothstep',
      animated: true,
      markerEnd: {type: 'arrowclosed', color: '#3366ff'},
      style: {stroke: '#3366ff', strokeWidth: 2, strokeDasharray: '4 2'},
      label: {tag: 'my-edge-label', content: 'next', props: {count: 1}},
    },
  ],
  viewport: {x: 0, y: 0, zoom: 1},
};

describe('validateFlow() offline validator (Node.js without DOM)', () => {
  test('runs in plain Node without DOM globals', () => {
    expect(typeof globalThis.document).toBe('undefined');
    expect(typeof globalThis.window).toBe('undefined');

    const result = validateFlow(VALID_FLOW);
    expect(result).toEqual({valid: true, errors: [], warnings: []});
  });

  test('exports expected shared contract allowlists and patterns', () => {
    expect(ALLOWED_NODE_STYLE_PROPS.size).toBe(22);
    expect(ALLOWED_EDGE_STYLE_PROPS.size).toBe(8);
    expect([...BUILT_IN_EDGE_TYPES].sort()).toEqual([
      'bezier',
      'default',
      'smoothstep',
      'step',
      'straight',
    ]);
    expect([...BUILT_IN_MARKER_TYPES].sort()).toEqual(['arrow', 'arrowclosed']);
    expect(Object.keys(DEFAULT_NODE_TYPES).sort()).toEqual([
      'default',
      'group',
      'input',
      'output',
    ]);
    expect(CUSTOM_ELEMENT_TAG_RE.test('lit-node')).toBe(true);
    expect(CUSTOM_ELEMENT_TAG_RE.test('div')).toBe(false);
  });

  test('rejects non-object root and missing required top-level fields', () => {
    expect(validateFlow(null).errors[0]).toMatchObject({
      code: 'FLOW_INVALID_TYPE',
      path: '',
      severity: 'error',
    });

    const missing = validateFlow({});
    expect(missing.valid).toBe(false);
    expect(missing.errors.map((e) => [e.code, e.path])).toEqual([
      ['FLOW_MISSING_NODES', '/nodes'],
      ['FLOW_MISSING_EDGES', '/edges'],
      ['FLOW_MISSING_VIEWPORT', '/viewport'],
    ]);
  });

  test('validates viewport coordinates and positive finite zoom', () => {
    const res = validateFlow({
      nodes: [],
      edges: [],
      viewport: {x: Number.NaN, y: Number.POSITIVE_INFINITY, zoom: 0},
    });
    expect(res.valid).toBe(false);
    expect(res.errors.map((e) => [e.code, e.path])).toEqual([
      ['VIEWPORT_INVALID_COORDINATE', '/viewport/x'],
      ['VIEWPORT_INVALID_COORDINATE', '/viewport/y'],
      ['VIEWPORT_INVALID_ZOOM', '/viewport/zoom'],
    ]);
  });

  test('detects duplicate node IDs and duplicate edge IDs', () => {
    const res = validateFlow({
      nodes: [
        {id: 'a', position: {x: 0, y: 0}, data: {}},
        {id: 'a', position: {x: 10, y: 0}, data: {}},
      ],
      edges: [
        {id: 'e1', source: 'a', target: 'a'},
        {id: 'e1', source: 'a', target: 'a'},
      ],
      viewport: {x: 0, y: 0, zoom: 1},
    });
    expect(res.valid).toBe(false);
    expect(res.errors.map((e) => [e.code, e.path])).toEqual([
      ['NODE_DUPLICATE_ID', '/nodes/1/id'],
      ['EDGE_DUPLICATE_ID', '/edges/1/id'],
    ]);
  });

  test('detects missing edge source and target references', () => {
    const res = validateFlow({
      nodes: [{id: 'n1', position: {x: 0, y: 0}, data: {}}],
      edges: [{id: 'e1', source: 'ghost-a', target: 'ghost-b'}],
      viewport: {x: 0, y: 0, zoom: 1},
    });
    expect(res.valid).toBe(false);
    expect(res.errors.map((e) => [e.code, e.path])).toEqual([
      ['EDGE_MISSING_SOURCE', '/edges/0/source'],
      ['EDGE_MISSING_TARGET', '/edges/0/target'],
    ]);
  });

  test('detects missing, self-referencing, and cyclic parentId chains', () => {
    const res = validateFlow({
      nodes: [
        {
          id: 'orphan',
          parentId: 'missing-parent',
          position: {x: 0, y: 0},
          data: {},
        },
        {id: 'self', parentId: 'self', position: {x: 0, y: 0}, data: {}},
        {id: 'c1', parentId: 'c2', position: {x: 0, y: 0}, data: {}},
        {id: 'c2', parentId: 'c1', position: {x: 0, y: 0}, data: {}},
      ],
      edges: [],
      viewport: {x: 0, y: 0, zoom: 1},
    });
    expect(res.valid).toBe(false);
    expect(res.errors.map((e) => [e.code, e.path])).toEqual([
      ['NODE_MISSING_PARENT', '/nodes/0/parentId'],
      ['NODE_CYCLIC_PARENT', '/nodes/1/parentId'],
      ['NODE_CYCLIC_PARENT', '/nodes/2/parentId'],
      ['NODE_CYCLIC_PARENT', '/nodes/3/parentId'],
    ]);
  });

  test('validates custom nodeTypes, edgeTypes, and custom element tag patterns', () => {
    const unknown = validateFlow({
      nodes: [{id: '1', type: 'prompt', position: {x: 0, y: 0}, data: {}}],
      edges: [{id: 'e1', source: '1', target: '1', type: 'custom-curve'}],
      viewport: {x: 0, y: 0, zoom: 1},
    });
    expect(unknown.valid).toBe(false);
    expect(unknown.errors.map((e) => [e.code, e.path])).toEqual([
      ['NODE_UNKNOWN_TYPE', '/nodes/0/type'],
      ['EDGE_UNKNOWN_TYPE', '/edges/0/type'],
    ]);

    const registered = validateFlow(
      {
        nodes: [{id: '1', type: 'prompt', position: {x: 0, y: 0}, data: {}}],
        edges: [{id: 'e1', source: '1', target: '1', type: 'custom-curve'}],
        viewport: {x: 0, y: 0, zoom: 1},
      },
      {
        nodeTypes: {prompt: 'lit-gemini-prompt-node'},
        edgeTypes: ['custom-curve'],
      },
    );
    expect(registered.valid).toBe(true);

    const badTag = validateFlow(
      {
        nodes: [{id: '1', type: 'bad', position: {x: 0, y: 0}, data: {}}],
        edges: [
          {
            id: 'e1',
            source: '1',
            target: '1',
            label: {tag: 'div'},
          },
        ],
        viewport: {x: 0, y: 0, zoom: 1},
      },
      {nodeTypes: {bad: 'div'}},
    );
    expect(badTag.valid).toBe(false);
    expect(badTag.errors.map((e) => e.code)).toContain('NODE_TYPE_INVALID_TAG');
    expect(badTag.errors.map((e) => e.code)).toContain('NODE_INVALID_TAG');
    expect(badTag.errors.map((e) => e.code)).toContain(
      'EDGE_INVALID_LABEL_TAG',
    );
  });

  test('catches disallowed style properties and unsafe CSS values on nodes and edges', () => {
    const res = validateFlow({
      nodes: [
        {
          id: '1',
          position: {x: 0, y: 0},
          data: {},
          style: {
            position: 'fixed',
            background: 'url(https://evil.example/a.png)',
            color: '#111; behavior: url(x)',
          },
        },
      ],
      edges: [
        {
          id: 'e1',
          source: '1',
          target: '1',
          style: {
            fill: 'red',
            stroke: 'expression(alert(1))',
          },
        },
      ],
      viewport: {x: 0, y: 0, zoom: 1},
    });
    expect(res.valid).toBe(false);
    expect(res.errors.map((e) => [e.code, e.path])).toEqual([
      ['NODE_DISALLOWED_STYLE_PROP', '/nodes/0/style/position'],
      ['NODE_UNSAFE_CSS_VALUE', '/nodes/0/style/background'],
      ['NODE_UNSAFE_CSS_VALUE', '/nodes/0/style/color'],
      ['EDGE_DISALLOWED_STYLE_PROP', '/edges/0/style/fill'],
      ['EDGE_UNSAFE_CSS_VALUE', '/edges/0/style/stroke'],
    ]);
  });

  test('validates handle IDs when node.handles or options.handles are supplied', () => {
    const res = validateFlow(
      {
        nodes: [
          {
            id: 'a',
            position: {x: 0, y: 0},
            data: {},
            handles: [{id: 'out-1', type: 'source'}],
          },
          {id: 'b', position: {x: 100, y: 0}, data: {}},
        ],
        edges: [
          {
            id: 'e1',
            source: 'a',
            sourceHandle: 'wrong-out',
            target: 'b',
            targetHandle: 'wrong-in',
          },
        ],
        viewport: {x: 0, y: 0, zoom: 1},
      },
      {
        handles: {
          b: [{id: 'in-1', type: 'target'}],
        },
      },
    );
    expect(res.valid).toBe(false);
    expect(res.errors.map((e) => [e.code, e.path])).toEqual([
      ['EDGE_MISSING_SOURCE_HANDLE', '/edges/0/sourceHandle'],
      ['EDGE_MISSING_TARGET_HANDLE', '/edges/0/targetHandle'],
    ]);
  });

  test('treats non-built-in marker types as warnings unless strict mode is enabled', () => {
    const snapshot = {
      nodes: [{id: '1', position: {x: 0, y: 0}, data: {}}],
      edges: [{id: 'e1', source: '1', target: '1', markerEnd: 'custom-arrow'}],
      viewport: {x: 0, y: 0, zoom: 1},
    };
    const nonStrict = validateFlow(snapshot);
    expect(nonStrict.valid).toBe(true);
    expect(nonStrict.warnings).toHaveLength(1);
    expect(nonStrict.warnings[0]).toMatchObject({
      code: 'EDGE_UNKNOWN_MARKER_TYPE',
      path: '/edges/0/markerEnd',
      severity: 'warning',
    });

    const strict = validateFlow(snapshot, {strict: true});
    expect(strict.valid).toBe(false);
    expect(strict.warnings).toHaveLength(1);
  });

  test('built dist/validate.js imports and executes cleanly in plain Node.js', () => {
    const distValidatePath = path.resolve(process.cwd(), 'dist/validate.js');
    if (!fs.existsSync(distValidatePath)) {
      return;
    }
    const output = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import {validateFlow} from ${JSON.stringify(distValidatePath)}; console.log(JSON.stringify(validateFlow({nodes:[{id:'1',position:{x:0,y:0},data:{}}],edges:[],viewport:{x:0,y:0,zoom:1}})));`,
      ],
      {encoding: 'utf8'},
    );
    expect(JSON.parse(output)).toEqual({
      valid: true,
      errors: [],
      warnings: [],
    });
  });
});
