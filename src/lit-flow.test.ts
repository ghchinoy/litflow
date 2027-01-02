import {
  expect,
  test,
  describe,
  beforeAll,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import {LitElement, html, render, svg, type TemplateResult} from 'lit';
import {LIT_GEMINI_NODE_STYLES} from './lit-gemini-styles';
import {
  getIncomers,
  getOutgoers,
  getConnectedEdges,
  getNodesBounds,
  getViewportForBounds,
  addEdge,
  reconnectEdge,
  BaseEdge,
  renderBaseEdge,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
  type NodePointerEventDetail,
  type EdgePointerEventDetail,
  type PanePointerEventDetail,
  type LayoutAdapter,
  type LayoutContext,
  type LayoutOptions,
  type LayoutResult,
  PanOnScrollMode,
  type CoordinateExtent,
  FlowDiagnostics,
  FLOW_ERROR_MESSAGES,
  type FlowErrorDetail,
  LitFlowCustomNodeBase,
} from './index';
import {LitFlow} from './lit-flow';
import {LitNode} from './lit-node';
import {LitNodeResizer} from './lit-node-resizer';
import {LitBackground} from './lit-background';
import {LitPanel} from './lit-panel';
import {LitControls} from './lit-controls';
import {LitMinimap} from './lit-minimap';
import {LitNodeToolbar} from './lit-node-toolbar';
import {LitEdge} from './lit-edge';
import './lit-chiclet';
import './lit-sidebar';
import './lit-schema-node';
import './nodes/gemini';
import {createInitialState} from './store';
import {m3Tokens} from './theme';
import {
  Position,
  infiniteExtent,
  getNodeToolbarTransform,
  type EdgeBase,
  type NodeBase,
} from '@xyflow/system';
import {applyEdgeChanges, applyNodeChanges, type NodeChange} from './index';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  document.body.innerHTML = '';
});

async function fixture<T extends HTMLElement>(
  template: TemplateResult,
): Promise<T> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  render(template, container);
  const el = container.firstElementChild as T & {
    updateComplete?: Promise<boolean>;
  };
  if (el?.updateComplete) {
    await el.updateComplete;
  }
  return el;
}

describe('store', () => {
  test('creates initial state with expected defaults', () => {
    const state = createInitialState();
    expect(state.nodes.get()).toEqual([]);
    expect(state.edges.get()).toEqual([]);
    expect(state.transform.get()).toEqual([0, 0, 1]);
    expect(state.nodesDraggable).toBe(true);
    expect(state.nodeExtent).toEqual(infiniteExtent);
    expect(state.translateExtent).toEqual(infiniteExtent);
    expect(state.connectionInProgress.get()).toBeNull();
  });
});

describe('LitFlow', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('is defined and respects boolean attribute converters', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        show-controls="false"
        show-minimap="false"
        show-grid="false"
        pan-on-drag="false"
        nodes-draggable="false"
      ></lit-flow>
    `);

    expect(flow).toBeInstanceOf(LitFlow);
    expect(flow.showControls).toBe(false);
    expect(flow.showMinimap).toBe(false);
    expect(flow.showGrid).toBe(false);
    expect(flow.panOnDrag).toBe(false);
    expect(flow.nodesDraggable).toBe(false);
  });

  test('renders nodes and emits change events', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const onChange = vi.fn();
    flow.addEventListener('change', onChange);

    flow.nodes = [
      {id: '1', type: 'input', position: {x: 10, y: 20}, data: {label: 'One'}},
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 40},
        data: {label: 'Two'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    expect(onChange).toHaveBeenCalled();
    const renderedNodes = flow.shadowRoot?.querySelectorAll('.xyflow__node');
    expect(renderedNodes?.length).toBe(2);
    const renderedEdges = flow.shadowRoot?.querySelectorAll('.xyflow__edge');
    expect(renderedEdges?.length).toBe(1);
    const edgePath = flow.shadowRoot?.querySelector(
      '.xyflow__edge-path',
    ) as SVGPathElement | null;
    expect(edgePath?.getAttribute('stroke')).toContain(
      '--lit-flow-edge-stroke',
    );
  });

  test('separates inline style properties from width and height cleanly', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'styled',
        position: {x: 50, y: 60},
        data: {label: 'Styled'},
        style: {backgroundColor: 'rgb(255, 0, 0)'},
        width: 240,
        height: 120,
      } as any,
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="styled"]',
    ) as HTMLElement | null;
    expect(nodeEl).not.toBeNull();
    expect(nodeEl?.style.backgroundColor).toBe('rgb(255, 0, 0)');
    expect(nodeEl?.style.width).toBe('240px');
    expect(nodeEl?.style.height).toBe('120px');
  });

  test('projects screen coordinates to canvas space', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    (flow as any)._state.transform.set([100, 50, 2]);
    const projected = flow.project({x: 300, y: 250});
    expect(projected).toEqual({x: 100, y: 100});
  });

  test('isolates downstream, upstream, and bidirectional subgraphs', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: 'b', position: {x: 100, y: 0}, data: {label: 'B'}},
      {id: 'c', position: {x: 200, y: 0}, data: {label: 'C'}},
      {id: 'd', position: {x: 300, y: 0}, data: {label: 'D'}},
    ];
    flow.edges = [
      {id: 'e1', source: 'a', target: 'b'},
      {id: 'e2', source: 'b', target: 'c'},
    ];

    flow.isolateSubgraph('b', 'downstream');
    expect(flow.nodes.filter((n) => !n.hidden).map((n) => n.id)).toEqual([
      'b',
      'c',
    ]);

    flow.isolateSubgraph('b', 'upstream');
    expect(flow.nodes.filter((n) => !n.hidden).map((n) => n.id)).toEqual([
      'a',
      'b',
    ]);

    flow.isolateSubgraph('b', 'both');
    expect(flow.nodes.filter((n) => !n.hidden).map((n) => n.id)).toEqual([
      'a',
      'b',
      'c',
    ]);

    flow.clearIsolation();
    expect(flow.nodes.every((n) => !n.hidden)).toBe(true);
    expect(flow.edges.every((e) => !e.hidden)).toBe(true);
  });

  test('computes non-overlapping positions across hierarchical, organic, and tree layouts', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const baseNodes = [
      {
        id: 'root',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Root'},
      },
      {
        id: 'child1',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Child 1'},
      },
      {
        id: 'child2',
        type: 'output',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Child 2'},
      },
    ];
    const baseEdges = [
      {id: 'e1', source: 'root', target: 'child1'},
      {id: 'e2', source: 'root', target: 'child2'},
    ];

    for (const strategy of ['hierarchical', 'organic', 'tree'] as const) {
      flow.layoutStrategy = strategy;
      const laidOut = await (flow as any)._performLayout(baseNodes, baseEdges);
      expect(laidOut).toHaveLength(3);
      const uniqueCoords = new Set(
        laidOut.map(
          (n: any) => `${Math.round(n.position.x)},${Math.round(n.position.y)}`,
        ),
      );
      expect(uniqueCoords.size).toBe(3);
    }
  });

  test('lays out tree graphs in both TB and LR directions', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.layoutStrategy = 'tree';
    const nodes = [
      {
        id: 'root',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Root'},
      },
      {
        id: 'child1',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Child 1'},
      },
      {
        id: 'child2',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Child 2'},
      },
      {
        id: 'grandchild',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Grandchild'},
      },
    ];
    const edges = [
      {id: 'e1', source: 'root', target: 'child1'},
      {id: 'e2', source: 'root', target: 'child2'},
      {id: 'e3', source: 'child1', target: 'grandchild'},
    ];

    flow.layoutDirection = 'TB';
    const tb = await (flow as any)._performLayout(nodes, edges);
    const tbById = new Map<string, any>(tb.map((n: any) => [n.id, n.position]));
    expect(tbById.get('root').y).toBeLessThan(tbById.get('child1').y);
    expect(tbById.get('child1').y).toBe(tbById.get('child2').y);
    expect(tbById.get('child1').x).not.toBe(tbById.get('child2').x);
    expect(tbById.get('child1').y).toBeLessThan(tbById.get('grandchild').y);

    flow.layoutDirection = 'LR';
    const lr = await (flow as any)._performLayout(nodes, edges);
    const lrById = new Map<string, any>(lr.map((n: any) => [n.id, n.position]));
    expect(lrById.get('root').x).toBeLessThan(lrById.get('child1').x);
    expect(lrById.get('child1').x).toBe(lrById.get('child2').x);
    expect(lrById.get('child1').y).not.toBe(lrById.get('child2').y);
    expect(lrById.get('child1').x).toBeLessThan(lrById.get('grandchild').x);
  });

  test('preserves first-edge precedence for duplicate incoming edges in tree layout', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.layoutStrategy = 'tree';
    flow.layoutDirection = 'TB';
    const nodes = [
      {
        id: 'root',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Root'},
      },
      {
        id: 'branchA',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Branch A'},
      },
      {
        id: 'branchB',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Branch B'},
      },
      {
        id: 'leaf',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'Leaf'},
      },
    ];
    const singleParentEdges = [
      {id: 'e1', source: 'root', target: 'branchA'},
      {id: 'e2', source: 'root', target: 'branchB'},
      {id: 'e3', source: 'branchA', target: 'leaf'},
    ];
    const duplicateTargetEdges = [
      ...singleParentEdges,
      {id: 'e4', source: 'branchB', target: 'leaf'},
    ];

    const expected = await (flow as any)._performLayout(
      nodes,
      singleParentEdges,
    );
    const actual = await (flow as any)._performLayout(
      nodes,
      duplicateTargetEdges,
    );

    expect(actual.map((n: any) => ({id: n.id, position: n.position}))).toEqual(
      expected.map((n: any) => ({id: n.id, position: n.position})),
    );
    const byId = new Map<string, any>(
      actual.map((n: any) => [n.id, n.position]),
    );
    expect(byId.get('leaf').x).toBe(byId.get('branchA').x);
    expect(byId.get('leaf').y).toBeGreaterThan(byId.get('branchA').y);
  });

  test('falls back to hierarchical layout when tree stratification detects a cycle', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const nodes = [
      {
        id: 'a',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'A'},
      },
      {
        id: 'b',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'B'},
      },
      {
        id: 'c',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'C'},
      },
    ];
    const cyclicEdges = [
      {id: 'e1', source: 'a', target: 'b'},
      {id: 'e2', source: 'b', target: 'c'},
      {id: 'e3', source: 'c', target: 'a'},
    ];

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      flow.layoutStrategy = 'tree';
      const fallbackResult = await (flow as any)._performLayout(
        nodes,
        cyclicEdges,
      );

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Tree layout failed'),
        expect.anything(),
      );

      flow.layoutStrategy = 'hierarchical';
      const hierarchicalResult = await (flow as any)._performLayout(
        nodes,
        cyclicEdges,
      );

      expect(
        fallbackResult.map((n: any) => ({id: n.id, position: n.position})),
      ).toEqual(
        hierarchicalResult.map((n: any) => ({id: n.id, position: n.position})),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  test('handles Delete and Arrow key shortcuts on selected nodes', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        selected: true,
        data: {label: 'One'},
      },
      {id: '2', position: {x: 100, y: 20}, data: {label: 'Two'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(flow.nodes[0].position.x).toBe(20);

    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Delete', bubbles: true}),
    );
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);
    expect(flow.edges).toEqual([]);
  });

  test('discovers declarative lit-node children with only one root hidden slot (no per-node slots)', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow>
        <lit-node
          id="1"
          type="input"
          label="Start"
          position-x="0"
          position-y="0"
        ></lit-node>
        <lit-node
          id="2"
          type="output"
          label="Finish"
          position-x="200"
          position-y="0"
        ></lit-node>
      </lit-flow>
    `);
    await flow.updateComplete;

    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
    const renderedNodes = Array.from(
      flow.shadowRoot?.querySelectorAll('.xyflow__node') || [],
    );
    expect(renderedNodes).toHaveLength(2);

    // Light-DOM <lit-node> must render zero <slot> elements to prevent quadratic
    // slot reassignment and child leakage across large graphs.
    const allSlots = Array.from(
      flow.shadowRoot?.querySelectorAll<HTMLSlotElement>('slot:not([name])') ||
        [],
    );
    expect(allSlots).toHaveLength(1);
    expect(allSlots[0].closest('.xyflow__node')).toBeNull();
    expect(allSlots[0].style.display).toBe('none');
  });

  test('validates nodeTypes tag names and sanitizes node inline styles against CSS/HTML injection', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodeTypes = Object.create({toString: 'script'});
    flow.nodeTypes.bad = 'div data-injected="1"';
    flow.nodeTypes.missingHyphen = 'div';

    flow.nodes = [
      {
        id: '1',
        type: 'bad',
        position: {x: 0, y: 0},
        data: {label: 'InjectedTag'},
        style: {
          background: 'url(https://evil.example/a.png); color: red',
          backgroundColor: 'rgb(10, 20, 30)',
        },
        width: 180,
      } as any,
      {
        id: '2',
        type: 'toString',
        position: {x: 200, y: 0},
        data: {label: 'ProtoLookup'},
      },
    ];
    await flow.updateComplete;

    const n1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement | null;
    const n2 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="2"]',
    ) as HTMLElement | null;

    expect(n1?.tagName.toLowerCase()).toBe('lit-node');
    expect(n2?.tagName.toLowerCase()).toBe('lit-node');
    expect(n1?.hasAttribute('data-injected')).toBe(false);
    expect(n1?.style.backgroundColor).toBe('rgb(10, 20, 30)');
    expect(n1?.getAttribute('style') || '').not.toContain('evil.example');
    expect(n1?.style.width).toBe('180px');
  });

  test('blocks CSS resource-loading functions and comments in node.style while preserving benign backgrounds', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'unsafe-image-set',
        position: {x: 0, y: 0},
        data: {label: 'ImageSet'},
        style: {background: 'image-set("https://example.com/px.png" 1x)'},
      },
      {
        id: 'unsafe-webkit-image-set',
        position: {x: 0, y: 40},
        data: {label: 'WebkitImageSet'},
        style: {
          background: '-webkit-image-set("https://example.com/px.png" 1x)',
        },
      },
      {
        id: 'unsafe-image-set-case-ws',
        position: {x: 0, y: 80},
        data: {label: 'ImageSetCaseWhitespace'},
        style: {background: 'IMAGE-SET ("https://example.com/px.png" 1x)'},
      },
      {
        id: 'unsafe-image',
        position: {x: 0, y: 120},
        data: {label: 'ImageFn'},
        style: {background: 'image("https://example.com/px.png")'},
      },
      {
        id: 'unsafe-src',
        position: {x: 0, y: 160},
        data: {label: 'SrcFn'},
        style: {background: 'src("https://example.com/px.png")'},
      },
      {
        id: 'unsafe-cross-fade',
        position: {x: 0, y: 200},
        data: {label: 'CrossFade'},
        style: {
          background: 'cross-fade("https://example.com/px.png", #fff)',
        },
      },
      {
        id: 'unsafe-url',
        position: {x: 0, y: 240},
        data: {label: 'UrlFn'},
        style: {background: 'url("https://example.com/px.png")'},
      },
      {
        id: 'unsafe-comment',
        position: {x: 0, y: 280},
        data: {label: 'CssComment'},
        style: {background: 'ur/**/l("https://example.com/px.png")'},
      },
      {
        id: 'safe-hex',
        position: {x: 200, y: 0},
        data: {label: 'SafeHex'},
        style: {background: '#fff'},
      },
      {
        id: 'safe-rgb',
        position: {x: 200, y: 40},
        data: {label: 'SafeRgb'},
        style: {background: 'rgb(10, 20, 30)'},
      },
      {
        id: 'safe-gradient',
        position: {x: 200, y: 80},
        data: {label: 'SafeGradient'},
        style: {background: 'linear-gradient(90deg, #fff, #eee)'},
      },
    ] as any;
    await flow.updateComplete;

    const unsafeIds = [
      'unsafe-image-set',
      'unsafe-webkit-image-set',
      'unsafe-image-set-case-ws',
      'unsafe-image',
      'unsafe-src',
      'unsafe-cross-fade',
      'unsafe-url',
      'unsafe-comment',
    ];
    for (const id of unsafeIds) {
      const el = flow.shadowRoot?.querySelector(
        `.xyflow__node[data-id="${id}"]`,
      ) as HTMLElement | null;
      expect(el).not.toBeNull();
      const styleAttr = el?.getAttribute('style') || '';
      expect(styleAttr).not.toContain('example.com');
      expect(styleAttr).not.toContain('background');
    }

    const safeHex = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="safe-hex"]',
    ) as HTMLElement | null;
    const safeRgb = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="safe-rgb"]',
    ) as HTMLElement | null;
    const safeGradient = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="safe-gradient"]',
    ) as HTMLElement | null;

    expect(safeHex?.getAttribute('style') || '').toContain(
      'rgb(255, 255, 255)',
    );
    expect(safeRgb?.getAttribute('style') || '').toContain('rgb(10, 20, 30)');
    expect(safeGradient?.getAttribute('style') || '').toContain(
      'linear-gradient(90deg, rgb(255, 255, 255), rgb(238, 238, 238))',
    );
  });

  test('bidirectional isolateSubgraph excludes unrelated sibling branches', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: 'b', position: {x: 150, y: 0}, data: {label: 'B'}},
      {id: 'c', position: {x: 150, y: 120}, data: {label: 'C'}},
      {id: 'd', position: {x: 300, y: 0}, data: {label: 'D'}},
    ];
    flow.edges = [
      {id: 'e1', source: 'a', target: 'b'},
      {id: 'e2', source: 'a', target: 'c'},
      {id: 'e3', source: 'b', target: 'd'},
    ];

    flow.isolateSubgraph('b', 'both');
    expect(flow.nodes.filter((n) => !n.hidden).map((n) => n.id)).toEqual([
      'a',
      'b',
      'd',
    ]);
  });
});

describe('LitNode and LitControls', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('LitNode renders orientation-aware handles and conditional toolbar/resizer', async () => {
    const node = await fixture<LitNode>(html`
      <lit-node
        data-id="n1"
        label="Demo"
        orientation="horizontal"
        resizable
      ></lit-node>
    `);

    expect(node.querySelector('.node-toolbar-container')).toBeNull();
    expect(node.querySelector('.resize-handle')).toBeNull();
    expect(
      node
        .querySelector('lit-handle[type="source"]')
        ?.getAttribute('data-handlepos'),
    ).toBe('right');
    expect(
      node
        .querySelector('lit-handle[type="target"]')
        ?.getAttribute('data-handlepos'),
    ).toBe('left');

    node.selected = true;
    await node.updateComplete;
    expect(node.querySelector('.resize-handle')).not.toBeNull();
    expect(node.querySelectorAll('slot')).toHaveLength(0);

    const headlineSpan = node.querySelector(
      '.headline span',
    ) as HTMLElement | null;
    expect(headlineSpan?.style.whiteSpace).toBe('pre-line');
    expect(headlineSpan?.textContent).toBe('Demo');
  });

  test('LitControls exposes accessible buttons, live zoom readout, mode toggle, and lock toggle', async () => {
    const state = createInitialState();
    const scaleTo = vi.fn();
    const controls = await fixture<LitControls>(
      html`<lit-controls
        .transformSignal="${state.transform}"
        .panZoom="${{scaleTo, scaleBy: vi.fn()} as any}"
      ></lit-controls>`,
    );
    const buttons = controls.shadowRoot?.querySelectorAll('button');
    expect(buttons?.length).toBe(11);
    buttons?.forEach((btn) => {
      expect(btn.getAttribute('type')).toBe('button');
      expect(btn.getAttribute('aria-label')).toBeTruthy();
    });

    // Live zoom readout bound to transform signal & resets to 100% on click
    const zoomBtn = controls.shadowRoot?.querySelector(
      'button.zoom-readout',
    ) as HTMLButtonElement;
    expect(zoomBtn.textContent?.trim()).toBe('100%');
    state.transform.set([0, 0, 1.5]);
    await controls.updateComplete;
    expect(zoomBtn.textContent?.trim()).toBe('150%');
    zoomBtn.click();
    expect(scaleTo).toHaveBeenCalledWith(1);

    // Fit view button
    const onFit = vi.fn();
    controls.addEventListener('fit-view', onFit);
    const fitBtn = controls.shadowRoot?.querySelector(
      'button[aria-label="Fit View"]',
    ) as HTMLButtonElement;
    fitBtn.click();
    expect(onFit).toHaveBeenCalledTimes(1);

    // Pan/select mode toggle
    const onModeChange = vi.fn();
    controls.addEventListener('selection-mode-change', onModeChange);
    const modeBtn = controls.shadowRoot?.querySelector(
      'button.mode-toggle',
    ) as HTMLButtonElement;
    expect(modeBtn.getAttribute('aria-pressed')).toBe('false');
    modeBtn.click();
    await controls.updateComplete;
    expect(modeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(onModeChange).toHaveBeenCalledTimes(1);
    expect(onModeChange.mock.calls[0][0].detail).toEqual({
      selectionMode: 'select',
    });

    // Interactivity lock toggle
    const onLockChange = vi.fn();
    controls.addEventListener('toggle-lock', onLockChange);
    const lockBtn = controls.shadowRoot?.querySelector(
      'button.lock-toggle',
    ) as HTMLButtonElement;
    expect(lockBtn.getAttribute('aria-pressed')).toBe('false');
    lockBtn.click();
    await controls.updateComplete;
    expect(lockBtn.getAttribute('aria-pressed')).toBe('true');
    expect(onLockChange).toHaveBeenCalledTimes(1);
    expect(onLockChange.mock.calls[0][0].detail).toEqual({locked: true});
  });
});

describe('applyNodeChanges, applyEdgeChanges, snapToGrid, and selection', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('applyNodeChanges applies add, position, dimensions, select, replace, and remove', () => {
    const initial: NodeBase[] = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 100, y: 0}, data: {label: 'Two'}},
    ];

    const updated = applyNodeChanges(
      [
        {id: '1', type: 'position', position: {x: 30, y: 45}, dragging: false},
        {
          id: '1',
          type: 'dimensions',
          dimensions: {width: 180, height: 64},
        },
        {id: '1', type: 'select', selected: true},
        {id: '2', type: 'remove'},
        {
          type: 'add',
          item: {id: '3', position: {x: 200, y: 100}, data: {label: 'Three'}},
        },
      ],
      initial,
    );

    expect(updated.map((n) => n.id)).toEqual(['1', '3']);
    expect(updated[0].position).toEqual({x: 30, y: 45});
    expect(updated[0].measured).toEqual({width: 180, height: 64});
    expect(updated[0].selected).toBe(true);
  });

  test('applyEdgeChanges applies select, replace, add, and remove', () => {
    const initial: EdgeBase[] = [
      {id: 'e1', source: '1', target: '2'},
      {id: 'e2', source: '2', target: '3'},
    ];

    const updated = applyEdgeChanges(
      [
        {id: 'e1', type: 'select', selected: true},
        {id: 'e2', type: 'remove'},
        {type: 'add', item: {id: 'e3', source: '1', target: '3'}},
      ],
      initial,
    );

    expect(updated.map((e) => e.id)).toEqual(['e1', 'e3']);
    expect(updated[0].selected).toBe(true);
  });

  test('applyNodeChanges and applyEdgeChanges return original array reference when changes are empty', () => {
    const nodes: NodeBase[] = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
    ];
    const edges: EdgeBase[] = [{id: 'e1', source: '1', target: '2'}];

    expect(applyNodeChanges([], nodes)).toBe(nodes);
    expect(applyEdgeChanges([], edges)).toBe(edges);
  });

  test('applyNodeChanges and applyEdgeChanges preserve references of unchanged items', () => {
    const node1: NodeBase = {
      id: '1',
      position: {x: 0, y: 0},
      data: {label: 'One'},
    };
    const node2: NodeBase = {
      id: '2',
      position: {x: 100, y: 0},
      data: {label: 'Two'},
    };
    const updatedNodes = applyNodeChanges(
      [{id: '1', type: 'select', selected: true}],
      [node1, node2],
    );
    expect(updatedNodes[0]).not.toBe(node1);
    expect(updatedNodes[0].selected).toBe(true);
    expect(node1.selected).toBeUndefined();
    expect(updatedNodes[1]).toBe(node2);

    const edge1: EdgeBase = {id: 'e1', source: '1', target: '2'};
    const edge2: EdgeBase = {id: 'e2', source: '2', target: '3'};
    const updatedEdges = applyEdgeChanges(
      [{id: 'e1', type: 'select', selected: true}],
      [edge1, edge2],
    );
    expect(updatedEdges[0]).not.toBe(edge1);
    expect(updatedEdges[0].selected).toBe(true);
    expect(edge1.selected).toBeUndefined();
    expect(updatedEdges[1]).toBe(edge2);
  });

  test('applyNodeChanges and applyEdgeChanges apply follow-up edits after replace and short-circuit after remove', () => {
    const nodes: NodeBase[] = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 100, y: 0}, data: {label: 'Two'}},
    ];
    const replacedNode: NodeBase = {
      id: '1',
      position: {x: 10, y: 20},
      data: {label: 'Replaced'},
    };
    const updatedNodes = applyNodeChanges(
      [
        {id: '1', type: 'replace', item: replacedNode},
        {id: '1', type: 'select', selected: true},
        {id: '1', type: 'position', position: {x: 50, y: 60}},
        {id: '2', type: 'remove'},
        {
          id: '2',
          type: 'replace',
          item: {id: '2', position: {x: 0, y: 0}, data: {label: 'Resurrected'}},
        },
        {id: '2', type: 'select', selected: true},
      ],
      nodes,
    );
    expect(updatedNodes).toHaveLength(1);
    expect(updatedNodes[0]).toEqual({
      id: '1',
      position: {x: 50, y: 60},
      data: {label: 'Replaced'},
      selected: true,
    });

    const edges: EdgeBase[] = [
      {id: 'e1', source: '1', target: '2'},
      {id: 'e2', source: '2', target: '3'},
    ];
    const replacedEdge: EdgeBase = {id: 'e1', source: '1', target: '4'};
    const updatedEdges = applyEdgeChanges(
      [
        {id: 'e1', type: 'replace', item: replacedEdge},
        {id: 'e1', type: 'select', selected: true},
        {id: 'e2', type: 'remove'},
        {
          id: 'e2',
          type: 'replace',
          item: {id: 'e2', source: '3', target: '4'},
        },
        {id: 'e2', type: 'select', selected: true},
      ],
      edges,
    );
    expect(updatedEdges).toHaveLength(1);
    expect(updatedEdges[0]).toEqual({
      id: 'e1',
      source: '1',
      target: '4',
      selected: true,
    });
  });

  test('applyNodeChanges and applyEdgeChanges splice indexed add changes and append invalid or omitted indices', () => {
    const nodes: NodeBase[] = [
      {id: 'n1', position: {x: 0, y: 0}, data: {}},
      {id: 'n2', position: {x: 10, y: 0}, data: {}},
    ];
    const updatedNodes = applyNodeChanges(
      [
        {
          type: 'add',
          index: 0,
          item: {id: 'n0', position: {x: 0, y: 0}, data: {}},
        },
        {
          type: 'add',
          index: 2,
          item: {id: 'nMid', position: {x: 5, y: 0}, data: {}},
        },
        {
          type: 'add',
          index: -1,
          item: {id: 'nNeg', position: {x: 20, y: 0}, data: {}},
        },
        {
          type: 'add',
          index: 99,
          item: {id: 'nOob', position: {x: 30, y: 0}, data: {}},
        },
        {
          type: 'add',
          item: {id: 'nEnd', position: {x: 40, y: 0}, data: {}},
        },
      ],
      nodes,
    );
    expect(updatedNodes.map((n) => n.id)).toEqual([
      'n0',
      'n1',
      'nMid',
      'n2',
      'nNeg',
      'nOob',
      'nEnd',
    ]);

    const edges: EdgeBase[] = [
      {id: 'e1', source: '1', target: '2'},
      {id: 'e2', source: '2', target: '3'},
    ];
    const updatedEdges = applyEdgeChanges(
      [
        {type: 'add', index: 0, item: {id: 'e0', source: '0', target: '1'}},
        {type: 'add', index: 2, item: {id: 'eMid', source: '1', target: '3'}},
        {type: 'add', index: -1, item: {id: 'eNeg', source: '3', target: '4'}},
        {type: 'add', index: 99, item: {id: 'eOob', source: '4', target: '5'}},
        {type: 'add', item: {id: 'eEnd', source: '5', target: '6'}},
      ],
      edges,
    );
    expect(updatedEdges.map((e) => e.id)).toEqual([
      'e0',
      'e1',
      'eMid',
      'e2',
      'eNeg',
      'eOob',
      'eEnd',
    ]);
  });

  test('applyNodeChanges handles optional position and dimensions flags independently', () => {
    const nodes: NodeBase[] = [
      {
        id: '1',
        position: {x: 10, y: 20},
        measured: {width: 100, height: 50},
        width: 100,
        height: 50,
        data: {},
      },
      {
        id: '2',
        position: {x: 30, y: 40},
        data: {},
      },
    ];

    const updated = applyNodeChanges(
      [
        {id: '1', type: 'position', dragging: true},
        {id: '1', type: 'dimensions', resizing: true},
        {id: '2', type: 'position', position: {x: 35, y: 45}},
        {
          id: '2',
          type: 'dimensions',
          dimensions: {width: 220, height: 90},
          resizing: false,
        },
      ],
      nodes,
    );

    expect(updated[0].position).toEqual({x: 10, y: 20});
    expect(updated[0].dragging).toBe(true);
    expect(updated[0].measured).toEqual({width: 100, height: 50});
    expect(updated[0].width).toBe(100);
    expect(updated[0].height).toBe(50);
    expect(updated[0].resizing).toBe(true);

    expect(updated[1].position).toEqual({x: 35, y: 45});
    expect(updated[1].dragging).toBeUndefined();
    expect(updated[1].measured).toEqual({width: 220, height: 90});
    expect(updated[1].width).toBe(220);
    expect(updated[1].height).toBe(90);
    expect(updated[1].resizing).toBe(false);
  });

  test('snapToGrid snaps keyboard arrow nudges to snapGrid increments', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow snap-to-grid></lit-flow>`,
    );
    flow.snapGrid = [20, 20];
    flow.nodes = [
      {
        id: '1',
        position: {x: 13, y: 17},
        selected: true,
        data: {label: 'Snap'},
      },
    ];
    await flow.updateComplete;

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}),
    );

    expect(flow.nodes[0].position.x % 20).toBe(0);
    expect(flow.nodes[0].position.y % 20).toBe(0);
  });

  test('clicking an edge selects it, emits selection-change, and renders animated class', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'B'}},
    ];
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2', animated: true} as any,
    ];
    await flow.updateComplete;

    const onSelection = vi.fn();
    flow.addEventListener('selection-change', onSelection);

    const edgePath = flow.shadowRoot?.querySelector('.xyflow__edge-path');
    expect(edgePath?.classList.contains('animated')).toBe(true);

    const hitPath = flow.shadowRoot?.querySelector(
      '.xyflow__edge-interaction',
    ) as SVGPathElement | null;
    expect(hitPath).not.toBeNull();
    hitPath?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(flow.edges[0].selected).toBe(true);
    expect(onSelection).toHaveBeenCalledTimes(1);
    expect(onSelection.mock.calls[0][0].detail.edges[0].id).toBe('e1-2');
  });

  test('single-selecting a node emits nodes-change before edges-change and clears selected edges', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: true, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, selected: false, data: {label: 'B'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', selected: true}];
    await flow.updateComplete;

    const events: Array<{type: string; detail: any}> = [];
    for (const type of ['nodes-change', 'edges-change', 'selection-change']) {
      flow.addEventListener(type, (e: Event) => {
        events.push({type, detail: (e as CustomEvent).detail});
      });
    }

    const node2El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="2"]',
    ) as HTMLElement | null;
    expect(node2El).not.toBeNull();
    node2El?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(events.map((e) => e.type)).toEqual([
      'nodes-change',
      'edges-change',
      'selection-change',
    ]);
    expect(events[0].detail.changes).toEqual([
      {id: '1', type: 'select', selected: false},
      {id: '2', type: 'select', selected: true},
    ]);
    expect(events[1].detail.changes).toEqual([
      {id: 'e1-2', type: 'select', selected: false},
    ]);
    expect(events[2].detail.nodes.map((n: NodeBase) => n.id)).toEqual(['2']);
    expect(events[2].detail.edges).toEqual([]);
  });

  test('single-selecting an edge emits edges-change before nodes-change and clears selected nodes', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: true, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, selected: false, data: {label: 'B'}},
    ];
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2', selected: false},
      {id: 'e2-1', source: '2', target: '1', selected: true},
    ];
    await flow.updateComplete;

    const events: Array<{type: string; detail: any}> = [];
    for (const type of ['nodes-change', 'edges-change', 'selection-change']) {
      flow.addEventListener(type, (e: Event) => {
        events.push({type, detail: (e as CustomEvent).detail});
      });
    }

    const edge1El = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"]',
    ) as SVGGElement | null;
    expect(edge1El).not.toBeNull();
    edge1El?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(events.map((e) => e.type)).toEqual([
      'edges-change',
      'nodes-change',
      'selection-change',
    ]);
    expect(events[0].detail.changes).toEqual([
      {id: 'e1-2', type: 'select', selected: true},
      {id: 'e2-1', type: 'select', selected: false},
    ]);
    expect(events[1].detail.changes).toEqual([
      {id: '1', type: 'select', selected: false},
    ]);
    expect(events[2].detail.nodes).toEqual([]);
    expect(events[2].detail.edges.map((e: EdgeBase) => e.id)).toEqual(['e1-2']);
  });

  test('multi-selecting toggles items without clearing the opposite collection', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: true, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, selected: false, data: {label: 'B'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', selected: true}];
    await flow.updateComplete;

    const events: string[] = [];
    for (const type of ['nodes-change', 'edges-change', 'selection-change']) {
      flow.addEventListener(type, () => events.push(type));
    }

    const node2El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="2"]',
    ) as HTMLElement | null;
    node2El?.dispatchEvent(
      new MouseEvent('click', {bubbles: true, shiftKey: true}),
    );
    await flow.updateComplete;

    expect(events).toEqual(['nodes-change', 'selection-change']);
    expect(flow.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual([
      '1',
      '2',
    ]);
    expect(flow.edges[0].selected).toBe(true);

    // Shift-clicking the selected edge toggles it off without clearing selected nodes
    events.length = 0;
    const edgeEl = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"]',
    ) as SVGGElement | null;
    expect(edgeEl).not.toBeNull();
    edgeEl?.dispatchEvent(
      new MouseEvent('click', {bubbles: true, shiftKey: true}),
    );
    await flow.updateComplete;

    expect(events).toEqual(['edges-change', 'selection-change']);
    expect(flow.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual([
      '1',
      '2',
    ]);
    expect(flow.edges[0].selected).toBe(false);
  });

  test('no-op single selection skips change and selection-change events', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: true, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, selected: false, data: {label: 'B'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', selected: false}];
    await flow.updateComplete;

    const onNodesChange = vi.fn();
    const onEdgesChange = vi.fn();
    const onSelectionChange = vi.fn();
    flow.addEventListener('nodes-change', onNodesChange);
    flow.addEventListener('edges-change', onEdgesChange);
    flow.addEventListener('selection-change', onSelectionChange);

    const node1El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement | null;
    node1El?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(onNodesChange).not.toHaveBeenCalled();
    expect(onEdgesChange).not.toHaveBeenCalled();
    expect(onSelectionChange).not.toHaveBeenCalled();

    // Now make the edge exclusively selected and click it again
    flow.nodes = flow.nodes.map((n) => ({...n, selected: false}));
    flow.edges = flow.edges.map((e) => ({...e, selected: true}));
    await flow.updateComplete;

    const edgeEl = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"]',
    ) as SVGGElement | null;
    expect(edgeEl).not.toBeNull();
    edgeEl?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(onNodesChange).not.toHaveBeenCalled();
    expect(onEdgesChange).not.toHaveBeenCalled();
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  test('reads secondary collection after emitting primary change event during single-select', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: false, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, selected: false, data: {label: 'B'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', selected: false}];
    await flow.updateComplete;

    const events: string[] = [];
    flow.addEventListener('nodes-change', () => {
      events.push('nodes-change');
      // Synchronous listener marks edge as selected while primary event fires
      flow.edges = flow.edges.map((e) => ({...e, selected: true}));
    });
    flow.addEventListener('edges-change', () => {
      events.push('edges-change');
    });
    flow.addEventListener('selection-change', () => {
      events.push('selection-change');
    });

    const node1El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement | null;
    node1El?.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(events).toEqual([
      'nodes-change',
      'edges-change',
      'selection-change',
    ]);
    expect(flow.nodes[0].selected).toBe(true);
    expect(flow.edges[0].selected).toBe(false);
  });

  test('converts interim connection line target from container pixels to flow space under pan/zoom', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    // Viewport transform: tx=200, ty=100, zoom=2
    (flow as any)._state.transform.set([200, 100, 2]);
    // Container pointer at (500, 300) corresponds to flow point ((500-200)/2, (300-100)/2) = (150, 100)
    (flow as any)._state.connectionInProgress.set({
      inProgress: true,
      isValid: null,
      from: {x: 50, y: 40},
      fromPosition: 'bottom',
      to: {x: 500, y: 300},
      toPosition: 'top',
    });
    await flow.updateComplete;

    const connPath = flow.shadowRoot?.querySelector(
      '.xyflow__connection-path',
    ) as SVGPathElement | null;
    expect(connPath).not.toBeNull();
    const d = connPath?.getAttribute('d') || '';
    // SVG path should start near (50,40) and end at flow coords (150,100), not raw (500,300)
    expect(d).toMatch(/M\s*50[,\s]+40/);
    expect(d).toMatch(/150[,\s]+100$/);
  });

  test('reflects color-mode attribute and keeps schema-node styles scoped without :host leaks', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow color-mode="dark"></lit-flow>`,
    );
    expect(flow.colorMode).toBe('dark');
    expect(flow.getAttribute('color-mode')).toBe('dark');

    flow.nodeTypes = {...flow.nodeTypes, schema: 'lit-schema-node'};
    flow.nodes = [
      {
        id: 's1',
        type: 'schema',
        position: {x: 0, y: 0},
        data: {label: 'Schema'},
      },
    ];
    await flow.updateComplete;

    expect(
      flow.shadowRoot?.querySelectorAll('lit-schema-node style').length,
    ).toBe(0);

    const shadowRoot = flow.shadowRoot!;
    const adoptedSchemaCss = Array.isArray(shadowRoot.adoptedStyleSheets)
      ? shadowRoot.adoptedStyleSheets
          .map((sheet) =>
            Array.from(sheet.cssRules ?? [])
              .map((rule) => rule.cssText)
              .join('\n'),
          )
          .filter((css) => css.includes('lit-schema-node'))
      : [];
    const fallbackSchemaCss = Array.from(
      shadowRoot.querySelectorAll('style[data-lit-schema-node-styles]'),
    ).map((el) => el.textContent || '');
    const sharedSchemaStyles = [...adoptedSchemaCss, ...fallbackSchemaCss];

    expect(sharedSchemaStyles).toHaveLength(1);
    expect(sharedSchemaStyles[0]).toContain('lit-schema-node .node-container');
    expect(sharedSchemaStyles[0]).not.toContain(':host');
  });

  test('fitView respects configurable minZoom, maxZoom, fitViewPadding, fitViewDuration, and options object', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        min-zoom="0.1"
        max-zoom="3"
        fit-view-padding="20"
        fit-view-duration="0"
        fit-view-max-zoom="1.5"
      ></lit-flow>
    `);

    expect(flow.minZoom).toBe(0.1);
    expect(flow.maxZoom).toBe(3);
    expect(flow.fitViewPadding).toBe(20);
    expect(flow.fitViewDuration).toBe(0);
    expect(flow.fitViewMaxZoom).toBe(1.5);

    Object.defineProperty(flow, 'offsetWidth', {
      value: 600,
      configurable: true,
    });
    Object.defineProperty(flow, 'offsetHeight', {
      value: 400,
      configurable: true,
    });

    const setViewport = vi.fn().mockResolvedValue(true);
    const setScaleExtent = vi.fn();
    (flow as any)._panZoom = {setViewport, setScaleExtent, destroy: vi.fn()};

    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 50},
        data: {label: 'Small'},
      },
    ];
    await flow.updateComplete;

    // Declarative attributes: max zoom 1.5, duration 0
    await flow.fitView();
    expect(setViewport).toHaveBeenLastCalledWith(
      expect.objectContaining({zoom: 1.5}),
      {duration: 0},
    );

    // Imperative FitViewOptions override
    await flow.fitView({maxZoom: 0.75, duration: 150, padding: 40});
    expect(setViewport).toHaveBeenLastCalledWith(
      expect.objectContaining({zoom: 0.75}),
      {duration: 150},
    );

    // Updating minZoom/maxZoom syncs scale extent dynamically
    flow.maxZoom = 4;
    await flow.updateComplete;
    expect(setScaleExtent).toHaveBeenCalledWith([0.1, 4]);
  });

  test('supports keyboard ARIA selection, click-to-connect handles, and Shadow DOM input isolation', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        type: 'input',
        position: {x: 0, y: 0},
        data: {label: 'Alpha'},
      },
      {
        id: 'n2',
        type: 'output',
        position: {x: 200, y: 0},
        data: {label: 'Beta'},
      },
      {
        id: 'n3',
        type: 'output',
        position: {x: 200, y: 120},
        data: {label: 'Gamma'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2', label: 'Flow'}];
    await flow.updateComplete;

    const node1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    expect(node1.getAttribute('tabindex')).toBe('0');
    expect(node1.getAttribute('role')).toBe('group');
    expect(node1.getAttribute('aria-label')).toBe('Node Alpha');

    node1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);
    expect(
      flow.shadowRoot?.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Selected 1 node');

    const edgeEl = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"]',
    ) as SVGGElement;
    expect(edgeEl.getAttribute('tabindex')).toBe('0');
    expect(edgeEl.getAttribute('aria-label')).toBe('Edge Flow');
    edgeEl.dispatchEvent(
      new KeyboardEvent('keydown', {key: ' ', bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.edges[0].selected).toBe(true);

    // Click-to-connect / keyboard-activate source on n1 then target handle on n3
    const sourceHandle = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"] lit-handle[type="source"]',
    ) as HTMLElement;
    const targetHandle = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n3"] lit-handle[type="target"]',
    ) as HTMLElement;
    expect(sourceHandle.getAttribute('tabindex')).toBe('0');
    expect(sourceHandle.getAttribute('role')).toBe('button');

    sourceHandle.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    expect(sourceHandle.classList.contains('pending-connect')).toBe(true);

    targetHandle.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    await flow.updateComplete;
    expect(sourceHandle.classList.contains('pending-connect')).toBe(false);
    expect(flow.edges).toHaveLength(2);
  });

  test('ignores Delete shortcut when typing inside Shadow DOM prompt textarea', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodeTypes = {'gemini-prompt': 'lit-gemini-prompt-node'};
    flow.nodes = [
      {
        id: 'gp1',
        type: 'gemini-prompt',
        position: {x: 0, y: 0},
        selected: true,
        data: {label: 'Prompt'},
      },
    ];
    await flow.updateComplete;

    const promptNode = flow.shadowRoot?.querySelector(
      'lit-gemini-prompt-node',
    ) as any;
    await promptNode?.updateComplete;
    const textarea = (promptNode?.shadowRoot || promptNode)?.querySelector(
      'textarea',
    ) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    expect(textarea.getAttribute('aria-label')).toBe('Gemini prompt');

    textarea.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Delete',
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;
    expect(flow.nodes).toHaveLength(1);
  });

  test('ignores click selection when clicking nested inputs or buttons inside a node', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodeTypes = {'gemini-prompt': 'lit-gemini-prompt-node'};
    flow.nodes = [
      {
        id: 'gp1',
        type: 'gemini-prompt',
        position: {x: 0, y: 0},
        selected: false,
        data: {label: 'Prompt'},
      },
    ];
    await flow.updateComplete;

    const promptNode = flow.shadowRoot?.querySelector(
      'lit-gemini-prompt-node',
    ) as any;
    await promptNode?.updateComplete;
    const textarea = (promptNode?.shadowRoot || promptNode)?.querySelector(
      'textarea',
    ) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();

    textarea.dispatchEvent(
      new MouseEvent('click', {bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(false);

    promptNode.dispatchEvent(
      new MouseEvent('click', {bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);
  });

  test('aligns node aria-describedby and edge aria-pressed without invalid aria-selected', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        type: 'default',
        position: {x: 0, y: 0},
        data: {label: 'Alpha'},
      },
      {
        id: 'n2',
        type: 'default',
        position: {x: 200, y: 0},
        data: {label: 'Beta'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2', label: 'Flow'}];
    await flow.updateComplete;

    const selectedSpan = flow.shadowRoot?.querySelector(
      '#lit-flow-state-selected',
    );
    const unselectedSpan = flow.shadowRoot?.querySelector(
      '#lit-flow-state-unselected',
    );
    expect(selectedSpan?.textContent?.trim()).toBe('Selected');
    expect(unselectedSpan?.textContent?.trim()).toBe('Not selected');

    const node1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    expect(node1.getAttribute('role')).toBe('group');
    expect(node1.hasAttribute('aria-selected')).toBe(false);
    expect(node1.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-unselected',
    );

    node1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    await flow.updateComplete;
    expect(node1.hasAttribute('aria-selected')).toBe(false);
    expect(node1.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-selected',
    );

    const edgeEl = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"]',
    ) as SVGGElement;
    expect(edgeEl.getAttribute('role')).toBe('button');
    expect(edgeEl.hasAttribute('aria-selected')).toBe(false);
    expect(edgeEl.getAttribute('aria-pressed')).toBe('false');

    edgeEl.dispatchEvent(
      new KeyboardEvent('keydown', {key: ' ', bubbles: true}),
    );
    await flow.updateComplete;
    expect(edgeEl.hasAttribute('aria-selected')).toBe(false);
    expect(edgeEl.getAttribute('aria-pressed')).toBe('true');
  });

  test('exposes toolbar, landmark, edge image, decorative icon, and live status ARIA semantics', async () => {
    const controls = await fixture<LitControls>(
      html`<lit-controls></lit-controls>`,
    );
    const controlsToolbar =
      controls.shadowRoot?.querySelector('[role="toolbar"]');
    expect(controlsToolbar?.getAttribute('aria-label')).toBe('Canvas controls');
    expect(controlsToolbar?.querySelectorAll('button').length).toBe(11);

    const nodeToolbar = await fixture<
      HTMLElement & {label: string; updateComplete: Promise<boolean>}
    >(
      html`<lit-node-toolbar
        ><button type="button">Edit</button></lit-node-toolbar
      >`,
    );
    const ntContainer =
      nodeToolbar.shadowRoot?.querySelector('[role="toolbar"]');
    expect(ntContainer?.getAttribute('aria-label')).toBe('Node actions');
    nodeToolbar.label = 'Custom actions';
    await nodeToolbar.updateComplete;
    expect(ntContainer?.getAttribute('aria-label')).toBe('Custom actions');

    const edge = await fixture<
      HTMLElement & {
        label: string;
        selected: boolean;
        updateComplete: Promise<boolean>;
      }
    >(html`<lit-edge label="Primary" .selected="${true}"></lit-edge>`);
    const edgeGroup = edge.shadowRoot?.querySelector('g[role="img"]');
    expect(edgeGroup?.getAttribute('aria-label')).toBe(
      'Edge Primary (selected)',
    );
    expect(edgeGroup?.querySelector('title')?.textContent).toBe(
      'Edge Primary (selected)',
    );

    const sidebar = await fixture<HTMLElement>(
      html`<lit-sidebar></lit-sidebar>`,
    );
    const aside = sidebar.shadowRoot?.querySelector('aside');
    const heading = sidebar.shadowRoot?.querySelector('h2#sidebar-title');
    expect(aside?.getAttribute('aria-labelledby')).toBe('sidebar-title');
    expect(heading?.textContent?.trim()).toBe('Node Palette');

    const chiclet = await fixture<HTMLElement>(
      html`<lit-chiclet label="Prompt" value="Hello" icon="✨"></lit-chiclet>`,
    );
    const chicletIcon = chiclet.shadowRoot?.querySelector('.icon');
    expect(chicletIcon?.getAttribute('aria-hidden')).toBe('true');

    const imageNode = await fixture<
      HTMLElement & {status: string; updateComplete: Promise<boolean>}
    >(html`<lit-gemini-image-node></lit-gemini-image-node>`);
    const emojiSpan = Array.from(imageNode.querySelectorAll('span')).find((s) =>
      s.textContent?.includes('🖼️'),
    );
    expect(emojiSpan?.getAttribute('aria-hidden')).toBe('true');
    const statusRegion = imageNode.querySelector('[role="status"]');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.textContent).toContain('No image generated');
    imageNode.status = 'loading';
    await imageNode.updateComplete;
    expect(statusRegion?.textContent).toContain('Generating...');
  });

  test('propagates panZoom to controls and minimap without change-in-update warnings', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const flow = await fixture<LitFlow>(html`
        <lit-flow show-controls show-minimap></lit-flow>
      `);
      await flow.updateComplete;

      const controls = flow.shadowRoot?.querySelector(
        'lit-controls',
      ) as LitControls | null;
      const minimap = flow.shadowRoot?.querySelector('lit-minimap') as any;
      await controls?.updateComplete;
      await minimap?.updateComplete;

      expect(controls?.panZoom).toBeDefined();
      expect(minimap?.panZoom).toBeDefined();
      expect(controls?.panZoom).toBe(minimap?.panZoom);

      // Toggle off and back on to verify template bindings pass the live instance
      flow.showControls = false;
      flow.showMinimap = false;
      await flow.updateComplete;

      flow.showControls = true;
      flow.showMinimap = true;
      await flow.updateComplete;

      const toggledControls = flow.shadowRoot?.querySelector(
        'lit-controls',
      ) as LitControls | null;
      const toggledMinimap = flow.shadowRoot?.querySelector(
        'lit-minimap',
      ) as any;
      await toggledControls?.updateComplete;
      await toggledMinimap?.updateComplete;

      expect(toggledControls?.panZoom).toBe(controls?.panZoom);
      expect(toggledMinimap?.panZoom).toBe(minimap?.panZoom);

      const changeInUpdateWarnings = warnSpy.mock.calls
        .map((args) => args.join(' '))
        .filter((msg) => msg.includes('scheduled an update'));
      expect(changeInUpdateWarnings).toEqual([]);
    } finally {
      warnSpy.mockRestore();
    }
  });

  test('drags a node imperatively without full LitFlow.render() or LitMinimap._ensureNodeCache() rebuilds per move', async () => {
    const makeMouseEvent = (type: string, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0,
      });
      Object.defineProperty(ev, 'view', {value: window});
      return ev;
    };

    const flow = await fixture<LitFlow>(
      html`<lit-flow show-minimap></lit-flow>`,
    );
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        measured: {width: 120, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        position: {x: 200, y: 40},
        measured: {width: 120, height: 40},
        data: {label: 'Two'},
      },
      {
        id: '3',
        position: {x: 400, y: 60},
        measured: {width: 120, height: 40},
        data: {label: 'Three'},
      },
    ];
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2', label: 'Connected'},
      {id: 'e2-3', source: '2', target: '3'},
    ];
    await flow.updateComplete;

    const minimap = flow.shadowRoot?.querySelector('lit-minimap') as any;
    expect(minimap).toBeTruthy();
    await minimap.updateComplete;

    const node1El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement;
    const incidentPath = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"] .xyflow__edge-path',
    ) as SVGPathElement;
    const incidentLabelEl = flow.shadowRoot?.querySelector(
      '.xyflow__edgelabel-renderer .xyflow__edge-label-wrapper[data-edge-id="e1-2"]',
    ) as HTMLElement;
    const unrelatedPath = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e2-3"] .xyflow__edge-path',
    ) as SVGPathElement;
    const minimapRect1 = minimap.shadowRoot?.querySelector(
      'rect.minimap-node[data-node-id="1"]',
    ) as SVGRectElement;

    const initialIncidentD = incidentPath.getAttribute('d');
    const initialLabelTransform = incidentLabelEl.style.transform;
    const initialUnrelatedD = unrelatedPath.getAttribute('d');
    const initialCachedRects = minimap._cachedRects;

    // Give the renderer a realistic bounding box in jsdom so XYDrag autoPan does not trigger
    vi.spyOn(flow._renderer!, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });

    const renderSpy = vi.spyOn(flow, 'render');
    const minimapCacheSpy = vi.spyOn(minimap, '_ensureNodeCache');
    const nodesChangeSpy = vi.fn();
    const changeSpy = vi.fn();
    flow.addEventListener('nodes-change', nodesChangeSpy);
    flow.addEventListener('change', changeSpy);

    // Start drag on node 1 via d3-drag (mousedown -> mousemove -> mouseup)
    node1El.dispatchEvent(makeMouseEvent('mousedown', 200, 200));

    for (let step = 1; step <= 10; step++) {
      window.dispatchEvent(
        makeMouseEvent('mousemove', 200 + step * 5, 200 + step * 3),
      );
      await flow.updateComplete;
      await minimap.updateComplete;
    }

    // Zero full LitFlow renders and zero LitMinimap full cache rebuilds mid-drag
    expect(renderSpy).toHaveBeenCalledTimes(0);
    expect(minimapCacheSpy).toHaveBeenCalledTimes(0);
    expect(minimap._cachedRects).toBe(initialCachedRects);

    // DOM transform, incident edge, label, and minimap rect updated imperatively
    expect(node1El.style.transform).toBe('translate(60px, 50px)');
    expect(incidentPath.getAttribute('d')).not.toBe(initialIncidentD);
    expect(incidentLabelEl.style.transform).not.toBe(initialLabelTransform);
    expect(unrelatedPath.getAttribute('d')).toBe(initialUnrelatedD);
    expect(minimapRect1.getAttribute('x')).toBe('60');
    expect(minimapRect1.getAttribute('y')).toBe('50');
    expect(nodesChangeSpy).toHaveBeenCalled();
    expect(changeSpy).toHaveBeenCalled();

    // Release drag -> single commit render
    window.dispatchEvent(makeMouseEvent('mouseup', 250, 230));
    await flow.updateComplete;
    await minimap.updateComplete;

    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(flow.nodes.find((n) => n.id === '1')?.position).toEqual({
      x: 60,
      y: 50,
    });
  });

  test('resizes a node imperatively without full LitFlow.render() per pointermove and commits on pointerup', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 150, height: 50},
        resizable: true,
        data: {label: 'Resizable'},
      } as any,
      {
        id: '2',
        position: {x: 0, y: 200},
        measured: {width: 150, height: 50},
        data: {label: 'Target'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const node1El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement;
    const edgePath = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"] .xyflow__edge-path',
    ) as SVGPathElement;
    const initialD = edgePath.getAttribute('d');

    const renderSpy = vi.spyOn(flow, 'render');
    const resizeEndSpy = vi.fn();
    flow.addEventListener('node-resize-end', resizeEndSpy);

    const nodesLayer = flow.shadowRoot?.querySelector(
      '.xyflow__nodes',
    ) as HTMLElement;
    nodesLayer.dispatchEvent(
      new CustomEvent('node-resize-start', {
        detail: {nodeId: '1', event: {clientX: 150, clientY: 50}},
        bubbles: true,
        composed: true,
      }),
    );

    for (let step = 1; step <= 10; step++) {
      window.dispatchEvent(
        new MouseEvent('pointermove', {
          bubbles: true,
          clientX: 150 + step * 10,
          clientY: 50 + step * 5,
        }),
      );
      await flow.updateComplete;
    }

    // Zero full renders mid-resize
    expect(renderSpy).toHaveBeenCalledTimes(0);
    expect(node1El.style.width).toBe('250px');
    expect(node1El.style.height).toBe('100px');
    expect(edgePath.getAttribute('d')).not.toBe(initialD);

    window.dispatchEvent(new MouseEvent('pointerup', {bubbles: true}));
    await flow.updateComplete;

    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(resizeEndSpy).toHaveBeenCalledTimes(1);
    expect(resizeEndSpy.mock.calls[0][0].detail).toEqual({
      nodeId: '1',
      width: 250,
      height: 100,
    });
  });

  test('dragging a parent node updates descendant positions and descendant incident edges without full render', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'parent',
        position: {x: 100, y: 100},
        measured: {width: 300, height: 200},
        data: {label: 'Parent'},
      },
      {
        id: 'child',
        parentId: 'parent',
        position: {x: 20, y: 30},
        measured: {width: 100, height: 40},
        data: {label: 'Child'},
      },
      {
        id: 'grandchild',
        parentId: 'child',
        position: {x: 10, y: 15},
        measured: {width: 50, height: 20},
        data: {label: 'Grandchild'},
      },
      {
        id: 'outside',
        position: {x: 500, y: 100},
        measured: {width: 100, height: 40},
        data: {label: 'Outside'},
      },
    ];
    flow.edges = [
      {id: 'e-child-out', source: 'child', target: 'outside'},
      {id: 'e-grand-out', source: 'grandchild', target: 'outside'},
    ];
    await flow.updateComplete;

    const parentEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="parent"]',
    ) as HTMLElement;
    const childEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="child"]',
    ) as HTMLElement;
    const grandEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="grandchild"]',
    ) as HTMLElement;
    const childEdgePath = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e-child-out"] .xyflow__edge-path',
    ) as SVGPathElement;
    const grandEdgePath = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e-grand-out"] .xyflow__edge-path',
    ) as SVGPathElement;

    const initialChildEdgeD = childEdgePath.getAttribute('d');
    const initialGrandEdgeD = grandEdgePath.getAttribute('d');

    const makeMouseEvent = (type: string, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0,
      });
      Object.defineProperty(ev, 'view', {value: window});
      return ev;
    };

    const renderSpy = vi.spyOn(flow, 'render');

    parentEl.dispatchEvent(makeMouseEvent('mousedown', 100, 100));
    window.dispatchEvent(makeMouseEvent('mousemove', 150, 140));
    await flow.updateComplete;

    expect(renderSpy).toHaveBeenCalledTimes(0);
    expect(parentEl.style.transform).toBe('translate(150px, 140px)');
    expect(childEl.style.transform).toBe('translate(170px, 170px)');
    expect(grandEl.style.transform).toBe('translate(180px, 185px)');
    expect(childEdgePath.getAttribute('d')).not.toBe(initialChildEdgeD);
    expect(grandEdgePath.getAttribute('d')).not.toBe(initialGrandEdgeD);

    const nodeLookup = (flow as any)._state.nodeLookup;
    expect(nodeLookup.get('child').internals.positionAbsolute).toEqual({
      x: 170,
      y: 170,
    });
    expect(nodeLookup.get('grandchild').internals.positionAbsolute).toEqual({
      x: 180,
      y: 185,
    });

    window.dispatchEvent(makeMouseEvent('mouseup', 150, 140));
    await flow.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);
  });

  test('observes host and node elements without observing .xyflow__renderer and updates dimensions', async () => {
    const OriginalResizeObserver = globalThis.ResizeObserver;

    class SpyResizeObserver {
      callback: ResizeObserverCallback;
      observed: Element[] = [];
      unobserved: Element[] = [];
      disconnected = false;

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }
      observe(target: Element) {
        this.observed.push(target);
      }
      unobserve(target: Element) {
        this.unobserved.push(target);
      }
      disconnect() {
        this.disconnected = true;
      }
    }

    globalThis.ResizeObserver =
      SpyResizeObserver as unknown as typeof ResizeObserver;

    try {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'n1', position: {x: 10, y: 20}, data: {label: 'Node 1'}},
      ];
      await flow.updateComplete;

      const renderer = flow.shadowRoot?.querySelector(
        '.xyflow__renderer',
      ) as HTMLElement | null;
      const nodeEl = flow.shadowRoot?.querySelector(
        '.xyflow__node[data-id="n1"]',
      ) as HTMLElement | null;
      const flowObserver = (flow as any)._resizeObserver as SpyResizeObserver;

      expect(renderer).not.toBeNull();
      expect(nodeEl).not.toBeNull();
      expect(flowObserver).toBeInstanceOf(SpyResizeObserver);

      expect(flowObserver.observed).toContain(flow);
      expect(flowObserver.observed).toContain(nodeEl);
      expect(flowObserver.observed).not.toContain(renderer);

      const makeResizeEntry = (
        target: Element,
        width: number,
        height: number,
      ) =>
        ({
          target,
          contentRect: {width, height} as DOMRectReadOnly,
        }) as unknown as ResizeObserverEntry;

      // Host resize updates _width and _height
      flowObserver.callback(
        [makeResizeEntry(flow, 800, 600)],
        flowObserver as unknown as ResizeObserver,
      );
      expect((flow as any)._width).toBe(800);
      expect((flow as any)._height).toBe(600);

      // Unexpected non-host entry without data-id is safely ignored
      const batchSpy = vi.spyOn(flow as any, '_batchUpdateNodeDimensions');
      flowObserver.callback(
        [makeResizeEntry(renderer!, 800, 600)],
        flowObserver as unknown as ResizeObserver,
      );
      expect(batchSpy).not.toHaveBeenCalled();

      // Node resize updates measured dimensions
      vi.spyOn(nodeEl!, 'getBoundingClientRect').mockReturnValue({
        width: 180,
        height: 72,
        top: 0,
        left: 0,
        right: 180,
        bottom: 72,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
      flowObserver.callback(
        [makeResizeEntry(nodeEl!, 180, 72)],
        flowObserver as unknown as ResizeObserver,
      );

      // Wait for async _batchUpdateNodeDimensions to settle
      await Promise.resolve();
      await Promise.resolve();
      await flow.updateComplete;

      expect(batchSpy).toHaveBeenCalledTimes(1);
      expect(flow.nodes[0].measured).toEqual({width: 180, height: 72});
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
    }
  });

  test('supports imperative graph query methods', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 50},
        data: {label: 'N1'},
      },
      {
        id: 'n2',
        position: {x: 50, y: 20},
        measured: {width: 100, height: 50},
        data: {label: 'N2'},
      },
      {
        id: 'n3',
        position: {x: 300, y: 300},
        measured: {width: 80, height: 40},
        data: {label: 'N3'},
      },
      {
        id: 'outer',
        position: {x: -10, y: -10},
        measured: {width: 200, height: 100},
        data: {label: 'Outer'},
      },
    ];
    flow.edges = [
      {
        id: 'e1',
        source: 'n1',
        sourceHandle: 'out-a',
        target: 'n2',
        targetHandle: 'in-b',
      },
      {
        id: 'e2',
        source: 'n2',
        target: 'n3',
      },
    ];
    await flow.updateComplete;

    expect(flow.getNodes()).toHaveLength(4);
    expect(flow.getNode('n2')?.data.label).toBe('N2');
    expect(flow.getNode('missing')).toBeUndefined();
    expect(flow.getEdges()).toHaveLength(2);
    expect(flow.getEdge('e1')?.target).toBe('n2');
    expect(flow.getEdge('missing')).toBeUndefined();

    const bounds = flow.getNodesBounds(['n1', 'n3']);
    expect(bounds).toEqual({x: 0, y: 0, width: 380, height: 340});

    // Partial intersection with n1: overlaps n2 and outer, not n3 or itself
    const partial = flow.getIntersectingNodes({id: 'n1'}, true);
    expect(partial.map((n) => n.id).sort()).toEqual(['n2', 'outer']);

    // Full intersection with n1: only outer fully encloses n1
    const full = flow.getIntersectingNodes({id: 'n1'}, false);
    expect(full.map((n) => n.id)).toEqual(['outer']);

    // Rect intersection
    const rectHits = flow.getIntersectingNodes({
      x: 290,
      y: 290,
      width: 20,
      height: 20,
    });
    expect(rectHits.map((n) => n.id)).toEqual(['n3']);

    // Node connections filtering
    expect(flow.getNodeConnections({nodeId: 'n2'})).toHaveLength(2);
    expect(
      flow.getNodeConnections({
        nodeId: 'n1',
        type: 'source',
        handleId: 'out-a',
      }),
    ).toEqual([
      {
        edgeId: 'e1',
        source: 'n1',
        target: 'n2',
        sourceHandle: 'out-a',
        targetHandle: 'in-b',
      },
    ]);
    expect(
      flow.getNodeConnections({nodeId: 'n2', type: 'target', handleId: 'in-b'}),
    ).toHaveLength(1);
    expect(
      flow.getNodeConnections({
        nodeId: 'n2',
        type: 'target',
        handleId: 'other',
      }),
    ).toHaveLength(0);
  });

  test('supports imperative graph mutation methods and emits change events', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const nodeChangesEvents: CustomEvent[] = [];
    const edgeChangesEvents: CustomEvent[] = [];
    const changeSpy = vi.fn();

    flow.addEventListener('nodes-change', (e) =>
      nodeChangesEvents.push(e as CustomEvent),
    );
    flow.addEventListener('edges-change', (e) =>
      edgeChangesEvents.push(e as CustomEvent),
    );
    flow.addEventListener('change', changeSpy);

    flow.setNodes([
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One', count: 1}},
    ]);
    flow.setNodes((prev) => [
      ...prev,
      {id: '2', position: {x: 100, y: 0}, data: {label: 'Two'}},
    ]);
    expect(flow.getNodes().map((n) => n.id)).toEqual(['1', '2']);

    flow.addNodes({id: '3', position: {x: 200, y: 0}, data: {label: 'Three'}});
    expect(flow.getNode('3')?.data.label).toBe('Three');
    expect(nodeChangesEvents.at(-1)?.detail.changes).toEqual([
      {
        type: 'add',
        item: {id: '3', position: {x: 200, y: 0}, data: {label: 'Three'}},
      },
    ]);

    flow.updateNode('1', {position: {x: 42, y: 24}});
    expect(flow.getNode('1')?.position).toEqual({x: 42, y: 24});
    expect(flow.getNode('1')?.data.label).toBe('One');

    flow.updateNodeData('1', {count: 2, extra: true});
    expect(flow.getNode('1')?.data).toEqual({
      label: 'One',
      count: 2,
      extra: true,
    });

    flow.updateNodeData('1', {only: 'replaced'}, {replace: true});
    expect(flow.getNode('1')?.data).toEqual({only: 'replaced'});

    flow.setEdges([{id: 'e1-2', source: '1', target: '2', data: {weight: 1}}]);
    flow.addEdges({id: 'e2-3', source: '2', target: '3'});
    expect(flow.getEdges().map((e) => e.id)).toEqual(['e1-2', 'e2-3']);
    expect(edgeChangesEvents.at(-1)?.detail.changes).toEqual([
      {type: 'add', item: {id: 'e2-3', source: '2', target: '3'}},
    ]);

    flow.updateEdge('e1-2', {animated: true} as any);
    expect((flow.getEdge('e1-2') as any)?.animated).toBe(true);

    flow.updateEdgeData('e1-2', {tag: 'fast'});
    expect(flow.getEdge('e1-2')?.data).toEqual({weight: 1, tag: 'fast'});

    flow.updateEdgeData('e1-2', {reset: true}, {replace: true});
    expect(flow.getEdge('e1-2')?.data).toEqual({reset: true});
    expect(changeSpy).toHaveBeenCalled();
  });

  test('deleteElements cascades connected edges and shares event dispatch with keyboard delete', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}, selected: true},
      {id: 'b', position: {x: 100, y: 0}, data: {label: 'B'}},
      {id: 'c', position: {x: 200, y: 0}, data: {label: 'C'}},
    ];
    flow.edges = [
      {id: 'e-ab', source: 'a', target: 'b'},
      {id: 'e-bc', source: 'b', target: 'c'},
    ];
    await flow.updateComplete;

    const events: string[] = [];
    let nodesDeleteDetail: any = null;
    let edgesDeleteDetail: any = null;
    flow.addEventListener('change', () => events.push('change'));
    flow.addEventListener('nodes-change', () => events.push('nodes-change'));
    flow.addEventListener('edges-change', () => events.push('edges-change'));
    flow.addEventListener('selection-change', () =>
      events.push('selection-change'),
    );
    flow.addEventListener('nodes-delete', (e) => {
      events.push('nodes-delete');
      nodesDeleteDetail = (e as CustomEvent).detail;
    });
    flow.addEventListener('edges-delete', (e) => {
      events.push('edges-delete');
      edgesDeleteDetail = (e as CustomEvent).detail;
    });

    const result = await flow.deleteElements({nodes: [{id: 'a'}]});
    expect(result.deletedNodes.map((n) => n.id)).toEqual(['a']);
    expect(result.deletedEdges.map((e) => e.id)).toEqual(['e-ab']);
    expect(flow.getNodes().map((n) => n.id)).toEqual(['b', 'c']);
    expect(flow.getEdges().map((e) => e.id)).toEqual(['e-bc']);
    expect(nodesDeleteDetail.nodes.map((n: NodeBase) => n.id)).toEqual(['a']);
    expect(edgesDeleteDetail.edges.map((e: EdgeBase) => e.id)).toEqual([
      'e-ab',
    ]);
    expect(events).toContain('change');
    expect(events).toContain('nodes-change');
    expect(events).toContain('edges-change');
    expect(events).toContain('selection-change');
    expect(events).toContain('nodes-delete');
    expect(events).toContain('edges-delete');

    // Keyboard Backspace shares the same cascading delete path
    flow.updateNode('b', {selected: true});
    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Backspace', bubbles: true}),
    );
    expect(flow.getNodes().map((n) => n.id)).toEqual(['c']);
    expect(flow.getEdges()).toEqual([]);
  });

  test('toObject and fromObject round-trip nodes, edges, and synced viewport', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 10, y: 20}, data: {label: 'One'}},
      {id: '2', position: {x: 150, y: 80}, data: {label: 'Two'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.setViewport({x: 45, y: -30, zoom: 1.5});

    const snapshot = flow.toObject();
    expect(snapshot.nodes).toHaveLength(2);
    expect(snapshot.edges).toHaveLength(1);
    expect(snapshot.viewport).toEqual({x: 45, y: -30, zoom: 1.5});

    // Mutate flow state, then restore from snapshot
    flow.setNodes([]);
    flow.setEdges([]);
    await flow.setViewport({x: 0, y: 0, zoom: 1});
    expect(flow.getNodes()).toHaveLength(0);
    expect(flow.getViewport()).toEqual({x: 0, y: 0, zoom: 1});

    flow.fromObject(snapshot);
    expect(flow.getNodes().map((n) => n.id)).toEqual(['1', '2']);
    expect(flow.getEdges().map((e) => e.id)).toEqual(['e1-2']);
    expect(flow.getViewport()).toEqual({x: 45, y: -30, zoom: 1.5});
    expect((flow as any)._panZoom.getViewport()).toEqual({
      x: 45,
      y: -30,
      zoom: 1.5,
    });
  });

  test('synchronizes viewport setter and camera helpers with XYPanZoom without re-renders or recursion', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    Object.defineProperty(flow, 'offsetWidth', {
      value: 800,
      configurable: true,
    });
    Object.defineProperty(flow, 'offsetHeight', {
      value: 600,
      configurable: true,
    });

    const renderSpy = vi.spyOn(flow, 'render');
    const viewportEl = flow.shadowRoot?.querySelector(
      '.xyflow__viewport',
    ) as HTMLElement;

    // External viewport setter syncs _panZoom, _state.transform, and DOM
    flow.viewport = {x: 120, y: 80, zoom: 1.25};
    expect((flow as any)._panZoom.getViewport()).toEqual({
      x: 120,
      y: 80,
      zoom: 1.25,
    });
    expect((flow as any)._state.transform.get()).toEqual([120, 80, 1.25]);
    expect(viewportEl.style.transform).toBe(
      'translate(120px, 80px) scale(1.25)',
    );

    // Subsequent pan continues from the synced viewport rather than resetting
    const panZoomViewport = (flow as any)._panZoom.getViewport();
    await (flow as any)._panZoom.setViewport({
      x: panZoomViewport.x + 30,
      y: panZoomViewport.y - 20,
      zoom: panZoomViewport.zoom,
    });
    expect(flow.getViewport()).toEqual({x: 150, y: 60, zoom: 1.25});

    // zoomTo, zoomIn, zoomOut, getZoom
    await flow.zoomTo(1.5);
    expect(flow.getZoom()).toBeCloseTo(1.5, 5);
    expect((flow as any)._panZoom.getViewport().zoom).toBeCloseTo(1.5, 5);

    await flow.zoomIn();
    expect(flow.getZoom()).toBeCloseTo(1.8, 5);

    await flow.zoomOut();
    expect(flow.getZoom()).toBeCloseTo(1.5, 5);

    // setCenter centers flow point (100, 50) in 800x600 container at zoom 1
    await flow.setCenter(100, 50, {zoom: 1});
    expect(flow.getViewport()).toEqual({x: 300, y: 250, zoom: 1});

    // fitBounds fits a 200x100 rect in 800x600 container
    await flow.fitBounds({x: 0, y: 0, width: 200, height: 100}, {padding: 0});
    const fitted = flow.getViewport();
    expect(fitted.zoom).toBeCloseTo(2, 5); // clamped by default maxZoom = 2
    expect(fitted.x).toBeCloseTo(200, 5);
    expect(fitted.y).toBeCloseTo(200, 5);

    await flow.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(0);
  });

  test('handles viewport calls safely before firstUpdated()', async () => {
    const flow = document.createElement('lit-flow') as LitFlow;
    flow.viewport = {x: 50, y: 25, zoom: 1.5};
    expect(flow.getViewport()).toEqual({x: 50, y: 25, zoom: 1.5});
    expect(flow.getZoom()).toBe(1.5);
    expect((flow as any)._state.transform.get()).toEqual([50, 25, 1.5]);

    const res = await flow.setViewport({x: 75, y: 40, zoom: 1.2});
    expect(res).toBe(false);
    expect(flow.getViewport()).toEqual({x: 75, y: 40, zoom: 1.2});

    document.body.appendChild(flow);
    await flow.updateComplete;
    expect((flow as any)._panZoom.getViewport()).toEqual({
      x: 75,
      y: 40,
      zoom: 1.2,
    });
  });

  test('screenToFlowPosition and flowToScreenPosition round-trip with container offsets and zoom', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 120,
      top: 80,
      right: 920,
      bottom: 680,
      width: 800,
      height: 600,
      x: 120,
      y: 80,
      toJSON: () => ({}),
    });

    await flow.setViewport({x: 50, y: -20, zoom: 2});

    const clientPos = {x: 370, y: 260};
    // Container-relative: (250, 180) -> flow: ((250 - 50) / 2, (180 - (-20)) / 2) = (100, 100)
    const flowPos = flow.screenToFlowPosition(clientPos);
    expect(flowPos).toEqual({x: 100, y: 100});

    const roundTripped = flow.flowToScreenPosition(flowPos);
    expect(roundTripped).toEqual(clientPos);

    // Backward-compatible project() still takes container-relative coordinates
    expect(flow.project({x: 250, y: 180})).toEqual({x: 100, y: 100});
  });

  test('re-exports @xyflow/system graph traversal and edge utilities from src/index.ts', () => {
    const nodes: NodeBase[] = [
      {
        id: 'a',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {},
      },
      {
        id: 'b',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {},
      },
      {
        id: 'c',
        position: {x: 400, y: 0},
        measured: {width: 100, height: 40},
        data: {},
      },
    ];
    let edges: EdgeBase[] = [{id: 'e-ab', source: 'a', target: 'b'}];

    edges = addEdge(
      {source: 'b', target: 'c', sourceHandle: null, targetHandle: null},
      edges,
    );
    expect(edges).toHaveLength(2);

    expect(getIncomers({id: 'b'}, nodes, edges).map((n) => n.id)).toEqual([
      'a',
    ]);
    expect(getOutgoers({id: 'b'}, nodes, edges).map((n) => n.id)).toEqual([
      'c',
    ]);
    expect(getConnectedEdges([nodes[1]], edges)).toHaveLength(2);

    const bounds = getNodesBounds(nodes);
    expect(bounds).toEqual({x: 0, y: 0, width: 500, height: 40});

    const viewport = getViewportForBounds(bounds, 800, 600, 0.2, 2, 0.1);
    expect(viewport.zoom).toBeGreaterThan(0);

    const reconnected = reconnectEdge(
      edges[0],
      {source: 'a', target: 'c', sourceHandle: null, targetHandle: null},
      edges,
    );
    expect(reconnected.some((e) => e.source === 'a' && e.target === 'c')).toBe(
      true,
    );
    expect(reconnected.some((e) => e.id === 'e-ab')).toBe(false);
  });

  test('LitSidebar exposes --lit-sidebar-width and --lit-sidebar-border-right with defaults', async () => {
    const sidebar = await fixture<HTMLElement>(
      html`<lit-sidebar></lit-sidebar>`,
    );
    const styles = (sidebar.constructor as {styles?: Array<{cssText?: string}>})
      .styles;
    const cssText = (styles || []).map((s) => s.cssText || '').join('\n');
    expect(cssText).toContain('var(--lit-sidebar-width, 200px)');
    expect(cssText).toContain('--lit-sidebar-border-right');
    expect(cssText).toContain(
      'var(--lit-flow-sidebar-border, var(--md-sys-color-outline, #74777f))',
    );
  });

  test('emits connect-invalid on rejected pointer drags and ignores empty drops or clicks', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'source-a',
        type: 'input',
        position: {x: 40, y: 60},
        data: {label: 'Source A'},
      },
      {
        id: 'processor',
        position: {x: 300, y: 60},
        data: {label: 'Processor'},
      },
      {
        id: 'locked',
        type: 'output',
        position: {x: 300, y: 200},
        data: {label: 'Locked', locked: true},
      },
    ];
    flow.isValidConnection = (connection) => {
      if (connection.source === connection.target) return false;
      if (connection.target === 'locked') return false;
      return true;
    };
    await flow.updateComplete;

    const shadowRoot = flow.shadowRoot as ShadowRoot & {
      elementFromPoint?: (x: number, y: number) => Element | null;
    };
    const renderer = shadowRoot.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 1000,
        bottom: 800,
        width: 1000,
        height: 800,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
    const sourceHandle = shadowRoot.querySelector(
      '.xyflow__node[data-id="source-a"] lit-handle[type="source"]',
    ) as HTMLElement;
    const processorSourceHandle = shadowRoot.querySelector(
      '.xyflow__node[data-id="processor"] lit-handle[type="source"]',
    ) as HTMLElement;
    const processorTargetHandle = shadowRoot.querySelector(
      '.xyflow__node[data-id="processor"] lit-handle[type="target"]',
    ) as HTMLElement;
    const lockedTargetHandle = shadowRoot.querySelector(
      '.xyflow__node[data-id="locked"] lit-handle[type="target"]',
    ) as HTMLElement;

    const handleCoords = new Map<HTMLElement, {x: number; y: number}>([
      [sourceHandle, {x: 115, y: 110}],
      [processorTargetHandle, {x: 375, y: 60}],
      [processorSourceHandle, {x: 375, y: 110}],
      [lockedTargetHandle, {x: 375, y: 200}],
    ]);

    for (const [el, pt] of handleCoords) {
      el.getBoundingClientRect = () =>
        ({
          left: pt.x - 5,
          top: pt.y - 5,
          right: pt.x + 5,
          bottom: pt.y + 5,
          width: 10,
          height: 10,
          x: pt.x - 5,
          y: pt.y - 5,
          toJSON: () => {},
        }) as DOMRect;
    }

    const nodeLookup = (flow as any)._state.nodeLookup as Map<string, any>;
    nodeLookup.get('source-a').measured = {width: 150, height: 50};
    nodeLookup.get('source-a').internals.handleBounds = {
      source: [
        {
          id: null,
          nodeId: 'source-a',
          type: 'source',
          position: 'bottom',
          x: 70,
          y: 45,
          width: 10,
          height: 10,
        },
      ],
      target: [],
    };
    nodeLookup.get('processor').measured = {width: 150, height: 50};
    nodeLookup.get('processor').internals.handleBounds = {
      source: [
        {
          id: null,
          nodeId: 'processor',
          type: 'source',
          position: 'bottom',
          x: 70,
          y: 45,
          width: 10,
          height: 10,
        },
      ],
      target: [
        {
          id: null,
          nodeId: 'processor',
          type: 'target',
          position: 'top',
          x: 70,
          y: -5,
          width: 10,
          height: 10,
        },
      ],
    };
    nodeLookup.get('locked').measured = {width: 150, height: 50};
    nodeLookup.get('locked').internals.handleBounds = {
      source: [],
      target: [
        {
          id: null,
          nodeId: 'locked',
          type: 'target',
          position: 'top',
          x: 70,
          y: -5,
          width: 10,
          height: 10,
        },
      ],
    };

    let currentElementUnderPointer: Element | null = null;
    shadowRoot.elementFromPoint = () => currentElementUnderPointer;

    const invalidEvents: Array<Record<string, unknown>> = [];
    flow.addEventListener('connect-invalid', (e: Event) => {
      invalidEvents.push((e as CustomEvent).detail);
    });

    const dragHandle = (
      fromEl: HTMLElement,
      toPoint: {x: number; y: number},
      elementAtTarget: Element | null,
    ) => {
      const fromPt = handleCoords.get(fromEl)!;
      fromEl.dispatchEvent(
        new MouseEvent('mousedown', {
          bubbles: true,
          button: 0,
          clientX: fromPt.x,
          clientY: fromPt.y,
        }),
      );
      currentElementUnderPointer = elementAtTarget;
      shadowRoot.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          clientX: toPoint.x,
          clientY: toPoint.y,
        }),
      );
      shadowRoot.dispatchEvent(
        new MouseEvent('mouseup', {
          bubbles: true,
          clientX: toPoint.x,
          clientY: toPoint.y,
        }),
      );
    };

    // 1. Invalid source-to-target drag (source-a -> locked)
    dragHandle(
      sourceHandle,
      handleCoords.get(lockedTargetHandle)!,
      lockedTargetHandle,
    );
    await flow.updateComplete;
    expect(invalidEvents).toEqual([
      {
        source: 'source-a',
        sourceHandle: null,
        target: 'locked',
        targetHandle: null,
      },
    ]);
    expect(
      shadowRoot.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Invalid connection');
    expect(flow.edges).toHaveLength(0);

    // 2. Reverse target-to-source invalid drag (locked -> source-a) normalizes direction
    dragHandle(
      lockedTargetHandle,
      handleCoords.get(sourceHandle)!,
      sourceHandle,
    );
    expect(invalidEvents).toHaveLength(2);
    expect(invalidEvents[1]).toEqual({
      source: 'source-a',
      sourceHandle: null,
      target: 'locked',
      targetHandle: null,
    });

    // 3. Self-loop drag (processor source -> processor target) emits connect-invalid
    dragHandle(
      processorSourceHandle,
      handleCoords.get(processorTargetHandle)!,
      processorTargetHandle,
    );
    expect(invalidEvents).toHaveLength(3);
    expect(invalidEvents[2]).toEqual({
      source: 'processor',
      sourceHandle: null,
      target: 'processor',
      targetHandle: null,
    });

    // 4. Cancelling a drag back onto the origin handle does NOT emit connect-invalid
    dragHandle(
      processorSourceHandle,
      handleCoords.get(processorSourceHandle)!,
      processorSourceHandle,
    );
    expect(invalidEvents).toHaveLength(3);

    // 5. Empty-canvas drop does NOT emit connect-invalid
    dragHandle(sourceHandle, {x: 600, y: 500}, null);
    expect(invalidEvents).toHaveLength(3);

    // 6. Simple handle click without movement does NOT emit connect-invalid
    const srcPt = handleCoords.get(sourceHandle)!;
    sourceHandle.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        button: 0,
        clientX: srcPt.x,
        clientY: srcPt.y,
      }),
    );
    shadowRoot.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        clientX: srcPt.x,
        clientY: srcPt.y,
      }),
    );
    expect(invalidEvents).toHaveLength(3);
  });

  test('renders SVG reconnect anchors according to edges-reconnectable, reconnect-radius, and per-edge reconnectable', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow edges-reconnectable="false" reconnect-radius="14"></lit-flow>
    `);
    expect(flow.edgesReconnectable).toBe(false);
    expect(flow.reconnectRadius).toBe(14);

    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
    ];
    flow.edges = [
      {id: 'e-default', source: '1', target: '2'},
      {
        id: 'e-source-only',
        source: '1',
        target: '2',
        reconnectable: 'source',
      } as any,
      {
        id: 'e-target-only',
        source: '1',
        target: '2',
        reconnectable: 'target',
      } as any,
      {id: 'e-both', source: '1', target: '2', reconnectable: true} as any,
    ];
    await flow.updateComplete;

    const q = (id: string, sel: string) =>
      flow.shadowRoot?.querySelector(`${sel}[data-edge-id="${id}"]`);

    expect(q('e-default', '.xyflow__edgeupdater-source')).toBeNull();
    expect(q('e-default', '.xyflow__edgeupdater-target')).toBeNull();

    expect(q('e-source-only', '.xyflow__edgeupdater-source')).not.toBeNull();
    expect(q('e-source-only', '.xyflow__edgeupdater-target')).toBeNull();

    expect(q('e-target-only', '.xyflow__edgeupdater-source')).toBeNull();
    expect(q('e-target-only', '.xyflow__edgeupdater-target')).not.toBeNull();

    const bothSource = q('e-both', '.xyflow__edgeupdater-source');
    const bothTarget = q('e-both', '.xyflow__edgeupdater-target');
    expect(bothSource).not.toBeNull();
    expect(bothTarget).not.toBeNull();
    expect(bothSource?.getAttribute('r')).toBe('14');
    expect(bothTarget?.getAttribute('r')).toBe('14');

    // Re-enabling globally renders anchors unless edge.reconnectable === false
    flow.edgesReconnectable = true;
    flow.edges = [
      {id: 'e-enabled', source: '1', target: '2'},
      {id: 'e-locked', source: '1', target: '2', reconnectable: false} as any,
    ];
    await flow.updateComplete;

    expect(q('e-enabled', '.xyflow__edgeupdater-source')).not.toBeNull();
    expect(q('e-enabled', '.xyflow__edgeupdater-target')).not.toBeNull();
    expect(q('e-locked', '.xyflow__edgeupdater-source')).toBeNull();
    expect(q('e-locked', '.xyflow__edgeupdater-target')).toBeNull();
  });

  test('reconnects target and source anchors via pointer drag, preserves metadata, and emits full lifecycle events', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
      {
        id: '3',
        type: 'output',
        position: {x: 200, y: 150},
        measured: {width: 100, height: 40},
        data: {label: 'Three'},
      },
      {
        id: '4',
        type: 'input',
        position: {x: 0, y: 150},
        measured: {width: 100, height: 40},
        data: {label: 'Four'},
      },
    ];
    flow.edges = [
      {
        id: 'e1-2',
        source: '1',
        target: '2',
        label: 'Keep Me',
        type: 'smoothstep',
      } as any,
    ];
    await flow.updateComplete;

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const nodeLookup = (flow as any)._state.nodeLookup;
    const setHandleBound = (
      nodeId: string,
      type: 'source' | 'target',
      x: number,
      y: number,
    ) => {
      const node = nodeLookup.get(nodeId);
      node.internals.handleBounds = {
        ...(node.internals.handleBounds || {}),
        [type]: [
          {
            id: null,
            type,
            nodeId,
            position: type === 'source' ? 'bottom' : 'top',
            x,
            y,
            width: 10,
            height: 10,
          },
        ],
      };
    };
    setHandleBound('1', 'source', 50, 40);
    setHandleBound('2', 'target', 50, 0);
    setHandleBound('3', 'target', 50, 0);
    setHandleBound('4', 'source', 50, 40);

    const targetHandle3 = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="3"] .lit-flow__handle.target',
    ) as HTMLElement;
    const sourceHandle4 = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="4"] .lit-flow__handle.source',
    ) as HTMLElement;
    expect(targetHandle3).not.toBeNull();
    expect(sourceHandle4).not.toBeNull();

    let hitEl: Element | null = targetHandle3;
    (flow.shadowRoot as any).elementFromPoint = vi.fn(() => hitEl);

    const connectStartEvents: CustomEvent[] = [];
    const connectEndEvents: CustomEvent[] = [];
    const reconnectStartEvents: CustomEvent[] = [];
    const reconnectEvents: CustomEvent[] = [];
    const reconnectEndEvents: CustomEvent[] = [];
    const edgesChangeEvents: CustomEvent[] = [];

    flow.addEventListener('connect-start', (e) =>
      connectStartEvents.push(e as CustomEvent),
    );
    flow.addEventListener('connect-end', (e) =>
      connectEndEvents.push(e as CustomEvent),
    );
    flow.addEventListener('reconnect-start', (e) =>
      reconnectStartEvents.push(e as CustomEvent),
    );
    flow.addEventListener('reconnect', (e) =>
      reconnectEvents.push(e as CustomEvent),
    );
    flow.addEventListener('reconnect-end', (e) =>
      reconnectEndEvents.push(e as CustomEvent),
    );
    flow.addEventListener('edges-change', (e) =>
      edgesChangeEvents.push(e as CustomEvent),
    );

    const targetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
    ) as SVGCircleElement;
    expect(targetAnchor).not.toBeNull();

    // 1. Rewire target from node 2 to node 3
    targetAnchor.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 0,
      }),
    );
    await flow.updateComplete;

    const edgeGroup = flow.shadowRoot!.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"]',
    );
    expect(edgeGroup?.classList.contains('reconnecting')).toBe(true);
    expect(
      flow.shadowRoot!.querySelector('.xyflow__connection-path'),
    ).not.toBeNull();
    expect(connectStartEvents).toHaveLength(1);
    expect(reconnectStartEvents).toHaveLength(1);
    expect(reconnectStartEvents[0].bubbles).toBe(true);
    expect(reconnectStartEvents[0].composed).toBe(true);
    expect(reconnectStartEvents[0].detail.edge.id).toBe('e1-2');
    expect(reconnectStartEvents[0].detail.handleType).toBe('target');

    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 150,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 150,
      }),
    );
    await flow.updateComplete;

    expect(flow.edges).toHaveLength(1);
    expect(flow.edges[0]).toMatchObject({
      id: 'e1-2',
      source: '1',
      target: '3',
      label: 'Keep Me',
      type: 'smoothstep',
    });
    expect(reconnectEvents).toHaveLength(1);
    expect(reconnectEvents[0].detail.edge.target).toBe('2');
    expect(reconnectEvents[0].detail.connection.target).toBe('3');
    expect(reconnectEvents[0].detail.handleType).toBe('target');
    expect(edgesChangeEvents).toHaveLength(1);
    expect(edgesChangeEvents[0].detail.changes).toEqual([
      {
        id: 'e1-2',
        type: 'replace',
        item: expect.objectContaining({
          id: 'e1-2',
          source: '1',
          target: '3',
          label: 'Keep Me',
          type: 'smoothstep',
        }),
      },
    ]);
    expect(connectEndEvents).toHaveLength(1);
    expect(reconnectEndEvents).toHaveLength(1);
    expect(reconnectEndEvents[0].detail.edge.id).toBe('e1-2');
    expect(reconnectEndEvents[0].detail.handleType).toBe('target');
    expect(reconnectEndEvents[0].detail.connectionState.isValid).toBe(true);
    expect(
      flow
        .shadowRoot!.querySelector('.xyflow__edge[data-edge-id="e1-2"]')
        ?.classList.contains('reconnecting'),
    ).toBe(false);
    expect(
      flow.shadowRoot!.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Reconnected edge e1-2');

    // 2. Rewire source from node 1 to node 4
    hitEl = sourceHandle4;
    const sourceAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-source[data-edge-id="e1-2"]',
    ) as SVGCircleElement;
    sourceAnchor.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 40,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 190,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 190,
      }),
    );
    await flow.updateComplete;

    expect(flow.edges).toHaveLength(1);
    expect(flow.edges[0]).toMatchObject({
      id: 'e1-2',
      source: '4',
      target: '3',
      label: 'Keep Me',
      type: 'smoothstep',
    });
    expect(reconnectEvents).toHaveLength(2);
    expect(reconnectEvents[1].detail.handleType).toBe('source');
  });

  test('dropping reconnect anchor on empty pane cancels without modifying edges and dispatches reconnect-end', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    (flow.shadowRoot as any).elementFromPoint = vi.fn(() => renderer);

    const onReconnect = vi.fn();
    const onReconnectEnd = vi.fn();
    flow.addEventListener('reconnect', onReconnect);
    flow.addEventListener('reconnect-end', onReconnectEnd);

    const targetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
    ) as SVGCircleElement;

    targetAnchor.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 0,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        clientX: 500,
        clientY: 500,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        clientX: 500,
        clientY: 500,
      }),
    );
    await flow.updateComplete;

    expect(onReconnect).not.toHaveBeenCalled();
    expect(flow.edges).toEqual([{id: 'e1-2', source: '1', target: '2'}]);
    expect(onReconnectEnd).toHaveBeenCalledTimes(1);
    const detail = (onReconnectEnd.mock.calls[0][0] as CustomEvent).detail;
    expect(detail.edge.id).toBe('e1-2');
    expect(detail.handleType).toBe('target');
    expect(detail.connectionState.isValid).toBeNull();
    expect(
      flow.shadowRoot!.querySelector('.xyflow__connection-path'),
    ).toBeNull();
    expect(
      flow.shadowRoot!.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Reconnection cancelled');
  });

  test('respects isValidConnection during reconnection and emits connect-invalid when validation fails', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.isValidConnection = () => false;
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
      {
        id: '3',
        type: 'output',
        position: {x: 200, y: 150},
        measured: {width: 100, height: 40},
        data: {label: 'Three'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const nodeLookup = (flow as any)._state.nodeLookup;
    nodeLookup.get('1').internals.handleBounds = {
      source: [
        {
          id: null,
          type: 'source',
          nodeId: '1',
          position: 'bottom',
          x: 50,
          y: 40,
          width: 10,
          height: 10,
        },
      ],
      target: [],
    };
    nodeLookup.get('3').internals.handleBounds = {
      source: [],
      target: [
        {
          id: null,
          type: 'target',
          nodeId: '3',
          position: 'top',
          x: 50,
          y: 0,
          width: 10,
          height: 10,
        },
      ],
    };

    const targetHandle3 = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="3"] .lit-flow__handle.target',
    ) as HTMLElement;
    (flow.shadowRoot as any).elementFromPoint = vi.fn(() => targetHandle3);

    const onInvalid = vi.fn();
    const onReconnect = vi.fn();
    const onReconnectEnd = vi.fn();
    flow.addEventListener('connect-invalid', onInvalid);
    flow.addEventListener('reconnect', onReconnect);
    flow.addEventListener('reconnect-end', onReconnectEnd);

    const targetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
    ) as SVGCircleElement;

    targetAnchor.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 0,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 150,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        clientX: 250,
        clientY: 150,
      }),
    );
    await flow.updateComplete;

    expect(onReconnect).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onReconnectEnd).toHaveBeenCalledTimes(1);
    expect(flow.edges).toEqual([{id: 'e1-2', source: '1', target: '2'}]);
  });

  test('exposes accessible non-nested reconnect anchors with zoom-compensated 24px minimum target size', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    expect(flow.reconnectRadius).toBe(12);

    flow.nodes = [
      {
        id: 'A',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Alpha'},
      },
      {
        id: 'B',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Beta'},
      },
    ];
    flow.edges = [
      {id: 'e-ab', source: 'A', target: 'B', label: 'Primary'},
      {id: 'e-ab-2', source: 'A', target: 'B'},
    ];
    await flow.updateComplete;

    const edgeGroup = flow.shadowRoot!.querySelector(
      'g.xyflow__edge[data-edge-id="e-ab"]',
    ) as SVGGElement;
    const sourceAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-source[data-edge-id="e-ab"]',
    ) as SVGCircleElement;
    const targetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e-ab"]',
    ) as SVGCircleElement;
    const secondTargetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e-ab-2"]',
    ) as SVGCircleElement;

    expect(edgeGroup).not.toBeNull();
    expect(sourceAnchor).not.toBeNull();
    expect(targetAnchor).not.toBeNull();

    // Anchors are sibling SVG elements outside <g role="button"> (no nested interactive roles)
    expect(edgeGroup.contains(sourceAnchor)).toBe(false);
    expect(edgeGroup.contains(targetAnchor)).toBe(false);
    expect(sourceAnchor.closest('g[role="button"]')).toBeNull();
    expect(targetAnchor.closest('g[role="button"]')).toBeNull();
    expect(sourceAnchor.parentElement).toBe(edgeGroup.parentElement);

    // Accessible semantics
    for (const anchor of [sourceAnchor, targetAnchor]) {
      expect(anchor.getAttribute('role')).toBe('button');
      expect(anchor.getAttribute('tabindex')).toBe('0');
      expect(anchor.getAttribute('aria-pressed')).toBe('false');
    }
    expect(sourceAnchor.getAttribute('aria-label')).toBe(
      'Reconnect source of edge Primary (e-ab)',
    );
    expect(targetAnchor.getAttribute('aria-label')).toBe(
      'Reconnect target of edge Primary (e-ab)',
    );
    expect(secondTargetAnchor.getAttribute('aria-label')).toBe(
      'Reconnect target of edge A to B (e-ab-2)',
    );
    expect(sourceAnchor.getAttribute('aria-label')).not.toBe(
      targetAnchor.getAttribute('aria-label'),
    );
    expect(targetAnchor.getAttribute('aria-label')).not.toBe(
      secondTargetAnchor.getAttribute('aria-label'),
    );

    // 1.0x zoom -> r = 12 (24px diameter)
    expect(Number(sourceAnchor.getAttribute('r'))).toBe(12);
    expect(Number(targetAnchor.getAttribute('r'))).toBe(12);

    // 0.5x zoom -> r = 24 (48 * 0.5 = 24 CSS px diameter)
    flow.viewport = {x: 0, y: 0, zoom: 0.5};
    expect(Number(sourceAnchor.getAttribute('r'))).toBe(24);
    expect(Number(targetAnchor.getAttribute('r'))).toBe(24);

    // 2.0x zoom -> r = 12 (24 * 2.0 = 48 CSS px diameter)
    flow.viewport = {x: 0, y: 0, zoom: 2};
    expect(Number(sourceAnchor.getAttribute('r'))).toBe(12);
    expect(Number(targetAnchor.getAttribute('r'))).toBe(12);
  });

  test('reconnects target and source endpoints via keyboard and single-pointer click with undo and live announcements', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
      {
        id: '3',
        type: 'output',
        position: {x: 200, y: 150},
        measured: {width: 100, height: 40},
        data: {label: 'Three'},
      },
      {
        id: '4',
        type: 'input',
        position: {x: 0, y: 150},
        measured: {width: 100, height: 40},
        data: {label: 'Four'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', label: 'Flow'}];
    await flow.updateComplete;

    const reconnectStarts: CustomEvent[] = [];
    const reconnects: CustomEvent[] = [];
    const reconnectEnds: CustomEvent[] = [];
    const edgeChanges: CustomEvent[] = [];
    flow.addEventListener('reconnect-start', (e) =>
      reconnectStarts.push(e as CustomEvent),
    );
    flow.addEventListener('reconnect', (e) =>
      reconnects.push(e as CustomEvent),
    );
    flow.addEventListener('reconnect-end', (e) =>
      reconnectEnds.push(e as CustomEvent),
    );
    flow.addEventListener('edges-change', (e) =>
      edgeChanges.push(e as CustomEvent),
    );

    // 1. Keyboard reconnect target from node 2 to node 3
    const targetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
    ) as SVGCircleElement;
    targetAnchor.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    await flow.updateComplete;

    expect(targetAnchor.getAttribute('aria-pressed')).toBe('true');
    expect(targetAnchor.classList.contains('pending-reconnect')).toBe(true);
    expect(reconnectStarts).toHaveLength(1);
    expect(reconnectStarts[0].detail.handleType).toBe('target');
    expect(
      flow.shadowRoot!.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Reconnecting target of edge e1-2');

    // Valid target handles are marked as .connect-candidate, source handles are not
    const targetHandle3 = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="3"] .lit-flow__handle.target',
    ) as HTMLElement;
    const sourceHandle4 = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="4"] .lit-flow__handle.source',
    ) as HTMLElement;
    expect(targetHandle3.classList.contains('connect-candidate')).toBe(true);
    expect(sourceHandle4.classList.contains('connect-candidate')).toBe(false);

    // Activate destination target handle via Space
    targetHandle3.dispatchEvent(
      new KeyboardEvent('keydown', {key: ' ', bubbles: true}),
    );
    await flow.updateComplete;

    expect(flow.edges).toEqual([
      {
        id: 'e1-2',
        source: '1',
        sourceHandle: null,
        target: '3',
        targetHandle: null,
        label: 'Flow',
      },
    ]);
    expect(reconnects).toHaveLength(1);
    expect(reconnects[0].detail.handleType).toBe('target');
    expect(reconnectEnds).toHaveLength(1);
    expect(edgeChanges).toHaveLength(1);
    expect(targetAnchor.getAttribute('aria-pressed')).toBe('false');
    expect(targetHandle3.classList.contains('connect-candidate')).toBe(false);
    expect(
      flow.shadowRoot!.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Reconnected edge e1-2 from 1 to 3');

    // Undo restores previous target
    flow.undo();
    await flow.updateComplete;
    expect(flow.edges[0].target).toBe('2');

    // 2. Single-pointer click reconnect source from node 1 to node 4
    const sourceAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-source[data-edge-id="e1-2"]',
    ) as SVGCircleElement;
    sourceAnchor.dispatchEvent(
      new MouseEvent('click', {bubbles: true, clientX: 50, clientY: 40}),
    );
    await flow.updateComplete;

    expect(sourceAnchor.getAttribute('aria-pressed')).toBe('true');
    expect(sourceHandle4.classList.contains('connect-candidate')).toBe(true);
    expect(targetHandle3.classList.contains('connect-candidate')).toBe(false);

    sourceHandle4.dispatchEvent(
      new MouseEvent('click', {bubbles: true, clientX: 50, clientY: 190}),
    );
    await flow.updateComplete;

    expect(flow.edges[0].source).toBe('4');
    expect(flow.edges[0].target).toBe('2');
    expect(reconnects).toHaveLength(2);
    expect(reconnects[1].detail.handleType).toBe('source');
    expect(sourceAnchor.getAttribute('aria-pressed')).toBe('false');
  });

  test('cancels pending reconnection on Escape or toggle activation and suppresses click after >5px drag', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const onReconnectEnd = vi.fn();
    flow.addEventListener('reconnect-end', onReconnectEnd);

    const targetAnchor = flow.shadowRoot!.querySelector(
      '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
    ) as SVGCircleElement;
    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    // 1. Activate with Space then cancel with Escape
    targetAnchor.dispatchEvent(
      new KeyboardEvent('keydown', {key: ' ', bubbles: true}),
    );
    await flow.updateComplete;
    expect(targetAnchor.getAttribute('aria-pressed')).toBe('true');

    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    );
    await flow.updateComplete;

    expect(targetAnchor.getAttribute('aria-pressed')).toBe('false');
    expect(flow.edges).toEqual([{id: 'e1-2', source: '1', target: '2'}]);
    expect(onReconnectEnd).toHaveBeenCalledTimes(1);
    expect(
      flow
        .shadowRoot!.querySelector('[aria-live="polite"]')
        ?.textContent?.trim(),
    ).toBe('Reconnection cancelled');
    expect(
      flow.shadowRoot!.querySelectorAll('.lit-flow__handle.connect-candidate')
        .length,
    ).toBe(0);

    // 2. Activate with click then cancel with toggle click on same anchor
    targetAnchor.dispatchEvent(
      new MouseEvent('click', {bubbles: true, clientX: 250, clientY: 0}),
    );
    await flow.updateComplete;
    expect(targetAnchor.getAttribute('aria-pressed')).toBe('true');

    targetAnchor.dispatchEvent(
      new MouseEvent('click', {bubbles: true, clientX: 250, clientY: 0}),
    );
    await flow.updateComplete;
    expect(targetAnchor.getAttribute('aria-pressed')).toBe('false');
    expect(flow.edges).toEqual([{id: 'e1-2', source: '1', target: '2'}]);
    expect(onReconnectEnd).toHaveBeenCalledTimes(2);
    expect(
      flow
        .shadowRoot!.querySelector('[aria-live="polite"]')
        ?.textContent?.trim(),
    ).toBe('Reconnection cancelled');

    // 3. Dragging >5px suppresses click-to-connect and leaves no stale pending state
    targetAnchor.dispatchEvent(
      new MouseEvent('mousedown', {bubbles: true, clientX: 250, clientY: 0}),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mouseup', {bubbles: true, clientX: 270, clientY: 0}),
    );
    targetAnchor.dispatchEvent(
      new MouseEvent('click', {bubbles: true, clientX: 270, clientY: 0}),
    );
    await flow.updateComplete;
    expect(targetAnchor.getAttribute('aria-pressed')).toBe('false');
    expect(
      flow.shadowRoot!.querySelectorAll('.lit-flow__handle.connect-candidate')
        .length,
    ).toBe(0);
  });

  test('dispatches connect-start and connect-end on handle pointer connections', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
    ];
    await flow.updateComplete;

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const nodeLookup = (flow as any)._state.nodeLookup;
    nodeLookup.get('1').internals.handleBounds = {
      source: [
        {
          id: null,
          type: 'source',
          nodeId: '1',
          position: 'bottom',
          x: 50,
          y: 40,
          width: 10,
          height: 10,
        },
      ],
      target: [],
    };
    (flow.shadowRoot as any).elementFromPoint = vi.fn(() => renderer);

    const onStart = vi.fn();
    const onEnd = vi.fn();
    flow.addEventListener('connect-start', onStart);
    flow.addEventListener('connect-end', onEnd);

    const sourceHandle = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="1"] .lit-flow__handle.source',
    ) as HTMLElement;
    sourceHandle.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 40,
      }),
    );
    flow.shadowRoot!.dispatchEvent(
      new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 120,
      }),
    );
    await flow.updateComplete;

    expect(onStart).toHaveBeenCalledTimes(1);
    expect((onStart.mock.calls[0][0] as CustomEvent).detail.nodeId).toBe('1');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(
      (onEnd.mock.calls[0][0] as CustomEvent).detail.connectionState,
    ).toBeDefined();
  });

  test('creates unique IDs for parallel connections and prevents duplicate edges on reconnect', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 150, y: 0}, data: {label: 'Two'}},
      {id: '3', position: {x: 300, y: 0}, data: {label: 'Three'}},
    ];
    flow.edges = [
      {id: 'e-1-2', source: '1', target: '2'},
      {id: 'e-1-3', source: '1', target: '3'},
    ];
    await flow.updateComplete;

    const onConnect = vi.fn();
    const onReconnect = vi.fn();
    flow.addEventListener('connect', onConnect);
    flow.addEventListener('reconnect', onReconnect);

    // Connecting 1 -> 2 again creates a distinct parallel edge with a unique ID
    (flow as any)._completeConnection({
      source: '1',
      sourceHandle: null,
      target: '2',
      targetHandle: null,
    });
    expect(flow.edges).toHaveLength(3);
    expect(flow.edges[2].id).toBe('e-1-2-2');
    expect(onConnect).toHaveBeenCalledTimes(1);

    // Attempt to reconnect e-1-3 onto 1 -> 2 (already exists)
    const result = (flow as any)._completeReconnection(
      flow.edges[1],
      {source: '1', sourceHandle: null, target: '2', targetHandle: null},
      'target',
    );
    expect(result).toBe(false);
    expect(flow.edges).toHaveLength(3);
    expect(onReconnect).not.toHaveBeenCalled();
  });

  test('exports addEdge and reconnectEdge helpers from index', () => {
    const initial: EdgeBase[] = [{id: 'e1-2', source: '1', target: '2'}];

    // addEdge prevents duplicates
    const afterDup = addEdge(
      {source: '1', target: '2', sourceHandle: null, targetHandle: null},
      initial,
    );
    expect(afterDup).toHaveLength(1);

    // addEdge appends new unique connections
    const afterAdd = addEdge(
      {source: '1', target: '3', sourceHandle: null, targetHandle: null},
      initial,
    );
    expect(afterAdd).toHaveLength(2);
    expect(afterAdd[1]).toMatchObject({source: '1', target: '3'});

    // reconnectEdge replaces endpoints and preserves metadata
    const withMeta: Array<EdgeBase & {label?: string}> = [
      {
        id: 'custom-1',
        source: '1',
        target: '2',
        type: 'smoothstep',
        label: 'Primary',
      },
    ];
    const reconnected = reconnectEdge(
      withMeta[0],
      {source: '1', target: '3', sourceHandle: null, targetHandle: null},
      withMeta,
      {shouldReplaceId: false},
    );
    expect(reconnected).toHaveLength(1);
    expect(reconnected[0]).toMatchObject({
      id: 'custom-1',
      source: '1',
      target: '3',
      type: 'smoothstep',
      label: 'Primary',
    });
  });
});

describe('edgeTypes, BaseEdge, and HTML EdgeLabelRenderer', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('renders default edge.label inside .xyflow__edgelabel-renderer without foreignObject', async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'Source'},
      },
      {
        id: '2',
        position: {x: 300, y: 120},
        measured: {width: 120, height: 40},
        data: {label: 'Target'},
      },
    ];
    const longLabel =
      'A very long multi-line edge label that exceeds 220px width\nLine 2\nLine 3\nLine 4';
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2', label: longLabel} as any,
    ];
    await flow.updateComplete;

    expect(flow.shadowRoot?.querySelector('foreignObject')).toBeNull();
    const labelRenderer = flow.shadowRoot?.querySelector(
      '.xyflow__viewport > .xyflow__edgelabel-renderer',
    );
    expect(labelRenderer).not.toBeNull();

    const wrapper = labelRenderer?.querySelector(
      '.xyflow__edge-label-wrapper[data-edge-id="e1-2"]',
    ) as HTMLElement | null;
    expect(wrapper).not.toBeNull();
    expect(wrapper?.classList.contains('nopan')).toBe(true);
    expect(wrapper?.style.transform).toContain('translate(-50%, -50%)');
    expect(wrapper?.querySelector('.xyflow__edge-label')?.textContent).toBe(
      longLabel,
    );
  });

  test('dispatches custom edgeTypes using BaseEdge and path utilities with interactive HTML button', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        selected: true,
        data: {label: 'A'},
      },
      {
        id: '2',
        position: {x: 240, y: 100},
        measured: {width: 100, height: 40},
        data: {label: 'B'},
      },
    ];

    let receivedProps: EdgeProps | null = null;
    const onDeleteClick = vi.fn();

    flow.edgeTypes = {
      buttonEdge: (props: EdgeProps) => {
        receivedProps = props;
        const [path, labelX, labelY] = getStraightPath({
          sourceX: props.sourceX,
          sourceY: props.sourceY,
          targetX: props.targetX,
          targetY: props.targetY,
        });
        return {
          svg: BaseEdge({
            id: `custom-${props.id}`,
            path,
            selected: props.selected,
            animated: props.animated,
            markerStart: props.markerStart,
            markerEnd: props.markerEnd,
            className: 'my-custom-edge',
            stroke: '#e11d48',
          }),
          labelX,
          labelY,
          label: html`
            <button
              type="button"
              class="nopan delete-edge-btn"
              style="pointer-events: all;"
              @click="${() => {
                onDeleteClick(props.id);
                flow.edges = flow.edges.filter((e) => e.id !== props.id);
              }}"
            >
              ×
            </button>
          `,
        };
      },
    };

    flow.edges = [
      {
        id: 'e-custom',
        source: '1',
        target: '2',
        type: 'buttonEdge',
        animated: true,
        markerEnd: {type: 'arrowclosed'},
      } as any,
    ];
    await flow.updateComplete;

    expect(receivedProps).not.toBeNull();
    expect(receivedProps!.markerEndId).toBe('lit-flow__arrowclosed');
    expect(receivedProps!.markerEnd).toBe('url(#lit-flow__arrowclosed)');
    expect(receivedProps!.animated).toBe(true);

    const customPath = flow.shadowRoot?.querySelector(
      'path#custom-e-custom.xyflow__edge-path.my-custom-edge',
    );
    expect(customPath).not.toBeNull();
    expect(customPath?.getAttribute('stroke')).toBe('#e11d48');
    expect(customPath?.getAttribute('marker-end')).toBe(
      'url(#lit-flow__arrowclosed)',
    );
    expect(customPath?.classList.contains('animated')).toBe(true);

    // Hit target still exists and clicking it selects the edge
    const hitPath = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e-custom"] .xyflow__edge-interaction',
    );
    expect(hitPath).not.toBeNull();

    // Clicking the interactive HTML button fires its handler without deselecting node 1
    const deleteBtn = flow.shadowRoot?.querySelector(
      '.xyflow__edgelabel-renderer .delete-edge-btn',
    ) as HTMLButtonElement | null;
    expect(deleteBtn).not.toBeNull();
    deleteBtn?.click();
    await flow.updateComplete;

    expect(onDeleteClick).toHaveBeenCalledWith('e-custom');
    expect(flow.edges).toHaveLength(0);
    // Node 1 remains selected (pane click deselection did not fire)
    expect(flow.nodes[0].selected).toBe(true);
  });

  test('typing Delete/Backspace in an input inside an HTML edge label does not delete selected nodes', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        selected: true,
        data: {label: 'A'},
      },
      {
        id: '2',
        position: {x: 200, y: 0},
        data: {label: 'B'},
      },
    ];
    flow.edgeTypes = {
      editable: (props: EdgeProps) => ({
        svg: renderBaseEdge({
          path: props.path,
          selected: props.selected,
        }),
        label: html`
          <input
            type="text"
            class="nopan edge-label-input"
            style="pointer-events: all;"
            value="hello"
          />
        `,
      }),
    };
    flow.edges = [
      {
        id: 'e-edit',
        source: '1',
        target: '2',
        type: 'editable',
        selected: true,
      } as any,
    ];
    await flow.updateComplete;

    const input = flow.shadowRoot?.querySelector(
      '.xyflow__edgelabel-renderer .edge-label-input',
    ) as HTMLInputElement | null;
    expect(input).not.toBeNull();

    input?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Backspace',
        bubbles: true,
        composed: true,
      }),
    );
    input?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Delete',
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;

    expect(flow.nodes).toHaveLength(2);
    expect(flow.edges).toHaveLength(1);
  });

  test('supports validated custom element tags for HTML edge labels and rejects invalid tags', async () => {
    if (!customElements.get('test-edge-badge')) {
      class TestEdgeBadge extends LitElement {
        label = '';
        render() {
          return html`<span class="badge-text">${this.label}</span>`;
        }
      }
      customElements.define('test-edge-badge', TestEdgeBadge);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'B'}},
    ];
    flow.edgeTypes = {
      tagEdge: 'test-edge-badge',
      invalidTagEdge: 'div onclick="alert(1)"',
      descriptorTagEdge: (props: EdgeProps) => ({
        svg: renderBaseEdge({path: props.path}),
        label: {
          tag: 'test-edge-badge',
          props: {label: 'From Descriptor'},
        },
      }),
    };
    flow.edges = [
      {
        id: 'e-tag',
        source: '1',
        target: '2',
        type: 'tagEdge',
        label: 'Active',
      } as any,
      {
        id: 'e-invalid',
        source: '1',
        target: '2',
        type: 'invalidTagEdge',
        label: 'Fallback Label',
      } as any,
      {
        id: 'e-desc',
        source: '1',
        target: '2',
        type: 'descriptorTagEdge',
      } as any,
    ];
    await flow.updateComplete;

    // Custom elements mount inside HTML .xyflow__edgelabel-renderer, never inside <svg>
    expect(
      flow.shadowRoot?.querySelector('svg.xyflow__edges test-edge-badge'),
    ).toBeNull();

    const badge1 = flow.shadowRoot?.querySelector(
      '.xyflow__edgelabel-renderer [data-edge-id="e-tag"] test-edge-badge',
    ) as any;
    expect(badge1).not.toBeNull();
    expect(badge1.label).toBe('Active');

    const badge2 = flow.shadowRoot?.querySelector(
      '.xyflow__edgelabel-renderer [data-edge-id="e-desc"] test-edge-badge',
    ) as any;
    expect(badge2).not.toBeNull();
    expect(badge2.label).toBe('From Descriptor');

    // Invalid tag falls back cleanly to default text label
    const fallbackLabel = flow.shadowRoot?.querySelector(
      '.xyflow__edgelabel-renderer [data-edge-id="e-invalid"] .xyflow__edge-label',
    );
    expect(fallbackLabel?.textContent).toBe('Fallback Label');
  });

  test('resolves built-in edge types automatically, falls back on unknown type, and allows overriding built-ins', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'A'},
      },
      {
        id: '2',
        position: {x: 200, y: 120},
        measured: {width: 100, height: 40},
        data: {label: 'B'},
      },
    ];
    // Register a custom edge type without losing built-ins
    flow.edgeTypes = {
      customOnly: (props: EdgeProps) => renderBaseEdge({path: props.path}),
    };
    flow.edges = [
      {id: 'e-bezier', source: '1', target: '2', type: 'bezier'},
      {id: 'e-straight', source: '1', target: '2', type: 'straight'},
      {id: 'e-smooth', source: '1', target: '2', type: 'smoothstep'},
      {id: 'e-step', source: '1', target: '2', type: 'step'},
      {id: 'e-unknown', source: '1', target: '2', type: 'doesNotExist'},
    ];
    await flow.updateComplete;

    const getD = (id: string) =>
      flow.shadowRoot
        ?.querySelector(
          `.xyflow__edge[data-edge-id="${id}"] .xyflow__edge-path`,
        )
        ?.getAttribute('d');

    expect(getD('e-bezier')).toBeTruthy();
    expect(getD('e-straight')).toBeTruthy();
    expect(getD('e-smooth')).toBeTruthy();
    expect(getD('e-step')).toBeTruthy();
    expect(getD('e-unknown')).toBeTruthy();
    // Parallel edges between the same nodes separate onto distinct paths
    expect(getD('e-unknown')).not.toBe(getD('e-bezier'));
    // Built-in path helpers are re-exported from src/index.ts
    expect(typeof getBezierPath).toBe('function');
    expect(typeof getSmoothStepPath).toBe('function');
    expect(typeof getStraightPath).toBe('function');

    // Overriding a built-in type in edgeTypes takes precedence
    flow.edgeTypes = {
      straight: (props: EdgeProps) =>
        renderBaseEdge({
          path: props.path,
          className: 'overridden-straight',
        }),
    };
    await flow.updateComplete;

    expect(
      flow.shadowRoot?.querySelector(
        '.xyflow__edge[data-edge-id="e-straight"] .xyflow__edge-path.overridden-straight',
      ),
    ).not.toBeNull();

    // Single unknown edge type falls back to the exact default bezier path
    flow.edgeTypes = {};
    flow.edges = [{id: 'single', source: '1', target: '2', type: 'bezier'}];
    await flow.updateComplete;
    const singleBezierD = getD('single');
    flow.edges = [
      {id: 'single', source: '1', target: '2', type: 'doesNotExist'},
    ];
    await flow.updateComplete;
    expect(getD('single')).toBe(singleBezierD);
  });
});

describe('Standardized selection, marquee, cursor cues, inline editing, undo/redo, and controls', () => {
  beforeEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  afterEach(async () => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  test('single-clicking an already-selected node or edge keeps it selected; Ctrl/Meta/Shift toggles multi-select', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'Two'}},
    ];
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2'},
      {id: 'e2-1', source: '2', target: '1'},
    ];
    await flow.updateComplete;

    const node1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement;
    const node2 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="2"]',
    ) as HTMLElement;

    // First single-click selects node 1
    node1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);

    // Second single-click on already-selected node 1 keeps it selected
    node1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);

    // Ctrl+Click adds node 2 to multi-selection (Windows/Linux)
    node2.dispatchEvent(
      new MouseEvent('click', {bubbles: true, ctrlKey: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);
    expect(flow.nodes[1].selected).toBe(true);

    // Ctrl+Enter toggles node 1 off while preserving node 2
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
      }),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(false);
    expect(flow.nodes[1].selected).toBe(true);

    // Single-click edge selects it and clicking again keeps it selected
    const hit1 = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e1-2"] .xyflow__edge-interaction',
    ) as SVGPathElement;
    const edge2Group = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="e2-1"]',
    ) as SVGGElement;

    hit1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;
    expect(flow.edges[0].selected).toBe(true);
    expect(flow.nodes[1].selected).toBe(false);

    hit1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;
    expect(flow.edges[0].selected).toBe(true);

    // Ctrl+Enter on edge 2 adds it to multi-selection
    edge2Group.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
      }),
    );
    await flow.updateComplete;
    expect(flow.edges[0].selected).toBe(true);
    expect(flow.edges[1].selected).toBe(true);

    // Ctrl+Click on edge 1 toggles it off
    hit1.dispatchEvent(new MouseEvent('click', {bubbles: true, ctrlKey: true}));
    await flow.updateComplete;
    expect(flow.edges[0].selected).toBe(false);
    expect(flow.edges[1].selected).toBe(true);
  });

  test('marqueeMode defaults to partial intersection and supports full enclosure', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    expect(flow.marqueeMode).toBe('partial');

    flow.nodes = [
      {
        id: '1',
        position: {x: 100, y: 100},
        measured: {width: 100, height: 50},
        data: {label: 'One'},
      },
      {
        id: '2',
        position: {x: 350, y: 350},
        measured: {width: 100, height: 50},
        data: {label: 'Two'},
      },
    ];
    await flow.updateComplete;

    // Selection rect partially overlaps node 1 (100..200, 100..150) via (50..120, 50..120)
    (flow as any)._selectionRect = {x: 50, y: 50, width: 70, height: 70};
    (flow as any)._performSelection(false);
    expect(flow.nodes[0].selected).toBe(true);
    expect(!!flow.nodes[1].selected).toBe(false);

    // Switching to marqueeMode="full" requires complete enclosure
    flow.marqueeMode = 'full';
    (flow as any)._selectionRect = {x: 50, y: 50, width: 70, height: 70};
    (flow as any)._performSelection(false);
    expect(flow.nodes[0].selected).toBe(false);

    // Full enclosure box (90..210, 90..160) selects node 1 in full mode
    (flow as any)._selectionRect = {x: 90, y: 90, width: 120, height: 70};
    (flow as any)._performSelection(false);
    expect(flow.nodes[0].selected).toBe(true);
  });

  test('applies mode-pan and mode-select classes on renderer and wires LitControls mode & lock toggles', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow show-controls></lit-flow>`,
    );
    await flow.updateComplete;

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    expect(renderer.classList.contains('mode-pan')).toBe(true);
    expect(renderer.classList.contains('mode-select')).toBe(false);

    const controls = flow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls;
    expect(controls).toBeTruthy();
    await controls.updateComplete;

    const modeBtn = controls.shadowRoot?.querySelector(
      'button.mode-toggle',
    ) as HTMLButtonElement;
    modeBtn.click();
    await flow.updateComplete;
    expect(flow.selectionMode).toBe('select');
    expect(renderer.classList.contains('mode-select')).toBe(true);

    const lockBtn = controls.shadowRoot?.querySelector(
      'button.lock-toggle',
    ) as HTMLButtonElement;
    lockBtn.click();
    await flow.updateComplete;
    expect(flow.nodesDraggable).toBe(false);
    expect(flow.nodesConnectable).toBe(false);

    lockBtn.click();
    await flow.updateComplete;
    expect(flow.nodesDraggable).toBe(true);
    expect(flow.nodesConnectable).toBe(true);
  });

  test('replaces window.prompt with inline editing on drop, double-click, and F2, emitting nodes-change on commit', async () => {
    const promptSpy = vi
      .spyOn(window, 'prompt')
      .mockImplementation(() => 'bad');
    const flow = await fixture<LitFlow>(
      html`<lit-flow prompt-on-drop></lit-flow>`,
    );
    await flow.updateComplete;

    const nodesChangeSpy = vi.fn();
    const dropSpy = vi.fn();
    flow.addEventListener('nodes-change', nodesChangeSpy);
    flow.addEventListener('node-drop', dropSpy);

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    const dropEvent = new Event('drop', {bubbles: true, cancelable: true});
    Object.defineProperty(dropEvent, 'dataTransfer', {
      value: {getData: () => 'default'},
    });
    Object.defineProperty(dropEvent, 'clientX', {value: 120});
    Object.defineProperty(dropEvent, 'clientY', {value: 80});
    renderer.dispatchEvent(dropEvent);
    await flow.updateComplete;

    expect(promptSpy).not.toHaveBeenCalled();
    expect(dropSpy).toHaveBeenCalledTimes(1);
    expect(flow.nodes).toHaveLength(1);

    const nodeEl = flow.shadowRoot?.querySelector('.xyflow__node') as LitNode;
    await nodeEl.updateComplete;
    const input = nodeEl.querySelector(
      'input.node-label-input',
    ) as HTMLInputElement;
    expect(input).not.toBeNull();

    // Commit via Enter
    input.value = 'Custom Dropped Node';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    await flow.updateComplete;
    await nodeEl.updateComplete;

    expect((flow.nodes[0].data as any).label).toBe('Custom Dropped Node');
    expect(nodeEl.querySelector('input.node-label-input')).toBeNull();
    expect(nodesChangeSpy).toHaveBeenCalled();
    const lastChanges =
      nodesChangeSpy.mock.calls[nodesChangeSpy.mock.calls.length - 1][0].detail
        .changes;
    expect(lastChanges[0]).toMatchObject({
      id: flow.nodes[0].id,
      type: 'replace',
    });

    // Double-click opens inline editor and Escape cancels/reverts
    nodeEl.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await flow.updateComplete;
    await nodeEl.updateComplete;
    const dblInput = nodeEl.querySelector(
      'input.node-label-input',
    ) as HTMLInputElement;
    expect(dblInput).not.toBeNull();
    dblInput.value = 'Should Revert';
    dblInput.dispatchEvent(new Event('input', {bubbles: true}));
    dblInput.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    );
    await flow.updateComplete;
    await nodeEl.updateComplete;
    expect((flow.nodes[0].data as any).label).toBe('Custom Dropped Node');

    // F2 opens inline editor and blur commits
    nodeEl.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'F2', bubbles: true}),
    );
    await flow.updateComplete;
    await nodeEl.updateComplete;
    const f2Input = nodeEl.querySelector(
      'input.node-label-input',
    ) as HTMLInputElement;
    expect(f2Input).not.toBeNull();
    f2Input.value = 'Committed On Blur';
    f2Input.dispatchEvent(new Event('input', {bubbles: true}));
    f2Input.dispatchEvent(new FocusEvent('blur'));
    await flow.updateComplete;
    expect((flow.nodes[0].data as any).label).toBe('Committed On Blur');
  });

  test('supports bounded undo/redo across delete, drag, connect, drop, and label edits with shortcuts, focus guards, and aria-live announcements', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 10, y: 20},
        selected: true,
        data: {label: 'One'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 200, y: 20},
        data: {label: 'Two'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    expect(flow.canUndo).toBe(false);
    expect(flow.canRedo).toBe(false);

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    // Delete selected node 1 + connected edge
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Delete', bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);
    expect(flow.edges).toEqual([]);
    expect(flow.canUndo).toBe(true);

    // Ctrl+Z undoes deletion and announces via aria-live
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'z', ctrlKey: true, bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
    expect(flow.edges.map((e) => e.id)).toEqual(['e1-2']);
    expect(flow.canRedo).toBe(true);
    expect(
      flow.shadowRoot?.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Undid');

    // Ctrl+Shift+Z redoes deletion
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);
    expect(flow.edges).toEqual([]);
    expect(
      flow.shadowRoot?.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Redid');

    // Cmd+Z undoes again, Ctrl+Y redoes
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'z', metaKey: true, bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);

    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'y', ctrlKey: true, bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);

    // Focus guard: Cmd/Ctrl+Z inside an input or contenteditable does NOT undo
    const input = document.createElement('input');
    renderer.appendChild(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);
    input.remove();

    const editableDiv = document.createElement('div');
    editableDiv.setAttribute('contenteditable', 'true');
    renderer.appendChild(editableDiv);
    editableDiv.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        metaKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);
    editableDiv.remove();

    // Public API undo restores nodes
    expect(flow.undo()).toBe(true);
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
  });

  test('batches a multi-frame drag into a single undo entry and respects historyLimit and disableHistory', async () => {
    const makeMouseEvent = (type: string, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0,
      });
      Object.defineProperty(ev, 'view', {value: window});
      return ev;
    };

    const flow = await fixture<LitFlow>(
      html`<lit-flow history-limit="2"></lit-flow>`,
    );
    expect(flow.historyLimit).toBe(2);
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        measured: {width: 120, height: 40},
        data: {label: 'One'},
      },
    ];
    await flow.updateComplete;

    vi.spyOn(flow._renderer!, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement;

    // Drag across 5 mousemove frames -> must produce only 1 undo entry
    nodeEl.dispatchEvent(makeMouseEvent('mousedown', 100, 100));
    for (let step = 1; step <= 5; step++) {
      window.dispatchEvent(
        makeMouseEvent('mousemove', 100 + step * 10, 100 + step * 5),
      );
    }
    window.dispatchEvent(makeMouseEvent('mouseup', 150, 125));
    await flow.updateComplete;

    expect(flow.nodes[0].position).toEqual({x: 60, y: 45});
    expect(flow.canUndo).toBe(true);
    expect(flow.undo()).toBe(true);
    expect(flow.nodes[0].position).toEqual({x: 10, y: 20});
    expect(flow.canUndo).toBe(false);

    // Bounded historyLimit = 2: 3 drops should only allow 2 undos
    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    for (let i = 0; i < 3; i++) {
      const dropEv = new Event('drop', {bubbles: true, cancelable: true});
      Object.defineProperty(dropEv, 'dataTransfer', {
        value: {getData: () => 'default'},
      });
      Object.defineProperty(dropEv, 'clientX', {value: 50 + i * 20});
      Object.defineProperty(dropEv, 'clientY', {value: 50});
      renderer.dispatchEvent(dropEv);
    }
    expect(flow.undo()).toBe(true);
    expect(flow.undo()).toBe(true);
    expect(flow.undo()).toBe(false);

    // disable-history opts out cleanly
    const controlled = await fixture<LitFlow>(
      html`<lit-flow disable-history></lit-flow>`,
    );
    expect(controlled.disableHistory).toBe(true);
    controlled.nodes = [
      {id: 'a', position: {x: 0, y: 0}, selected: true, data: {label: 'A'}},
    ];
    await controlled.updateComplete;
    const controlledRenderer = controlled.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    controlledRenderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Delete', bubbles: true}),
    );
    expect(controlled.nodes).toHaveLength(0);
    expect(controlled.canUndo).toBe(false);
    expect(controlled.undo()).toBe(false);
  });

  describe('pointer and hover events', () => {
    function makeMouseEvent(type: string, x: number, y: number): MouseEvent {
      const ev = new MouseEvent(type, {
        bubbles: type !== 'mouseenter' && type !== 'mouseleave',
        cancelable: true,
        clientX: x,
        clientY: y,
        button: 0,
      });
      Object.defineProperty(ev, 'view', {value: window});
      Object.defineProperty(ev, 'pageX', {value: x});
      Object.defineProperty(ev, 'pageY', {value: y});
      return ev;
    }

    test('emits composed bubbling node pointer and hover events with {node, event}', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'n1', position: {x: 10, y: 20}, data: {label: 'Alpha'}},
        {id: 'n2', position: {x: 200, y: 40}, data: {label: 'Beta'}},
      ];
      await flow.updateComplete;

      const host = document.body;
      const received: Array<{
        type: string;
        bubbles: boolean;
        composed: boolean;
        detail: NodePointerEventDetail;
      }> = [];
      const paneEvents: string[] = [];

      for (const name of [
        'node-click',
        'node-dblclick',
        'node-mouseenter',
        'node-mouseleave',
        'node-contextmenu',
      ] as const) {
        host.addEventListener(name, (e) => {
          received.push({
            type: e.type,
            bubbles: e.bubbles,
            composed: e.composed,
            detail: e.detail,
          });
        });
      }
      for (const name of [
        'pane-click',
        'pane-dblclick',
        'pane-contextmenu',
      ] as const) {
        host.addEventListener(name, (e) => paneEvents.push(e.type));
      }

      const nodeEl = flow.shadowRoot?.querySelector(
        '.xyflow__node[data-id="n1"]',
      ) as HTMLElement;
      expect(nodeEl).toBeTruthy();

      const enterEv = makeMouseEvent('mouseenter', 15, 25);
      const clickEv = makeMouseEvent('click', 15, 25);
      const dblClickEv = makeMouseEvent('dblclick', 15, 25);
      const contextEv = makeMouseEvent('contextmenu', 15, 25);
      const leaveEv = makeMouseEvent('mouseleave', 15, 25);

      nodeEl.dispatchEvent(enterEv);
      nodeEl.dispatchEvent(clickEv);
      nodeEl.dispatchEvent(dblClickEv);
      nodeEl.dispatchEvent(contextEv);
      nodeEl.dispatchEvent(leaveEv);

      expect(received.map((r) => r.type)).toEqual([
        'node-mouseenter',
        'node-click',
        'node-dblclick',
        'node-contextmenu',
        'node-mouseleave',
      ]);
      for (const item of received) {
        expect(item.bubbles).toBe(true);
        expect(item.composed).toBe(true);
        expect(item.detail.node.id).toBe('n1');
      }
      expect(received[0].detail.event).toBe(enterEv);
      expect(received[1].detail.event).toBe(clickEv);
      expect(received[2].detail.event).toBe(dblClickEv);
      expect(received[3].detail.event).toBe(contextEv);
      expect(received[4].detail.event).toBe(leaveEv);
      expect(paneEvents).toEqual([]);
    });

    test('emits composed bubbling edge pointer and hover events with {edge, event}', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'n1', position: {x: 0, y: 0}, data: {label: 'One'}},
        {id: 'n2', position: {x: 200, y: 0}, data: {label: 'Two'}},
      ];
      flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2', label: 'Link'}];
      await flow.updateComplete;

      const host = document.body;
      const received: Array<{
        type: string;
        bubbles: boolean;
        composed: boolean;
        detail: EdgePointerEventDetail;
      }> = [];
      const paneEvents: string[] = [];

      for (const name of [
        'edge-click',
        'edge-dblclick',
        'edge-mouseenter',
        'edge-mouseleave',
        'edge-contextmenu',
      ] as const) {
        host.addEventListener(name, (e) => {
          received.push({
            type: e.type,
            bubbles: e.bubbles,
            composed: e.composed,
            detail: e.detail,
          });
        });
      }
      for (const name of [
        'pane-click',
        'pane-dblclick',
        'pane-contextmenu',
      ] as const) {
        host.addEventListener(name, (e) => paneEvents.push(e.type));
      }

      const edgeGroup = flow.shadowRoot?.querySelector(
        'g.xyflow__edge[data-edge-id="e1-2"]',
      ) as SVGGElement;
      const interactionPath = edgeGroup?.querySelector(
        '.xyflow__edge-interaction',
      ) as SVGPathElement;
      expect(edgeGroup).toBeTruthy();
      expect(interactionPath).toBeTruthy();

      const enterEv = makeMouseEvent('mouseenter', 100, 10);
      const clickEv = makeMouseEvent('click', 100, 10);
      const dblClickEv = makeMouseEvent('dblclick', 100, 10);
      const contextEv = makeMouseEvent('contextmenu', 100, 10);
      const leaveEv = makeMouseEvent('mouseleave', 100, 10);

      edgeGroup.dispatchEvent(enterEv);
      interactionPath.dispatchEvent(clickEv);
      interactionPath.dispatchEvent(dblClickEv);
      interactionPath.dispatchEvent(contextEv);
      edgeGroup.dispatchEvent(leaveEv);

      expect(received.map((r) => r.type)).toEqual([
        'edge-mouseenter',
        'edge-click',
        'edge-dblclick',
        'edge-contextmenu',
        'edge-mouseleave',
      ]);
      for (const item of received) {
        expect(item.bubbles).toBe(true);
        expect(item.composed).toBe(true);
        expect(item.detail.edge.id).toBe('e1-2');
      }
      expect(received[0].detail.event).toBe(enterEv);
      expect(received[1].detail.event).toBe(clickEv);
      expect(received[2].detail.event).toBe(dblClickEv);
      expect(received[3].detail.event).toBe(contextEv);
      expect(received[4].detail.event).toBe(leaveEv);
      expect(paneEvents).toEqual([]);
    });

    test('emits composed bubbling pane pointer events with flow coordinates', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      await flow.updateComplete;

      const renderer = flow.shadowRoot?.querySelector(
        '.xyflow__renderer',
      ) as HTMLElement;
      vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
        left: 20,
        top: 10,
        right: 820,
        bottom: 610,
        width: 800,
        height: 600,
        x: 20,
        y: 10,
        toJSON: () => ({}),
      });

      flow.viewport = {x: 40, y: 20, zoom: 2};

      const host = document.body;
      const received: Array<{
        type: string;
        bubbles: boolean;
        composed: boolean;
        detail: PanePointerEventDetail;
      }> = [];

      for (const name of [
        'pane-click',
        'pane-dblclick',
        'pane-contextmenu',
      ] as const) {
        host.addEventListener(name, (e) => {
          received.push({
            type: e.type,
            bubbles: e.bubbles,
            composed: e.composed,
            detail: e.detail,
          });
        });
      }

      // client (160, 110) -> relative (140, 100) -> flow ((140-40)/2, (100-20)/2) = (50, 40)
      const clickEv = makeMouseEvent('click', 160, 110);
      const dblClickEv = makeMouseEvent('dblclick', 160, 110);
      const contextEv = makeMouseEvent('contextmenu', 160, 110);

      renderer.dispatchEvent(clickEv);
      renderer.dispatchEvent(dblClickEv);
      renderer.dispatchEvent(contextEv);

      expect(received.map((r) => r.type)).toEqual([
        'pane-click',
        'pane-dblclick',
        'pane-contextmenu',
      ]);
      for (const item of received) {
        expect(item.bubbles).toBe(true);
        expect(item.composed).toBe(true);
        expect(item.detail.position).toEqual({x: 50, y: 40});
      }
      expect(received[0].detail.event).toBe(clickEv);
      expect(received[1].detail.event).toBe(dblClickEv);
      expect(received[2].detail.event).toBe(contextEv);
    });

    test('hovering nodes and edges does not mutate selection or emit selection-change', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {
          id: 'n1',
          position: {x: 0, y: 0},
          selected: true,
          data: {label: 'Selected'},
        },
        {
          id: 'n2',
          position: {x: 200, y: 0},
          selected: false,
          data: {label: 'Unselected'},
        },
      ];
      flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2', selected: false}];
      await flow.updateComplete;

      const onSelectionChange = vi.fn();
      flow.addEventListener('selection-change', onSelectionChange);

      const node2 = flow.shadowRoot?.querySelector(
        '.xyflow__node[data-id="n2"]',
      ) as HTMLElement;
      const edgeGroup = flow.shadowRoot?.querySelector(
        'g.xyflow__edge[data-edge-id="e1-2"]',
      ) as SVGGElement;

      node2.dispatchEvent(makeMouseEvent('mouseenter', 210, 10));
      node2.dispatchEvent(makeMouseEvent('mouseleave', 210, 10));
      edgeGroup.dispatchEvent(makeMouseEvent('mouseenter', 100, 10));
      edgeGroup.dispatchEvent(makeMouseEvent('mouseleave', 100, 10));

      expect(onSelectionChange).not.toHaveBeenCalled();
      expect(flow.getNode('n1')?.selected).toBe(true);
      expect(flow.getNode('n2')?.selected).toBe(false);
      expect(flow.getEdge('e1-2')?.selected).toBe(false);
    });

    test('suppresses node-click after node drag and pane-click after marquee selection', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: '1', position: {x: 10, y: 20}, data: {label: 'Draggable'}},
      ];
      await flow.updateComplete;

      const renderer = flow.shadowRoot?.querySelector(
        '.xyflow__renderer',
      ) as HTMLElement;
      vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 800,
        bottom: 600,
        width: 800,
        height: 600,
        toJSON: () => ({}),
      });
      renderer.setPointerCapture = vi.fn();
      renderer.releasePointerCapture = vi.fn();

      const onNodeClick = vi.fn();
      const onPaneClick = vi.fn();
      flow.addEventListener('node-click', onNodeClick);
      flow.addEventListener('pane-click', onPaneClick);

      const nodeEl = flow.shadowRoot?.querySelector(
        '.xyflow__node[data-id="1"]',
      ) as HTMLElement;

      // Simulate a node drag followed immediately by a click
      nodeEl.dispatchEvent(makeMouseEvent('mousedown', 50, 50));
      window.dispatchEvent(makeMouseEvent('mousemove', 90, 80));
      window.dispatchEvent(makeMouseEvent('mouseup', 90, 80));
      nodeEl.dispatchEvent(makeMouseEvent('click', 90, 80));
      await flow.updateComplete;

      expect(onNodeClick).not.toHaveBeenCalled();
      expect(onPaneClick).not.toHaveBeenCalled();

      // Wait for suppression flag reset, then confirm normal click still works
      await new Promise((r) => setTimeout(r, 10));
      nodeEl.dispatchEvent(makeMouseEvent('click', 90, 80));
      expect(onNodeClick).toHaveBeenCalledTimes(1);

      // Simulate a marquee selection drag on the pane followed immediately by a click
      flow.selectionMode = 'select';
      await flow.updateComplete;

      const mkPointer = (type: string, x: number, y: number) => {
        const ev = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
        });
        Object.defineProperty(ev, 'pointerId', {value: 1});
        return ev;
      };

      renderer.dispatchEvent(mkPointer('pointerdown', 10, 10));
      renderer.dispatchEvent(mkPointer('pointermove', 200, 200));
      renderer.dispatchEvent(mkPointer('pointerup', 200, 200));
      renderer.dispatchEvent(makeMouseEvent('click', 200, 200));

      expect(onPaneClick).not.toHaveBeenCalled();

      // After suppression resets, normal pane click emits pane-click
      await new Promise((r) => setTimeout(r, 10));
      renderer.dispatchEvent(makeMouseEvent('click', 300, 300));
      expect(onPaneClick).toHaveBeenCalledTimes(1);
    });

    test('propagates preventDefault() on contextmenu events to underlying DOM event', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'n1', position: {x: 0, y: 0}, data: {label: 'One'}},
        {id: 'n2', position: {x: 200, y: 0}, data: {label: 'Two'}},
      ];
      flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2'}];
      await flow.updateComplete;

      const nodeEl = flow.shadowRoot?.querySelector(
        '.xyflow__node[data-id="n1"]',
      ) as HTMLElement;
      const edgePath = flow.shadowRoot?.querySelector(
        'g.xyflow__edge[data-edge-id="e1-2"] .xyflow__edge-interaction',
      ) as SVGPathElement;
      const renderer = flow.shadowRoot?.querySelector(
        '.xyflow__renderer',
      ) as HTMLElement;

      // Without preventDefault(), native events remain un-canceled
      const rawNodeEv1 = makeMouseEvent('contextmenu', 10, 10);
      const rawEdgeEv1 = makeMouseEvent('contextmenu', 100, 10);
      const rawPaneEv1 = makeMouseEvent('contextmenu', 300, 300);
      nodeEl.dispatchEvent(rawNodeEv1);
      edgePath.dispatchEvent(rawEdgeEv1);
      renderer.dispatchEvent(rawPaneEv1);
      expect(rawNodeEv1.defaultPrevented).toBe(false);
      expect(rawEdgeEv1.defaultPrevented).toBe(false);
      expect(rawPaneEv1.defaultPrevented).toBe(false);

      // With preventDefault(), all three cancelable contextmenu events cancel the native DOM event
      flow.addEventListener('node-contextmenu', (e) => {
        expect(e.cancelable).toBe(true);
        e.preventDefault();
      });
      flow.addEventListener('edge-contextmenu', (e) => {
        expect(e.cancelable).toBe(true);
        e.preventDefault();
      });
      flow.addEventListener('pane-contextmenu', (e) => {
        expect(e.cancelable).toBe(true);
        e.preventDefault();
      });

      const rawNodeEv2 = makeMouseEvent('contextmenu', 10, 10);
      const rawEdgeEv2 = makeMouseEvent('contextmenu', 100, 10);
      const rawPaneEv2 = makeMouseEvent('contextmenu', 300, 300);
      nodeEl.dispatchEvent(rawNodeEv2);
      edgePath.dispatchEvent(rawEdgeEv2);
      renderer.dispatchEvent(rawPaneEv2);
      expect(rawNodeEv2.defaultPrevented).toBe(true);
      expect(rawEdgeEv2.defaultPrevented).toBe(true);
      expect(rawPaneEv2.defaultPrevented).toBe(true);
    });
  });

  test('set nodes defaults missing/nullish data, filters non-object entries, and renders safely', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      null,
      undefined,
      42,
      'invalid',
      ['nested'],
      {id: 'no-data', position: {x: 10, y: 20}},
      {id: 'null-data', position: {x: 30, y: 40}, data: null},
      {id: 'with-label', position: {x: 50, y: 60}, data: {label: 'Hello'}},
    ] as any;
    await flow.updateComplete;

    expect(flow.nodes).toHaveLength(3);
    expect(flow.nodes[0].data).toEqual({});
    expect(flow.nodes[1].data).toEqual({});
    expect(flow.nodes[2].data).toEqual({label: 'Hello'});

    const renderedNodes = flow.shadowRoot?.querySelectorAll('.xyflow__node');
    expect(renderedNodes?.length).toBe(3);
    expect(renderedNodes?.[0].getAttribute('aria-label')).toBe('Node no-data');
    expect(renderedNodes?.[2].getAttribute('aria-label')).toBe('Node Hello');
  });

  test('set edges guards non-array and nullish/non-object entries and always returns an array', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 100, y: 0}, data: {label: 'Two'}},
    ];

    flow.edges = null as any;
    await flow.updateComplete;
    expect(Array.isArray(flow.edges)).toBe(true);
    expect(flow.edges).toEqual([]);

    flow.edges = 'not-an-array' as any;
    await flow.updateComplete;
    expect(Array.isArray(flow.edges)).toBe(true);
    expect(flow.edges).toEqual([]);

    flow.edges = [
      null,
      undefined,
      123,
      'bad-edge',
      ['arr'],
      {id: 'e1-2', source: '1', target: '2'},
    ] as any;
    await flow.updateComplete;
    expect(flow.edges).toHaveLength(1);
    expect(flow.edges[0].id).toBe('e1-2');
  });

  test('LitGeminiImageNode handles nullish data, clearing imageUrl, error status, and broken image @error', async () => {
    const imageNode = await fixture<
      HTMLElement & {
        data: any;
        imageUrl: string;
        status: string;
        errorMessage: string;
        updateComplete: Promise<boolean>;
      }
    >(html`<lit-gemini-image-node></lit-gemini-image-node>`);

    imageNode.data = {
      imageUrl: 'https://example.com/pic.png',
      status: 'success',
    };
    await imageNode.updateComplete;
    expect(imageNode.imageUrl).toBe('https://example.com/pic.png');
    expect(imageNode.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/pic.png',
    );

    // Clearing imageUrl to empty string clears prior value
    imageNode.data = {imageUrl: ''};
    await imageNode.updateComplete;
    expect(imageNode.imageUrl).toBe('');
    expect(imageNode.querySelector('img')).toBeNull();
    expect(imageNode.textContent).toContain('No image generated');

    // Setting data = null does not throw and resets state
    imageNode.data = {
      imageUrl: 'https://example.com/stale.png',
      status: 'error',
      errorMessage: 'API quota exceeded',
    };
    await imageNode.updateComplete;
    expect(imageNode.querySelector('.image-error')?.textContent).toContain(
      'API quota exceeded',
    );
    expect(imageNode.querySelector('img')).toBeNull();
    expect(imageNode.querySelector('[role="alert"]')).not.toBeNull();

    imageNode.data = null;
    await imageNode.updateComplete;
    expect(imageNode.imageUrl).toBe('');
    expect(imageNode.status).toBe('idle');
    expect(imageNode.errorMessage).toBe('');
    expect(imageNode.textContent).toContain('No image generated');

    // Broken image triggers @error and displays error state
    imageNode.data = {
      imageUrl: 'https://example.com/broken.png',
      status: 'success',
    };
    await imageNode.updateComplete;
    const img = imageNode.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    img.dispatchEvent(new Event('error'));
    await imageNode.updateComplete;
    expect(imageNode.status).toBe('error');
    expect(imageNode.querySelector('.image-error')?.textContent).toContain(
      'Failed to load image',
    );
    expect(imageNode.querySelector('img')).toBeNull();
  });

  test('LitGeminiPromptNode handles nullish data, clearing prompt, empty submit guard, and loading state', async () => {
    const promptNode = await fixture<
      HTMLElement & {
        nodeId: string;
        data: any;
        prompt: string;
        loading: boolean;
        updateComplete: Promise<boolean>;
      }
    >(html`<lit-gemini-prompt-node></lit-gemini-prompt-node>`);
    promptNode.nodeId = 'p1';

    const events: CustomEvent[] = [];
    promptNode.addEventListener('gemini-generate', (e) => {
      events.push(e as CustomEvent);
    });

    // Empty prompt disables Generate and blocks dispatch
    const button = promptNode.querySelector('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    button.click();
    expect(events).toHaveLength(0);

    // Whitespace-only prompt stays disabled and blocks dispatch
    promptNode.data = {prompt: '   '};
    await promptNode.updateComplete;
    expect(button.disabled).toBe(true);
    button.click();
    expect(events).toHaveLength(0);

    // Valid prompt enables Generate and dispatches gemini-generate
    promptNode.data = {prompt: 'A sunset over mountains'};
    await promptNode.updateComplete;
    expect(button.disabled).toBe(false);
    expect(button.textContent?.trim()).toBe('Generate');
    button.click();
    expect(events).toHaveLength(1);
    expect(events[0].detail).toEqual({
      id: 'p1',
      prompt: 'A sunset over mountains',
    });

    // Loading state disables Generate, shows loading label, and blocks duplicate clicks
    promptNode.loading = true;
    await promptNode.updateComplete;
    expect(button.disabled).toBe(true);
    expect(button.textContent?.trim()).toBe('Generating...');
    button.click();
    expect(events).toHaveLength(1);

    // Clearing prompt to empty string clears prior value
    promptNode.loading = false;
    promptNode.data = {prompt: ''};
    await promptNode.updateComplete;
    expect(promptNode.prompt).toBe('');
    expect(button.disabled).toBe(true);

    // Setting data = null does not throw and clears prior values
    promptNode.data = {prompt: 'Temp', loading: true};
    await promptNode.updateComplete;
    promptNode.data = null;
    await promptNode.updateComplete;
    expect(promptNode.prompt).toBe('');
    expect(promptNode.loading).toBe(false);
  });
});

describe('Multigraph routing, self-loops, sanitized edge styling, and unique connection IDs', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  function parseLabelTranslate(el: HTMLElement | null): {x: number; y: number} {
    const transform = el?.style.transform || '';
    const match = transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/g);
    const last = match?.[match.length - 1] || '';
    const coords = last.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
    return {
      x: coords ? Number(coords[1]) : NaN,
      y: coords ? Number(coords[2]) : NaN,
    };
  }

  test('separates parallel same-direction edges symmetrically with matching interaction paths and distinct labels', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'dan',
        position: {x: 0, y: 100},
        measured: {width: 120, height: 40},
        data: {label: 'Dan'},
      },
      {
        id: 'members',
        position: {x: 320, y: 100},
        measured: {width: 120, height: 40},
        data: {label: 'Members'},
      },
    ];
    flow.edges = [
      {id: 'e1', source: 'dan', target: 'members', label: 'Write'},
      {id: 'e2', source: 'dan', target: 'members', label: 'Read'},
      {id: 'e3', source: 'dan', target: 'members', label: 'Audit'},
    ];
    await flow.updateComplete;

    const paths = ['e1', 'e2', 'e3'].map((id) => {
      const group = flow.shadowRoot?.querySelector(
        `.xyflow__edge[data-edge-id="${id}"]`,
      );
      return {
        visible: group?.querySelector('.xyflow__edge-path')?.getAttribute('d'),
        interaction: group
          ?.querySelector('.xyflow__edge-interaction')
          ?.getAttribute('d'),
      };
    });

    // All three paths must be distinct cubic curves and match their hit-test paths
    expect(new Set(paths.map((p) => p.visible)).size).toBe(3);
    for (const p of paths) {
      expect(p.visible).toBeTruthy();
      expect(p.interaction).toBe(p.visible);
    }

    // Labels must be symmetrically separated along the perpendicular (Y) axis
    const labels = ['e1', 'e2', 'e3'].map((id) =>
      parseLabelTranslate(
        flow.shadowRoot?.querySelector(
          `.xyflow__edge-label-wrapper[data-edge-id="${id}"]`,
        ) as HTMLElement | null,
      ),
    );
    expect(labels[0].y).toBeLessThan(labels[1].y);
    expect(labels[1].y).toBeLessThan(labels[2].y);
    expect(Math.abs(labels[1].y - labels[0].y)).toBeGreaterThan(30);
    expect(Math.abs(labels[2].y - labels[1].y)).toBeCloseTo(
      Math.abs(labels[1].y - labels[0].y),
      3,
    );
  });

  test('separates bidirectional edges (A -> B and B -> A) to opposite sides of the chord', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'dan',
        position: {x: 0, y: 100},
        measured: {width: 120, height: 40},
        data: {label: 'Dan'},
      },
      {
        id: 'members',
        position: {x: 320, y: 100},
        measured: {width: 120, height: 40},
        data: {label: 'Members'},
      },
    ];
    flow.edges = [
      {id: 'supply', source: 'dan', target: 'members', label: 'Supply'},
      {id: 'create', source: 'members', target: 'dan', label: 'Created'},
    ];
    await flow.updateComplete;

    const supplyPath = flow.shadowRoot
      ?.querySelector('.xyflow__edge[data-edge-id="supply"] .xyflow__edge-path')
      ?.getAttribute('d');
    const createPath = flow.shadowRoot
      ?.querySelector('.xyflow__edge[data-edge-id="create"] .xyflow__edge-path')
      ?.getAttribute('d');
    expect(supplyPath).toBeTruthy();
    expect(createPath).toBeTruthy();
    expect(supplyPath).not.toBe(createPath);

    const supplyLabel = parseLabelTranslate(
      flow.shadowRoot?.querySelector(
        '.xyflow__edge-label-wrapper[data-edge-id="supply"]',
      ) as HTMLElement | null,
    );
    const createLabel = parseLabelTranslate(
      flow.shadowRoot?.querySelector(
        '.xyflow__edge-label-wrapper[data-edge-id="create"]',
      ) as HTMLElement | null,
    );
    // Labels must be on opposite sides of the horizontal chord with non-zero vertical separation
    expect(Math.abs(supplyLabel.y - createLabel.y)).toBeGreaterThan(35);
  });

  test('renders self-loops outside node bounds and scales radius for multiple self-loops', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'caretaker',
        position: {x: 100, y: 200},
        measured: {width: 140, height: 48},
        data: {label: 'Caretaker'},
      },
    ];
    flow.edges = [
      {
        id: 'self-1',
        source: 'caretaker',
        target: 'caretaker',
        label: 'Rotate Key',
      },
      {
        id: 'self-2',
        source: 'caretaker',
        target: 'caretaker',
        label: 'Audit Self',
      },
    ];
    await flow.updateComplete;

    const self1Group = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="self-1"]',
    );
    const self2Group = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="self-2"]',
    );
    const self1Path = self1Group
      ?.querySelector('.xyflow__edge-path')
      ?.getAttribute('d');
    const self1Interaction = self1Group
      ?.querySelector('.xyflow__edge-interaction')
      ?.getAttribute('d');
    const self2Path = self2Group
      ?.querySelector('.xyflow__edge-path')
      ?.getAttribute('d');

    expect(self1Path).toMatch(/^M .+ C .+/);
    expect(self1Interaction).toBe(self1Path);
    expect(self2Path).toMatch(/^M .+ C .+/);
    expect(self2Path).not.toBe(self1Path);

    const label1 = parseLabelTranslate(
      flow.shadowRoot?.querySelector(
        '.xyflow__edge-label-wrapper[data-edge-id="self-1"]',
      ) as HTMLElement | null,
    );
    const label2 = parseLabelTranslate(
      flow.shadowRoot?.querySelector(
        '.xyflow__edge-label-wrapper[data-edge-id="self-2"]',
      ) as HTMLElement | null,
    );

    // Self-loop labels must lie outside the node bounding box (100..240, 200..248)
    const outsideNode = (pt: {x: number; y: number}) =>
      pt.x < 100 || pt.x > 240 || pt.y < 200 || pt.y > 248;
    expect(outsideNode(label1)).toBe(true);
    expect(outsideNode(label2)).toBe(true);
    // Second self-loop must scale further outward than the first
    const dist1 = Math.hypot(label1.x - 170, label1.y - 224);
    const dist2 = Math.hypot(label2.x - 170, label2.y - 224);
    expect(dist2).toBeGreaterThan(dist1 + 20);
  });

  test('sanitizes edge.style and edge.className, exposes Shadow DOM parts, matches marker colors, and preserves selection feedback', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: '2', position: {x: 240, y: 0}, data: {label: 'B'}},
    ];
    flow.edges = [
      {
        id: 'styled',
        source: '1',
        target: '2',
        label: 'Revoked',
        markerEnd: 'arrowclosed',
        markerStart: 'arrow',
        className: 'revoked capability-edge 123bad bad;token <xss>',
        style: {
          stroke: '#dc2626',
          strokeWidth: 3,
          strokeDasharray: '6 4',
          opacity: 0.65,
          // Disallowed & unsafe entries that must be stripped:
          backgroundImage: 'url(javascript:alert(1))',
          strokeLinecap: 'round; fill: red',
          strokeLinejoin: 'expression(alert(1))',
          strokeDashoffset: '@import evil',
          strokeOpacity: '0.8\u0007',
        },
      } as any,
    ];
    await flow.updateComplete;

    const group = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="styled"]',
    ) as SVGGElement | null;
    const pathEl = group?.querySelector(
      '.xyflow__edge-path',
    ) as SVGPathElement | null;
    const labelEl = flow.shadowRoot?.querySelector(
      '.xyflow__edge-label-wrapper[data-edge-id="styled"] .xyflow__edge-label',
    ) as HTMLElement | null;

    // Shadow DOM parts
    expect(group?.getAttribute('part')).toBe('edge');
    expect(pathEl?.getAttribute('part')).toBe('edge-path');
    expect(labelEl?.getAttribute('part')).toBe('edge-label');

    // Validated className tokens only
    expect(group?.classList.contains('revoked')).toBe(true);
    expect(group?.classList.contains('capability-edge')).toBe(true);
    expect(group?.classList.contains('123bad')).toBe(false);
    expect(group?.getAttribute('class')).not.toContain(';');
    expect(group?.getAttribute('class')).not.toContain('<xss>');

    // Safe styles applied, unsafe styles stripped
    const inlineStyle = pathEl?.getAttribute('style') || '';
    expect(inlineStyle).toContain('stroke:#dc2626');
    expect(inlineStyle).toContain('stroke-width:3');
    expect(inlineStyle).toContain('stroke-dasharray:6 4');
    expect(inlineStyle).toContain('opacity:0.65');
    expect(inlineStyle).not.toContain('url(');
    expect(inlineStyle).not.toContain('expression(');
    expect(inlineStyle).not.toContain('@import');
    expect(inlineStyle).not.toContain('fill: red');
    expect(inlineStyle).not.toContain('stroke-opacity');

    // Custom-color markers generated in <defs> matching #dc2626
    const markerEndAttr = pathEl?.getAttribute('marker-end') || '';
    const markerStartAttr = pathEl?.getAttribute('marker-start') || '';
    expect(markerEndAttr).toMatch(
      /^url\(#lit-flow__arrowclosed-c-[0-9a-f]+\)$/,
    );
    expect(markerStartAttr).toMatch(/^url\(#lit-flow__arrow-c-[0-9a-f]+\)$/);

    const endMarkerId = markerEndAttr.slice(5, -1);
    const startMarkerId = markerStartAttr.slice(5, -1);
    const endMarkerPath = flow.shadowRoot?.querySelector(
      `marker#${endMarkerId} path`,
    );
    const startMarkerPath = flow.shadowRoot?.querySelector(
      `marker#${startMarkerId} path`,
    );
    expect(endMarkerPath?.getAttribute('fill')).toBe('#dc2626');
    expect(startMarkerPath?.getAttribute('stroke')).toBe('#dc2626');

    // Selecting the custom-styled edge preserves clear visual selection feedback
    flow.edges = [{...flow.edges[0], selected: true}];
    await flow.updateComplete;

    const selectedGroup = flow.shadowRoot?.querySelector(
      '.xyflow__edge[data-edge-id="styled"]',
    );
    const selectedPath = selectedGroup?.querySelector(
      '.xyflow__edge-path',
    ) as SVGPathElement | null;
    expect(selectedGroup?.classList.contains('selected')).toBe(true);
    expect(selectedPath?.getAttribute('marker-end')).toBe(
      'url(#lit-flow__arrowclosed-selected)',
    );
    expect(selectedPath?.getAttribute('marker-start')).toBe(
      'url(#lit-flow__arrow-selected)',
    );
    // Custom stroke should not mask selected stroke color
    expect(selectedPath?.getAttribute('style') || '').not.toContain('#dc2626');
    // Non-conflicting style like dasharray is preserved
    expect(selectedPath?.getAttribute('style') || '').toMatch(
      /stroke-dasharray:\s*6 4/,
    );
  });

  test('generates collision-free unique edge IDs when connecting parallel edges and self-loops interactively', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'Two'}},
    ];
    flow.edges = [];
    await flow.updateComplete;

    (flow as any)._completeConnection({
      source: '1',
      sourceHandle: null,
      target: '2',
      targetHandle: null,
    });
    (flow as any)._completeConnection({
      source: '1',
      sourceHandle: null,
      target: '2',
      targetHandle: null,
    });
    (flow as any)._completeConnection({
      source: '1',
      sourceHandle: null,
      target: '2',
      targetHandle: null,
    });
    // Self-loop interactive connections
    (flow as any)._completeConnection({
      source: '1',
      sourceHandle: null,
      target: '1',
      targetHandle: null,
    });
    (flow as any)._completeConnection({
      source: '1',
      sourceHandle: null,
      target: '1',
      targetHandle: null,
    });

    const ids = flow.edges.map((e) => e.id);
    expect(ids).toEqual(['e-1-2', 'e-1-2-2', 'e-1-2-3', 'e-1-1', 'e-1-1-2']);
    expect(new Set(ids).size).toBe(5);
  });
});

describe('LayoutAdapter registry and compound Dagre', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  test('runs custom async LayoutAdapter, updates positions & container bounds, triggers autoFit, and emits layout-complete', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow layout-direction="TB" layout-padding="32"></lit-flow>`,
    );
    const fitViewSpy = vi.spyOn(flow, 'fitView').mockResolvedValue(undefined);

    let capturedOptions: LayoutOptions | undefined;
    const customAdapter: LayoutAdapter = async (nodes, edges, options) => {
      capturedOptions = options;
      const ctx: LayoutContext = {nodes, edges, options};
      expect(ctx.edges).toHaveLength(1);
      await new Promise((resolve) => setTimeout(resolve, 10));
      const result: LayoutResult = {
        nodes: nodes.map((node, index) => ({
          id: node.id,
          position: {x: index * 120, y: index * 80},
          ...(node.id === 'group' ? {width: 420, height: 260} : {}),
        })),
      };
      return result;
    };

    const completeEvents: CustomEvent[] = [];
    flow.addEventListener('layout-complete', (e) => {
      completeEvents.push(e as CustomEvent);
    });

    flow.layoutAdapters = {'custom-grid': customAdapter};
    flow.layoutStrategy = 'custom-grid';
    flow.autoFit = true;
    flow.nodes = [
      {
        id: 'group',
        position: {x: 0, y: 0},
        measured: {width: 200, height: 100},
        data: {label: 'Group'},
      },
      {
        id: 'leaf',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 48},
        data: {label: 'Leaf'},
      },
    ];
    flow.edges = [{id: 'e1', source: 'group', target: 'leaf'}];
    flow.layoutEnabled = true;
    await flow.updateComplete;

    await vi.waitFor(() => {
      expect(completeEvents).toHaveLength(1);
    });

    expect(capturedOptions).toBeDefined();
    expect(capturedOptions?.direction).toBe('TB');
    expect(capturedOptions?.padding).toBe(32);
    expect(capturedOptions?.signal).toBeInstanceOf(AbortSignal);
    expect(capturedOptions?.signal.aborted).toBe(false);

    expect(completeEvents[0].detail).toEqual({
      strategy: 'custom-grid',
      direction: 'TB',
    });

    const groupNode = flow.nodes.find((n) => n.id === 'group')!;
    const leafNode = flow.nodes.find((n) => n.id === 'leaf')!;
    expect(groupNode.position).toEqual({x: 0, y: 0});
    expect(groupNode.width).toBe(420);
    expect(groupNode.height).toBe(260);
    expect(leafNode.position).toEqual({x: 120, y: 80});

    await vi.waitFor(() => {
      expect(fitViewSpy).toHaveBeenCalled();
    });
  });

  test('re-runs layout when layoutAdapters changes while layoutEnabled is true', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'a',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'A'},
      },
    ];
    flow.layoutStrategy = 'custom-pos';
    flow.layoutAdapters = {
      'custom-pos': (nodes) =>
        nodes.map((n) => ({...n, position: {x: 50, y: 60}})),
    };
    flow.layoutEnabled = true;
    await flow.updateComplete;

    await vi.waitFor(() => {
      expect(flow.nodes[0].position).toEqual({x: 50, y: 60});
    });

    const completeEvents: CustomEvent[] = [];
    flow.addEventListener('layout-complete', (e) => {
      completeEvents.push(e as CustomEvent);
    });

    flow.layoutAdapters = {
      'custom-pos': (nodes) =>
        nodes.map((n) => ({...n, position: {x: 250, y: 310}})),
    };
    await flow.updateComplete;

    await vi.waitFor(() => {
      expect(completeEvents).toHaveLength(1);
    });
    expect(flow.nodes[0].position).toEqual({x: 250, y: 310});
    expect(completeEvents[0].detail.strategy).toBe('custom-pos');
  });

  test('aborts in-flight async adapter and ignores stale results when nodes change', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);

    let firstSignal: AbortSignal | undefined;
    let resolveFirst!: (res: LayoutResult) => void;
    const firstPromise = new Promise<LayoutResult>((resolve) => {
      resolveFirst = resolve;
    });

    const slowAdapter: LayoutAdapter = (_nodes, _edges, options) => {
      firstSignal = options.signal;
      return firstPromise;
    };

    const completeEvents: CustomEvent[] = [];
    flow.addEventListener('layout-complete', (e) => {
      completeEvents.push(e as CustomEvent);
    });

    flow.layoutAdapters = {slow: slowAdapter};
    flow.layoutStrategy = 'slow';
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 10, y: 10},
        measured: {width: 100, height: 40},
        data: {label: 'N1'},
      },
    ];
    flow.layoutEnabled = true;
    await flow.updateComplete;

    await vi.waitFor(() => {
      expect(firstSignal).toBeDefined();
    });
    expect(firstSignal!.aborted).toBe(false);

    // Supersede in-flight layout by assigning new nodes
    flow.nodes = [
      {
        id: 'n2',
        position: {x: 77, y: 88},
        measured: {width: 100, height: 40},
        data: {label: 'N2'},
      },
    ];
    expect(firstSignal!.aborted).toBe(true);

    // Resolve stale promise after cancellation
    resolveFirst([{id: 'n1', position: {x: 999, y: 999}}]);
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Stale result must be ignored and no layout-complete emitted for aborted run
    expect(flow.nodes).toHaveLength(1);
    expect(flow.nodes[0].id).toBe('n2');
    expect(flow.nodes[0].position).toEqual({x: 77, y: 88});
    expect(completeEvents).toHaveLength(0);
  });

  test('aborts in-flight async adapter when layoutDirection changes', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow layout-direction="LR"></lit-flow>`,
    );

    const signals: AbortSignal[] = [];
    const resolvers: Array<(res: LayoutResult) => void> = [];

    const adapter: LayoutAdapter = (_nodes, _edges, options) => {
      signals.push(options.signal);
      return new Promise<LayoutResult>((resolve) => {
        resolvers.push(resolve);
      });
    };

    flow.layoutAdapters = {asyncEngine: adapter};
    flow.layoutStrategy = 'asyncEngine';
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 40},
        data: {label: 'N1'},
      },
    ];
    flow.layoutEnabled = true;
    await flow.updateComplete;

    await vi.waitFor(() => {
      expect(signals).toHaveLength(1);
    });
    expect(signals[0].aborted).toBe(false);

    flow.layoutDirection = 'TB';
    await flow.updateComplete;

    await vi.waitFor(() => {
      expect(signals).toHaveLength(2);
    });
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    // Resolve stale first run, then active second run
    resolvers[0]([{id: 'n1', position: {x: 999, y: 999}}]);
    resolvers[1]([{id: 'n1', position: {x: 42, y: 84}}]);

    await vi.waitFor(() => {
      expect(flow.nodes[0].position).toEqual({x: 42, y: 84});
    });
  });

  test('falls back to hierarchical Dagre layout when strategy is not registered', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.layoutStrategy = 'unregistered-strategy';
    const baseNodes: NodeBase[] = [
      {
        id: 'a',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'A'},
      },
      {
        id: 'b',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 50},
        data: {label: 'B'},
      },
    ];
    const baseEdges: EdgeBase[] = [{id: 'e1', source: 'a', target: 'b'}];

    const laidOut = await (flow as any)._performLayout(baseNodes, baseEdges);
    expect(laidOut).toHaveLength(2);
    const nodeA = laidOut.find((n: NodeBase) => n.id === 'a');
    const nodeB = laidOut.find((n: NodeBase) => n.id === 'b');
    expect(nodeB.position.x).toBeGreaterThan(nodeA.position.x);
  });

  test('compound Dagre lays out multi-level nested parentId subflows with resized parents and relative child coordinates', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow layout-direction="TB" layout-padding="30"></lit-flow>`,
    );
    flow.layoutStrategy = 'hierarchical';

    const nodes: NodeBase[] = [
      {
        id: 'block-b',
        type: 'group',
        position: {x: 0, y: 0},
        data: {label: 'Block B'},
      },
      {
        id: 'ancestors',
        type: 'group',
        parentId: 'block-b',
        position: {x: 0, y: 0},
        data: {label: 'Ancestors'},
      },
      {
        id: 'ptr-1',
        parentId: 'ancestors',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 44},
        data: {label: 'Pointer 1'},
      },
      {
        id: 'key-1',
        parentId: 'ancestors',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 44},
        data: {label: 'Key 1'},
      },
      {
        id: 'payload-b',
        parentId: 'block-b',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 44},
        data: {label: 'Payload B'},
      },
      {
        id: 'block-a',
        type: 'group',
        position: {x: 0, y: 0},
        data: {label: 'Block A'},
      },
      {
        id: 'payload-a',
        parentId: 'block-a',
        position: {x: 0, y: 0},
        measured: {width: 140, height: 44},
        data: {label: 'Payload A'},
      },
    ];
    const edges: EdgeBase[] = [
      {id: 'e1', source: 'ptr-1', target: 'key-1'},
      {id: 'e2', source: 'key-1', target: 'payload-b'},
      {id: 'e3', source: 'ptr-1', target: 'payload-a'},
    ];

    const laidOut: NodeBase[] = await (flow as any)._performLayout(
      nodes,
      edges,
    );
    flow.nodes = laidOut;
    await flow.updateComplete;

    const byId = new Map(laidOut.map((n) => [n.id, n]));
    const blockB = byId.get('block-b')!;
    const ancestors = byId.get('ancestors')!;
    const ptr1 = byId.get('ptr-1')!;
    const key1 = byId.get('key-1')!;
    const payloadB = byId.get('payload-b')!;
    const blockA = byId.get('block-a')!;
    const payloadA = byId.get('payload-a')!;

    // Compound parents must be resized to wrap their children
    expect(blockB.width).toBeGreaterThan(ancestors.width!);
    expect(blockB.height).toBeGreaterThan(ancestors.height!);
    expect(ancestors.width).toBeGreaterThan(120);
    expect(ancestors.height).toBeGreaterThan(44);
    expect(blockA.width).toBeGreaterThan(140);
    expect(blockA.height).toBeGreaterThan(44);

    // Direct children must have non-negative parent-relative positions within parent bounds
    expect(ancestors.position.x).toBeGreaterThanOrEqual(0);
    expect(ancestors.position.y).toBeGreaterThanOrEqual(0);
    expect(ancestors.position.x + ancestors.width!).toBeLessThanOrEqual(
      blockB.width! + 1,
    );
    expect(ancestors.position.y + ancestors.height!).toBeLessThanOrEqual(
      blockB.height! + 1,
    );

    expect(ptr1.position.x).toBeGreaterThanOrEqual(0);
    expect(ptr1.position.y).toBeGreaterThanOrEqual(0);
    expect(ptr1.position.x + 120).toBeLessThanOrEqual(ancestors.width! + 1);
    expect(key1.position.y + 44).toBeLessThanOrEqual(ancestors.height! + 1);
    expect(payloadB.position.y + 44).toBeLessThanOrEqual(blockB.height! + 1);
    expect(payloadA.position.x + 140).toBeLessThanOrEqual(blockA.width! + 1);

    // Verify adoptUserNodes + updateAbsolutePositions computes consistent absolute bounds
    const nodeLookup = (flow as any)._state.nodeLookup;
    const absBlockB = nodeLookup.get('block-b').internals.positionAbsolute;
    const absAncestors = nodeLookup.get('ancestors').internals.positionAbsolute;
    const absPtr1 = nodeLookup.get('ptr-1').internals.positionAbsolute;
    expect(absAncestors.x).toBeCloseTo(absBlockB.x + ancestors.position.x, 3);
    expect(absAncestors.y).toBeCloseTo(absBlockB.y + ancestors.position.y, 3);
    expect(absPtr1.x).toBeCloseTo(absAncestors.x + ptr1.position.x, 3);
    expect(absPtr1.y).toBeCloseTo(absAncestors.y + ptr1.position.y, 3);
  });

  test('compound Dagre safely handles missing parentId targets, parent cycles, and edges to parent nodes', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.layoutStrategy = 'hierarchical';

    const nodes: NodeBase[] = [
      {
        id: 'orphan',
        parentId: 'does-not-exist',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'Orphan'},
      },
      {
        id: 'cyc-a',
        parentId: 'cyc-b',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'Cycle A'},
      },
      {
        id: 'cyc-b',
        parentId: 'cyc-a',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'Cycle B'},
      },
      {
        id: 'valid-parent',
        type: 'group',
        position: {x: 0, y: 0},
        data: {label: 'Valid Parent'},
      },
      {
        id: 'valid-child',
        parentId: 'valid-parent',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'Valid Child'},
      },
    ];
    const edges: EdgeBase[] = [
      // Edge directly attached to compound parent node must not crash Dagre
      {id: 'e-parent', source: 'valid-parent', target: 'orphan'},
      {id: 'e-normal', source: 'valid-child', target: 'cyc-a'},
    ];

    const laidOut: NodeBase[] = await (flow as any)._performLayout(
      nodes,
      edges,
    );
    expect(laidOut).toHaveLength(5);
    for (const node of laidOut) {
      expect(Number.isFinite(node.position.x)).toBe(true);
      expect(Number.isFinite(node.position.y)).toBe(true);
    }
    const validParent = laidOut.find((n) => n.id === 'valid-parent')!;
    const validChild = laidOut.find((n) => n.id === 'valid-child')!;
    expect(validParent.width).toBeGreaterThan(120);
    expect(validChild.position.x).toBeGreaterThanOrEqual(0);
    expect(validChild.position.y).toBeGreaterThanOrEqual(0);
  });
});

describe('WCAG 2.2 target size and single-pointer controls', () => {
  test('publishes --lit-flow-zoom on .xyflow__viewport and renders accessible resize button', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 50, y: 50},
        selected: true,
        resizable: true,
        data: {label: 'Box'},
      } as any,
    ];
    await flow.updateComplete;

    const viewport = flow.shadowRoot?.querySelector(
      '.xyflow__viewport',
    ) as HTMLElement;
    expect(viewport.style.getPropertyValue('--lit-flow-zoom')).toBe('1');

    flow.viewport = {x: 10, y: 20, zoom: 0.5};
    expect(viewport.style.getPropertyValue('--lit-flow-zoom')).toBe('0.5');

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as any;
    await nodeEl.updateComplete;
    const resizeBtn = nodeEl.querySelector(
      'button.resize-handle',
    ) as HTMLButtonElement;
    expect(resizeBtn).not.toBeNull();
    expect(resizeBtn.getAttribute('type')).toBe('button');
    expect(resizeBtn.getAttribute('aria-label')).toContain('Resize node Box');

    // Keyboard ArrowRight on resize handle resizes node via node-resize-step
    const prevWidth = (flow.nodes[0] as any).width ?? 150;
    resizeBtn.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}),
    );
    await flow.updateComplete;
    expect((flow.nodes[0] as any).width).toBe(prevWidth + 20);
  });

  test('LitControls directional pan buttons and Multi-Select toggle work with LitFlow', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow show-controls></lit-flow>`,
    );
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: 'b', position: {x: 200, y: 0}, data: {label: 'B'}},
    ];
    await flow.updateComplete;

    const controls = flow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls;
    const panRight = controls.shadowRoot?.querySelector(
      'button.pan-right',
    ) as HTMLButtonElement;
    const panUp = controls.shadowRoot?.querySelector(
      'button.pan-up',
    ) as HTMLButtonElement;
    const multiBtn = controls.shadowRoot?.querySelector(
      'button.multi-select-toggle',
    ) as HTMLButtonElement;

    expect(panRight.getAttribute('aria-label')).toBe('Pan Right');
    expect(panUp.getAttribute('aria-label')).toBe('Pan Up');
    expect(multiBtn.getAttribute('aria-pressed')).toBe('false');

    const onPan = vi.fn();
    controls.addEventListener('pan-viewport', onPan);
    panRight.click();
    expect(onPan).toHaveBeenCalledTimes(1);
    expect(onPan.mock.calls[0][0].detail).toEqual({
      dx: -100,
      dy: 0,
      direction: 'right',
    });

    // Enable Multi-Select mode and click two nodes sequentially without Shift
    multiBtn.click();
    await flow.updateComplete;
    expect(flow.multiSelectMode).toBe(true);
    expect(multiBtn.getAttribute('aria-pressed')).toBe('true');

    const nodeA = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="a"]',
    ) as HTMLElement;
    const nodeB = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="b"]',
    ) as HTMLElement;
    nodeA.click();
    await flow.updateComplete;
    nodeB.click();
    await flow.updateComplete;
    expect(flow.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual([
      'a',
      'b',
    ]);

    // Clicking A again toggles A off while keeping B selected
    nodeA.click();
    await flow.updateComplete;
    expect(flow.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual([
      'b',
    ]);
  });

  test('LitMinimap click-to-center recenters viewport when pointer movement is under 5px', async () => {
    const setViewport = vi.fn();
    const state = createInitialState();
    const minimap = await fixture<any>(
      html`<lit-minimap
        .panZoom="${{setViewport} as any}"
        .transformSignal="${state.transform}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>`,
    );
    await minimap.updateComplete;

    const svgEl = minimap.shadowRoot?.querySelector('svg') as SVGSVGElement;
    svgEl.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 200,
        height: 150,
        right: 200,
        bottom: 150,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    // Click (<5px movement) should recenter viewport
    svgEl.dispatchEvent(
      new PointerEvent('pointerdown', {clientX: 100, clientY: 75}),
    );
    svgEl.dispatchEvent(
      new PointerEvent('pointerup', {clientX: 101, clientY: 76}),
    );
    expect(setViewport).toHaveBeenCalledTimes(1);

    // Drag (>=5px movement) should NOT trigger click-to-center
    setViewport.mockClear();
    svgEl.dispatchEvent(
      new PointerEvent('pointerdown', {clientX: 50, clientY: 50}),
    );
    svgEl.dispatchEvent(
      new PointerEvent('pointerup', {clientX: 70, clientY: 50}),
    );
    expect(setViewport).not.toHaveBeenCalled();
  });

  test('selected node toolbar supports single-pointer Move mode, directional steps, and W/H resize steps', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 100, y: 100},
        selected: true,
        resizable: true,
        width: 150,
        height: 60,
        data: {label: 'Target'},
      } as any,
    ];
    await flow.updateComplete;

    const toolbar = flow.shadowRoot?.querySelector(
      '.lit-flow__selection-toolbar',
    ) as HTMLElement;
    expect(toolbar).not.toBeNull();

    // Directional move step
    (toolbar.querySelector('button.move-right') as HTMLButtonElement).click();
    await flow.updateComplete;
    expect(flow.nodes[0].position.x).toBe(120);

    // Two-step Move mode -> click canvas destination
    const moveBtn = toolbar.querySelector(
      'button.move-mode-toggle',
    ) as HTMLButtonElement;
    moveBtn.click();
    await flow.updateComplete;
    expect(moveBtn.getAttribute('aria-pressed')).toBe('true');

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    renderer.dispatchEvent(
      new MouseEvent('click', {clientX: 300, clientY: 250, bubbles: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].position).toEqual({x: 300, y: 250});
    expect(moveBtn.getAttribute('aria-pressed')).toBe('false');

    // Step resize W+ and H+
    (
      toolbar.querySelector('button.resize-w-plus') as HTMLButtonElement
    ).click();
    (
      toolbar.querySelector('button.resize-h-plus') as HTMLButtonElement
    ).click();
    await flow.updateComplete;
    expect((flow.nodes[0] as any).width).toBe(170);
    expect((flow.nodes[0] as any).height).toBe(80);
  });

  test('palette-add-node and addNodeFromPalette add a node and announce via aria-live', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [];
    await flow.updateComplete;

    flow.dispatchEvent(
      new CustomEvent('palette-add-node', {
        detail: {type: 'input', label: 'Input Node'},
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;

    expect(flow.nodes).toHaveLength(1);
    expect(flow.nodes[0].type).toBe('input');
    const liveRegion = flow.shadowRoot?.querySelector(
      '[aria-live="polite"]',
    ) as HTMLElement;
    expect(liveRegion.textContent).toContain('Added Input Node to canvas');
  });

  test('m3Tokens defines WCAG 1.4.11 semantic contrast tokens and forced-colors mappings', async () => {
    const {m3Tokens} = await import('./theme');
    const cssText = m3Tokens.cssText;

    expect(cssText).toContain('--lit-flow-minimap-mask: rgba(0, 0, 0, 0.45);');
    expect(cssText).toContain(
      '--lit-flow-minimap-mask: rgba(255, 255, 255, 0.35);',
    );
    expect(cssText).toContain(
      '--lit-flow-minimap-viewport-stroke: var(--md-sys-color-primary);',
    );
    expect(cssText).toContain(
      '--lit-flow-toolbar-border: var(--md-sys-color-outline);',
    );
    expect(cssText).toContain(
      '--lit-flow-sidebar-border: var(--md-sys-color-outline);',
    );
    expect(cssText).toContain(
      '--lit-flow-chiclet-border: var(--md-sys-color-secondary);',
    );
    expect(cssText).toContain(
      '--lit-flow-chiclet-input-border: var(--md-sys-color-primary);',
    );
    expect(cssText).toContain('--lit-flow-minimap-viewport-stroke: Highlight;');
    expect(cssText).toContain('--lit-flow-toolbar-border: ButtonBorder;');
    expect(cssText).toContain('--lit-flow-sidebar-border: CanvasText;');
    expect(cssText).toContain('--lit-flow-chiclet-border: CanvasText;');
    expect(cssText).toContain('--lit-flow-chiclet-input-border: CanvasText;');
  });

  test('LitMinimap renders an explicit .minimap-viewport outline styled by --lit-flow-minimap-viewport-stroke', async () => {
    const minimap = await fixture<HTMLElement>(
      html`<lit-minimap .width="${800}" .height="${600}"></lit-minimap>`,
    );
    const minimapStyles = (minimap.constructor as {styles?: any}).styles;
    const cssText = (
      Array.isArray(minimapStyles) ? minimapStyles : [minimapStyles]
    )
      .map((s: any) => s?.cssText || '')
      .join('\n');
    expect(cssText).toContain('.minimap-viewport');
    expect(cssText).toContain('--lit-flow-minimap-viewport-stroke');

    const viewportRect = minimap.shadowRoot?.querySelector(
      'rect.minimap-viewport',
    ) as SVGRectElement | null;
    expect(viewportRect).not.toBeNull();
    expect(viewportRect?.getAttribute('x')).toBe('0');
    expect(viewportRect?.getAttribute('y')).toBe('0');
    expect(viewportRect?.getAttribute('width')).toBe('800');
    expect(viewportRect?.getAttribute('height')).toBe('600');
  });

  test('companion components consume high-contrast semantic border and stroke tokens', async () => {
    const edge = await fixture<HTMLElement>(html`<lit-edge></lit-edge>`);
    const edgeCss =
      (edge.constructor as {styles?: {cssText?: string}}).styles?.cssText || '';
    expect(edgeCss).toContain(
      'var(--lit-flow-edge-stroke, var(--md-sys-color-outline, #74777f))',
    );
    expect(edgeCss).toContain('--lit-flow-edge-selected-stroke');
    expect(edgeCss).not.toContain('#b1b1b7');
    expect(edgeCss).not.toContain('#555');

    const toolbar = await fixture<HTMLElement>(
      html`<lit-node-toolbar></lit-node-toolbar>`,
    );
    const toolbarCss =
      (toolbar.constructor as {styles?: {cssText?: string}}).styles?.cssText ||
      '';
    expect(toolbarCss).toContain(
      'var(--lit-flow-toolbar-border, var(--md-sys-color-outline, #74777f))',
    );

    const chiclet = await fixture<HTMLElement>(
      html`<lit-chiclet></lit-chiclet>`,
    );
    const chicletCss =
      (chiclet.constructor as {styles?: {cssText?: string}}).styles?.cssText ||
      '';
    expect(chicletCss).toContain(
      'var(--lit-flow-chiclet-border, var(--md-sys-color-secondary, #575e71))',
    );
    expect(chicletCss).toContain('--lit-flow-chiclet-input-border');

    const promptNode = await fixture<HTMLElement>(
      html`<lit-gemini-prompt-node></lit-gemini-prompt-node>`,
    );
    expect(promptNode.querySelector('style')).toBeNull();
    expect(LIT_GEMINI_NODE_STYLES).toContain(
      'var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f))',
    );

    const imageNode = await fixture<HTMLElement>(
      html`<lit-gemini-image-node></lit-gemini-image-node>`,
    );
    expect(imageNode.querySelector('style')).toBeNull();
    expect(LIT_GEMINI_NODE_STYLES).toContain(
      'var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f))',
    );
  });
});

describe('pan-on-scroll, prevent-scrolling, and extent properties', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('exposes default pan-on-scroll, prevent-scrolling, and extent properties', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);

    expect(flow.panOnScroll).toBe(false);
    expect(flow.panOnScrollMode).toBe(PanOnScrollMode.Free);
    expect(flow.panOnScrollSpeed).toBe(0.5);
    expect(flow.preventScrolling).toBe(true);
    expect(flow.translateExtent).toEqual(infiniteExtent);
    expect(flow.nodeExtent).toEqual(infiniteExtent);
  });

  test('parses pan-on-scroll, pan-on-scroll-mode, pan-on-scroll-speed, and prevent-scrolling attributes', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        pan-on-scroll="true"
        pan-on-scroll-mode="vertical"
        pan-on-scroll-speed="1.25"
        prevent-scrolling="false"
      ></lit-flow>
    `);

    expect(flow.panOnScroll).toBe(true);
    expect(flow.panOnScrollMode).toBe(PanOnScrollMode.Vertical);
    expect(flow.panOnScrollSpeed).toBe(1.25);
    expect(flow.preventScrolling).toBe(false);

    const flowFalse = await fixture<LitFlow>(html`
      <lit-flow pan-on-scroll="false" prevent-scrolling="true"></lit-flow>
    `);
    expect(flowFalse.panOnScroll).toBe(false);
    expect(flowFalse.preventScrolling).toBe(true);
  });

  test('forwards pan-on-scroll and preventScrolling options to XYPanZoom and guards invalid panOnScrollSpeed', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const panZoom = (flow as any)._panZoom;
    expect(panZoom).toBeDefined();
    const updateSpy = vi.spyOn(panZoom, 'update');

    flow.panOnScroll = true;
    flow.panOnScrollMode = PanOnScrollMode.Horizontal;
    flow.panOnScrollSpeed = 1.5;
    flow.preventScrolling = false;
    await flow.updateComplete;

    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        panOnScroll: true,
        panOnScrollMode: PanOnScrollMode.Horizontal,
        panOnScrollSpeed: 1.5,
        preventScrolling: false,
      }),
    );

    // Invalid or non-positive speeds fall back to 0.5
    for (const invalidSpeed of [Number.NaN, 0, -2, Infinity, -Infinity]) {
      updateSpy.mockClear();
      flow.panOnScrollSpeed = invalidSpeed;
      await flow.updateComplete;
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          panOnScrollSpeed: 0.5,
        }),
      );
    }
  });

  test('syncs translateExtent to XYPanZoom and LitMinimap safely before and after firstUpdated', async () => {
    const preConnectExtent: CoordinateExtent = [
      [-100, -100],
      [600, 600],
    ];
    // Setting translateExtent before firstUpdated should not throw
    const detached = document.createElement('lit-flow') as LitFlow;
    detached.showMinimap = true;
    expect(() => {
      detached.translateExtent = preConnectExtent;
    }).not.toThrow();

    document.body.appendChild(detached);
    await detached.updateComplete;

    expect((detached as any)._state.translateExtent).toEqual(preConnectExtent);
    expect((detached as any)._state.nodeExtent).toEqual(infiniteExtent);

    const minimap = detached.shadowRoot?.querySelector('lit-minimap') as any;
    expect(minimap).not.toBeNull();
    expect(minimap.translateExtent).toEqual(preConnectExtent);

    const panZoom = (detached as any)._panZoom;
    const setTranslateExtentSpy = vi.spyOn(panZoom, 'setTranslateExtent');

    const nextExtent: CoordinateExtent = [
      [0, 0],
      [400, 300],
    ];
    detached.translateExtent = nextExtent;
    await detached.updateComplete;

    expect(setTranslateExtentSpy).toHaveBeenCalledWith(nextExtent);
    expect((detached as any)._state.translateExtent).toEqual(nextExtent);
    expect((detached as any)._state.nodeExtent).toEqual(infiniteExtent);
    expect(minimap.translateExtent).toEqual(nextExtent);
  });

  test('clamps node positions with nodeExtent on adoption and when updated independently of translateExtent', async () => {
    const extent: CoordinateExtent = [
      [0, 0],
      [200, 150],
    ];

    // Case 1: nodeExtent set before nodes in the same render cycle
    const flowBefore = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flowBefore.nodeExtent = extent;
    flowBefore.nodes = [
      {
        id: 'n1',
        position: {x: 500, y: 400},
        data: {label: 'Clamped'},
        measured: {width: 50, height: 30},
      },
    ];
    await flowBefore.updateComplete;

    const internalBefore = (flowBefore as any)._state.nodeLookup.get('n1');
    expect(internalBefore.internals.positionAbsolute).toEqual({
      x: 150,
      y: 120,
    });
    const elBefore = flowBefore.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement | null;
    expect(elBefore?.style.transform).toBe('translate(150px, 120px)');
    expect(flowBefore.translateExtent).toEqual(infiniteExtent);

    // Case 2: nodes set first, then nodeExtent updated later
    const flowAfter = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flowAfter.nodes = [
      {
        id: 'n2',
        position: {x: -80, y: 300},
        data: {label: 'Moved'},
        measured: {width: 40, height: 20},
      },
    ];
    await flowAfter.updateComplete;
    expect(
      (flowAfter as any)._state.nodeLookup.get('n2').internals.positionAbsolute,
    ).toEqual({x: -80, y: 300});

    flowAfter.nodeExtent = extent;
    await flowAfter.updateComplete;

    expect(
      (flowAfter as any)._state.nodeLookup.get('n2').internals.positionAbsolute,
    ).toEqual({x: 0, y: 130});
    const elAfter = flowAfter.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n2"]',
    ) as HTMLElement | null;
    expect(elAfter?.style.transform).toBe('translate(0px, 130px)');
    expect((flowAfter as any)._state.nodeExtent).toEqual(extent);
    expect((flowAfter as any)._state.translateExtent).toEqual(infiniteExtent);

    // Case 3: nodes and nodeExtent bound in the same Lit render cycle (nodes before nodeExtent)
    const flowTemplate = await fixture<LitFlow>(html`
      <lit-flow
        .nodes="${[
          {
            id: 'n3',
            position: {x: 400, y: 300},
            data: {label: 'SameCycle'},
            measured: {width: 50, height: 30},
          },
        ]}"
        .nodeExtent="${extent}"
      ></lit-flow>
    `);
    expect(
      (flowTemplate as any)._state.nodeLookup.get('n3').internals
        .positionAbsolute,
    ).toEqual({x: 150, y: 120});
    const elTemplate = flowTemplate.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n3"]',
    ) as HTMLElement | null;
    expect(elTemplate?.style.transform).toBe('translate(150px, 120px)');
  });

  test('clamps node drag to nodeExtent and constrains auto-pan to translateExtent', async () => {
    const nodeExtent: CoordinateExtent = [
      [0, 0],
      [200, 150],
    ];
    const translateExtent: CoordinateExtent = [
      [-500, -500],
      [500, 500],
    ];
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        .nodeExtent="${nodeExtent}"
        .translateExtent="${translateExtent}"
        .nodes="${[
          {
            id: 'drag-node',
            position: {x: 20, y: 20},
            data: {label: 'Draggable'},
            measured: {width: 50, height: 30},
          },
        ]}"
      ></lit-flow>
    `);

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="drag-node"]',
    ) as HTMLElement | null;
    expect(nodeEl).not.toBeNull();

    const makeMouseEvent = (type: string, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0,
      });
      Object.defineProperty(ev, 'view', {value: window});
      return ev;
    };

    // Simulate dragging far outside nodeExtent (to x=600, y=500)
    nodeEl!.dispatchEvent(makeMouseEvent('mousedown', 20, 20));
    window.dispatchEvent(makeMouseEvent('mousemove', 600, 500));
    window.dispatchEvent(makeMouseEvent('mouseup', 600, 500));
    // Flush D3-drag's post-drag capturing click suppressor in jsdom
    await new Promise((r) => setTimeout(r, 10));
    await flow.updateComplete;

    const draggedNode = (flow as any)._state.nodeLookup.get('drag-node');
    expect(draggedNode.internals.positionAbsolute).toEqual({x: 150, y: 120});
    expect((flow as any)._state.translateExtent).toEqual(translateExtent);
  });

  test('fitView forces duration 0 when prefers-reduced-motion: reduce matches and guards missing matchMedia', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow fit-view-duration="400"></lit-flow>
    `);

    Object.defineProperty(flow, 'offsetWidth', {
      value: 600,
      configurable: true,
    });
    Object.defineProperty(flow, 'offsetHeight', {
      value: 400,
      configurable: true,
    });

    const setViewport = vi.fn().mockResolvedValue(true);
    (flow as any)._panZoom = {
      setViewport,
      setScaleExtent: vi.fn(),
      destroy: vi.fn(),
    };

    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        measured: {width: 100, height: 50},
        data: {label: 'Node 1'},
      },
    ];
    await flow.updateComplete;

    const originalMatchMedia = window.matchMedia;
    try {
      // 1. Reduced motion active -> overrides default fitViewDuration and explicit options.duration
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });

      await flow.fitView();
      expect(setViewport).toHaveBeenLastCalledWith(expect.any(Object), {
        duration: 0,
      });

      await flow.fitView({duration: 300});
      expect(setViewport).toHaveBeenLastCalledWith(expect.any(Object), {
        duration: 0,
      });

      // 2. matchMedia undefined -> does not throw and uses configured duration
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: undefined,
      });

      await flow.fitView({duration: 250});
      expect(setViewport).toHaveBeenLastCalledWith(expect.any(Object), {
        duration: 250,
      });
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  test('animationsPaused reflects to animations-paused attribute and respects boolConverter', async () => {
    const flowDefault = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    expect(flowDefault.animationsPaused).toBe(false);
    expect(flowDefault.hasAttribute('animations-paused')).toBe(false);

    flowDefault.animationsPaused = true;
    await flowDefault.updateComplete;
    expect(flowDefault.hasAttribute('animations-paused')).toBe(true);

    flowDefault.animationsPaused = false;
    await flowDefault.updateComplete;
    expect(flowDefault.hasAttribute('animations-paused')).toBe(false);

    const flowAttrTrue = await fixture<LitFlow>(html`
      <lit-flow animations-paused></lit-flow>
    `);
    expect(flowAttrTrue.animationsPaused).toBe(true);
    expect(flowAttrTrue.hasAttribute('animations-paused')).toBe(true);

    const flowAttrFalse = await fixture<LitFlow>(html`
      <lit-flow animations-paused="false"></lit-flow>
    `);
    expect(flowAttrFalse.animationsPaused).toBe(false);
  });

  test('lit-controls toggle-animations button pauses/resumes animated edges and announces via live region', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow show-controls></lit-flow>
    `);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'B'}},
    ];
    flow.edges = [{id: 'e1', source: '1', target: '2', animated: false}];
    await flow.updateComplete;

    const controls = flow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls;
    expect(controls).not.toBeNull();
    await controls.updateComplete;

    // Hidden when no animated edges and not paused
    expect(controls.shadowRoot?.querySelector('.animations-toggle')).toBeNull();

    // Appears when an animated edge is present
    flow.edges = [{id: 'e1', source: '1', target: '2', animated: true}];
    await flow.updateComplete;
    await controls.updateComplete;

    const toggleBtn = controls.shadowRoot?.querySelector(
      'button.animations-toggle',
    ) as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn.getAttribute('type')).toBe('button');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Pause edge animations');
    expect(toggleBtn.getAttribute('title')).toBe('Pause edge animations');

    const onToggle = vi.fn();
    flow.addEventListener('toggle-animations', onToggle);

    // Pause animations
    toggleBtn.click();
    await controls.updateComplete;
    await flow.updateComplete;

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect((onToggle.mock.calls[0][0] as CustomEvent).detail).toEqual({
      paused: true,
    });
    expect(flow.animationsPaused).toBe(true);
    expect(flow.hasAttribute('animations-paused')).toBe(true);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Pause edge animations');
    expect(toggleBtn.getAttribute('title')).toBe('Pause edge animations');

    const liveRegion = flow.shadowRoot?.querySelector(
      '[aria-live="polite"]',
    ) as HTMLElement;
    expect(liveRegion.textContent).toContain('Edge animations paused');

    // Resume animations
    toggleBtn.click();
    await controls.updateComplete;
    await flow.updateComplete;

    expect(flow.animationsPaused).toBe(false);
    expect(flow.hasAttribute('animations-paused')).toBe(false);
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Pause edge animations');
    expect(toggleBtn.getAttribute('title')).toBe('Pause edge animations');
    expect(liveRegion.textContent).toContain('Edge animations resumed');
  });

  test('aligns zoom readout, resize buttons, and toggle labels with WCAG 2.2', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow show-controls></lit-flow>`,
    );
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 100, y: 100},
        width: 150,
        height: 60,
        selected: true,
        resizable: true,
        data: {label: 'Node 1'},
      },
      {
        id: 'n2',
        position: {x: 350, y: 100},
        width: 150,
        height: 60,
        data: {label: 'Node 2'},
      },
    ];
    flow.edges = [{id: 'e1', source: 'n1', target: 'n2', animated: true}];
    await flow.updateComplete;

    const controls = flow.shadowRoot!.querySelector(
      'lit-controls',
    ) as LitControls;
    await controls.updateComplete;

    // 1. Zoom readout Label in Name across zoom levels
    const zoomBtn = controls.shadowRoot!.querySelector(
      'button.zoom-readout',
    ) as HTMLButtonElement;
    expect(zoomBtn.textContent?.trim()).toBe('100%');
    expect(zoomBtn.getAttribute('aria-label')).toBe('100%, reset zoom to 100%');

    (flow as any)._state.transform.set([0, 0, 0.91]);
    (flow as any)._state.zoomPercent.set(91);
    await controls.updateComplete;
    expect(zoomBtn.textContent?.trim()).toBe('91%');
    expect(zoomBtn.getAttribute('aria-label')).toBe('91%, reset zoom to 100%');
    expect(
      zoomBtn
        .getAttribute('aria-label')!
        .startsWith(zoomBtn.textContent!.trim()),
    ).toBe(true);

    // 2. Stable toggle labels in lit-controls across pressed/unpressed states
    const controlToggles: Array<{selector: string; label: string}> = [
      {selector: 'button.multi-select-toggle', label: 'Multi-select mode'},
      {selector: 'button.mode-toggle', label: 'Select mode'},
      {selector: 'button.lock-toggle', label: 'Lock interactivity'},
      {selector: 'button.animations-toggle', label: 'Pause edge animations'},
    ];

    for (const {selector, label} of controlToggles) {
      const btn = controls.shadowRoot!.querySelector(
        selector,
      ) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      expect(btn.getAttribute('aria-pressed')).toBe('false');
      expect(btn.getAttribute('aria-label')).toBe(label);
      expect(btn.getAttribute('title')).toBe(label);

      btn.click();
      await flow.updateComplete;
      await controls.updateComplete;
      expect(btn.getAttribute('aria-pressed')).toBe('true');
      expect(btn.getAttribute('aria-label')).toBe(label);
      expect(btn.getAttribute('title')).toBe(label);

      btn.click();
      await flow.updateComplete;
      await controls.updateComplete;
      expect(btn.getAttribute('aria-pressed')).toBe('false');
      expect(btn.getAttribute('aria-label')).toBe(label);
      expect(btn.getAttribute('title')).toBe(label);
    }

    // 3. Selection toolbar move toggle stability & resize buttons Label in Name
    const toolbar = flow.shadowRoot!.querySelector(
      '.lit-flow__selection-toolbar',
    ) as HTMLElement;
    expect(toolbar).not.toBeNull();

    const moveBtn = toolbar.querySelector(
      'button.move-mode-toggle',
    ) as HTMLButtonElement;
    expect(moveBtn.textContent?.trim()).toBe('Move');
    expect(moveBtn.getAttribute('aria-pressed')).toBe('false');
    expect(moveBtn.getAttribute('aria-label')).toBe('Move node');

    moveBtn.click();
    await flow.updateComplete;
    expect(moveBtn.getAttribute('aria-pressed')).toBe('true');
    expect(moveBtn.getAttribute('aria-label')).toBe('Move node');

    moveBtn.click();
    await flow.updateComplete;
    expect(moveBtn.getAttribute('aria-pressed')).toBe('false');
    expect(moveBtn.getAttribute('aria-label')).toBe('Move node');

    const resizeExpectations: Array<{
      selector: string;
      text: string;
      label: string;
    }> = [
      {
        selector: 'button.resize-w-minus',
        text: 'W-',
        label: 'W-, decrease width',
      },
      {
        selector: 'button.resize-w-plus',
        text: 'W+',
        label: 'W+, increase width',
      },
      {
        selector: 'button.resize-h-minus',
        text: 'H-',
        label: 'H-, decrease height',
      },
      {
        selector: 'button.resize-h-plus',
        text: 'H+',
        label: 'H+, increase height',
      },
    ];

    for (const {selector, text, label} of resizeExpectations) {
      const btn = toolbar.querySelector(selector) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      expect(btn.textContent?.trim()).toBe(text);
      expect(btn.getAttribute('aria-label')).toBe(label);
      expect(btn.getAttribute('aria-label')!.startsWith(text)).toBe(true);
    }
  });

  test('keeps a persistent alert region for connection errors and re-announces repeated identical errors', async () => {
    vi.useFakeTimers();
    try {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      await flow.updateComplete;

      // Persistent alert region mounted when empty, no conflicting role="status" + aria-live="assertive"
      const alertRegions = flow.shadowRoot!.querySelectorAll('[role="alert"]');
      expect(alertRegions.length).toBe(1);
      const alertRegion = alertRegions[0] as HTMLElement;
      expect(alertRegion.getAttribute('aria-atomic')).toBe('true');
      expect(
        alertRegion.querySelector('.lit-flow__connection-error-toast'),
      ).toBeNull();
      expect(
        flow.shadowRoot!.querySelector(
          '[role="status"][aria-live="assertive"]',
        ),
      ).toBeNull();

      // First error mounts toast inside persistent alert region without conflicting attributes
      (flow as any)._showConnectionError('Invalid connection');
      await flow.updateComplete;
      const firstToast = alertRegion.querySelector(
        '.lit-flow__connection-error-toast',
      ) as HTMLElement;
      expect(firstToast).not.toBeNull();
      expect(firstToast.textContent?.trim()).toBe('Invalid connection');
      expect(firstToast.getAttribute('role')).toBeNull();
      expect(firstToast.getAttribute('aria-live')).toBeNull();

      // Repeated identical error clears first, then re-applies on next tick for AT re-announcement
      (flow as any)._showConnectionError('Invalid connection');
      await flow.updateComplete;
      expect(
        alertRegion.querySelector('.lit-flow__connection-error-toast'),
      ).toBeNull();

      vi.advanceTimersByTime(0);
      await flow.updateComplete;
      const repeatedToast = alertRegion.querySelector(
        '.lit-flow__connection-error-toast',
      ) as HTMLElement;
      expect(repeatedToast).not.toBeNull();
      expect(repeatedToast.textContent?.trim()).toBe('Invalid connection');

      // Auto-dismisses after 2500ms while persistent alert region remains mounted
      vi.advanceTimersByTime(2500);
      await flow.updateComplete;
      expect(
        alertRegion.querySelector('.lit-flow__connection-error-toast'),
      ).toBeNull();
      expect(flow.shadowRoot!.querySelectorAll('[role="alert"]').length).toBe(
        1,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  test('gates marquee selection to primary button and supports Spacebar temporary pan in select mode', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow pan-on-drag selection-mode="select"></lit-flow>`,
    );
    await flow.updateComplete;

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.setPointerCapture = vi.fn();
    renderer.releasePointerCapture = vi.fn();
    renderer.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    const panZoomUpdateSpy = vi.spyOn((flow as any)._panZoom, 'update');

    const mkPointer = (
      type: string,
      x: number,
      y: number,
      button = 0,
      shiftKey = false,
    ) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        button,
        shiftKey,
      });
      Object.defineProperty(ev, 'pointerId', {value: 1});
      return ev;
    };

    // 1. Middle-button pointerdown in 'select' mode must NOT start marquee selection
    let bubbleSawMiddleDown = false;
    renderer.addEventListener(
      'pointerdown',
      () => {
        bubbleSawMiddleDown = true;
      },
      {once: true},
    );
    renderer.dispatchEvent(mkPointer('pointerdown', 50, 50, 1));
    expect((flow as any)._selectionStart).toBeNull();
    expect(bubbleSawMiddleDown).toBe(true);

    // 2. Right-button pointerdown in 'select' mode must NOT start marquee selection
    renderer.dispatchEvent(mkPointer('pointerdown', 50, 50, 2));
    expect((flow as any)._selectionStart).toBeNull();

    // 3. Holding Spacebar activates temporary panning and suppresses marquee selection
    const spaceDown = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(spaceDown);
    await flow.updateComplete;

    expect(spaceDown.defaultPrevented).toBe(true);
    expect(renderer.classList.contains('space-panning')).toBe(true);
    expect(panZoomUpdateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        panActivationKeyPressed: true,
        userSelectionActive: false,
      }),
    );

    renderer.dispatchEvent(mkPointer('pointerdown', 80, 80, 0));
    expect((flow as any)._selectionStart).toBeNull();

    // 4. Releasing Spacebar restores marquee selection on left-button pointerdown
    window.dispatchEvent(
      new KeyboardEvent('keyup', {
        key: ' ',
        code: 'Space',
        bubbles: true,
      }),
    );
    await flow.updateComplete;

    expect(renderer.classList.contains('space-panning')).toBe(false);
    expect(panZoomUpdateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        panActivationKeyPressed: false,
      }),
    );

    renderer.dispatchEvent(mkPointer('pointerdown', 80, 80, 0));
    expect((flow as any)._selectionStart).toEqual({x: 80, y: 80});
    renderer.dispatchEvent(mkPointer('pointerup', 120, 120, 0));
    expect((flow as any)._selectionStart).toBeNull();

    // 5. Window blur resets Spacebar panning so it never gets stuck
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: ' ',
        code: 'Space',
        bubbles: true,
        cancelable: true,
      }),
    );
    await flow.updateComplete;
    expect(renderer.classList.contains('space-panning')).toBe(true);

    window.dispatchEvent(new Event('blur'));
    await flow.updateComplete;
    expect(renderer.classList.contains('space-panning')).toBe(false);
    expect(panZoomUpdateSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        panActivationKeyPressed: false,
      }),
    );

    // 6. Spacebar inside editable inputs (Light DOM and Shadow DOM) must NOT activate panning
    const input = document.createElement('input');
    document.body.appendChild(input);
    const inputSpaceDown = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(inputSpaceDown);
    await flow.updateComplete;
    expect(inputSpaceDown.defaultPrevented).toBe(false);
    expect(renderer.classList.contains('space-panning')).toBe(false);
    input.remove();

    const host = document.createElement('div');
    const shadow = host.attachShadow({mode: 'open'});
    const shadowInput = document.createElement('textarea');
    shadow.appendChild(shadowInput);
    document.body.appendChild(host);
    const shadowSpaceDown = new KeyboardEvent('keydown', {
      key: ' ',
      code: 'Space',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    shadowInput.dispatchEvent(shadowSpaceDown);
    await flow.updateComplete;
    expect(shadowSpaceDown.defaultPrevented).toBe(false);
    expect(renderer.classList.contains('space-panning')).toBe(false);
    host.remove();
  });

  test('auto-pans focused nodes clear of overlays, safe insets, and viewport edges while respecting reduced motion', async () => {
    const makeRect = (
      left: number,
      top: number,
      width: number,
      height: number,
    ): DOMRect =>
      ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;

    const flow = await fixture<LitFlow>(html`
      <lit-flow show-controls show-minimap></lit-flow>
    `);
    flow.nodes = [
      {id: 'visible', position: {x: 300, y: 200}, data: {label: 'Visible'}},
      {id: 'minimap', position: {x: 800, y: 560}, data: {label: 'Minimap'}},
      {id: 'controls', position: {x: 20, y: 560}, data: {label: 'Controls'}},
      {id: 'offscreen', position: {x: 1400, y: 900}, data: {label: 'Off'}},
      {id: 'oversized', position: {x: -50, y: -40}, data: {label: 'Huge'}},
      {
        id: 'toolbar',
        position: {x: 300, y: 30},
        data: {label: 'Toolbar'},
        selected: true,
      },
    ];
    await flow.updateComplete;

    let currentViewport = {x: 10, y: 20, zoom: 1.5};
    const setViewport = vi.fn().mockImplementation((vp) => {
      currentViewport = {...vp};
      return Promise.resolve(true);
    });
    (flow as any)._panZoom = {
      getViewport: () => ({...currentViewport}),
      setViewport,
      setScaleExtent: vi.fn(),
      update: vi.fn(),
      destroy: vi.fn(),
    };

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.getBoundingClientRect = () => makeRect(0, 0, 1000, 700);

    const controlsEl = flow.shadowRoot!.querySelector(
      'lit-controls',
    ) as HTMLElement;
    controlsEl.getBoundingClientRect = () => makeRect(16, 400, 108, 284);

    const minimapEl = flow.shadowRoot!.querySelector(
      'lit-minimap',
    ) as HTMLElement;
    minimapEl.getBoundingClientRect = () => makeRect(782, 532, 202, 152);

    const getNodeEl = (id: string) =>
      Array.from(
        flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
      ).find((el) => el.dataset.id === id)!;

    const visibleNode = getNodeEl('visible');
    visibleNode.getBoundingClientRect = () => makeRect(300, 200, 150, 50);

    const minimapNode = getNodeEl('minimap');
    minimapNode.getBoundingClientRect = () => makeRect(800, 560, 150, 50);

    const controlsNode = getNodeEl('controls');
    controlsNode.getBoundingClientRect = () => makeRect(20, 560, 150, 50);

    const offscreenNode = getNodeEl('offscreen');
    offscreenNode.getBoundingClientRect = () => makeRect(1400, 900, 150, 50);

    const oversizedNode = getNodeEl('oversized');
    oversizedNode.getBoundingClientRect = () => makeRect(-50, -40, 1200, 900);

    const toolbarNode = getNodeEl('toolbar');
    toolbarNode.getBoundingClientRect = () => makeRect(300, 70, 150, 50);
    const fakeToolbar = document.createElement('lit-node-toolbar') as any;
    fakeToolbar.isVisible = true;
    fakeToolbar.setAttribute('slot', 'toolbar');
    const fakeBtn = document.createElement('button');
    fakeBtn.textContent = 'Delete';
    toolbarNode.appendChild(fakeBtn);
    toolbarNode.appendChild(fakeToolbar);
    fakeToolbar.getBoundingClientRect = () => makeRect(310, 25, 130, 36);
    await flow.updateComplete;
    fakeBtn.getBoundingClientRect = () => makeRect(370, 29, 60, 28);

    // 1. Already visible node does not pan
    visibleNode.focus();
    expect(setViewport).not.toHaveBeenCalled();

    // 2. Focusing controls or renderer does not pan
    renderer.focus();
    controlsEl.dispatchEvent(
      new FocusEvent('focusin', {bubbles: true, composed: true}),
    );
    expect(setViewport).not.toHaveBeenCalled();

    // 3. Node behind minimap pans up above minimap while preserving zoom
    minimapNode.focus();
    expect(setViewport).toHaveBeenCalledTimes(1);
    expect(setViewport).toHaveBeenLastCalledWith(
      {x: 10, y: 20 - 86, zoom: 1.5},
      {duration: 150},
    );

    // 4. Node behind controls pans right clear of controls
    currentViewport = {x: 0, y: 0, zoom: 1};
    controlsNode.focus();
    expect(setViewport).toHaveBeenLastCalledWith(
      {x: 112, y: 0, zoom: 1},
      {duration: 150},
    );

    // 5. Off-screen node pans into safe rectangle
    currentViewport = {x: 0, y: 0, zoom: 1};
    offscreenNode.focus();
    expect(setViewport).toHaveBeenLastCalledWith(
      {x: 992 - 1550, y: 524 - 950, zoom: 1},
      {duration: 150},
    );

    // 6. Oversized node aligns its top-left corner with the safe rectangle
    currentViewport = {x: 0, y: 0, zoom: 1};
    oversizedNode.focus();
    expect(setViewport).toHaveBeenLastCalledWith(
      {x: 58, y: 48, zoom: 1},
      {duration: 150},
    );

    // 7. Consumer viewportInsets + lit-node-toolbar button keeps toolbar and host node clear
    flow.viewportInsets = {top: 60};
    await flow.updateComplete;
    currentViewport = {x: 0, y: 0, zoom: 1};
    fakeBtn.focus();
    // Safe top = 60 + 8 = 68; toolbar top is 25 -> dy = +43
    expect(setViewport).toHaveBeenLastCalledWith(
      {x: 0, y: 43, zoom: 1},
      {duration: 150},
    );

    // 8. CSS custom property fallback and prefers-reduced-motion: reduce -> duration: 0
    flow.viewportInsets = undefined;
    flow.style.setProperty('--lit-flow-safe-inset-top', '80px');
    renderer.focus();
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({matches: true}) as any;
    try {
      currentViewport = {x: 0, y: 0, zoom: 1};
      fakeBtn.focus();
      // Safe top = 80 + 8 = 88; toolbar top is 25 -> dy = +63
      expect(setViewport).toHaveBeenLastCalledWith(
        {x: 0, y: 63, zoom: 1},
        {duration: 0},
      );
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  test('hands off focus in DOM order on Delete/Backspace and deleteElements and announces deletion', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'n1', position: {x: 0, y: 0}, data: {label: 'One'}, selected: true},
      {id: 'n2', position: {x: 200, y: 0}, data: {label: 'Two'}},
      {id: 'n3', position: {x: 400, y: 0}, data: {label: 'Three'}},
    ];
    flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2'}];
    await flow.updateComplete;

    const getNodeEl = (id: string) =>
      Array.from(
        flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
      ).find((el) => el.dataset.id === id);

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    const liveRegion = flow.shadowRoot!.querySelector(
      '[aria-live="polite"]',
    ) as HTMLElement;

    // 1. Delete first focused node -> focus moves to next surviving node (n2)
    const n1 = getNodeEl('n1')!;
    n1.focus();
    expect(flow.shadowRoot?.activeElement).toBe(n1);

    n1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Delete', bubbles: true}),
    );
    await flow.updateComplete;

    expect(flow.nodes.map((n) => n.id)).toEqual(['n2', 'n3']);
    expect((flow.shadowRoot?.activeElement as HTMLElement)?.dataset.id).toBe(
      'n2',
    );
    expect(liveRegion.textContent).toContain('Deleted 1 node and 1 edge');

    // 2. Delete last focused node (n3) via Backspace -> focus moves to previous node (n2)
    flow.nodes = flow.nodes.map((n) => ({...n, selected: n.id === 'n3'}));
    await flow.updateComplete;
    const n3 = getNodeEl('n3')!;
    n3.focus();
    n3.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Backspace', bubbles: true}),
    );
    await flow.updateComplete;

    expect(flow.nodes.map((n) => n.id)).toEqual(['n2']);
    expect((flow.shadowRoot?.activeElement as HTMLElement)?.dataset.id).toBe(
      'n2',
    );
    expect(liveRegion.textContent).toContain('Deleted 1 node');

    // 3. Delete final node via shared deleteElements helper -> focus moves to .xyflow__renderer
    await flow.deleteElements({nodes: [{id: 'n2'}]}, {restoreFocus: true});
    await flow.updateComplete;

    expect(flow.nodes).toHaveLength(0);
    expect(flow.shadowRoot?.activeElement).toBe(renderer);

    // 4. Programmatic deleteElements without restoreFocus does not steal focus from external input
    const externalInput = document.createElement('input');
    document.body.appendChild(externalInput);
    flow.nodes = [{id: 'n4', position: {x: 0, y: 0}, data: {label: 'Four'}}];
    await flow.updateComplete;
    externalInput.focus();
    expect(document.activeElement).toBe(externalInput);

    await flow.deleteElements({nodes: [{id: 'n4'}]});
    await flow.updateComplete;
    expect(document.activeElement).toBe(externalInput);
  });

  test('renders non-color stroke patterns, widths, and accessible end-cap badges for connection states', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const baseConn = {
      inProgress: true,
      from: {x: 100, y: 100},
      to: {x: 240, y: 160},
      fromPosition: Position.Right,
      toPosition: Position.Left,
    };

    // Neutral state
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: null});
    await flow.updateComplete;
    let group = flow.shadowRoot?.querySelector('.xyflow__connection');
    let path = flow.shadowRoot?.querySelector('.xyflow__connection-path');
    let badge = flow.shadowRoot?.querySelector('.xyflow__connection-badge');
    expect(group?.getAttribute('data-connection-state')).toBe('neutral');
    expect(path?.getAttribute('stroke-dasharray')).toBe('6,5');
    expect(path?.getAttribute('stroke-width')).toBe('2');
    expect(badge).toBeNull();

    // Valid state
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: true});
    await flow.updateComplete;
    group = flow.shadowRoot?.querySelector('.xyflow__connection');
    path = flow.shadowRoot?.querySelector('.xyflow__connection-path');
    badge = flow.shadowRoot?.querySelector('.xyflow__connection-badge');
    expect(group?.getAttribute('data-connection-state')).toBe('valid');
    expect(path?.getAttribute('stroke-dasharray')).toBe('none');
    expect(path?.getAttribute('stroke-width')).toBe('3');
    expect(path?.getAttribute('stroke')).toContain(
      '--lit-flow-connection-valid',
    );
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('aria-hidden')).toBe('true');
    expect(badge?.getAttribute('pointer-events')).toBe('none');
    expect(badge?.querySelector('text')?.textContent).toBe('✓');

    // Invalid state
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: false});
    await flow.updateComplete;
    group = flow.shadowRoot?.querySelector('.xyflow__connection');
    path = flow.shadowRoot?.querySelector('.xyflow__connection-path');
    badge = flow.shadowRoot?.querySelector('.xyflow__connection-badge');
    expect(group?.getAttribute('data-connection-state')).toBe('invalid');
    expect(path?.getAttribute('stroke-dasharray')).toBe('3,4');
    expect(path?.getAttribute('stroke-width')).toBe('2.5');
    expect(path?.getAttribute('stroke')).toContain('--md-sys-color-error');
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('aria-hidden')).toBe('true');
    expect(badge?.getAttribute('pointer-events')).toBe('none');
    expect(badge?.querySelector('text')?.textContent).toBe('✕');
  });

  test('deduplicates polite live-region announcements during connection drags and resets on end', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const announceSpy = vi.spyOn(flow as any, '_announce');
    const baseConn = {
      inProgress: true,
      from: {x: 50, y: 50},
      to: {x: 200, y: 120},
      fromPosition: Position.Right,
      toPosition: Position.Left,
    };

    // Neutral movement does not announce
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: null});
    expect(announceSpy).not.toHaveBeenCalled();

    // Repeated valid updates announce once
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: true});
    (flow as any)._updateConnectionInProgress({
      ...baseConn,
      to: {x: 202, y: 122},
      isValid: true,
    });
    await flow.updateComplete;
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenLastCalledWith('Valid connection target');
    const liveRegion = flow.shadowRoot?.querySelector(
      '[aria-live="polite"]',
    ) as HTMLElement;
    expect(liveRegion.textContent).toContain('Valid connection target');

    // Repeated invalid updates announce once on transition
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: false});
    (flow as any)._updateConnectionInProgress({
      ...baseConn,
      to: {x: 205, y: 125},
      isValid: false,
    });
    await flow.updateComplete;
    expect(announceSpy).toHaveBeenCalledTimes(2);
    expect(announceSpy).toHaveBeenLastCalledWith('Invalid connection target');
    expect(liveRegion.textContent).toContain('Invalid connection target');

    // Ending drag clears cached validity so a subsequent drag announces again
    (flow as any)._updateConnectionInProgress({...baseConn, inProgress: false});
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: false});
    expect(announceSpy).toHaveBeenCalledTimes(3);
    expect(announceSpy).toHaveBeenLastCalledWith('Invalid connection target');
  });

  test('defines accessible light, dark, and forced-colors contrast tokens in theme.ts', () => {
    const cssText = m3Tokens.cssText;

    const hexToLuminance = (hex: string) => {
      const clean = hex.replace('#', '');
      const [r, g, b] = [0, 2, 4].map((offset) => {
        const s = parseInt(clean.slice(offset, offset + 2), 16) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    const contrastRatio = (fg: string, bg: string) => {
      const l1 = hexToLuminance(fg);
      const l2 = hexToLuminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    // Light mode tokens
    expect(cssText).toContain('--lit-flow-connection-valid: #146c2e;');
    expect(cssText).toContain(
      '--lit-flow-status-success-text: var(--lit-flow-connection-valid, #146c2e);',
    );
    expect(contrastRatio('#146c2e', '#fefbff')).toBeGreaterThanOrEqual(6.3);
    expect(contrastRatio('#146c2e', '#ece6f0')).toBeGreaterThanOrEqual(5.3);
    expect(contrastRatio('#44474f', '#ffffff')).toBeGreaterThanOrEqual(9.2);

    // Dark mode tokens
    expect(cssText).toContain('--lit-flow-connection-valid: #4ade80;');
    expect(cssText).toContain(
      '--lit-flow-status-success-text: var(--lit-flow-connection-valid, #4ade80);',
    );
    expect(contrastRatio('#4ade80', '#2d2d34')).toBeGreaterThanOrEqual(7.8);
    expect(contrastRatio('#c4c6d0', '#0e0e11')).toBeGreaterThanOrEqual(11.3);

    // Forced-colors mappings
    expect(cssText).toMatch(
      /@media\s*\(forced-colors:\s*active\)[\s\S]*--lit-flow-connection-valid:\s*Highlight;/,
    );
    expect(cssText).toMatch(
      /@media\s*\(forced-colors:\s*active\)[\s\S]*--lit-flow-status-success-text:\s*CanvasText;/,
    );
  });
});

describe('Direct keyboard handlers for resizing, panning, and focus rings', () => {
  test('keyboard resizing on .resize-handle supports Shift larger steps, clamps to 120x30, dispatches node-resize-end, announces, and does not nudge node position', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'r1',
        position: {x: 100, y: 120},
        selected: true,
        resizable: true,
        width: 100,
        height: 60,
        measured: {width: 100, height: 60},
        data: {label: 'Resizable Box'},
      } as any,
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="r1"]',
    ) as any;
    await nodeEl.updateComplete;
    const resizeBtn = nodeEl.querySelector(
      'button.resize-handle',
    ) as HTMLButtonElement;
    expect(resizeBtn).not.toBeNull();
    expect(resizeBtn.getAttribute('aria-keyshortcuts')).toBe(
      'ArrowUp ArrowDown ArrowLeft ArrowRight',
    );

    const stepEvents: CustomEvent[] = [];
    const endEvents: CustomEvent[] = [];
    flow.addEventListener('node-resize-step', (e) =>
      stepEvents.push(e as CustomEvent),
    );
    flow.addEventListener('node-resize-end', (e) =>
      endEvents.push(e as CustomEvent),
    );

    // Default ArrowRight increases width by 20 without moving node position
    resizeBtn.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;
    expect((flow.nodes[0] as any).width).toBe(120);
    expect(flow.nodes[0].position).toEqual({x: 100, y: 120});
    expect(stepEvents[0].detail.deltaWidth).toBe(20);
    expect(stepEvents[0].detail.deltaHeight).toBe(0);

    // Shift+ArrowDown applies larger step (+40) to height
    resizeBtn.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;
    expect((flow.nodes[0] as any).height).toBe(100);
    expect(flow.nodes[0].position).toEqual({x: 100, y: 120});
    expect(stepEvents[1].detail.deltaHeight).toBe(40);

    // Repeated Shift+ArrowLeft and Shift+ArrowUp clamp to 120x30 minimum bounds
    for (let i = 0; i < 4; i++) {
      resizeBtn.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'ArrowLeft',
          shiftKey: true,
          bubbles: true,
          composed: true,
        }),
      );
      resizeBtn.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'ArrowUp',
          shiftKey: true,
          bubbles: true,
          composed: true,
        }),
      );
    }
    await flow.updateComplete;
    expect((flow.nodes[0] as any).width).toBe(120);
    expect((flow.nodes[0] as any).height).toBe(30);
    expect(flow.nodes[0].position).toEqual({x: 100, y: 120});
    expect(endEvents.length).toBeGreaterThanOrEqual(2);
    expect(endEvents[endEvents.length - 1].detail).toEqual({
      nodeId: 'r1',
      width: 120,
      height: 30,
    });

    const liveRegion = flow.shadowRoot?.querySelector(
      '[aria-live="polite"]',
    ) as HTMLElement;
    expect(liveRegion.textContent).toContain(
      'Resized Resizable Box to 120 by 30',
    );
  });

  test('Arrow keys on .xyflow__renderer pan the viewport when no nodes are selected and ignore form fields inside custom nodes', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'n1', position: {x: 50, y: 50}, selected: false, data: {label: 'A'}},
    ];
    await flow.updateComplete;

    const setViewportConstrained = vi.fn().mockResolvedValue(true);
    const setViewport = vi.fn().mockResolvedValue(true);
    (flow as any)._panZoom = {
      ...(flow as any)._panZoom,
      setViewportConstrained,
      setViewport,
    };
    (flow as any)._width = 800;
    (flow as any)._height = 600;
    (flow as any)._state.transform.set([10, 20, 1]);

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    // Default ArrowRight pans viewport x by -40
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        composed: true,
      }),
    );
    expect(setViewportConstrained).toHaveBeenCalledTimes(1);
    expect(setViewportConstrained).toHaveBeenLastCalledWith(
      {x: -30, y: 20, zoom: 1},
      [
        [0, 0],
        [800, 600],
      ],
      (flow as any)._state.nodeExtent,
    );

    // Shift+ArrowUp pans viewport y by +120
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowUp',
        shiftKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(setViewportConstrained).toHaveBeenCalledTimes(2);
    expect(setViewportConstrained).toHaveBeenLastCalledWith(
      {x: 10, y: 140, zoom: 1},
      [
        [0, 0],
        [800, 600],
      ],
      (flow as any)._state.nodeExtent,
    );

    // Arrow keys inside an <input> or <textarea> inside a node do NOT pan canvas
    setViewportConstrained.mockClear();
    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    nodeEl.appendChild(input);
    nodeEl.appendChild(textarea);

    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        bubbles: true,
        composed: true,
      }),
    );
    textarea.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        composed: true,
      }),
    );
    expect(setViewportConstrained).not.toHaveBeenCalled();

    // Selecting a node preserves nudging and does not pan viewport
    flow.nodes = [{...flow.nodes[0], selected: true}];
    await flow.updateComplete;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;
    expect(setViewportConstrained).not.toHaveBeenCalled();
    expect(flow.nodes[0].position.x).toBe(51);
  });

  test('LitMinimap supports keyboard focus, inset focus-visible ring, arrow panning, and +/- zooming without double-panning', async () => {
    const setViewportConstrained = vi.fn().mockResolvedValue(true);
    const scaleBy = vi.fn().mockResolvedValue(true);
    const state = createInitialState();
    state.transform.set([0, 0, 1]);
    const extent: [[number, number], [number, number]] = [
      [-500, -500],
      [1500, 1500],
    ];

    const minimap = await fixture<LitMinimap>(
      html`<lit-minimap
        .panZoom="${{setViewportConstrained, scaleBy} as any}"
        .transformSignal="${state.transform}"
        .translateExtent="${extent}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>`,
    );
    await minimap.updateComplete;

    const svgEl = minimap.shadowRoot?.querySelector('svg') as SVGSVGElement;
    expect(svgEl.getAttribute('tabindex')).toBe('0');
    expect(svgEl.getAttribute('aria-keyshortcuts')).toBe(
      'ArrowUp ArrowDown ArrowLeft ArrowRight + -',
    );

    const parentKeydownSpy = vi.fn();
    minimap.addEventListener('keydown', parentKeydownSpy);

    // ArrowDown pans y by -40 and stops propagation
    svgEl.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        composed: true,
      }),
    );
    expect(setViewportConstrained).toHaveBeenCalledWith(
      {x: 0, y: -40, zoom: 1},
      [
        [0, 0],
        [800, 600],
      ],
      extent,
    );
    expect(parentKeydownSpy).not.toHaveBeenCalled();

    // Shift+ArrowLeft pans x by +120
    svgEl.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        shiftKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(setViewportConstrained).toHaveBeenLastCalledWith(
      {x: 120, y: 0, zoom: 1},
      [
        [0, 0],
        [800, 600],
      ],
      extent,
    );

    // +, =, and - zoom via scaleBy
    svgEl.dispatchEvent(
      new KeyboardEvent('keydown', {key: '+', bubbles: true, composed: true}),
    );
    svgEl.dispatchEvent(
      new KeyboardEvent('keydown', {key: '=', bubbles: true, composed: true}),
    );
    svgEl.dispatchEvent(
      new KeyboardEvent('keydown', {key: '-', bubbles: true, composed: true}),
    );
    expect(scaleBy).toHaveBeenNthCalledWith(1, 1.2);
    expect(scaleBy).toHaveBeenNthCalledWith(2, 1.2);
    expect(scaleBy).toHaveBeenNthCalledWith(3, 1 / 1.2);
    expect(parentKeydownSpy).not.toHaveBeenCalled();

    // Verify inset :focus-visible style on LitMinimap SVG
    const minimapCss = (
      Array.isArray(LitMinimap.styles) ? LitMinimap.styles : [LitMinimap.styles]
    )
      .map((s) => s.cssText)
      .join('\n');
    expect(minimapCss).toContain('svg:focus-visible');
    expect(minimapCss).toContain(
      'outline: 2px solid var(--md-sys-color-primary, #005ac1)',
    );
    expect(minimapCss).toContain('outline-offset: -2px');
  });

  test('LitFlow resize-handle and LitNodeToolbar slotted buttons define 2px primary :focus-visible outlines', () => {
    const flowCss = LitFlow.styles.map((s) => s.cssText).join('\n');
    expect(flowCss).toContain('.resize-handle:focus-visible');
    expect(flowCss).toContain(
      'outline: 2px solid var(--md-sys-color-primary, #005ac1)',
    );

    const toolbarCss = LitNodeToolbar.styles.cssText;
    expect(toolbarCss).toContain('::slotted(button:focus-visible)');
    expect(toolbarCss).toContain(
      'outline: 2px solid var(--md-sys-color-primary, #005ac1)',
    );
  });
});

describe('runtime diagnostics and flow-error event', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  test('exports FlowDiagnostics and FLOW_ERROR_MESSAGES from index', () => {
    expect(typeof FlowDiagnostics).toBe('function');
    expect(Object.keys(FLOW_ERROR_MESSAGES).sort()).toEqual([
      '003',
      '004',
      '006',
      '008',
      'litflow-001',
    ]);
  });

  test('emits 003 for unregistered node types and invalid tag mappings', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const errors: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      errors.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    flow.nodeTypes = {
      ...flow.nodeTypes,
      badTag: 'div',
    };
    flow.nodes = [
      {
        id: '1',
        type: 'unregistered-type',
        position: {x: 0, y: 0},
        data: {label: 'Missing'},
      },
      {
        id: '2',
        type: 'badTag',
        position: {x: 100, y: 0},
        data: {label: 'Invalid Tag'},
      },
    ];
    await flow.updateComplete;

    expect(errors.map((e) => e.id)).toEqual(['003', '003']);
    expect(errors[0].message).toContain('unregistered-type');
    expect(errors[0].context).toEqual({nodeType: 'unregistered-type'});
    expect(errors[1].message).toContain('badTag');
    expect(errors[1].context).toEqual({nodeType: 'badTag', tagName: 'div'});
    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy.mock.calls[0][0]).toContain('[LitFlow:003]');

    // Fallback rendering still uses lit-node
    const rendered = flow.shadowRoot?.querySelectorAll('lit-node');
    expect(rendered?.length).toBe(2);
  });

  test('emits 004 in fitView when container has zero width or height and deduplicates', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const errors: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      errors.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    flow.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'One'}}];
    await flow.updateComplete;

    // In jsdom offsetWidth and offsetHeight default to 0
    await flow.fitView();
    await flow.fitView();

    expect(errors).toHaveLength(1);
    expect(errors[0].id).toBe('004');
    expect(errors[0].message).toContain('width and a height');
    expect(errors[0].context).toEqual({width: 0, height: 0});
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  test('emits 006 when an edge references a missing source or target node', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const errors: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      errors.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    flow.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'One'}}];
    flow.edges = [{id: 'e-missing', source: '1', target: 'does-not-exist'}];
    await flow.updateComplete;

    expect(errors).toHaveLength(1);
    expect(errors[0].id).toBe('006');
    expect(errors[0].message).toContain('e-missing');
    expect(errors[0].context).toEqual({
      edgeId: 'e-missing',
      source: '1',
      target: 'does-not-exist',
      missingSource: false,
      missingTarget: true,
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);

    // Edge is still omitted from rendered SVG
    const renderedEdges = flow.shadowRoot?.querySelectorAll('.xyflow__edge');
    expect(renderedEdges?.length).toBe(0);
  });

  test('emits 008 only after handleBounds is populated when explicit handle ID is missing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const errors: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      errors.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'Source'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'Target'}},
    ];
    flow.edges = [
      {
        id: 'e-bad-handles',
        source: '1',
        sourceHandle: 'missing-src',
        target: '2',
        targetHandle: 'missing-tgt',
      },
    ];
    await flow.updateComplete;

    // Before initial measurement (handleBounds is undefined), 008 must not fire
    expect(errors).toHaveLength(0);
    expect(warnSpy).not.toHaveBeenCalled();

    // Populate handleBounds to simulate completed measurement
    const state = (flow as any)._state;
    state.nodeLookup.get('1').internals.handleBounds = {
      source: [
        {
          id: 'real-src',
          nodeId: '1',
          type: 'source',
          position: 'right',
          x: 100,
          y: 25,
          width: 8,
          height: 8,
        },
      ],
      target: [],
    };
    state.nodeLookup.get('2').internals.handleBounds = {
      source: [],
      target: [
        {
          id: 'real-tgt',
          nodeId: '2',
          type: 'target',
          position: 'left',
          x: 0,
          y: 25,
          width: 8,
          height: 8,
        },
      ],
    };

    flow.requestUpdate();
    await flow.updateComplete;

    expect(errors).toHaveLength(2);
    expect(errors[0].id).toBe('008');
    expect(errors[0].context).toEqual({
      edgeId: 'e-bad-handles',
      nodeId: '1',
      handleType: 'source',
      handleId: 'missing-src',
    });
    expect(errors[1].id).toBe('008');
    expect(errors[1].context).toEqual({
      edgeId: 'e-bad-handles',
      nodeId: '2',
      handleType: 'target',
      handleId: 'missing-tgt',
    });
    expect(warnSpy).toHaveBeenCalledTimes(2);

    // Fallback rendering still renders the edge
    const renderedEdges = flow.shadowRoot?.querySelectorAll('.xyflow__edge');
    expect(renderedEdges?.length).toBe(1);
  });

  test('emits litflow-001 when a custom node renders with Shadow DOM', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const tagName = 'test-shadow-dom-node';
    if (!customElements.get(tagName)) {
      class ShadowDomNode extends LitElement {
        render() {
          return html`<div class="shadow-node">Shadow Node</div>`;
        }
      }
      customElements.define(tagName, ShadowDomNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const errors: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      errors.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    flow.nodeTypes = {
      ...flow.nodeTypes,
      shadow: tagName,
    };
    flow.nodes = [
      {id: 's1', type: 'shadow', position: {x: 0, y: 0}, data: {label: 'S1'}},
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      `${tagName}[data-id="s1"]`,
    ) as HTMLElement;
    expect(nodeEl).toBeTruthy();
    expect(nodeEl.shadowRoot).not.toBeNull();

    await (flow as any)._batchUpdateNodeDimensions([{id: 's1', el: nodeEl}]);

    expect(errors).toHaveLength(1);
    expect(errors[0].id).toBe('litflow-001');
    expect(errors[0].message).toContain('createRenderRoot() { return this; }');
    expect(errors[0].context).toEqual({
      nodeId: 's1',
      tagName,
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  test('supports preventDefault() to suppress console.warn, bubbles/composes, deduplicates per instance, and clears on disconnect', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = document.createElement('div');
    document.body.appendChild(host);

    const parentEvents: CustomEvent<FlowErrorDetail>[] = [];
    host.addEventListener('flow-error', (e) => {
      const ce = e as CustomEvent<FlowErrorDetail>;
      parentEvents.push(ce);
      ce.preventDefault();
    });

    render(
      html`<lit-flow id="f1"></lit-flow><lit-flow id="f2"></lit-flow>`,
      host,
    );
    const flow1 = host.querySelector('#f1') as LitFlow;
    const flow2 = host.querySelector('#f2') as LitFlow;
    await Promise.all([flow1.updateComplete, flow2.updateComplete]);

    flow1.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'One'}}];
    flow2.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'One'}}];
    await Promise.all([flow1.updateComplete, flow2.updateComplete]);

    // Trigger 004 twice on flow1 and once on flow2
    await flow1.fitView();
    await flow1.fitView();
    await flow2.fitView();

    expect(parentEvents).toHaveLength(2);
    expect(parentEvents[0].bubbles).toBe(true);
    expect(parentEvents[0].composed).toBe(true);
    expect(parentEvents[0].cancelable).toBe(true);
    expect(parentEvents[0].detail.id).toBe('004');
    expect(parentEvents[1].detail.id).toBe('004');
    // preventDefault() suppressed all console.warn calls
    expect(warnSpy).not.toHaveBeenCalled();

    // Disconnecting flow1 clears its deduplication cache
    flow1.edges = [{id: 'e-broken', source: '1', target: 'missing'}];
    await flow1.updateComplete;
    expect(parentEvents).toHaveLength(3);
    expect(parentEvents[2].detail.id).toBe('006');

    flow1.remove();
    host.appendChild(flow1);
    flow1.requestUpdate();
    await flow1.updateComplete;
    expect(parentEvents).toHaveLength(4);
    expect(parentEvents[3].detail.id).toBe('006');
  });
});

describe('Group nodes, recursive collapse, edge proxying, and expandParent', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('renders type="group" with built-in <lit-group-node> without extra nodeTypes registration', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'g1',
        type: 'group',
        data: {label: 'Group One', collapsedLabel: 'Collapsed One'},
        position: {x: 40, y: 40},
        width: 360,
        height: 200,
      },
      {
        id: 'c1',
        data: {label: 'Child 1'},
        position: {x: 20, y: 50},
        parentId: 'g1',
      },
    ];
    await flow.updateComplete;

    expect(flow.nodeTypes.group).toBe('lit-group-node');
    const groupEl = flow.shadowRoot?.querySelector(
      'lit-group-node[data-id="g1"]',
    ) as HTMLElement | null;
    expect(groupEl).not.toBeNull();

    const toggleBtn = groupEl?.querySelector(
      'button.lit-group-node__toggle',
    ) as HTMLButtonElement | null;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');

    // Clicking the built-in toggle button collapses the group
    toggleBtn?.click();
    await flow.updateComplete;

    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="c1"]'),
    ).toBeNull();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
  });

  test('allows overriding nodeTypes.group with a custom element emitting group-collapse', async () => {
    const tagName = 'test-custom-group-node';
    if (!customElements.get(tagName)) {
      class TestCustomGroupNode extends LitElement {
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        collapsed = false;
        render() {
          return html`<button
            type="button"
            class="custom-toggle"
            @click="${() =>
              this.dispatchEvent(
                new CustomEvent('group-collapse', {
                  bubbles: true,
                  composed: true,
                  cancelable: true,
                  detail: {id: this.nodeId, collapsed: !this.collapsed},
                }),
              )}"
          >
            Toggle
          </button>`;
        }
      }
      customElements.define(tagName, TestCustomGroupNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodeTypes = {...flow.nodeTypes, group: tagName};
    flow.nodes = [
      {
        id: 'cg',
        type: 'group',
        data: {label: 'Custom'},
        position: {x: 0, y: 0},
        width: 300,
        height: 180,
      },
      {
        id: 'cg-child',
        data: {label: 'Child'},
        position: {x: 20, y: 40},
        parentId: 'cg',
      },
    ];
    await flow.updateComplete;

    const customEl = flow.shadowRoot?.querySelector(
      `${tagName}[data-id="cg"]`,
    ) as HTMLElement | null;
    expect(customEl).not.toBeNull();

    (customEl?.querySelector('.custom-toggle') as HTMLButtonElement).click();
    await flow.updateComplete;

    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="cg-child"]'),
    ).toBeNull();
  });

  test('group-collapse event is cancelable via preventDefault()', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'g1',
        type: 'group',
        data: {label: 'Protected Group'},
        position: {x: 0, y: 0},
        width: 300,
        height: 200,
      },
      {
        id: 'c1',
        data: {label: 'Child'},
        position: {x: 20, y: 40},
        parentId: 'g1',
      },
    ];
    await flow.updateComplete;

    const events: Array<{id: string; collapsed: boolean}> = [];
    flow.addEventListener('group-collapse', (e) => {
      const ce = e as CustomEvent<{id: string; collapsed: boolean}>;
      events.push(ce.detail);
      e.preventDefault();
    });

    const applied = flow.toggleGroup('g1', true);
    await flow.updateComplete;

    expect(applied).toBe(false);
    expect(events).toEqual([{id: 'g1', collapsed: true}]);
    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="c1"]'),
    ).not.toBeNull();
  });

  test('recursively hides 3-level descendants without mutating user node.hidden flags', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'L1',
        type: 'group',
        data: {label: 'Block'},
        position: {x: 0, y: 0},
        width: 500,
        height: 400,
      },
      {
        id: 'L2',
        type: 'group',
        data: {label: 'Ancestors'},
        position: {x: 20, y: 50},
        width: 360,
        height: 280,
        parentId: 'L1',
      },
      {
        id: 'L3',
        type: 'group',
        data: {label: 'Ancestor 1'},
        position: {x: 20, y: 50},
        width: 240,
        height: 180,
        parentId: 'L2',
      },
      {
        id: 'leaf',
        data: {label: 'Pointer'},
        position: {x: 20, y: 50},
        parentId: 'L3',
      },
      {
        id: 'manual-hidden',
        data: {label: 'Already Hidden'},
        position: {x: 60, y: 90},
        parentId: 'L3',
        hidden: true,
      },
    ];
    await flow.updateComplete;

    // Before collapse: L1, L2, L3, leaf are visible; manual-hidden is hidden
    expect(flow.shadowRoot?.querySelectorAll('.xyflow__node').length).toBe(4);

    // Collapse top-level L1
    flow.toggleGroup('L1', true);
    await flow.updateComplete;

    const visibleAfterCollapse = Array.from(
      flow.shadowRoot?.querySelectorAll('.xyflow__node') || [],
    ).map((el) => el.getAttribute('data-id'));
    expect(visibleAfterCollapse).toEqual(['L1']);

    // User-supplied node.hidden flags must remain untouched
    expect(flow.getNode('L2')?.hidden).toBeUndefined();
    expect(flow.getNode('L3')?.hidden).toBeUndefined();
    expect(flow.getNode('leaf')?.hidden).toBeUndefined();
    expect(flow.getNode('manual-hidden')?.hidden).toBe(true);

    // Expand L1: L2, L3, leaf reappear, while manual-hidden stays hidden
    flow.toggleGroup('L1', false);
    await flow.updateComplete;

    const visibleAfterExpand = Array.from(
      flow.shadowRoot?.querySelectorAll('.xyflow__node') || [],
    ).map((el) => el.getAttribute('data-id'));
    expect(visibleAfterExpand).toEqual(['L1', 'L2', 'L3', 'leaf']);
    expect(flow.getNode('manual-hidden')?.hidden).toBe(true);
  });

  test('non-mutating boundary edge proxying routes cross-boundary edges to highest collapsed ancestor and hides internal edges', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow layout-direction="LR"></lit-flow>`,
    );
    flow.nodes = [
      {
        id: 'L1',
        type: 'group',
        data: {label: 'Block'},
        collapsedSize: {width: 200, height: 90},
        position: {x: 100, y: 100},
        width: 480,
        height: 320,
      },
      {
        id: 'L2',
        type: 'group',
        data: {label: 'Ancestors'},
        collapsedSize: {width: 160, height: 70},
        position: {x: 20, y: 50},
        width: 300,
        height: 220,
        parentId: 'L1',
      },
      {
        id: 'leaf-a',
        data: {label: 'Pointer'},
        position: {x: 20, y: 50},
        width: 120,
        height: 40,
        parentId: 'L2',
      },
      {
        id: 'leaf-b',
        data: {label: 'Payload'},
        position: {x: 340, y: 120},
        width: 120,
        height: 40,
        parentId: 'L1',
      },
      {
        id: 'ext',
        data: {label: 'External'},
        position: {x: 700, y: 160},
        width: 120,
        height: 40,
      },
    ];

    const originalEdges: EdgeBase[] = [
      {id: 'e-internal', source: 'leaf-a', target: 'leaf-b'},
      {id: 'e-cross', source: 'leaf-a', target: 'ext'},
      {id: 'e-self', source: 'L1', target: 'L1'},
    ];
    const snapshot = JSON.stringify(originalEdges);
    flow.edges = originalEdges;
    await flow.updateComplete;

    // Expanded: all 3 edges render
    expect(flow.shadowRoot?.querySelectorAll('g.xyflow__edge').length).toBe(3);

    // Collapse inner L2 first: e-internal (L2 -> leaf-b) and e-cross (L2 -> ext) both cross L2 boundary
    flow.toggleGroup('L2', true);
    await flow.updateComplete;
    expect(JSON.stringify(flow.edges)).toBe(snapshot);
    expect(flow.shadowRoot?.querySelectorAll('g.xyflow__edge').length).toBe(3);

    // Now collapse outer L1 as well: e-internal is now internal to L1 (hidden),
    // e-cross proxies to highest collapsed ancestor L1 (x=100, w=200 => sourceX=300),
    // and genuine self-loop e-self stays visible!
    flow.toggleGroup('L1', true);
    await flow.updateComplete;

    expect(JSON.stringify(flow.edges)).toBe(snapshot);
    const renderedEdgeIds = Array.from(
      flow.shadowRoot?.querySelectorAll('g.xyflow__edge') || [],
    ).map((el) => el.getAttribute('data-edge-id'));
    expect(renderedEdgeIds).toEqual(['e-cross', 'e-self']);

    const crossPath = flow.shadowRoot
      ?.querySelector(
        'g.xyflow__edge[data-edge-id="e-cross"] .xyflow__edge-path',
      )
      ?.getAttribute('d');
    // L1 is at x=100, collapsed width=200, y=100, collapsed height=90 => LR right handle at (300.5, 145.5)
    expect(crossPath).toMatch(/^M300(\.5)?[\s,]145(\.5)?/);

    // Expand L1 (L2 remains collapsed): e-internal reappears, e-cross proxies to L2
    flow.toggleGroup('L1', false);
    await flow.updateComplete;
    expect(JSON.stringify(flow.edges)).toBe(snapshot);
    expect(flow.shadowRoot?.querySelectorAll('g.xyflow__edge').length).toBe(3);

    // Expand L2: all restored, edges still byte-for-byte identical
    flow.toggleGroup('L2', false);
    await flow.updateComplete;
    expect(JSON.stringify(flow.edges)).toBe(snapshot);
    expect(flow.shadowRoot?.querySelectorAll('g.xyflow__edge').length).toBe(3);
  });

  test('caches expanded dimensions before collapse and restores them on expand, plus expandAllGroups/collapseAllGroups', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'g1',
        type: 'group',
        data: {label: 'Group 1'},
        collapsed: false,
        collapsedSize: {width: 190, height: 82},
        position: {x: 0, y: 0},
        width: 460,
        height: 260,
      },
      {
        id: 'g2',
        type: 'group',
        data: {label: 'Group 2 (Starts Collapsed)'},
        collapsed: true,
        collapsedSize: {width: 210, height: 88},
        position: {x: 520, y: 0},
        width: 420,
        height: 240,
      },
      {
        id: 'c1',
        data: {label: 'Child 1'},
        position: {x: 20, y: 50},
        parentId: 'g1',
      },
      {
        id: 'c2',
        data: {label: 'Child 2'},
        position: {x: 20, y: 50},
        parentId: 'g2',
      },
    ];
    await flow.updateComplete;

    // g2 started collapsed -> renders at collapsedSize (210x88)
    expect((flow.getNode('g2') as any).width).toBe(210);
    expect((flow.getNode('g2') as any).height).toBe(88);
    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="c2"]'),
    ).toBeNull();

    // collapseAllGroups collapses g1 while keeping g2 collapsed
    flow.collapseAllGroups();
    await flow.updateComplete;
    expect((flow.getNode('g1') as any).width).toBe(190);
    expect((flow.getNode('g1') as any).height).toBe(82);
    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="c1"]'),
    ).toBeNull();

    // expandAllGroups restores exact original dimensions for both g1 and g2
    flow.expandAllGroups();
    await flow.updateComplete;
    expect((flow.getNode('g1') as any).width).toBe(460);
    expect((flow.getNode('g1') as any).height).toBe(260);
    expect((flow.getNode('g2') as any).width).toBe(420);
    expect((flow.getNode('g2') as any).height).toBe(240);
    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="c1"]'),
    ).not.toBeNull();
    expect(
      flow.shadowRoot?.querySelector('.xyflow__node[data-id="c2"]'),
    ).not.toBeNull();
  });

  test('recursively expands parent and ancestor containers when child moves or resizes with expandParent', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'outer',
        type: 'group',
        data: {label: 'Outer'},
        expandParent: true,
        parentPadding: 20,
        position: {x: 100, y: 100},
        width: 300,
        height: 220,
      },
      {
        id: 'inner',
        type: 'group',
        data: {label: 'Inner'},
        expandParent: true,
        parentPadding: 20,
        position: {x: 20, y: 40},
        width: 240,
        height: 150,
        parentId: 'outer',
      },
      {
        id: 'child',
        data: {label: 'Resizable Child'},
        position: {x: 40, y: 40},
        width: 140,
        height: 60,
        parentId: 'inner',
        expandParent: true,
        resizable: true,
        selected: true,
      },
    ];
    await flow.updateComplete;

    // Resize child outward via keyboard resize step (+200w, +150h)
    const childEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="child"]',
    ) as HTMLElement;
    childEl.dispatchEvent(
      new CustomEvent('node-resize-step', {
        detail: {nodeId: 'child', dw: 200, dh: 150},
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;

    // Child is now at (40, 40) with size (340, 210)
    // Inner needs width >= 40 + 340 + 20 = 400, height >= 40 + 210 + 20 = 270
    const innerAfterResize = flow.getNode('inner') as any;
    expect(innerAfterResize.width).toBeGreaterThanOrEqual(400);
    expect(innerAfterResize.height).toBeGreaterThanOrEqual(270);

    // Outer needs width >= 20 + 400 + 20 = 440, height >= 40 + 270 + 20 = 330
    const outerAfterResize = flow.getNode('outer') as any;
    expect(outerAfterResize.width).toBeGreaterThanOrEqual(440);
    expect(outerAfterResize.height).toBeGreaterThanOrEqual(330);

    // Also test moving child past the left edge (negative relative x) shifts parent left & grows width
    const prevInnerWidth = innerAfterResize.width;
    const prevInnerX = innerAfterResize.position.x;
    flow.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft'}));
    // Trigger move directly via renderer keydown (ArrowLeft moves selected node by -20)
    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}),
    );
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}),
    );
    await flow.updateComplete;

    const childAfterMove = flow.getNode('child') as any;
    const innerAfterMove = flow.getNode('inner') as any;
    expect(childAfterMove.position.x).toBeGreaterThanOrEqual(20);
    expect(innerAfterMove.width).toBeGreaterThanOrEqual(prevInnerWidth);
    expect(innerAfterMove.position.x).toBeLessThanOrEqual(prevInnerX);
  });
});

describe('Declarative Emphasis Sets and Non-Destructive Focus Modes', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  test('highlightedNodeIds and highlightedEdgeIds reflect data-emphasis without mutating nodes or edges', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'r', position: {x: 100, y: 0}, data: {label: 'Root'}},
      {id: 'n0', position: {x: 0, y: 120}, data: {label: 'N0'}, selected: true},
      {id: 'n1', position: {x: 200, y: 120}, data: {label: 'N1'}},
    ];
    flow.edges = [
      {id: 'e1', source: 'r', target: 'n0', label: 'left'},
      {id: 'e2', source: 'r', target: 'n1', label: 'right'},
    ];
    await flow.updateComplete;

    // No emphasis attributes when both sets are empty
    expect(flow.shadowRoot?.querySelector('[data-emphasis]')).toBeNull();

    // Array input
    flow.highlightedNodeIds = ['r', 'n0'];
    flow.highlightedEdgeIds = ['e1'];
    await flow.updateComplete;

    const rEl = flow.shadowRoot?.querySelector('.xyflow__node[data-id="r"]');
    const n0El = flow.shadowRoot?.querySelector('.xyflow__node[data-id="n0"]');
    const n1El = flow.shadowRoot?.querySelector('.xyflow__node[data-id="n1"]');
    const e1El = flow.shadowRoot?.querySelector(
      'g.xyflow__edge[data-edge-id="e1"]',
    );
    const e2El = flow.shadowRoot?.querySelector(
      'g.xyflow__edge[data-edge-id="e2"]',
    );
    const e1Label = flow.shadowRoot?.querySelector(
      '.xyflow__edge-label-wrapper[data-edge-id="e1"]',
    );
    const e2Label = flow.shadowRoot?.querySelector(
      '.xyflow__edge-label-wrapper[data-edge-id="e2"]',
    );

    expect(rEl?.getAttribute('data-emphasis')).toBe('highlighted');
    expect(n0El?.getAttribute('data-emphasis')).toBe('highlighted');
    expect(n1El?.getAttribute('data-emphasis')).toBe('dimmed');
    expect(e1El?.getAttribute('data-emphasis')).toBe('highlighted');
    expect(e2El?.getAttribute('data-emphasis')).toBe('dimmed');
    expect(e1Label?.getAttribute('data-emphasis')).toBe('highlighted');
    expect(e2Label?.getAttribute('data-emphasis')).toBe('dimmed');

    // Dimmed elements remain keyboard-focusable and preserve ARIA attributes
    expect(n1El?.getAttribute('tabindex')).toBe('0');
    expect(e2El?.getAttribute('tabindex')).toBe('0');
    expect(n0El?.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-selected',
    );

    // Data fields are never mutated
    expect(flow.nodes.every((n) => !n.hidden)).toBe(true);
    expect(flow.edges.every((e) => !e.hidden)).toBe(true);
    expect(flow.nodes.find((n) => n.id === 'n0')?.selected).toBe(true);
    expect(flow.nodes.find((n) => n.id === 'n1')?.selected).toBeFalsy();

    // Set input (only edge set non-empty still activates emphasis)
    flow.highlightedNodeIds = new Set<string>();
    flow.highlightedEdgeIds = new Set<string>(['e2']);
    await flow.updateComplete;

    expect(rEl?.getAttribute('data-emphasis')).toBe('dimmed');
    expect(e1El?.getAttribute('data-emphasis')).toBe('dimmed');
    expect(e2El?.getAttribute('data-emphasis')).toBe('highlighted');

    // clearEmphasis removes all data-emphasis attributes
    flow.clearEmphasis();
    await flow.updateComplete;

    expect(rEl?.hasAttribute('data-emphasis')).toBe(false);
    expect(n1El?.hasAttribute('data-emphasis')).toBe(false);
    expect(e1El?.hasAttribute('data-emphasis')).toBe(false);
    expect(e2El?.hasAttribute('data-emphasis')).toBe(false);
    expect(e2Label?.hasAttribute('data-emphasis')).toBe(false);
  });

  test('focusSubgraph in dim mode highlights reachable subgraph and preserves viewport transform unless fitView is true', async () => {
    vi.useFakeTimers();
    try {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
        {id: 'b', position: {x: 150, y: 0}, data: {label: 'B'}},
        {id: 'c', position: {x: 300, y: 0}, data: {label: 'C'}},
        {id: 'd', position: {x: 150, y: 120}, data: {label: 'D'}},
      ];
      flow.edges = [
        {id: 'e1', source: 'a', target: 'b'},
        {id: 'e2', source: 'b', target: 'c'},
        {id: 'e3', source: 'a', target: 'd'},
      ];
      await flow.updateComplete;

      // Set a custom viewport transform and spy on fitView
      await flow.setViewport({x: 120, y: 45, zoom: 1.5});
      const fitViewSpy = vi.spyOn(flow, 'fitView').mockResolvedValue(undefined);

      flow.focusSubgraph('b', 'downstream', {mode: 'dim'});
      await flow.updateComplete;
      vi.advanceTimersByTime(200);

      expect(fitViewSpy).not.toHaveBeenCalled();
      expect(flow.getViewport()).toEqual({x: 120, y: 45, zoom: 1.5});
      expect(flow.nodes.every((n) => !n.hidden)).toBe(true);
      expect(flow.edges.every((e) => !e.hidden)).toBe(true);

      expect(
        flow.shadowRoot
          ?.querySelector('.xyflow__node[data-id="b"]')
          ?.getAttribute('data-emphasis'),
      ).toBe('highlighted');
      expect(
        flow.shadowRoot
          ?.querySelector('.xyflow__node[data-id="c"]')
          ?.getAttribute('data-emphasis'),
      ).toBe('highlighted');
      expect(
        flow.shadowRoot
          ?.querySelector('.xyflow__node[data-id="a"]')
          ?.getAttribute('data-emphasis'),
      ).toBe('dimmed');
      expect(
        flow.shadowRoot
          ?.querySelector('.xyflow__node[data-id="d"]')
          ?.getAttribute('data-emphasis'),
      ).toBe('dimmed');
      expect(
        flow.shadowRoot
          ?.querySelector('g.xyflow__edge[data-edge-id="e2"]')
          ?.getAttribute('data-emphasis'),
      ).toBe('highlighted');
      expect(
        flow.shadowRoot
          ?.querySelector('g.xyflow__edge[data-edge-id="e1"]')
          ?.getAttribute('data-emphasis'),
      ).toBe('dimmed');

      // Explicit fitView: true triggers fitView
      flow.focusSubgraph('b', 'upstream', {mode: 'dim', fitView: true});
      await flow.updateComplete;
      vi.advanceTimersByTime(150);
      expect(fitViewSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('declarative focus-node with focus-mode="dim" updates and clears non-destructively', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow focus-mode="dim" focus-direction="downstream"></lit-flow>`,
    );
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: 'b', position: {x: 150, y: 0}, data: {label: 'B'}},
      {id: 'c', position: {x: 300, y: 0}, data: {label: 'C'}, hidden: true},
    ];
    flow.edges = [{id: 'e1', source: 'a', target: 'b'}];
    await flow.updateComplete;

    flow.focusNode = 'a';
    await flow.updateComplete;
    await flow.updateComplete;

    expect(
      flow.shadowRoot
        ?.querySelector('.xyflow__node[data-id="a"]')
        ?.getAttribute('data-emphasis'),
    ).toBe('highlighted');
    expect(
      flow.shadowRoot
        ?.querySelector('.xyflow__node[data-id="b"]')
        ?.getAttribute('data-emphasis'),
    ).toBe('highlighted');
    // Pre-existing hidden node stays hidden
    expect(flow.nodes.find((n) => n.id === 'c')?.hidden).toBe(true);

    flow.focusNode = null;
    await flow.updateComplete;
    await flow.updateComplete;

    expect(flow.shadowRoot?.querySelector('[data-emphasis]')).toBeNull();
    expect(flow.nodes.find((n) => n.id === 'c')?.hidden).toBe(true);
  });

  test('isolateSubgraph and clearIsolation preserve pre-existing hidden nodes and edges', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: 'b', position: {x: 150, y: 0}, data: {label: 'B'}},
      {id: 'c', position: {x: 300, y: 0}, data: {label: 'C'}},
      {
        id: 'collapsed-child',
        position: {x: 450, y: 0},
        data: {label: 'Collapsed Child'},
        hidden: true,
      },
    ];
    flow.edges = [
      {id: 'e1', source: 'a', target: 'b'},
      {id: 'e2', source: 'b', target: 'c'},
      {
        id: 'e-collapsed',
        source: 'c',
        target: 'collapsed-child',
        hidden: true,
      },
    ];
    await flow.updateComplete;

    flow.isolateSubgraph('b', 'downstream');
    expect(flow.nodes.find((n) => n.id === 'a')?.hidden).toBe(true);
    expect(flow.nodes.find((n) => n.id === 'b')?.hidden).toBeFalsy();
    expect(flow.nodes.find((n) => n.id === 'c')?.hidden).toBeFalsy();
    expect(flow.nodes.find((n) => n.id === 'collapsed-child')?.hidden).toBe(
      true,
    );
    expect(flow.edges.find((e) => e.id === 'e1')?.hidden).toBe(true);
    expect(flow.edges.find((e) => e.id === 'e-collapsed')?.hidden).toBe(true);

    // Clearing isolation restores 'a' and 'e1' but preserves pre-existing hidden flags
    flow.clearIsolation();
    expect(flow.nodes.find((n) => n.id === 'a')?.hidden).toBe(false);
    expect(flow.nodes.find((n) => n.id === 'b')?.hidden).toBeFalsy();
    expect(flow.nodes.find((n) => n.id === 'c')?.hidden).toBeFalsy();
    expect(flow.nodes.find((n) => n.id === 'collapsed-child')?.hidden).toBe(
      true,
    );
    expect(flow.edges.find((e) => e.id === 'e1')?.hidden).toBe(false);
    expect(flow.edges.find((e) => e.id === 'e-collapsed')?.hidden).toBe(true);
  });

  describe('floating edge routing', () => {
    function getEdgePathD(flow: LitFlow, edgeId: string): string {
      const path = flow.shadowRoot?.querySelector(
        `g[data-edge-id="${edgeId}"] .xyflow__edge-path`,
      );
      return path?.getAttribute('d') ?? '';
    }

    function setMeasured(
      flow: LitFlow,
      dims: Record<string, {width: number; height: number}>,
    ) {
      const lookup = (flow as any)._state.nodeLookup as Map<string, any>;
      for (const [id, measured] of Object.entries(dims)) {
        const node = lookup.get(id);
        if (node) {
          node.measured = {...measured};
        }
      }
      flow.requestUpdate();
    }

    test('defaults to handles mode and reflects edge-routing="floating"', async () => {
      const defaultFlow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      expect(defaultFlow.edgeRouting).toBe('handles');

      const floatingFlow = await fixture<LitFlow>(
        html`<lit-flow edge-routing="floating"></lit-flow>`,
      );
      expect(floatingFlow.edgeRouting).toBe('floating');
      expect(floatingFlow.getAttribute('edge-routing')).toBe('floating');
    });

    test('moves SVG path endpoints dynamically when a node moves in edge-routing="floating" mode', async () => {
      const flow = await fixture<LitFlow>(
        html`<lit-flow edge-routing="floating"></lit-flow>`,
      );
      flow.nodes = [
        {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
        {id: 'b', position: {x: 300, y: 0}, data: {label: 'B'}},
      ];
      flow.edges = [{id: 'e1', source: 'a', target: 'b', type: 'straight'}];
      await flow.updateComplete;
      setMeasured(flow, {
        a: {width: 100, height: 60},
        b: {width: 100, height: 60},
      });
      await flow.updateComplete;

      // Node B is directly to the right of Node A: right edge (100,30) -> left edge (300,30)
      expect(getEdgePathD(flow, 'e1')).toBe('M 100,30L 300,30');

      // Move Node B directly below Node A: bottom edge (50,60) -> top edge (50,240)
      flow.nodes = [
        {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
        {id: 'b', position: {x: 0, y: 240}, data: {label: 'B'}},
      ];
      await flow.updateComplete;
      setMeasured(flow, {
        a: {width: 100, height: 60},
        b: {width: 100, height: 60},
      });
      await flow.updateComplete;

      expect(getEdgePathD(flow, 'e1')).toBe('M 50,60L 50,240');
    });

    test('supports per-edge floating override while honoring explicit sourceHandle + targetHandle', async () => {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
        {id: 'b', position: {x: 300, y: 0}, data: {label: 'B'}},
      ];
      flow.edges = [
        {
          id: 'e-float',
          source: 'a',
          target: 'b',
          type: 'straight',
          floating: true,
        } as any,
      ];
      await flow.updateComplete;
      setMeasured(flow, {
        a: {width: 100, height: 60},
        b: {width: 100, height: 60},
      });
      await flow.updateComplete;

      // Per-edge floating: true overrides default edgeRouting="handles"
      expect(getEdgePathD(flow, 'e-float')).toBe('M 100,30L 300,30');

      // Now enable component-level floating, but specify both sourceHandle & targetHandle
      flow.edgeRouting = 'floating';
      flow.edges = [
        {
          id: 'e-handles',
          source: 'a',
          target: 'b',
          type: 'straight',
          sourceHandle: 'out-a',
          targetHandle: 'in-b',
        },
        {
          id: 'e-optout',
          source: 'a',
          target: 'b',
          type: 'straight',
          floating: false,
        } as any,
      ];
      await flow.updateComplete;
      const lookup = (flow as any)._state.nodeLookup as Map<string, any>;
      lookup.get('a').measured = {width: 100, height: 60};
      lookup.get('b').measured = {width: 100, height: 60};
      lookup.get('a').internals.handleBounds = {
        source: [
          {
            id: 'out-a',
            nodeId: 'a',
            type: 'source',
            position: 'bottom',
            x: 50,
            y: 60,
            width: 0,
            height: 0,
          },
        ],
        target: [],
      };
      lookup.get('b').internals.handleBounds = {
        source: [],
        target: [
          {
            id: 'in-b',
            nodeId: 'b',
            type: 'target',
            position: 'top',
            x: 50,
            y: 0,
            width: 0,
            height: 0,
          },
        ],
      };
      // Test single edge with explicit handles so parallel bundling does not alter straight path
      flow.edges = [
        {
          id: 'e-handles',
          source: 'a',
          target: 'b',
          type: 'straight',
          sourceHandle: 'out-a',
          targetHandle: 'in-b',
        },
      ];
      await flow.updateComplete;
      expect(getEdgePathD(flow, 'e-handles')).toBe('M 50,60L 350,0');

      // Test single edge with floating: false opt-out in floating mode
      flow.edges = [
        {
          id: 'e-optout',
          source: 'a',
          target: 'b',
          type: 'straight',
          floating: false,
        } as any,
      ];
      await flow.updateComplete;
      expect(getEdgePathD(flow, 'e-optout')).toBe('M 50,60L 350,0');
    });

    test('renders all built-in edge types, markers, labels, animation, and self-loops in floating mode', async () => {
      const flow = await fixture<LitFlow>(
        html`<lit-flow edge-routing="floating"></lit-flow>`,
      );
      flow.nodes = [
        {
          id: 'n1',
          position: {x: 0, y: 0},
          data: {label: 'N1', shape: 'circle'},
        },
        {id: 'n2', position: {x: 260, y: 40}, data: {label: 'N2'}},
        {id: 'n3', position: {x: 40, y: 240}, data: {label: 'N3'}},
        {id: 'n4', position: {x: 260, y: 240}, data: {label: 'N4'}},
        {id: 'n5', position: {x: 520, y: 120}, data: {label: 'N5'}},
      ];
      flow.edges = [
        {
          id: 'e-bezier',
          source: 'n1',
          target: 'n2',
          type: 'bezier',
          label: 'Bezier',
          markerEnd: 'arrowclosed',
          markerStart: 'arrow',
          animated: true,
        } as any,
        {
          id: 'e-straight',
          source: 'n1',
          target: 'n3',
          type: 'straight',
          markerEnd: 'arrowclosed',
        } as any,
        {
          id: 'e-smoothstep',
          source: 'n2',
          target: 'n4',
          type: 'smoothstep',
          markerEnd: 'arrowclosed',
        } as any,
        {
          id: 'e-step',
          source: 'n4',
          target: 'n5',
          type: 'step',
          markerEnd: 'arrowclosed',
        } as any,
        {
          id: 'e-self',
          source: 'n1',
          target: 'n1',
          markerEnd: 'arrowclosed',
        } as any,
      ];
      await flow.updateComplete;
      setMeasured(flow, {
        n1: {width: 80, height: 80},
        n2: {width: 120, height: 50},
        n3: {width: 120, height: 50},
        n4: {width: 120, height: 50},
        n5: {width: 120, height: 50},
      });
      await flow.updateComplete;

      for (const id of [
        'e-bezier',
        'e-straight',
        'e-smoothstep',
        'e-step',
        'e-self',
      ]) {
        const d = getEdgePathD(flow, id);
        expect(d.length, `path for ${id}`).toBeGreaterThan(5);
        expect(d, `no NaN in ${id}`).not.toContain('NaN');

        const pathEl = flow.shadowRoot?.querySelector(
          `g[data-edge-id="${id}"] .xyflow__edge-path`,
        );
        expect(pathEl?.getAttribute('marker-end')).toContain('url(#');
      }

      const bezierPath = flow.shadowRoot?.querySelector(
        'g[data-edge-id="e-bezier"] .xyflow__edge-path',
      );
      expect(bezierPath?.classList.contains('animated')).toBe(true);
      expect(bezierPath?.getAttribute('marker-start')).toContain('url(#');

      const labelEl = flow.shadowRoot?.querySelector(
        '.xyflow__edgelabel-renderer .xyflow__edge-label',
      );
      expect(labelEl?.textContent).toBe('Bezier');
    });
  });

  test('LitNodeResizer renders 4 lines and 4 corner handles and respects visibility, color, classes, and autoScale', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 100, y: 100},
        measured: {width: 160, height: 80},
        selected: true,
        resizable: true,
        data: {label: 'Box'},
      } as any,
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as LitNode;
    await nodeEl.updateComplete;
    const resizer = nodeEl.querySelector('lit-node-resizer') as LitNodeResizer;
    expect(resizer).not.toBeNull();
    await resizer.updateComplete;

    const lines = resizer.querySelectorAll('.xyflow__resize-control.line');
    const handles = resizer.querySelectorAll('.xyflow__resize-control.handle');
    expect(lines).toHaveLength(4);
    expect(handles).toHaveLength(4);
    expect(
      Array.from(lines).map((el) => el.getAttribute('data-position')),
    ).toEqual(['top', 'right', 'bottom', 'left']);
    expect(
      Array.from(handles).map((el) => el.getAttribute('data-position')),
    ).toEqual(['top-left', 'top-right', 'bottom-left', 'bottom-right']);
    expect(nodeEl.querySelectorAll('slot')).toHaveLength(0);

    resizer.color = '#ff0088';
    resizer.handleClassName = 'custom-handle';
    resizer.lineClassName = 'custom-line';
    resizer.autoScale = false;
    await resizer.updateComplete;

    const topLine = resizer.querySelector(
      '.xyflow__resize-control.line.top',
    ) as HTMLElement;
    const brHandle = resizer.querySelector(
      '.xyflow__resize-control.handle.bottom-right',
    ) as HTMLElement;
    expect(topLine.classList.contains('custom-line')).toBe(true);
    expect(brHandle.classList.contains('custom-handle')).toBe(true);
    expect(brHandle.style.width).toBe('24.5px');
    expect(topLine.style.borderTop).toContain('rgb(255, 0, 136)');

    resizer.isVisible = false;
    await resizer.updateComplete;
    expect(resizer.querySelectorAll('.xyflow__resize-control')).toHaveLength(0);
  });

  test('dragging all 8 LitNodeResizer controls updates dimensions/position, emits nodes-change, and matches applyNodeChanges', async () => {
    const positions = [
      'top',
      'right',
      'bottom',
      'left',
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
    ] as const;

    for (const pos of positions) {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      const initialNodes: NodeBase[] = [
        {
          id: '1',
          position: {x: 100, y: 100},
          width: 200,
          height: 100,
          measured: {width: 200, height: 100},
          selected: true,
          resizable: true,
          data: {label: 'Box'},
        } as any,
      ];
      flow.nodes = initialNodes.map((n) => ({
        ...n,
        position: {...n.position},
        measured: {...n.measured},
      }));
      await flow.updateComplete;

      const nodeEl = flow.shadowRoot?.querySelector(
        '.xyflow__node[data-id="1"]',
      ) as LitNode;
      await nodeEl.updateComplete;
      const resizer = nodeEl.querySelector(
        'lit-node-resizer',
      ) as LitNodeResizer;
      await resizer.updateComplete;

      const control = resizer.querySelector(
        `.xyflow__resize-control[data-position="${pos}"]`,
      ) as HTMLElement;
      expect(control).not.toBeNull();

      let controlledNodes: NodeBase[] = initialNodes.map((n) => ({
        ...n,
        position: {...n.position},
        measured: {...n.measured},
      }));
      const receivedChanges: NodeChange[] = [];
      flow.addEventListener('nodes-change', (e: Event) => {
        const changes = (e as CustomEvent<{changes: NodeChange[]}>).detail
          .changes;
        receivedChanges.push(...changes);
        controlledNodes = applyNodeChanges(changes, controlledNodes);
      });

      const startSpy = vi.fn();
      const resizeSpy = vi.fn();
      const endSpy = vi.fn();
      const legacyEndSpy = vi.fn();
      resizer.addEventListener('resize-start', startSpy);
      resizer.addEventListener('resize', resizeSpy);
      resizer.addEventListener('resize-end', endSpy);
      flow.addEventListener('node-resize-end', legacyEndSpy);

      const dx = pos.includes('left') ? -30 : pos.includes('right') ? 40 : 0;
      const dy = pos.includes('top') ? -20 : pos.includes('bottom') ? 25 : 0;

      const makeMouseEvent = (type: string, x: number, y: number) => {
        const evt = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
        });
        Object.defineProperty(evt, 'view', {value: window});
        return evt;
      };
      control.dispatchEvent(makeMouseEvent('mousedown', 100, 100));
      window.dispatchEvent(makeMouseEvent('mousemove', 100 + dx, 100 + dy));
      window.dispatchEvent(makeMouseEvent('mouseup', 100 + dx, 100 + dy));
      await flow.updateComplete;

      expect(startSpy).toHaveBeenCalledTimes(1);
      expect(resizeSpy).toHaveBeenCalled();
      expect(endSpy).toHaveBeenCalledTimes(1);
      expect(legacyEndSpy).toHaveBeenCalledTimes(1);

      const expectedW =
        pos.includes('left') || pos.includes('right')
          ? 200 + Math.abs(dx)
          : 200;
      const expectedH =
        pos.includes('top') || pos.includes('bottom')
          ? 100 + Math.abs(dy)
          : 100;
      const expectedX = pos.includes('left') ? 100 + dx : 100;
      const expectedY = pos.includes('top') ? 100 + dy : 100;

      expect(flow.nodes[0].measured?.width).toBe(expectedW);
      expect(flow.nodes[0].measured?.height).toBe(expectedH);
      expect(flow.nodes[0].position.x).toBe(expectedX);
      expect(flow.nodes[0].position.y).toBe(expectedY);

      const dimChanges = receivedChanges.filter((c) => c.type === 'dimensions');
      expect(dimChanges.some((c) => c.resizing === true)).toBe(true);
      expect(dimChanges[dimChanges.length - 1]?.resizing).toBe(false);

      if (pos.includes('left') || pos.includes('top')) {
        expect(receivedChanges.some((c) => c.type === 'position')).toBe(true);
      }

      expect(controlledNodes[0].measured).toEqual({
        width: expectedW,
        height: expectedH,
      });
      expect(controlledNodes[0].position).toEqual({x: expectedX, y: expectedY});
      expect((controlledNodes[0] as any).resizing).toBe(false);

      flow.remove();
    }
  });

  test('LitNodeResizer respects min/max bounds, keepAspectRatio, and snapToGrid', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.snapToGrid = true;
    flow.snapGrid = [20, 20];
    flow.nodes = [
      {
        id: '1',
        position: {x: 100, y: 100},
        width: 200,
        height: 100,
        measured: {width: 200, height: 100},
        selected: true,
        resizable: true,
        data: {label: 'Constrained'},
      } as any,
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as LitNode;
    await nodeEl.updateComplete;
    const resizer = nodeEl.querySelector('lit-node-resizer') as LitNodeResizer;
    resizer.minWidth = 120;
    resizer.maxWidth = 300;
    resizer.minHeight = 60;
    resizer.maxHeight = 150;
    resizer.keepAspectRatio = true;
    await resizer.updateComplete;

    const br = resizer.querySelector(
      '.xyflow__resize-control[data-position="bottom-right"]',
    ) as HTMLElement;

    // Drag way beyond maxWidth/maxHeight -> clamped to 300x150 preserving 2:1 aspect ratio
    const makeMouseEvent = (type: string, x: number, y: number) => {
      const evt = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
      });
      Object.defineProperty(evt, 'view', {value: window});
      return evt;
    };
    br.dispatchEvent(makeMouseEvent('mousedown', 300, 200));
    window.dispatchEvent(makeMouseEvent('mousemove', 600, 500));
    window.dispatchEvent(makeMouseEvent('mouseup', 600, 500));
    // Flush D3-drag's post-drag capturing click suppressor in jsdom
    await new Promise((r) => setTimeout(r, 10));
    await flow.updateComplete;

    expect(flow.nodes[0].measured?.width).toBe(300);
    expect(flow.nodes[0].measured?.height).toBe(150);

    // Drag way below minWidth/minHeight -> clamped to 120x60 preserving 2:1 aspect ratio
    br.dispatchEvent(makeMouseEvent('mousedown', 400, 250));
    window.dispatchEvent(makeMouseEvent('mousemove', 50, 50));
    window.dispatchEvent(makeMouseEvent('mouseup', 50, 50));
    await flow.updateComplete;

    expect(flow.nodes[0].measured?.width).toBe(120);
    expect(flow.nodes[0].measured?.height).toBe(60);
  });

  test('LitNodeToolbar portals into .xyflow__node-toolbars, stays unscaled across zoom, handles position/align/offset, multi-select, and cleanup', async () => {
    const tagName = 'test-portal-toolbar-node';
    if (!customElements.get(tagName)) {
      class TestPortalToolbarNode extends LitElement {
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        selected = false;
        data: any = {};
        render() {
          return html`
            <lit-node
              .nodeId="${this.nodeId}"
              ?selected="${this.selected}"
              label="${this.data?.label || ''}"
            ></lit-node>
            <lit-node-toolbar
              position="${this.data?.toolbarPosition || 'top'}"
              align="${this.data?.toolbarAlign || 'center'}"
              .offset="${this.data?.toolbarOffset ?? 10}"
              .isVisible="${this.data?.toolbarVisible}"
            >
              <button type="button" class="tb-action">Action</button>
            </lit-node-toolbar>
          `;
        }
      }
      customElements.define(tagName, TestPortalToolbarNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodeTypes = {custom: tagName};
    flow.nodes = [
      {
        id: 'n1',
        type: 'custom',
        position: {x: 100, y: 200},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {
          label: 'Node 1',
          toolbarPosition: Position.Bottom,
          toolbarAlign: 'start',
          toolbarOffset: 16,
        },
      },
      {
        id: 'n2',
        type: 'custom',
        position: {x: 400, y: 200},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: false,
        data: {label: 'Node 2'},
      },
    ];
    await flow.updateComplete;

    const toolbarsLayer = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars',
    ) as HTMLElement;
    expect(toolbarsLayer).not.toBeNull();
    // Sibling of .xyflow__viewport (outside scaled viewport)
    expect(toolbarsLayer.parentElement).toBe(
      flow.shadowRoot?.querySelector('.xyflow__viewport')?.parentElement,
    );

    const portals = Array.from(
      toolbarsLayer.querySelectorAll<LitNodeToolbar>(
        'lit-node-toolbar[data-portal]',
      ),
    );
    expect(portals).toHaveLength(2);
    expect(portals[0].style.display).toBe('flex');
    expect(portals[1].style.display).toBe('none');
    expect(portals[0].querySelector('button.tb-action')).not.toBeNull();

    // Verify transform across zoom 0.25 -> 2.0 matches getNodeToolbarTransform without scale()
    for (const zoom of [0.25, 1, 2]) {
      flow.viewport = {x: 50, y: 30, zoom};
      const expectedTransform = getNodeToolbarTransform(
        {x: 100, y: 200, width: 150, height: 60},
        {x: 50, y: 30, zoom},
        Position.Bottom,
        16,
        'start',
      );
      expect(portals[0].style.transform).toBe(expectedTransform);
      expect(portals[0].style.transform).not.toContain('scale(');
    }

    // Selecting two nodes hides default toolbars automatically
    flow.nodes = flow.nodes.map((n) => ({...n, selected: true}));
    await flow.updateComplete;
    expect(portals[0].style.display).toBe('none');
    expect(portals[1].style.display).toBe('none');

    // Explicitly setting isVisible = true forces toolbar to stay visible even with 2 selected
    const node1El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    const sourceToolbar1 = node1El.querySelector(
      'lit-node-toolbar',
    ) as LitNodeToolbar;
    sourceToolbar1.isVisible = true;
    await sourceToolbar1.updateComplete;
    expect(portals[0].style.display).toBe('flex');

    // Array nodeId computes combined bounds of multiple nodes
    sourceToolbar1.nodeId = ['n1', 'n2'];
    sourceToolbar1.position = Position.Top;
    sourceToolbar1.align = 'center';
    sourceToolbar1.offset = 10;
    await sourceToolbar1.updateComplete;
    flow.viewport = {x: 0, y: 0, zoom: 1};
    const combinedExpected = getNodeToolbarTransform(
      {x: 100, y: 200, width: 450, height: 60},
      {x: 0, y: 0, zoom: 1},
      Position.Top,
      10,
      'center',
    );
    expect(portals[0].style.transform).toBe(combinedExpected);

    // Removing a node cleans up its portal DOM element
    flow.nodes = flow.nodes.filter((n) => n.id !== 'n2');
    await flow.updateComplete;
    expect(
      toolbarsLayer.querySelectorAll('lit-node-toolbar[data-portal]'),
    ).toHaveLength(1);
  });

  test('show-grid fallback renders viewport-synced lit-background and aligns gap with snapGrid when snap-to-grid is enabled', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow show-grid></lit-flow>`);
    await flow.updateComplete;

    let defaultBg = flow.shadowRoot?.querySelector(
      'lit-background.xyflow__default-background',
    ) as LitBackground | null;
    expect(defaultBg).not.toBeNull();
    await defaultBg!.updateComplete;
    expect(defaultBg!.gap).toBe(20);
    expect(
      defaultBg!.shadowRoot?.querySelector('pattern')?.getAttribute('width'),
    ).toBe('20');

    // Pan and zoom via flow.viewport
    flow.viewport = {x: 12, y: 18, zoom: 1.5};
    await defaultBg!.updateComplete;
    const patternAfterPan = defaultBg!.shadowRoot?.querySelector('pattern');
    expect(patternAfterPan?.getAttribute('width')).toBe('30');
    expect(patternAfterPan?.getAttribute('x')).toBe('12');
    expect(patternAfterPan?.getAttribute('y')).toBe('18');

    // Enable snap-to-grid -> aligns default background gap with snapGrid ([15, 15])
    flow.snapToGrid = true;
    await flow.updateComplete;
    await defaultBg!.updateComplete;
    expect(defaultBg!.gap).toEqual([15, 15]);
    expect(
      defaultBg!.shadowRoot?.querySelector('pattern')?.getAttribute('width'),
    ).toBe('22.5');

    // Disable show-grid -> removes default background
    flow.showGrid = false;
    await flow.updateComplete;
    defaultBg = flow.shadowRoot?.querySelector(
      'lit-background.xyflow__default-background',
    ) as LitBackground | null;
    expect(defaultBg).toBeNull();
  });

  test('slotting multiple lit-background layers wires transformSignal, suppresses default grid, and avoids pattern ID collisions', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow show-grid>
        <lit-background
          slot="background"
          variant="lines"
          gap="20"
          color="#e0e0e0"
        ></lit-background>
        <lit-background
          slot="background"
          variant="cross"
          gap="100"
          color="#999999"
        ></lit-background>
      </lit-flow>
    `);
    await flow.updateComplete;

    // Default fallback should be suppressed when custom background is slotted
    const defaultBg = flow.shadowRoot?.querySelector(
      'lit-background.xyflow__default-background',
    );
    expect(defaultBg).toBeNull();

    const [bg1, bg2] = Array.from(
      flow.querySelectorAll('lit-background'),
    ) as LitBackground[];
    await Promise.all([bg1.updateComplete, bg2.updateComplete]);

    expect(bg1.transformSignal).toBeDefined();
    expect(bg2.transformSignal).toBeDefined();
    expect(bg1.resolvedPatternId).not.toBe(bg2.resolvedPatternId);

    // Viewport updates propagate to both stacked layers
    flow.viewport = {x: 25, y: 40, zoom: 2};
    await Promise.all([bg1.updateComplete, bg2.updateComplete]);

    const p1 = bg1.shadowRoot?.querySelector('pattern');
    const p2 = bg2.shadowRoot?.querySelector('pattern');
    expect(p1?.getAttribute('width')).toBe('40');
    expect(p1?.getAttribute('x')).toBe('25');
    expect(p2?.getAttribute('width')).toBe('200');
    expect(p2?.getAttribute('x')).toBe('25');
    expect(p1?.getAttribute('id')).not.toBe(p2?.getAttribute('id'));
  });

  test('slotted lit-panel isolates click, pointerdown, and wheel events from canvas selection and pane events', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow selection-mode="select" show-controls show-minimap>
        <lit-panel slot="panel" position="top-center">
          <button type="button" id="panel-btn">Toolbar Action</button>
        </lit-panel>
      </lit-flow>
    `);
    flow.nodes = [
      {
        id: '1',
        position: {x: 50, y: 50},
        data: {label: 'Selected Node'},
        selected: true,
      },
    ];
    await flow.updateComplete;

    const panel = flow.querySelector('lit-panel') as LitPanel;
    const panelBtn = flow.querySelector('#panel-btn') as HTMLButtonElement;
    expect(panel.position).toBe('top-center');
    expect(panel.classList.contains('nopan')).toBe(true);
    expect(panel.classList.contains('nowheel')).toBe(true);
    expect(panelBtn.closest('.nopan')).toBe(panel);
    expect(panelBtn.closest('.nowheel')).toBe(panel);

    const onPaneClick = vi.fn();
    flow.addEventListener('pane-click', onPaneClick);

    // Clicking inside lit-panel must not deselect nodes or emit pane-click
    panelBtn.dispatchEvent(
      new MouseEvent('click', {bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);
    expect(onPaneClick).not.toHaveBeenCalled();

    // Pointerdown inside lit-panel in select mode must not start marquee selection
    panelBtn.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        composed: true,
        clientX: 100,
        clientY: 20,
      }),
    );
    await flow.updateComplete;
    expect(flow.shadowRoot?.querySelector('.xyflow__selection')).toBeNull();

    // Clicking controls or minimap must also not clear selection or emit pane-click
    const controls = flow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls;
    const minimap = flow.shadowRoot?.querySelector('lit-minimap') as LitMinimap;
    controls.dispatchEvent(
      new MouseEvent('click', {bubbles: true, composed: true}),
    );
    minimap.dispatchEvent(
      new MouseEvent('click', {bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    expect(flow.nodes[0].selected).toBe(true);
    expect(onPaneClick).not.toHaveBeenCalled();
  });

  test('controls-position and minimap-position attributes anchor built-in widgets while preserving defaults', async () => {
    const defaultFlow = await fixture<LitFlow>(html`
      <lit-flow show-controls show-minimap></lit-flow>
    `);
    await defaultFlow.updateComplete;

    const defaultControls = defaultFlow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls;
    const defaultMinimap = defaultFlow.shadowRoot?.querySelector(
      'lit-minimap',
    ) as LitMinimap;
    expect(defaultControls.position).toBe('bottom-left');
    expect(defaultMinimap.position).toBe('bottom-right');

    const positionedFlow = await fixture<LitFlow>(html`
      <lit-flow
        show-controls
        show-minimap
        controls-position="top-left"
        minimap-position="top-right"
      ></lit-flow>
    `);
    await positionedFlow.updateComplete;

    const controls = positionedFlow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls;
    const minimap = positionedFlow.shadowRoot?.querySelector(
      'lit-minimap',
    ) as LitMinimap;
    expect(controls.position).toBe('top-left');
    expect(controls.getAttribute('position')).toBe('top-left');
    expect(minimap.position).toBe('top-right');
    expect(minimap.getAttribute('position')).toBe('top-right');
  });

  test('preserves declarative lit-node discovery alongside slotted lit-background and lit-panel', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow>
        <lit-background slot="background" variant="lines"></lit-background>
        <lit-panel slot="panel" position="top-right">
          <span>Overlay</span>
        </lit-panel>
        <lit-node
          id="decl-1"
          label="Declarative One"
          position-x="40"
          position-y="60"
        ></lit-node>
        <lit-node
          id="decl-2"
          label="Declarative Two"
          position-x="220"
          position-y="60"
        ></lit-node>
      </lit-flow>
    `);
    await flow.updateComplete;

    expect(flow.nodes).toHaveLength(2);
    expect(flow.nodes[0].id).toBe('decl-1');
    expect(flow.nodes[0].data.label).toBe('Declarative One');
    expect(flow.nodes[0].position).toEqual({x: 40, y: 60});
    expect(flow.nodes[1].id).toBe('decl-2');
    expect(flow.nodes[1].data.label).toBe('Declarative Two');
  });

  test('LitSidebar reflects color-mode attribute and consumes --lit-flow-sidebar-* semantic tokens', async () => {
    const sidebar = await fixture<
      HTMLElement & {colorMode: 'light' | 'dark' | 'system'}
    >(html`<lit-sidebar></lit-sidebar>`);
    expect(sidebar.colorMode).toBe('light');
    expect(sidebar.getAttribute('color-mode')).toBe('light');

    sidebar.colorMode = 'dark';
    await (sidebar as unknown as {updateComplete: Promise<boolean>})
      .updateComplete;
    expect(sidebar.getAttribute('color-mode')).toBe('dark');

    sidebar.colorMode = 'system';
    await (sidebar as unknown as {updateComplete: Promise<boolean>})
      .updateComplete;
    expect(sidebar.getAttribute('color-mode')).toBe('system');

    const darkAttrSidebar = await fixture<
      HTMLElement & {colorMode: 'light' | 'dark' | 'system'}
    >(html`<lit-sidebar color-mode="dark"></lit-sidebar>`);
    expect(darkAttrSidebar.colorMode).toBe('dark');
    expect(darkAttrSidebar.getAttribute('color-mode')).toBe('dark');

    const styles = (sidebar.constructor as {styles?: Array<{cssText?: string}>})
      .styles;
    const cssText = (styles || []).map((s) => s.cssText || '').join('\n');
    expect(cssText).toContain('--lit-flow-sidebar-bg');
    expect(cssText).toContain('--lit-flow-sidebar-border');
    expect(cssText).toContain('--lit-flow-sidebar-title-text');
    expect(cssText).toContain('--lit-flow-sidebar-item-bg');
    expect(cssText).toContain('--lit-flow-sidebar-item-text');
    expect(cssText).toContain('--lit-flow-sidebar-item-hover-bg');
  });

  test('LitNodeToolbar consumes --lit-flow-toolbar-* semantic tokens and m3Tokens defines forced-colors mappings', async () => {
    const toolbar = await fixture<HTMLElement>(
      html`<lit-node-toolbar></lit-node-toolbar>`,
    );
    const toolbarCss =
      (toolbar.constructor as {styles?: {cssText?: string}}).styles?.cssText ||
      '';
    expect(toolbarCss).toContain('--lit-flow-toolbar-bg');
    expect(toolbarCss).toContain('--lit-flow-toolbar-border');
    expect(toolbarCss).toContain('--lit-flow-toolbar-text');
    expect(toolbarCss).toContain('--lit-flow-toolbar-button-hover-bg');
    expect(toolbarCss).toContain('--lit-flow-toolbar-shadow');

    const {m3Tokens} = await import('./theme');
    const themeCss = m3Tokens.cssText;
    expect(themeCss).toContain(
      '--lit-flow-toolbar-bg: var(--md-sys-color-surface-container-high);',
    );
    expect(themeCss).toContain(
      '--lit-flow-toolbar-text: var(--md-sys-color-on-surface);',
    );
    expect(themeCss).toContain('--lit-flow-toolbar-button-hover-bg:');
    expect(themeCss).toContain(
      '--lit-flow-sidebar-bg: var(--md-sys-color-surface);',
    );
    expect(themeCss).toContain(
      '--lit-flow-sidebar-title-text: var(--md-sys-color-on-surface-variant);',
    );
    expect(themeCss).toContain(
      '--lit-flow-sidebar-item-bg: var(--md-sys-color-surface-container-low);',
    );
    expect(themeCss).toContain(
      '--lit-flow-sidebar-item-text: var(--md-sys-color-on-surface);',
    );
    expect(themeCss).toContain('--lit-flow-sidebar-item-hover-bg:');
    expect(themeCss).toContain('--lit-flow-toolbar-bg: Canvas;');
    expect(themeCss).toContain('--lit-flow-toolbar-text: ButtonText;');
    expect(themeCss).toContain(
      '--lit-flow-toolbar-button-hover-bg: Highlight;',
    );
    expect(themeCss).toContain('--lit-flow-sidebar-bg: Canvas;');
    expect(themeCss).toContain('--lit-flow-sidebar-title-text: CanvasText;');
    expect(themeCss).toContain('--lit-flow-sidebar-item-bg: ButtonFace;');
    expect(themeCss).toContain('--lit-flow-sidebar-item-text: ButtonText;');
    expect(themeCss).toContain('--lit-flow-sidebar-item-hover-bg: Highlight;');
  });

  test('LitGeminiPromptNode and LitGeminiImageNode adopt a shared stylesheet once with --lit-flow-node-radius and 3px [selected] elevation styles', async () => {
    const promptNode = await fixture<
      HTMLElement & {selected: boolean; updateComplete: Promise<boolean>}
    >(html`<lit-gemini-prompt-node></lit-gemini-prompt-node>`);
    promptNode.selected = true;
    await promptNode.updateComplete;
    expect(promptNode.hasAttribute('selected')).toBe(true);
    expect(promptNode.querySelector('style')).toBeNull();

    const imageNode = await fixture<
      HTMLElement & {selected: boolean; updateComplete: Promise<boolean>}
    >(html`<lit-gemini-image-node></lit-gemini-image-node>`);
    imageNode.selected = true;
    await imageNode.updateComplete;
    expect(imageNode.hasAttribute('selected')).toBe(true);
    expect(imageNode.querySelector('style')).toBeNull();

    const styleElements = document.head.querySelectorAll(
      'style[data-lit-gemini-node-styles]',
    );
    expect(styleElements.length).toBeLessThanOrEqual(1);
    const sharedCss =
      styleElements[0]?.textContent ||
      (document.adoptedStyleSheets ?? [])
        .map((sheet) =>
          Array.from(sheet.cssRules ?? [])
            .map((rule) => rule.cssText)
            .join('\n'),
        )
        .find((css) => css.includes('lit-gemini-prompt-node')) ||
      LIT_GEMINI_NODE_STYLES;
    expect(sharedCss).not.toContain(':host');
    expect(sharedCss).toContain('--lit-flow-node-radius');
    expect(sharedCss).toContain('--md-sys-shape-corner-small');
    expect(sharedCss).toMatch(
      /lit-gemini-prompt-node\[selected\]\s+\.gemini-node,[\s\S]*lit-gemini-image-node\[selected\]\s+\.gemini-node\s*\{[\s\S]*border:\s*3px solid[\s\S]*--lit-flow-node-selected-border[\s\S]*--lit-flow-node-selected-shadow/,
    );
  });

  test('LitFlow focus and pending-connect rings use --md-sys-color-background instead of #ffffff', async () => {
    const flowStyles = (
      LitFlow as unknown as {styles: Array<{cssText: string}>}
    ).styles;
    const flowOwnCss = flowStyles[1]?.cssText || '';
    expect(flowOwnCss).not.toContain('#ffffff');
    expect(flowOwnCss).toContain(
      'var(--lit-flow-bg, var(--md-sys-color-background))',
    );
  });

  test('LitNodeResizer stops mousedown and touchstart propagation and default LitNode clamps width to 120px', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 100, y: 100},
        width: 200,
        height: 100,
        measured: {width: 200, height: 100},
        selected: true,
        resizable: true,
        data: {label: 'Default Resizable'},
      } as any,
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as LitNode;
    await nodeEl.updateComplete;
    const resizer = nodeEl.querySelector('lit-node-resizer') as LitNodeResizer;
    await resizer.updateComplete;
    expect(resizer.minWidth).toBe(120);

    const brHandle = resizer.querySelector(
      '.xyflow__resize-control.handle.bottom-right',
    ) as HTMLElement;
    const rightLine = resizer.querySelector(
      '.xyflow__resize-control.line.right',
    ) as HTMLElement;

    const nodeMouseDown = vi.fn();
    const nodeTouchStart = vi.fn();
    nodeEl.addEventListener('mousedown', nodeMouseDown);
    nodeEl.addEventListener('touchstart', nodeTouchStart);

    const makeMouseEvent = (type: string, x: number, y: number) => {
      const evt = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
      });
      Object.defineProperty(evt, 'view', {value: window});
      return evt;
    };
    const makeTouchStart = () => {
      const evt = new Event('touchstart', {bubbles: true, cancelable: true});
      Object.defineProperty(evt, 'changedTouches', {value: []});
      return evt;
    };

    brHandle.dispatchEvent(makeMouseEvent('mousedown', 300, 200));
    window.dispatchEvent(makeMouseEvent('mouseup', 300, 200));
    brHandle.dispatchEvent(makeTouchStart());
    rightLine.dispatchEvent(makeMouseEvent('mousedown', 300, 150));
    window.dispatchEvent(makeMouseEvent('mouseup', 300, 150));
    rightLine.dispatchEvent(makeTouchStart());

    expect(nodeMouseDown).not.toHaveBeenCalled();
    expect(nodeTouchStart).not.toHaveBeenCalled();

    // Shrinking default node stops at 120px width and never changes position
    brHandle.dispatchEvent(makeMouseEvent('mousedown', 300, 200));
    window.dispatchEvent(makeMouseEvent('mousemove', 50, 120));
    window.dispatchEvent(makeMouseEvent('mouseup', 50, 120));
    await flow.updateComplete;

    expect(flow.nodes[0].measured?.width).toBe(120);
    expect(flow.nodes[0].position).toEqual({x: 100, y: 100});
  });

  test('_onNodeResizeStart emits NodeDimensionChange during drag, cleans up on pointercancel, and cleans up on disconnect', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 80, y: 80},
        width: 160,
        height: 60,
        measured: {width: 160, height: 60},
        selected: true,
        resizable: true,
        data: {label: 'Node 1'},
      } as any,
    ];
    await flow.updateComplete;

    const receivedChanges: NodeChange[] = [];
    flow.addEventListener('nodes-change', (e: Event) => {
      receivedChanges.push(
        ...(e as CustomEvent<{changes: NodeChange[]}>).detail.changes,
      );
    });

    const nodesLayer = flow.shadowRoot?.querySelector(
      '.xyflow__nodes',
    ) as HTMLElement;
    nodesLayer.dispatchEvent(
      new CustomEvent('node-resize-start', {
        detail: {nodeId: 'n1', event: {clientX: 200, clientY: 100}},
        bubbles: true,
        composed: true,
      }),
    );

    // Move smaller than 120px -> clamps to 120px and emits resizing: true
    window.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        clientX: 100,
        clientY: 140,
      }),
    );
    const midDimChanges = receivedChanges.filter(
      (c) => c.type === 'dimensions',
    );
    expect(midDimChanges).toHaveLength(1);
    expect(midDimChanges[0]).toEqual({
      id: 'n1',
      type: 'dimensions',
      dimensions: {width: 120, height: 100},
      resizing: true,
    });

    // pointercancel finalizes with resizing: false and removes window listeners
    window.dispatchEvent(new Event('pointercancel', {bubbles: true}));
    await flow.updateComplete;

    const afterCancel = receivedChanges.filter((c) => c.type === 'dimensions');
    expect(afterCancel).toHaveLength(2);
    expect(afterCancel[1]).toEqual({
      id: 'n1',
      type: 'dimensions',
      dimensions: {width: 120, height: 100},
      resizing: false,
    });

    // Subsequent pointermove does not mutate dimensions
    window.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        clientX: 400,
        clientY: 400,
      }),
    );
    expect(flow.nodes[0].measured?.width).toBe(120);
    expect(receivedChanges.filter((c) => c.type === 'dimensions')).toHaveLength(
      2,
    );

    // Disconnecting mid-resize removes window listeners cleanly
    nodesLayer.dispatchEvent(
      new CustomEvent('node-resize-start', {
        detail: {nodeId: 'n1', event: {clientX: 200, clientY: 100}},
        bubbles: true,
        composed: true,
      }),
    );
    flow.remove();
    window.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        clientX: 500,
        clientY: 500,
      }),
    );
    expect(flow.nodes[0].measured?.width).toBe(120);
  });

  test('LitNodeToolbar flips to bottom near top canvas edge, flips to top near bottom edge, and clears handles', async () => {
    const tagName = 'test-adaptive-toolbar-node';
    if (!customElements.get(tagName)) {
      class TestAdaptiveToolbarNode extends LitElement {
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        selected = false;
        data: any = {};
        render() {
          return html`
            <lit-node
              .nodeId="${this.nodeId}"
              ?selected="${this.selected}"
              orientation="vertical"
              label="${this.data?.label || ''}"
            ></lit-node>
            <lit-node-toolbar
              position="${this.data?.toolbarPosition || 'top'}"
              align="${this.data?.toolbarAlign || 'center'}"
              .offset="${this.data?.toolbarOffset ?? 10}"
            >
              <button type="button">Action</button>
            </lit-node-toolbar>
          `;
        }
      }
      customElements.define(tagName, TestAdaptiveToolbarNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    (flow as any)._width = 800;
    (flow as any)._height = 600;
    flow.nodeTypes = {adaptive: tagName};
    flow.nodes = [
      {
        id: 'top-node',
        type: 'adaptive',
        position: {x: 200, y: 12},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {
          label: 'Near Top',
          toolbarPosition: Position.Top,
          toolbarOffset: 4,
        },
      },
    ];
    await flow.updateComplete;
    const adaptiveNodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="top-node"]',
    ) as LitElement;
    await adaptiveNodeEl.updateComplete;
    const innerLitNode = adaptiveNodeEl.querySelector('lit-node') as LitElement;
    await innerLitNode.updateComplete;
    flow.viewport = {x: 0, y: 0, zoom: 1};

    const portal = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars lit-node-toolbar[data-portal]',
    ) as HTMLElement;
    expect(portal).not.toBeNull();
    // Near top edge (y=12 < 36+8), flips to bottom and bumps offset from 4 to 8 to clear bottom handle
    expect(portal.dataset.position).toBe(Position.Bottom);
    expect(portal.style.transform).toBe(
      getNodeToolbarTransform(
        {x: 200, y: 12, width: 150, height: 60},
        {x: 0, y: 0, zoom: 1},
        Position.Bottom,
        8,
        'center',
      ),
    );

    // Panning down gives room at top -> flips back to top with handle clearance (offset >= 8)
    flow.viewport = {x: 0, y: 120, zoom: 1};
    expect(portal.dataset.position).toBe(Position.Top);
    expect(portal.style.transform).toBe(
      getNodeToolbarTransform(
        {x: 200, y: 12, width: 150, height: 60},
        {x: 0, y: 120, zoom: 1},
        Position.Top,
        8,
        'center',
      ),
    );

    // Near bottom edge with bottom position -> flips to top
    flow.nodes = [
      {
        id: 'top-node',
        type: 'adaptive',
        position: {x: 200, y: 530},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {
          label: 'Near Bottom',
          toolbarPosition: Position.Bottom,
          toolbarOffset: 10,
        },
      },
    ];
    await flow.updateComplete;
    flow.viewport = {x: 0, y: 0, zoom: 1};
    expect(portal.dataset.position).toBe(Position.Top);
  });
});

describe('Imperative overlay updates and zero-allocation marquee selection', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('connection drag moves and viewport auto-pan trigger 0 LitFlow.render() calls while updating .xyflow__connection-path', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        type: 'input',
        position: {x: 40, y: 40},
        measured: {width: 120, height: 40},
        data: {label: 'Source'},
      },
      {
        id: '2',
        type: 'output',
        position: {x: 320, y: 160},
        measured: {width: 120, height: 40},
        data: {label: 'Target'},
      },
    ];
    await flow.updateComplete;

    const renderSpy = vi.spyOn(flow, 'render');

    // Simulate 10 pointer moves during an active connection preview
    for (let i = 1; i <= 10; i++) {
      (flow as any)._updateConnectionInProgress({
        inProgress: true,
        isValid: null,
        from: {x: 100, y: 80},
        fromPosition: Position.Bottom,
        to: {x: 100 + i * 20, y: 80 + i * 12},
        toPosition: Position.Top,
      });
      await flow.updateComplete;
    }

    const path = flow.shadowRoot?.querySelector(
      '.xyflow__connection-path',
    ) as SVGPathElement | null;
    expect(path).not.toBeNull();
    expect(path?.getAttribute('d')).toMatch(/300[,\s]+200$/);
    expect(path?.getAttribute('stroke')).toContain('--md-sys-color-outline');
    expect(renderSpy).toHaveBeenCalledTimes(0);

    // Viewport pan/zoom during active connection drag updates flow-space endpoint with 0 renders
    flow.viewport = {x: 100, y: 40, zoom: 2};
    await flow.updateComplete;
    // (300 - 100) / 2 = 100, (200 - 40) / 2 = 80
    expect(path?.getAttribute('d')).toMatch(/100[,\s]+80$/);
    expect(renderSpy).toHaveBeenCalledTimes(0);

    // Cancelling connection hides the overlay with 0 renders
    (flow as any)._clearConnectionInProgress();
    await flow.updateComplete;
    expect(
      flow.shadowRoot?.querySelector('.xyflow__connection-path'),
    ).toBeNull();
    expect(renderSpy).toHaveBeenCalledTimes(0);

    // Direct signal writes update the overlay via the signal watcher with 0 renders
    (flow as any)._state.transform.set([0, 0, 1]);
    (flow as any)._state.connectionInProgress.set({
      inProgress: true,
      isValid: true,
      from: {x: 10, y: 20},
      fromPosition: Position.Right,
      to: {x: 210, y: 120},
      toPosition: Position.Left,
    });
    await flow.updateComplete;
    const watchedPath = flow.shadowRoot?.querySelector(
      '.xyflow__connection-path',
    );
    expect(watchedPath).not.toBeNull();
    expect(watchedPath?.getAttribute('d')).toMatch(/210[,\s]+120$/);
    expect(watchedPath?.getAttribute('stroke')).toContain(
      '--lit-flow-connection-valid',
    );
    expect(renderSpy).toHaveBeenCalledTimes(0);

    // Disconnecting cleans up the watcher
    flow.remove();
    expect((flow as any)._connectionWatcher).toBeUndefined();
  });

  test('empty-space marquee drag triggers 0 LitFlow.render() calls while updating .xyflow__selection and cleans up on pointer up and disconnect', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow selection-mode="select"></lit-flow>`,
    );
    flow.nodes = [
      {
        id: '1',
        position: {x: 400, y: 400},
        measured: {width: 120, height: 50},
        data: {label: 'Far Node'},
      },
    ];
    await flow.updateComplete;

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const setCaptureSpy = vi.fn();
    const releaseCaptureSpy = vi.fn();
    renderer.setPointerCapture = setCaptureSpy;
    renderer.releasePointerCapture = releaseCaptureSpy;

    const renderSpy = vi.spyOn(flow, 'render');
    const onSelectionChange = vi.fn();
    const onChange = vi.fn();
    flow.addEventListener('selection-change', onSelectionChange);
    flow.addEventListener('change', onChange);

    renderer.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 20,
        clientY: 20,
      }),
    );
    for (let i = 1; i <= 10; i++) {
      renderer.dispatchEvent(
        new MouseEvent('pointermove', {
          bubbles: true,
          composed: true,
          button: 0,
          clientX: 20 + i * 10,
          clientY: 20 + i * 8,
        }),
      );
      await flow.updateComplete;
    }

    const selBox = flow.shadowRoot?.querySelector(
      '.xyflow__selection',
    ) as HTMLElement | null;
    expect(selBox).not.toBeNull();
    expect(selBox?.style.transform).toBe('translate(20px, 20px)');
    expect(selBox?.style.width).toBe('100px');
    expect(selBox?.style.height).toBe('80px');
    expect(renderSpy).toHaveBeenCalledTimes(0);
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(setCaptureSpy).toHaveBeenCalledTimes(1);

    renderer.dispatchEvent(
      new MouseEvent('pointerup', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 120,
        clientY: 100,
      }),
    );
    await flow.updateComplete;

    expect(flow.shadowRoot?.querySelector('.xyflow__selection')).toBeNull();
    expect(releaseCaptureSpy).toHaveBeenCalledTimes(1);
    expect(renderSpy).toHaveBeenCalledTimes(0);

    // Start another drag and disconnect mid-drag: pointer capture and overlay must clean up
    renderer.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 10,
        clientY: 10,
      }),
    );
    expect(flow.shadowRoot?.querySelector('.xyflow__selection')).not.toBeNull();
    flow.remove();
    expect(releaseCaptureSpy).toHaveBeenCalledTimes(2);
    expect(flow.shadowRoot?.querySelector('.xyflow__selection')).toBeNull();
  });

  test('marquee sweep emits selection-change only when selected set changes and never calls _setupDrags()', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow selection-mode="select"></lit-flow>`,
    );
    flow.nodes = [
      {
        id: '1',
        position: {x: 50, y: 50},
        measured: {width: 100, height: 40},
        data: {label: 'One'},
      },
      {
        id: '2',
        position: {x: 200, y: 50},
        measured: {width: 100, height: 40},
        data: {label: 'Two'},
      },
      {
        id: '3',
        position: {x: 500, y: 400},
        measured: {width: 100, height: 40},
        data: {label: 'Three'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const renderer = flow.shadowRoot?.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    vi.spyOn(renderer, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    renderer.setPointerCapture = vi.fn();
    renderer.releasePointerCapture = vi.fn();

    const setupDragsSpy = vi.spyOn(flow as any, '_setupDrags');
    const selectionEvents: CustomEvent[] = [];
    const changeEvents: CustomEvent[] = [];
    flow.addEventListener('selection-change', (e) =>
      selectionEvents.push(e as CustomEvent),
    );
    flow.addEventListener('change', (e) => changeEvents.push(e as CustomEvent));

    // Start marquee at (40, 40)
    renderer.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 40,
        clientY: 40,
      }),
    );

    // Move inside node 1 -> selects node 1 (1st selection-change)
    renderer.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 80,
        clientY: 70,
      }),
    );
    await flow.updateComplete;
    expect(selectionEvents).toHaveLength(1);
    expect(changeEvents).toHaveLength(1);
    expect(selectionEvents[0].detail.nodes.map((n: any) => n.id)).toEqual([
      '1',
    ]);
    expect(selectionEvents[0].detail.edges).toEqual([]);

    // Move slightly further while still only intersecting node 1 -> no new events
    renderer.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 120,
        clientY: 85,
      }),
    );
    await flow.updateComplete;
    expect(selectionEvents).toHaveLength(1);
    expect(changeEvents).toHaveLength(1);

    // Expand over node 2 as well -> selects node 1, node 2, and edge e1-2 (2nd selection-change)
    renderer.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 260,
        clientY: 110,
      }),
    );
    await flow.updateComplete;
    expect(selectionEvents).toHaveLength(2);
    expect(changeEvents).toHaveLength(2);
    expect(selectionEvents[1].detail.nodes.map((n: any) => n.id)).toEqual([
      '1',
      '2',
    ]);
    expect(selectionEvents[1].detail.edges.map((e: any) => e.id)).toEqual([
      'e1-2',
    ]);

    // Internal nodeLookup must reflect updated selection for subsequent multi-node drag
    expect((flow as any)._state.nodeLookup.get('1')?.selected).toBe(true);
    expect((flow as any)._state.nodeLookup.get('2')?.selected).toBe(true);
    expect((flow as any)._state.nodeLookup.get('3')?.selected).toBeFalsy();

    // Pointer up at same location -> no duplicate selection-change
    renderer.dispatchEvent(
      new MouseEvent('pointerup', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 260,
        clientY: 110,
      }),
    );
    await flow.updateComplete;
    expect(selectionEvents).toHaveLength(2);
    expect(changeEvents).toHaveLength(2);

    // _setupDrags() must NEVER have been invoked during marquee selection
    expect(setupDragsSpy).not.toHaveBeenCalled();
  });

  test('toggles valid and invalid classes on .xyflow__connection-path and clears them on end', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const baseConn = {
      inProgress: true,
      from: {x: 40, y: 40},
      to: {x: 180, y: 120},
      fromPosition: Position.Right,
      toPosition: Position.Left,
    };

    // Neutral
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: null});
    const pathEl = flow.shadowRoot?.querySelector(
      '.xyflow__connection-path',
    ) as SVGPathElement | null;
    expect(pathEl).not.toBeNull();
    expect(pathEl?.classList.contains('valid')).toBe(false);
    expect(pathEl?.classList.contains('invalid')).toBe(false);

    // Valid
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: true});
    expect(pathEl?.classList.contains('valid')).toBe(true);
    expect(pathEl?.classList.contains('invalid')).toBe(false);

    // Invalid
    (flow as any)._updateConnectionInProgress({...baseConn, isValid: false});
    expect(pathEl?.classList.contains('valid')).toBe(false);
    expect(pathEl?.classList.contains('invalid')).toBe(true);

    // Cleared
    (flow as any)._clearConnectionInProgress();
    expect(pathEl?.classList.contains('valid')).toBe(false);
    expect(pathEl?.classList.contains('invalid')).toBe(false);
    expect(pathEl?.classList.contains('xyflow__connection-path')).toBe(false);
  });

  test('highlights connect-candidate handles on click-to-connect and clears on completion or Escape', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: 'n1', position: {x: 0, y: 0}, data: {label: 'Node 1'}},
      {id: 'n2', position: {x: 200, y: 0}, data: {label: 'Node 2'}},
      {id: 'n3', position: {x: 400, y: 0}, data: {label: 'Node 3'}},
    ];
    await flow.updateComplete;
    await Promise.all(
      Array.from(flow.shadowRoot!.querySelectorAll('lit-node')).map(
        (n: any) => n.updateComplete,
      ),
    );

    const n1Source = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="n1"] .lit-flow__handle.source',
    ) as HTMLElement;
    const n1Target = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="n1"] .lit-flow__handle.target',
    ) as HTMLElement;
    const n2Target = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="n2"] .lit-flow__handle.target',
    ) as HTMLElement;
    const n3Target = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="n3"] .lit-flow__handle.target',
    ) as HTMLElement;

    // Without isValidConnection: all opposite-type handles become connect-candidate
    n1Source.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    expect(n1Source.classList.contains('pending-connect')).toBe(true);
    expect(n1Target.classList.contains('connect-candidate')).toBe(true);
    expect(n2Target.classList.contains('connect-candidate')).toBe(true);
    expect(n3Target.classList.contains('connect-candidate')).toBe(true);

    // Escape clears pending-connect and all connect-candidate classes
    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    );
    expect(n1Source.classList.contains('pending-connect')).toBe(false);
    expect(
      flow.shadowRoot!.querySelectorAll('.lit-flow__handle.connect-candidate')
        .length,
    ).toBe(0);

    // With isValidConnection rejecting self-connections and n3: only n2 target is marked
    flow.isValidConnection = (conn) =>
      conn.source !== conn.target && conn.target !== 'n3';
    n1Source.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    expect(n1Target.classList.contains('connect-candidate')).toBe(false);
    expect(n2Target.classList.contains('connect-candidate')).toBe(true);
    expect(n3Target.classList.contains('connect-candidate')).toBe(false);

    // Completing connection clears connect-candidate classes
    n2Target.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
    );
    await flow.updateComplete;
    expect(
      flow.shadowRoot!.querySelectorAll('.lit-flow__handle.connect-candidate')
        .length,
    ).toBe(0);
    expect(flow.edges).toHaveLength(1);
  });

  test('renders visible error toast and shakes rejected handle on invalid connection, clearing timers on disconnect', async () => {
    vi.useFakeTimers();
    try {
      const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
      flow.nodes = [
        {id: 'n1', position: {x: 0, y: 0}, data: {label: 'Node 1'}},
        {id: 'n2', position: {x: 200, y: 0}, data: {label: 'Node 2'}},
      ];
      flow.isValidConnection = () => false;
      await flow.updateComplete;
      await Promise.all(
        Array.from(flow.shadowRoot!.querySelectorAll('lit-node')).map(
          (n: any) => n.updateComplete,
        ),
      );

      const n1Source = flow.shadowRoot!.querySelector(
        '.xyflow__node[data-id="n1"] .lit-flow__handle.source',
      ) as HTMLElement;
      const n2Target = flow.shadowRoot!.querySelector(
        '.xyflow__node[data-id="n2"] .lit-flow__handle.target',
      ) as HTMLElement;

      let invalidEventFired = false;
      flow.addEventListener('connect-invalid', () => {
        invalidEventFired = true;
      });

      n1Source.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
      );
      n2Target.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
      );
      await flow.updateComplete;

      expect(invalidEventFired).toBe(true);
      expect(flow.edges).toHaveLength(0);
      expect(n2Target.classList.contains('connect-error')).toBe(true);

      const toast = flow.shadowRoot!.querySelector(
        '.lit-flow__connection-error-toast',
      );
      expect(toast).not.toBeNull();
      expect(toast?.textContent?.trim()).toBe('Invalid connection');

      // Shake class clears after 400ms
      vi.advanceTimersByTime(450);
      expect(n2Target.classList.contains('connect-error')).toBe(false);

      // Toast clears after 2500ms
      vi.advanceTimersByTime(2200);
      await flow.updateComplete;
      expect(
        flow.shadowRoot!.querySelector('.lit-flow__connection-error-toast'),
      ).toBeNull();

      // Trigger another invalid connection and disconnect before timers fire
      n1Source.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
      );
      n2Target.dispatchEvent(
        new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}),
      );
      await flow.updateComplete;
      expect(n2Target.classList.contains('connect-error')).toBe(true);
      flow.remove();
      expect(n2Target.classList.contains('connect-error')).toBe(false);
      expect((flow as any)._connectionErrorTimer).toBeNull();
      expect((flow as any)._connectionErrorReannounceTimer).toBeNull();
      expect((flow as any)._connectionErrorShakeTimer).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('defines handle scale hover, connection validation, edge hover, reduced motion, and theme tokens in stylesheets', () => {
    const stylesText = (LitFlow.styles as any[])
      .map((s) => (typeof s === 'string' ? s : s.cssText))
      .join('\n');

    // Connection validation classes
    expect(stylesText).toMatch(
      /\.xyflow__connection-path\.valid\s*\{[^}]*--lit-flow-connection-valid/,
    );
    expect(stylesText).toMatch(
      /\.xyflow__connection-path\.invalid\s*\{[^}]*--md-sys-color-error/,
    );

    // Handle hover uses CSS scale and transitions scale (preserving positional transform)
    expect(stylesText).toMatch(
      /\.lit-flow__handle\s*\{[^}]*transition:\s*scale\b/,
    );
    expect(stylesText).toMatch(
      /\.lit-flow__handle:hover\s*\{[^}]*scale:\s*1\.2/,
    );

    // Edge hover highlight uses stroke-width: 3 and --lit-flow-edge-hover-stroke
    expect(stylesText).toMatch(
      /\.xyflow__edge:hover\s+\.xyflow__edge-path\s*\{[^}]*--lit-flow-edge-hover-stroke/,
    );
    expect(stylesText).toMatch(
      /\.xyflow__edge:hover\s+\.xyflow__edge-path\s*\{[^}]*stroke-width:\s*3/,
    );

    // Theme tokens define --lit-flow-edge-hover-stroke in light, dark, and forced-colors
    const hoverTokenMatches = stylesText.match(
      /--lit-flow-edge-hover-stroke\s*:/g,
    );
    expect(hoverTokenMatches?.length).toBeGreaterThanOrEqual(3);
    expect(stylesText).toMatch(
      /@media\s*\(forced-colors:\s*active\)[\s\S]*--lit-flow-edge-hover-stroke:\s*Highlight/,
    );

    // Reduced motion disables handle transition and shake/pulse/toast animations
    expect(stylesText).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.lit-flow__handle\.connect-error/,
    );
  });
});

describe('LitEdge', () => {
  test('is exported from the entrypoint and renders the expected SVG bezier path', async () => {
    const edge = await fixture<LitEdge>(html`
      <lit-edge
        .sourceX="${10}"
        .sourceY="${20}"
        .targetX="${210}"
        .targetY="${120}"
        .sourcePosition="${Position.Right}"
        .targetPosition="${Position.Left}"
        label="Flow"
      ></lit-edge>
    `);

    expect(edge).toBeInstanceOf(LitEdge);
    expect(edge).toBeInstanceOf(LitElement);

    const [expectedPath] = getBezierPath({
      sourceX: 10,
      sourceY: 20,
      sourcePosition: Position.Right,
      targetX: 210,
      targetY: 120,
      targetPosition: Position.Left,
    });

    const path = edge.shadowRoot?.querySelector('path');
    expect(path).not.toBeNull();
    expect(path?.getAttribute('d')).toBe(expectedPath);

    edge.targetX = 300;
    edge.selected = true;
    await edge.updateComplete;

    const [updatedPath] = getBezierPath({
      sourceX: 10,
      sourceY: 20,
      sourcePosition: Position.Right,
      targetX: 300,
      targetY: 120,
      targetPosition: Position.Left,
    });
    expect(edge.shadowRoot?.querySelector('path')?.getAttribute('d')).toBe(
      updatedPath,
    );
    expect(edge.hasAttribute('selected')).toBe(true);
  });

  test('selectAll() and Cmd/Ctrl+A select all visible nodes and edges, emit events, announce, and skip Shadow DOM inputs', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 150, y: 0}, data: {label: 'Two'}},
      {
        id: '3',
        position: {x: 300, y: 0},
        hidden: true,
        data: {label: 'Hidden'},
      },
    ];
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2'},
      {id: 'e2-3', source: '2', target: '3', hidden: true},
    ];
    await flow.updateComplete;

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    // Input inside Shadow DOM must NOT trigger selectAll on Cmd/Ctrl+A
    const input = document.createElement('input');
    renderer.appendChild(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'a',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes.filter((n) => n.selected)).toHaveLength(0);
    expect(flow.edges.filter((e) => e.selected)).toHaveLength(0);
    input.remove();

    const nodeChangeEvents: unknown[] = [];
    const edgeChangeEvents: unknown[] = [];
    const selectionEvents: unknown[] = [];
    flow.addEventListener('nodes-change', (e) =>
      nodeChangeEvents.push((e as CustomEvent).detail),
    );
    flow.addEventListener('edges-change', (e) =>
      edgeChangeEvents.push((e as CustomEvent).detail),
    );
    flow.addEventListener('selection-change', (e) =>
      selectionEvents.push((e as CustomEvent).detail),
    );

    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'a',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    await flow.updateComplete;

    expect(flow.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual([
      '1',
      '2',
    ]);
    expect(flow.edges.filter((e) => e.selected).map((e) => e.id)).toEqual([
      'e1-2',
    ]);
    expect(nodeChangeEvents).toHaveLength(1);
    expect(edgeChangeEvents).toHaveLength(1);
    expect(selectionEvents).toHaveLength(1);
    expect(
      flow.shadowRoot?.querySelector('[aria-live="polite"]')?.textContent,
    ).toContain('Selected 2 nodes, 1 edge');
  });

  test('dispatches node-drag-start and node-drag-stop events during node drag', async () => {
    const makeMouseEvent = (type: string, clientX: number, clientY: number) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0,
      });
      Object.defineProperty(ev, 'view', {value: window});
      return ev;
    };

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        measured: {width: 120, height: 40},
        data: {label: 'One'},
      },
    ];
    await flow.updateComplete;

    vi.spyOn(flow._renderer!, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });

    const dragEvents: string[] = [];
    flow.addEventListener('node-drag-start', () =>
      dragEvents.push('node-drag-start'),
    );
    flow.addEventListener('node-drag-stop', () =>
      dragEvents.push('node-drag-stop'),
    );

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement;
    nodeEl.dispatchEvent(makeMouseEvent('mousedown', 100, 100));
    window.dispatchEvent(makeMouseEvent('mousemove', 130, 120));
    window.dispatchEvent(makeMouseEvent('mouseup', 130, 120));
    await flow.updateComplete;

    expect(dragEvents).toEqual(['node-drag-start', 'node-drag-stop']);
  });
});

describe('LitFlow node-data-change handling', () => {
  const customTag = 'test-flow-data-change-node';
  if (!customElements.get(customTag)) {
    class TestFlowDataChangeNode extends LitFlowCustomNodeBase<{
      label?: string;
      color?: string;
      count?: number;
    }> {
      render() {
        return html`<div class="custom-data-node">
          ${this.data.label ?? ''}:${this.data.color ?? ''}
        </div>`;
      }
    }
    customElements.define(customTag, TestFlowDataChangeNode);
  }

  test('injects all nine properties and updates node data immutably while letting node-data-change bubble', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        layout-direction="LR"
        show-controls="false"
        show-minimap="false"
        show-grid="false"
      ></lit-flow>
    `);

    flow.nodeTypes = {
      ...flow.nodeTypes,
      customData: customTag,
    };
    const initialNodes = [
      {
        id: 'c1',
        type: 'customData',
        position: {x: 10, y: 20},
        selected: true,
        resizable: true,
        data: {label: 'Card', color: '#112233'},
      } as NodeBase,
    ];
    flow.nodes = initialNodes;
    await flow.updateComplete;

    const customNode = flow.shadowRoot?.querySelector(
      customTag,
    ) as LitFlowCustomNodeBase<{
      label?: string;
      color?: string;
      count?: number;
    }> | null;
    expect(customNode).not.toBeNull();
    expect(customNode!.nodeId).toBe('c1');
    expect(customNode!.data).toEqual({label: 'Card', color: '#112233'});
    expect(customNode!.label).toBe('Card');
    expect(customNode!.type).toBe('customData');
    expect(customNode!.selected).toBe(true);
    expect(customNode!.resizable).toBe(true);
    expect(customNode!.collapsed).toBe(false);
    expect(customNode!.editing).toBe(false);
    expect(customNode!.orientation).toBe('horizontal');

    const prevNodesRef = flow.nodes;
    const prevNodeObj = flow.nodes[0];
    const nodesChangeEvents: CustomEvent<{changes: NodeChange[]}>[] = [];
    const hostDataChangeEvents: CustomEvent[] = [];

    flow.addEventListener('nodes-change', (e) => {
      nodesChangeEvents.push(e as CustomEvent<{changes: NodeChange[]}>);
    });
    flow.addEventListener('node-data-change', (e) => {
      hostDataChangeEvents.push(e as CustomEvent);
    });

    customNode!.emitDataChange({color: '#00ff88', count: 2});
    await flow.updateComplete;

    // Immutable update: new array and new node object, existing keys preserved
    expect(flow.nodes).not.toBe(prevNodesRef);
    expect(flow.nodes[0]).not.toBe(prevNodeObj);
    expect(flow.nodes[0].data).toEqual({
      label: 'Card',
      color: '#00ff88',
      count: 2,
    });
    expect(prevNodeObj.data).toEqual({label: 'Card', color: '#112233'});

    // Emits nodes-change and lets node-data-change continue bubbling to host
    expect(nodesChangeEvents).toHaveLength(1);
    expect(nodesChangeEvents[0].detail.changes[0]).toMatchObject({
      id: 'c1',
      type: 'replace',
    });
    expect(hostDataChangeEvents).toHaveLength(1);
    expect(hostDataChangeEvents[0].detail).toEqual({
      id: 'c1',
      data: {color: '#00ff88', count: 2},
    });
  });

  test('ignores malformed or unknown node-data-change events', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        show-controls="false"
        show-minimap="false"
        show-grid="false"
      ></lit-flow>
    `);

    flow.nodes = [
      {
        id: 'n1',
        position: {x: 0, y: 0},
        data: {label: 'Original'},
      },
    ];
    await flow.updateComplete;

    const nodesContainer = flow.shadowRoot?.querySelector('.xyflow__nodes');
    expect(nodesContainer).not.toBeNull();

    const nodesChangeSpy = vi.fn();
    flow.addEventListener('nodes-change', nodesChangeSpy);
    const initialNodesRef = flow.nodes;

    const invalidPayloads: unknown[] = [
      undefined,
      null,
      'invalid',
      {id: '', data: {label: 'Empty ID'}},
      {id: 'unknown-id', data: {label: 'Missing Node'}},
      {id: 'n1', data: null},
      {id: 'n1', data: 'not-an-object'},
      {id: 'n1', data: ['array-not-allowed']},
      {id: 123, data: {label: 'Numeric ID'}},
    ];

    for (const detail of invalidPayloads) {
      nodesContainer!.dispatchEvent(
        new CustomEvent('node-data-change', {
          bubbles: true,
          composed: true,
          detail,
        }),
      );
    }

    await flow.updateComplete;
    expect(nodesChangeSpy).not.toHaveBeenCalled();
    expect(flow.nodes).toBe(initialNodesRef);
    expect(flow.nodes[0].data).toEqual({label: 'Original'});
  });

  test('restores focus to lit-node on Enter commit and Escape cancel, preserves blur target, and styles .node-label-input:focus-visible without inline outline: none', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow show-controls="false" show-minimap="false"></lit-flow>`,
    );
    flow.nodes = [
      {
        id: 'n1',
        type: 'default',
        position: {x: 40, y: 40},
        data: {label: 'Alpha'},
      },
      {
        id: 'n2',
        type: 'default',
        position: {x: 240, y: 40},
        data: {label: 'Beta'},
      },
    ];
    await flow.updateComplete;

    const stylesText = Array.isArray(LitFlow.styles)
      ? LitFlow.styles
          .map((s) => (typeof s === 'string' ? s : s.cssText))
          .join('\n')
      : String(LitFlow.styles);
    expect(stylesText).toMatch(
      /\.node-label-input:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--md-sys-color-primary,\s*#005ac1\)/,
    );

    const node1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as LitNode;
    const node2 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n2"]',
    ) as LitNode;
    expect(node1).not.toBeNull();
    expect(node2).not.toBeNull();

    // F2 opens inline editor with visible focus styling (no inline outline: none)
    node1.focus();
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'F2', bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    await node1.updateComplete;

    const input1 = node1.querySelector<HTMLInputElement>(
      'input.node-label-input',
    );
    expect(input1).not.toBeNull();
    expect(input1!.getAttribute('style') || '').not.toMatch(
      /outline\s*:\s*none/i,
    );
    expect(flow.shadowRoot?.activeElement).toBe(input1);

    // Enter commits changed label and restores focus to <lit-node>
    input1!.value = 'Alpha Renamed';
    input1!.dispatchEvent(new Event('input', {bubbles: true}));
    input1!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
    await flow.updateComplete;
    await node1.updateComplete;

    expect((flow.nodes[0].data as any).label).toBe('Alpha Renamed');
    expect(node1.querySelector('input.node-label-input')).toBeNull();
    expect(flow.shadowRoot?.activeElement).toBe(node1);

    // Enter with unchanged label still restores focus to <lit-node>
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'F2', bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    await node1.updateComplete;
    const inputUnchanged = node1.querySelector<HTMLInputElement>(
      'input.node-label-input',
    );
    expect(inputUnchanged).not.toBeNull();
    inputUnchanged!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
    await flow.updateComplete;
    await node1.updateComplete;
    expect(flow.shadowRoot?.activeElement).toBe(node1);

    // Escape cancels edit and restores focus to <lit-node>
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'F2', bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    await node1.updateComplete;
    const inputCancel = node1.querySelector<HTMLInputElement>(
      'input.node-label-input',
    );
    expect(inputCancel).not.toBeNull();
    inputCancel!.value = 'Discard Me';
    inputCancel!.dispatchEvent(new Event('input', {bubbles: true}));
    inputCancel!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
    await flow.updateComplete;
    await node1.updateComplete;
    expect((flow.nodes[0].data as any).label).toBe('Alpha Renamed');
    expect(flow.shadowRoot?.activeElement).toBe(node1);

    // Blur to another interactive element commits without hijacking focus back to node1
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'F2', bubbles: true, composed: true}),
    );
    await flow.updateComplete;
    await node1.updateComplete;
    const inputBlur = node1.querySelector<HTMLInputElement>(
      'input.node-label-input',
    );
    expect(inputBlur).not.toBeNull();
    inputBlur!.value = 'Blurred Label';
    inputBlur!.dispatchEvent(new Event('input', {bubbles: true}));
    node2.focus();
    inputBlur!.dispatchEvent(
      new FocusEvent('blur', {relatedTarget: node2, bubbles: false}),
    );
    await flow.updateComplete;
    await node1.updateComplete;

    expect((flow.nodes[0].data as any).label).toBe('Blurred Label');
    expect(flow.shadowRoot?.activeElement).toBe(node2);
  });

  test('hands off keyboard focus between focused nodes and portaled lit-node-toolbar across Tab, Shift+Tab, Arrow keys, Escape, multi-node toolbars, and dynamic buttons', async () => {
    const tagName = 'test-kbd-handoff-toolbar-node';
    if (!customElements.get(tagName)) {
      class TestKbdHandoffToolbarNode extends LitElement {
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        selected = false;
        data: any = {};
        render() {
          return html`
            <lit-node
              .nodeId="${this.nodeId}"
              ?selected="${this.selected}"
              label="${this.data?.label || ''}"
            ></lit-node>
            <lit-node-toolbar
              position="top"
              .isVisible="${this.data?.toolbarVisible}"
            >
              <button type="button" class="tb-btn-1">Duplicate</button>
              <button type="button" class="tb-btn-2">Rename</button>
              <button type="button" class="tb-btn-3">Delete</button>
            </lit-node-toolbar>
          `;
        }
      }
      customElements.define(tagName, TestKbdHandoffToolbarNode);
    }

    const flow = await fixture<LitFlow>(
      html`<lit-flow show-controls="false" show-minimap="false"></lit-flow>`,
    );
    flow.nodeTypes = {custom: tagName};
    flow.nodes = [
      {
        id: 'n1',
        type: 'custom',
        position: {x: 100, y: 120},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {label: 'Node 1'},
      },
      {
        id: 'n2',
        type: 'custom',
        position: {x: 360, y: 120},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: false,
        data: {label: 'Node 2'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2'}];
    await flow.updateComplete;

    const node1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    const node2 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n2"]',
    ) as HTMLElement;
    const toolbarsLayer = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars',
    ) as HTMLElement;
    const portals = Array.from(
      toolbarsLayer.querySelectorAll<LitNodeToolbar>(
        'lit-node-toolbar[data-portal]',
      ),
    );
    expect(portals).toHaveLength(2);
    const portal1 = portals[0];
    await portal1.updateComplete;
    const btn1 = portal1.querySelector<HTMLButtonElement>('.tb-btn-1')!;
    const btn2 = portal1.querySelector<HTMLButtonElement>('.tb-btn-2')!;
    const btn3 = portal1.querySelector<HTMLButtonElement>('.tb-btn-3')!;
    expect(btn1).not.toBeNull();
    expect(btn2).not.toBeNull();
    expect(btn3).not.toBeNull();

    // 1. Tab on focused selected node1 moves focus directly to first portaled toolbar button
    node1.focus();
    expect(flow.shadowRoot?.activeElement).toBe(node1);
    const tabIntoToolbar = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    node1.dispatchEvent(tabIntoToolbar);
    expect(tabIntoToolbar.defaultPrevented).toBe(true);
    expect(flow.shadowRoot?.activeElement).toBe(btn1);

    // 2. Roving ArrowRight / ArrowLeft wrap across toolbar buttons without moving the node
    const initialX = flow.nodes[0].position.x;
    btn1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn2);
    expect(flow.nodes[0].position.x).toBe(initialX);

    btn2.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn3);

    btn3.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn1);

    btn1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn3);

    // 3. Escape returns focus to owning node1 without clearing selection
    btn3.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(node1);
    expect(flow.nodes[0].selected).toBe(true);

    // 4. Shift+Tab from first toolbar button returns focus to owning node1
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn1);
    btn1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(node1);

    // 5. Tab across toolbar buttons and past the last button advances to node2 in .xyflow__nodes
    node1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn1);
    btn1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn2);

    // Dynamically remove btn3 while navigating to verify no focus trap
    btn3.remove();
    btn2.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(node2);

    // 6. Multi-node toolbar (nodeId array) returns focus to the specific node the user tabbed from
    const sourceToolbar1 = node1.querySelector(
      'lit-node-toolbar',
    ) as LitNodeToolbar;
    sourceToolbar1.nodeId = ['n1', 'n2'];
    sourceToolbar1.isVisible = true;
    await sourceToolbar1.updateComplete;
    await flow.updateComplete;

    node2.focus();
    node2.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn1);

    btn1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(node2);

    // Tabbing past last toolbar button when owned by the last node (node2) advances to the next focusable graph element (edge)
    node2.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    expect(flow.shadowRoot?.activeElement).toBe(btn1);
    btn2.focus();
    btn2.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
        composed: true,
      }),
    );
    const edgeEl = flow.shadowRoot?.querySelector(
      '.xyflow__edge[tabindex="0"]',
    );
    expect(edgeEl).not.toBeNull();
    expect(flow.shadowRoot?.activeElement).toBe(edgeEl);
  });
});

describe('Edge bundle caching and endpoint resolution', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('reuses cached edge bundles across drag, resize, position-only node updates, and marquee selection', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        show-controls="false"
        show-minimap="false"
        show-grid="false"
      ></lit-flow>
    `);

    flow.nodes = [
      {
        id: 'n1',
        position: {x: 0, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'N1'},
      },
      {
        id: 'n2',
        position: {x: 240, y: 0},
        measured: {width: 120, height: 40},
        data: {label: 'N2'},
      },
      {
        id: 'n3',
        position: {x: 0, y: 180},
        measured: {width: 120, height: 40},
        data: {label: 'N3'},
      },
      {
        id: 'n4',
        position: {x: 240, y: 180},
        measured: {width: 120, height: 40},
        data: {label: 'N4'},
      },
    ];
    flow.edges = [
      {id: 'e1', source: 'n1', target: 'n2'},
      {id: 'e2', source: 'n1', target: 'n2'},
      {id: 'e3', source: 'n3', target: 'n4'},
    ];
    await flow.updateComplete;

    const initialBundles = (flow as any)._computeEdgeBundles();
    expect(initialBundles.get('e1')).toEqual({index: 0, count: 2});
    expect(initialBundles.get('e2')).toEqual({index: 1, count: 2});
    expect(initialBundles.get('e3')).toEqual({index: 0, count: 1});
    expect((flow as any)._edgeBundlesDirty).toBe(false);

    // Drag frame: _updateIncidentEdges on n1 should reuse cached bundles and only
    // resolve endpoints for edges incident to n1 (e1, e2 -> 4 endpoint lookups, not e3).
    const resolveSpy = vi.spyOn(flow as any, '_resolveEdgeEndpoint');
    const n1Internal = (flow as any)._state.nodeLookup.get('n1');
    n1Internal.internals.positionAbsolute = {x: 50, y: 20};
    (flow as any)._updateIncidentEdges(['n1']);

    expect((flow as any)._computeEdgeBundles()).toBe(initialBundles);
    expect(resolveSpy).toHaveBeenCalledTimes(4);

    // Resize frame: _updateIncidentEdges on n3 should still reuse the exact same cache.
    resolveSpy.mockClear();
    const n3Internal = (flow as any)._state.nodeLookup.get('n3');
    n3Internal.measured = {width: 180, height: 60};
    (flow as any)._updateIncidentEdges(['n3']);

    expect((flow as any)._computeEdgeBundles()).toBe(initialBundles);
    expect(resolveSpy).toHaveBeenCalledTimes(2);
    resolveSpy.mockRestore();

    // Controlled-mode position-only nodes update keeps cache valid.
    flow.nodes = flow.nodes.map((n) =>
      n.id === 'n1' ? {...n, position: {x: 80, y: 30}} : n,
    );
    await flow.updateComplete;
    expect((flow as any)._edgeBundlesDirty).toBe(false);
    expect((flow as any)._computeEdgeBundles()).toBe(initialBundles);

    // Marquee selection toggles keep cache valid.
    (flow as any)._commitMarqueeSelection(
      flow.nodes.map((n) => ({...n, selected: n.id === 'n1'})),
      flow.edges.map((e: any) => ({...e, selected: e.id === 'e1'})),
    );
    await flow.updateComplete;
    expect((flow as any)._edgeBundlesDirty).toBe(false);
    expect((flow as any)._computeEdgeBundles()).toBe(initialBundles);
  });

  test('invalidates edge bundle cache on edges, node membership, parentId, collapse, and hidden changes', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        show-controls="false"
        show-minimap="false"
        show-grid="false"
      ></lit-flow>
    `);

    flow.nodes = [
      {
        id: 'g1',
        type: 'group',
        position: {x: 0, y: 0},
        width: 260,
        height: 200,
        data: {label: 'Group', collapsed: false},
      },
      {
        id: 'c1',
        parentId: 'g1',
        position: {x: 20, y: 40},
        measured: {width: 100, height: 40},
        data: {label: 'Child 1'},
      },
      {
        id: 'c2',
        parentId: 'g1',
        position: {x: 20, y: 110},
        measured: {width: 100, height: 40},
        data: {label: 'Child 2'},
      },
      {
        id: 'ext',
        position: {x: 400, y: 60},
        measured: {width: 100, height: 40},
        data: {label: 'External'},
      },
    ];
    flow.edges = [
      {id: 'e1', source: 'c1', target: 'ext'},
      {id: 'e2', source: 'c2', target: 'ext'},
    ];
    await flow.updateComplete;

    // Expanded: c1->ext and c2->ext are distinct bundles.
    const bundlesExpanded = (flow as any)._computeEdgeBundles();
    expect(bundlesExpanded.get('e1')).toEqual({index: 0, count: 1});
    expect(bundlesExpanded.get('e2')).toEqual({index: 0, count: 1});

    // 1. Collapse change: both edges proxy to g1->ext and merge into a 2-edge bundle.
    flow.nodes = flow.nodes.map((n) =>
      n.id === 'g1' ? {...n, data: {...n.data, collapsed: true}} : n,
    );
    expect((flow as any)._edgeBundlesDirty).toBe(true);
    await flow.updateComplete;
    const bundlesCollapsed = (flow as any)._computeEdgeBundles();
    expect(bundlesCollapsed).not.toBe(bundlesExpanded);
    expect(bundlesCollapsed.get('e1')).toEqual({index: 0, count: 2});
    expect(bundlesCollapsed.get('e2')).toEqual({index: 1, count: 2});

    // 2. parentId change: detaching c2 from collapsed g1 splits the bundle back to 1+1.
    flow.nodes = flow.nodes.map((n) =>
      n.id === 'c2' ? {...n, parentId: undefined} : n,
    );
    expect((flow as any)._edgeBundlesDirty).toBe(true);
    await flow.updateComplete;
    const bundlesDetached = (flow as any)._computeEdgeBundles();
    expect(bundlesDetached).not.toBe(bundlesCollapsed);
    expect(bundlesDetached.get('e1')).toEqual({index: 0, count: 1});
    expect(bundlesDetached.get('e2')).toEqual({index: 0, count: 1});

    // 3. Node hidden change: hiding c2 removes e2 from bundles.
    flow.nodes = flow.nodes.map((n) =>
      n.id === 'c2' ? {...n, hidden: true} : n,
    );
    expect((flow as any)._edgeBundlesDirty).toBe(true);
    await flow.updateComplete;
    const bundlesHiddenNode = (flow as any)._computeEdgeBundles();
    expect(bundlesHiddenNode).not.toBe(bundlesDetached);
    expect(bundlesHiddenNode.get('e1')).toEqual({index: 0, count: 1});
    expect(bundlesHiddenNode.has('e2')).toBe(false);

    // 4. Edges change: hiding e1 removes it from bundles.
    flow.edges = [
      {id: 'e1', source: 'c1', target: 'ext', hidden: true},
      {id: 'e2', source: 'c2', target: 'ext'},
    ];
    expect((flow as any)._edgeBundlesDirty).toBe(true);
    await flow.updateComplete;
    const bundlesHiddenEdge = (flow as any)._computeEdgeBundles();
    expect(bundlesHiddenEdge).not.toBe(bundlesHiddenNode);
    expect(bundlesHiddenEdge.size).toBe(0);

    // 5. Node membership change: adding a new node invalidates the cache.
    flow.nodes = [
      ...flow.nodes,
      {
        id: 'extra',
        position: {x: 600, y: 60},
        measured: {width: 100, height: 40},
        data: {label: 'Extra'},
      },
    ];
    expect((flow as any)._edgeBundlesDirty).toBe(true);
    await flow.updateComplete;
    const bundlesAddedNode = (flow as any)._computeEdgeBundles();
    expect(bundlesAddedNode).not.toBe(bundlesHiddenEdge);
  });

  test('_resolveEdgeEndpoint terminates safely on cyclic parentId references and reuses scratch Set', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        show-controls="false"
        show-minimap="false"
        show-grid="false"
      ></lit-flow>
    `);

    flow.nodes = [
      {
        id: 'a',
        type: 'group',
        position: {x: 0, y: 0},
        data: {label: 'A', collapsed: true},
      },
      {
        id: 'b',
        parentId: 'a',
        position: {x: 10, y: 10},
        data: {label: 'B'},
      },
      {
        id: 'c',
        position: {x: 200, y: 0},
        data: {label: 'C'},
      },
    ];
    await flow.updateComplete;

    // Inject malformed cyclic parentId links into internal lookup: a -> b -> a, and c -> c
    const lookup = (flow as any)._state.nodeLookup;
    lookup.get('a').parentId = 'b';
    lookup.get('b').parentId = 'a';
    lookup.get('c').parentId = 'c';

    // Must terminate without infinite loop and resolve b via collapsed ancestor a.
    expect((flow as any)._resolveEdgeEndpoint('b')).toEqual({
      nodeId: 'a',
      proxied: true,
    });
    // Scratch Set must be cleared and not leak state into subsequent calls.
    expect((flow as any)._endpointVisited.size).toBe(0);

    // Self-cycle on non-collapsed node c must terminate cleanly.
    expect((flow as any)._resolveEdgeEndpoint('c')).toEqual({
      nodeId: 'c',
      proxied: false,
    });
    expect((flow as any)._endpointVisited.size).toBe(0);
  });
});

describe('LitFlow layout batching and geometry caching', () => {
  test('caches toolbar dimensions and selected node count to avoid forced reflows and O(N) scans during pan', async () => {
    const tagName = 'test-perf-pan-toolbar-node';
    if (!customElements.get(tagName)) {
      class TestPerfPanToolbarNode extends LitElement {
        static properties = {
          nodeId: {type: String},
          selected: {type: Boolean},
          data: {type: Object},
        };
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        selected = false;
        data: any = {};
        render() {
          return html`
            <lit-node
              .nodeId="${this.nodeId}"
              ?selected="${this.selected}"
              orientation="vertical"
              label="${this.data?.label || ''}"
            ></lit-node>
            <lit-node-toolbar position="top" align="center" .offset="${10}">
              <button type="button">Edit</button>
            </lit-node-toolbar>
          `;
        }
      }
      customElements.define(tagName, TestPerfPanToolbarNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    (flow as any)._width = 800;
    (flow as any)._height = 600;
    flow.nodeTypes = {custom: tagName};
    flow.nodes = [
      {
        id: 'n1',
        type: 'custom',
        position: {x: 200, y: 150},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {label: 'Selected'},
      },
      {
        id: 'n2',
        type: 'custom',
        position: {x: 420, y: 150},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: false,
        data: {label: 'Unselected'},
      },
      {
        id: 'n3',
        type: 'custom',
        position: {x: 640, y: 150},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        hidden: true,
        data: {label: 'Hidden Selected'},
      },
    ];
    await flow.updateComplete;

    const internalNode1 = (flow as any)._state.nodeLookup.get('n1');
    internalNode1.internals.handleBounds = {
      source: [
        {
          id: null,
          nodeId: 'n1',
          type: 'source',
          position: Position.Bottom,
          x: 70,
          y: 55,
          width: 10,
          height: 10,
        },
      ],
      target: [
        {
          id: null,
          nodeId: 'n1',
          type: 'target',
          position: Position.Top,
          x: 70,
          y: -5,
          width: 10,
          height: 10,
        },
      ],
    };

    const portal = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars lit-node-toolbar[data-portal]',
    ) as HTMLElement;
    const node1El = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    expect(portal).not.toBeNull();
    expect(portal.style.display).toBe('flex');

    const offsetWidthSpy = vi.spyOn(portal, 'offsetWidth', 'get');
    const offsetHeightSpy = vi.spyOn(portal, 'offsetHeight', 'get');
    const filterSpy = vi.spyOn(flow.nodes, 'filter');
    const querySelectorSpy = vi.spyOn(node1El, 'querySelector');

    // Pan across multiple frames: zero offset reads, zero nodes.filter, zero handle DOM queries
    flow.viewport = {x: 40, y: 20, zoom: 1.5};
    flow.viewport = {x: 80, y: 60, zoom: 1};

    expect(offsetWidthSpy).not.toHaveBeenCalled();
    expect(offsetHeightSpy).not.toHaveBeenCalled();
    expect(filterSpy).not.toHaveBeenCalled();
    expect(querySelectorSpy).not.toHaveBeenCalled();
    expect(portal.style.transform).toBe(
      getNodeToolbarTransform(
        {x: 200, y: 150, width: 150, height: 60},
        {x: 80, y: 60, zoom: 1},
        Position.Top,
        10,
        'center',
      ),
    );

    // Cached ResizeObserver portal dimensions drive flip logic without offset reads
    (flow as any)._portalDimensions.set(portal, {width: 160, height: 90});
    flow.viewport = {x: 0, y: -80, zoom: 1}; // screenTop = 70 < 90 + 10 -> flips to bottom
    expect(portal.dataset.position).toBe(Position.Bottom);
    expect(offsetWidthSpy).not.toHaveBeenCalled();
    expect(offsetHeightSpy).not.toHaveBeenCalled();

    // Marquee selection updates visible selected node count accurately
    (flow as any)._selectionRect = {x: 0, y: 0, width: 900, height: 500};
    (flow as any)._performSelection(false);
    expect(flow.nodes.filter((n) => !n.hidden && n.selected).length).toBe(2);
    (flow as any)._updateNodeToolbars();
    expect(portal.style.display).toBe('none');

    // Removing node cleans up cached portal dimensions
    flow.nodes = flow.nodes.filter((n) => n.id !== 'n1');
    await flow.updateComplete;
    expect((flow as any)._portalDimensions.has(portal)).toBe(false);
  });

  test('recomputes handle bounds arithmetically during resizer drag without forced reflows and syncs on finish', async () => {
    const tagName = 'test-perf-resizer-node';
    if (!customElements.get(tagName)) {
      class TestPerfResizerNode extends LitElement {
        static properties = {
          nodeId: {type: String},
          selected: {type: Boolean},
        };
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        selected = false;
        render() {
          return html`
            <lit-handle
              type="target"
              position="top"
              .nodeId="${this.nodeId}"
            ></lit-handle>
            <lit-handle
              type="source"
              position="bottom"
              .nodeId="${this.nodeId}"
            ></lit-handle>
            <lit-handle
              type="target"
              position="left"
              handleId="l"
              .nodeId="${this.nodeId}"
            ></lit-handle>
            <lit-handle
              type="source"
              position="right"
              handleId="r"
              .nodeId="${this.nodeId}"
            ></lit-handle>
            <lit-node-toolbar position="top">
              <button type="button">Resize</button>
            </lit-node-toolbar>
          `;
        }
      }
      customElements.define(tagName, TestPerfResizerNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    (flow as any)._width = 800;
    (flow as any)._height = 600;
    flow.nodeTypes = {custom: tagName};
    flow.nodes = [
      {
        id: 'n1',
        type: 'custom',
        position: {x: 100, y: 100},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {},
      },
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    const portal = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars lit-node-toolbar[data-portal]',
    ) as HTMLElement;
    const internalNode = (flow as any)._state.nodeLookup.get('n1');

    internalNode.internals.handleBounds = {
      target: [
        {
          id: null,
          nodeId: 'n1',
          type: 'target',
          position: Position.Top,
          x: 70,
          y: -5,
          width: 10,
          height: 10,
        },
        {
          id: 'l',
          nodeId: 'n1',
          type: 'target',
          position: Position.Left,
          x: -5,
          y: 25,
          width: 10,
          height: 10,
        },
      ],
      source: [
        {
          id: null,
          nodeId: 'n1',
          type: 'source',
          position: Position.Bottom,
          x: 70,
          y: 55,
          width: 10,
          height: 10,
        },
        {
          id: 'r',
          nodeId: 'n1',
          type: 'source',
          position: Position.Right,
          x: 145,
          y: 25,
          width: 10,
          height: 10,
        },
      ],
    };

    const nodeRectSpy = vi
      .spyOn(nodeEl, 'getBoundingClientRect')
      .mockReturnValue({
        left: 100,
        top: 100,
        right: 400,
        bottom: 220,
        width: 300,
        height: 120,
        x: 100,
        y: 100,
        toJSON: () => ({}),
      } as DOMRect);
    const offsetWidthSpy = vi.spyOn(portal, 'offsetWidth', 'get');
    const offsetHeightSpy = vi.spyOn(portal, 'offsetHeight', 'get');
    const filterSpy = vi.spyOn(flow.nodes, 'filter');

    // Active resizer drag frames: zero getBoundingClientRect / offset reads / filter scans
    (flow as any)._applyResizerChange('n1', {width: 225, height: 90}, []);
    (flow as any)._applyResizerChange('n1', {width: 300, height: 120}, []);

    expect(nodeRectSpy).not.toHaveBeenCalled();
    expect(offsetWidthSpy).not.toHaveBeenCalled();
    expect(offsetHeightSpy).not.toHaveBeenCalled();
    expect(filterSpy).not.toHaveBeenCalled();

    // Verify exact arithmetic handle positions at 300x120
    const hb = internalNode.internals.handleBounds;
    expect(hb.target[0]).toMatchObject({
      position: Position.Top,
      x: 145,
      y: -5,
    });
    expect(hb.target[1]).toMatchObject({
      position: Position.Left,
      x: -5,
      y: 55,
    });
    expect(hb.source[0]).toMatchObject({
      position: Position.Bottom,
      x: 145,
      y: 115,
    });
    expect(hb.source[1]).toMatchObject({
      position: Position.Right,
      x: 295,
      y: 55,
    });

    // Finish resizer change syncs exact DOM bounds once
    (flow as any)._finishResizerChange('n1', {
      x: 100,
      y: 100,
      width: 300,
      height: 120,
    });
    expect(nodeRectSpy).toHaveBeenCalledTimes(1);

    // Fallback when resized before initial handle measurement: measures once, then arithmetic
    internalNode.internals.handleBounds = undefined;
    nodeRectSpy.mockClear();
    (flow as any)._applyResizerChange('n1', {width: 320, height: 130}, []);
    expect(nodeRectSpy).toHaveBeenCalledTimes(1);
    expect(internalNode.internals.handleBounds).toBeDefined();

    (flow as any)._applyResizerChange('n1', {width: 340, height: 140}, []);
    expect(nodeRectSpy).toHaveBeenCalledTimes(1);
  });

  test('runs toolbar update once per pointermove during legacy resize without forced reflows', async () => {
    const tagName = 'test-perf-legacy-resize-node';
    if (!customElements.get(tagName)) {
      class TestPerfLegacyResizeNode extends LitElement {
        static properties = {
          nodeId: {type: String},
          selected: {type: Boolean},
        };
        createRenderRoot() {
          return this;
        }
        nodeId = '';
        selected = false;
        render() {
          return html`
            <lit-node
              .nodeId="${this.nodeId}"
              ?selected="${this.selected}"
              label="Resizable"
            ></lit-node>
            <lit-node-toolbar position="top">
              <button type="button">Action</button>
            </lit-node-toolbar>
          `;
        }
      }
      customElements.define(tagName, TestPerfLegacyResizeNode);
    }

    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    (flow as any)._width = 800;
    (flow as any)._height = 600;
    flow.nodeTypes = {custom: tagName};
    flow.nodes = [
      {
        id: 'n1',
        type: 'custom',
        position: {x: 120, y: 120},
        width: 150,
        height: 60,
        measured: {width: 150, height: 60},
        selected: true,
        data: {},
      },
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as LitElement;
    await nodeEl.updateComplete;
    const innerLitNode = nodeEl.querySelector('lit-node') as LitElement;
    await innerLitNode.updateComplete;
    const portal = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars lit-node-toolbar[data-portal]',
    ) as HTMLElement;
    const internalNode = (flow as any)._state.nodeLookup.get('n1');
    internalNode.internals.handleBounds = {
      source: [
        {
          id: null,
          nodeId: 'n1',
          type: 'source',
          position: Position.Bottom,
          x: 70,
          y: 55,
          width: 10,
          height: 10,
        },
      ],
      target: [
        {
          id: null,
          nodeId: 'n1',
          type: 'target',
          position: Position.Top,
          x: 70,
          y: -5,
          width: 10,
          height: 10,
        },
      ],
    };

    const nodeRectSpy = vi
      .spyOn(nodeEl, 'getBoundingClientRect')
      .mockReturnValue({
        left: 120,
        top: 120,
        right: 320,
        bottom: 220,
        width: 200,
        height: 100,
        x: 120,
        y: 120,
        toJSON: () => ({}),
      } as DOMRect);
    const offsetWidthSpy = vi.spyOn(portal, 'offsetWidth', 'get');
    const offsetHeightSpy = vi.spyOn(portal, 'offsetHeight', 'get');
    const filterSpy = vi.spyOn(flow.nodes, 'filter');
    const toolbarUpdateSpy = vi.spyOn(flow as any, '_updateNodeToolbars');

    (flow as any)._onNodeResizeStart(
      new CustomEvent('node-resize-start', {
        detail: {nodeId: 'n1', event: {clientX: 100, clientY: 100}},
      }),
    );

    window.dispatchEvent(
      new Event('pointermove', {bubbles: true}) as PointerEvent,
    );
    const move1 = new MouseEvent('pointermove', {clientX: 130, clientY: 120});
    const move2 = new MouseEvent('pointermove', {clientX: 150, clientY: 140});
    toolbarUpdateSpy.mockClear();
    window.dispatchEvent(move1);
    window.dispatchEvent(move2);

    // Exactly 1 toolbar update per pointermove (no duplicate pass)
    expect(toolbarUpdateSpy).toHaveBeenCalledTimes(2);
    expect(nodeRectSpy).not.toHaveBeenCalled();
    expect(offsetWidthSpy).not.toHaveBeenCalled();
    expect(offsetHeightSpy).not.toHaveBeenCalled();
    expect(filterSpy).not.toHaveBeenCalled();

    // Pointer end runs final handle DOM measurement
    window.dispatchEvent(new MouseEvent('pointerup'));
    expect(nodeRectSpy).toHaveBeenCalledTimes(1);
  });

  test('_batchUpdateNodeDimensions reads getBoundingClientRect once per node element', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 10, y: 20},
        data: {label: 'Measured'},
      },
    ];
    await flow.updateComplete;

    const nodeEl = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as LitElement;
    await nodeEl.updateComplete;
    const handles = Array.from(
      nodeEl.querySelectorAll('lit-handle'),
    ) as LitElement[];
    expect(handles.length).toBe(2);
    await Promise.all(handles.map((h) => h.updateComplete));

    const makeRect = (
      left: number,
      top: number,
      width: number,
      height: number,
    ): DOMRect =>
      ({
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
        x: left,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;

    const nodeRectSpy = vi
      .spyOn(nodeEl, 'getBoundingClientRect')
      .mockReturnValue(makeRect(10, 20, 180, 60));

    const handleDotSpies = handles.map((h, i) => {
      const dot = h.querySelector('.lit-flow__handle-dot') as HTMLElement;
      return vi
        .spyOn(dot, 'getBoundingClientRect')
        .mockReturnValue(makeRect(10 + i * 175, 45, 10, 10));
    });

    await (flow as any)._batchUpdateNodeDimensions([{id: 'n1', el: nodeEl}]);

    // 1 call on nodeEl + 1 call per handle dot = 3 total (down from 4)
    expect(nodeRectSpy).toHaveBeenCalledTimes(1);
    for (const spy of handleDotSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    const internalNode = (flow as any)._state.nodeLookup.get('n1');
    expect(internalNode.measured).toEqual({width: 180, height: 60});
    expect(internalNode.internals.handleBounds.target).toHaveLength(1);
    expect(internalNode.internals.handleBounds.source).toHaveLength(1);
  });
});

describe('Imperative selection fast path with no-op guards', () => {
  beforeEach(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

  test('switching node selection runs 0 _prepareEdges, 0 _computeEdgeGeometry, 0 _syncEdgeElementCache, and 0 minimap cache rebuilds', async () => {
    const flow = await fixture<LitFlow>(
      html`<lit-flow show-minimap></lit-flow>`,
    );
    const nodeCount = 50;
    const edgeCount = 75;
    flow.nodes = Array.from({length: nodeCount}, (_, i) => ({
      id: `n-${i}`,
      position: {x: (i % 25) * 180, y: Math.floor(i / 25) * 100},
      data: {label: `Node ${i}`},
      measured: {width: 140, height: 48},
      selected: i === 0,
    }));
    flow.edges = Array.from({length: edgeCount}, (_, i) => ({
      id: `e-${i}`,
      source: `n-${i % nodeCount}`,
      target: `n-${(i + 1 + Math.floor(i / nodeCount)) % nodeCount}`,
      markerEnd: {type: 'arrowclosed'},
    }));
    await flow.updateComplete;

    const minimap = flow.shadowRoot?.querySelector('lit-minimap') as any;
    expect(minimap).not.toBeNull();
    await minimap.updateComplete;

    const prepareEdgesSpy = vi.spyOn(flow as any, '_prepareEdges');
    const computeEdgeGeomSpy = vi.spyOn(flow as any, '_computeEdgeGeometry');
    const syncEdgeCacheSpy = vi.spyOn(flow as any, '_syncEdgeElementCache');
    const setupDragsSpy = vi.spyOn(flow as any, '_setupDrags');
    const initialMinimapVersion = minimap._cachedVersion;
    const ensureMinimapSpy = vi.spyOn(minimap, '_ensureNodeCache');

    const node0 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n-0"]',
    ) as HTMLElement;
    const node1 = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n-1"]',
    ) as HTMLElement;
    expect(node0.hasAttribute('selected')).toBe(true);
    expect(node1.hasAttribute('selected')).toBe(false);

    node1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;
    await minimap.updateComplete;

    expect(node0.hasAttribute('selected')).toBe(false);
    expect(node0.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-unselected',
    );
    expect(node1.hasAttribute('selected')).toBe(true);
    expect(node1.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-selected',
    );
    expect(flow.nodes[0].selected).toBe(false);
    expect(flow.nodes[1].selected).toBe(true);

    expect(prepareEdgesSpy).not.toHaveBeenCalled();
    expect(computeEdgeGeomSpy).not.toHaveBeenCalled();
    expect(syncEdgeCacheSpy).not.toHaveBeenCalled();
    expect(setupDragsSpy).not.toHaveBeenCalled();
    expect(ensureMinimapSpy).not.toHaveBeenCalled();
    expect(minimap._cachedVersion).toBe(initialMinimapVersion);
  });

  test('clicking an empty pane with nothing selected emits pane-click, 0 change/selection-change events, and 0 DOM queries', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'Two'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    // Prime cached _renderer ref
    expect(flow._renderer).toBe(renderer);

    const onPaneClick = vi.fn();
    const onChange = vi.fn();
    const onSelectionChange = vi.fn();
    const prepareEdgesSpy = vi.spyOn(flow as any, '_prepareEdges');
    const qsSpy = vi.spyOn(flow.shadowRoot!, 'querySelector');
    const qsaSpy = vi.spyOn(flow.shadowRoot!, 'querySelectorAll');

    flow.addEventListener('pane-click', onPaneClick);
    flow.addEventListener('change', onChange);
    flow.addEventListener('selection-change', onSelectionChange);

    renderer.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(onPaneClick).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(prepareEdgesSpy).not.toHaveBeenCalled();
    expect(qsSpy).not.toHaveBeenCalled();
    expect(qsaSpy).not.toHaveBeenCalled();
  });

  test('standard edges patch DOM in place with 0 _prepareEdges calls while custom edgeTypes fall back to render EdgeProps.selected', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.edgeTypes = {
      customSelected: (props) => svg`
        <path
          class="xyflow__edge-path custom-edge-path"
          data-custom-selected="${props.selected ? 'yes' : 'no'}"
          d="${props.path}"
        />
      `,
    };
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'B'}},
      {id: '3', position: {x: 400, y: 0}, data: {label: 'C'}},
    ];
    flow.edges = [
      {
        id: 'e-std',
        source: '1',
        target: '2',
        markerEnd: {type: 'arrowclosed'},
        style: {stroke: '#123456', strokeWidth: 2},
      },
      {
        id: 'e-custom',
        source: '2',
        target: '3',
        type: 'customSelected',
      },
    ];
    await flow.updateComplete;

    const prepareEdgesSpy = vi.spyOn(flow as any, '_prepareEdges');
    const stdGroup = flow.shadowRoot!.querySelector(
      'g.xyflow__edge[data-edge-id="e-std"]',
    ) as SVGGElement;
    const stdPath = stdGroup.querySelector(
      '.xyflow__edge-path',
    ) as SVGPathElement;

    expect(stdGroup.classList.contains('selected')).toBe(false);
    expect(stdGroup.getAttribute('aria-pressed')).toBe('false');
    expect(stdPath.getAttribute('marker-end')).toContain(
      'lit-flow__arrowclosed-c-',
    );

    // Select standard edge -> patched in place, 0 _prepareEdges
    stdGroup.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(prepareEdgesSpy).not.toHaveBeenCalled();
    expect(stdGroup.classList.contains('selected')).toBe(true);
    expect(stdGroup.getAttribute('aria-pressed')).toBe('true');
    expect(stdPath.getAttribute('marker-end')).toBe(
      'url(#lit-flow__arrowclosed-selected)',
    );
    expect(stdPath.style.getPropertyValue('stroke')).toBe('');
    expect(stdPath.style.getPropertyValue('stroke-width')).toBe('3');

    // Deselect standard edge via Escape -> patched in place, 0 _prepareEdges
    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    );
    await flow.updateComplete;

    expect(prepareEdgesSpy).not.toHaveBeenCalled();
    expect(stdGroup.classList.contains('selected')).toBe(false);
    expect(stdGroup.getAttribute('aria-pressed')).toBe('false');
    expect(stdPath.style.getPropertyValue('stroke')).toBe('rgb(18, 52, 86)');
    expect(stdPath.getAttribute('marker-end')).toContain(
      'lit-flow__arrowclosed-c-',
    );

    // Select custom edge -> falls back to full render so custom EdgeProps.selected updates
    const customGroup = flow.shadowRoot!.querySelector(
      'g.xyflow__edge[data-edge-id="e-custom"]',
    ) as SVGGElement;
    customGroup.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    await flow.updateComplete;

    expect(prepareEdgesSpy).toHaveBeenCalledTimes(1);
    const customPath = flow.shadowRoot!.querySelector(
      '.custom-edge-path',
    ) as SVGPathElement;
    expect(customPath.getAttribute('data-custom-selected')).toBe('yes');
  });

  test('selection toolbar and lit-node-toolbar stay synchronized across single select, multi-select, selectAll, Escape, and pane click', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: 'n1',
        position: {x: 0, y: 0},
        resizable: false,
        data: {label: 'Plain'},
      } as any,
      {
        id: 'n2',
        position: {x: 200, y: 0},
        resizable: true,
        width: 150,
        height: 60,
        data: {label: 'Resizable'},
      } as any,
    ];
    await flow.updateComplete;

    const toolbarEl = document.createElement('lit-node-toolbar') as any;
    toolbarEl.nodeId = 'n1';
    flow.appendChild(toolbarEl);
    await toolbarEl.updateComplete;
    await flow.updateComplete;

    const getSelectionToolbar = () =>
      flow.shadowRoot?.querySelector(
        '.lit-flow__selection-toolbar',
      ) as HTMLElement | null;
    const portal = flow.shadowRoot?.querySelector(
      '.xyflow__node-toolbars lit-node-toolbar[data-portal]',
    ) as HTMLElement | null;

    expect(getSelectionToolbar()).toBeNull();
    expect(portal?.hidden).toBe(true);

    // Single select n1 -> selection toolbar appears (move only), lit-node-toolbar shows
    const n1El = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="n1"]',
    ) as HTMLElement;
    const n2El = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="n2"]',
    ) as HTMLElement;
    n1El.dispatchEvent(new MouseEvent('click', {bubbles: true}));

    expect(getSelectionToolbar()).not.toBeNull();
    expect(getSelectionToolbar()!.querySelector('.resize-w-plus')).toBeNull();
    expect(portal?.hidden).toBe(false);

    // Switch to resizable n2 -> resize buttons appear and target n2, n1 node-toolbar hides
    n2El.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(getSelectionToolbar()).not.toBeNull();
    const wPlus = getSelectionToolbar()!.querySelector(
      'button.resize-w-plus',
    ) as HTMLButtonElement | null;
    expect(wPlus).not.toBeNull();
    expect(portal?.hidden).toBe(true);
    wPlus!.click();
    await flow.updateComplete;
    expect((flow.nodes[1] as any).width).toBe(170);

    // Shift-click n1 (multi-select) -> node-toolbar stays hidden (>1 selected), selection toolbar stays visible
    n1El.dispatchEvent(
      new MouseEvent('click', {bubbles: true, shiftKey: true}),
    );
    expect(getSelectionToolbar()).not.toBeNull();
    expect(portal?.hidden).toBe(true);

    // Escape clears selection -> selection toolbar disappears
    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}),
    );
    expect(getSelectionToolbar()).toBeNull();

    // selectAll() selects both -> selection toolbar appears with resize controls
    flow.selectAll();
    expect(getSelectionToolbar()).not.toBeNull();
    expect(
      getSelectionToolbar()!.querySelector('button.resize-w-plus'),
    ).not.toBeNull();

    // Empty pane click clears selection -> selection toolbar disappears
    renderer.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(getSelectionToolbar()).toBeNull();
    expect(portal?.hidden).toBe(true);
  });

  test('reconciles imperatively patched node and edge DOM attributes after subsequent declarative nodes/edges assignment', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: false, data: {label: 'One'}},
      {
        id: '2',
        position: {x: 200, y: 0},
        selected: false,
        data: {label: 'Two'},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', selected: false}];
    await flow.updateComplete;

    const node1 = flow.shadowRoot!.querySelector(
      '.xyflow__node[data-id="1"]',
    ) as HTMLElement;
    const edge1 = flow.shadowRoot!.querySelector(
      'g.xyflow__edge[data-edge-id="e1-2"]',
    ) as SVGGElement;

    // Imperatively select node 1, then declaratively clear via flow.nodes = ...
    node1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(node1.hasAttribute('selected')).toBe(true);
    expect(node1.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-selected',
    );

    flow.nodes = flow.nodes.map((n) => ({...n, selected: false}));
    await flow.updateComplete;

    expect(node1.hasAttribute('selected')).toBe(false);
    expect(node1.getAttribute('aria-describedby')).toBe(
      'lit-flow-state-unselected',
    );

    // Imperatively select edge 1, then declaratively clear via flow.edges = ...
    edge1.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(edge1.classList.contains('selected')).toBe(true);
    expect(edge1.getAttribute('aria-pressed')).toBe('true');

    flow.edges = flow.edges.map((e) => ({...e, selected: false}));
    await flow.updateComplete;

    expect(edge1.classList.contains('selected')).toBe(false);
    expect(edge1.getAttribute('aria-pressed')).toBe('false');
  });
});
