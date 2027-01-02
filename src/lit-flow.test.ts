import {expect, test, describe, beforeAll, afterEach, vi} from 'vitest';
import {LitElement, html, render, type TemplateResult} from 'lit';
import {
  BaseEdge,
  renderBaseEdge,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from './index';
import {LitFlow} from './lit-flow';
import {LitNode} from './lit-node';
import {LitControls} from './lit-controls';
import {createInitialState} from './store';
import type {EdgeBase, NodeBase} from '@xyflow/system';
import {applyNodeChanges, applyEdgeChanges} from './changes';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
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
      flow.shadowRoot?.querySelectorAll('slot') || [],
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

  test('LitControls exposes accessible buttons and dispatches fit-view', async () => {
    const controls = await fixture<LitControls>(
      html`<lit-controls></lit-controls>`,
    );
    const buttons = controls.shadowRoot?.querySelectorAll('button');
    expect(buttons?.length).toBe(3);
    buttons?.forEach((btn) => {
      expect(btn.getAttribute('type')).toBe('button');
      expect(btn.getAttribute('aria-label')).toBeTruthy();
    });

    const onFit = vi.fn();
    controls.addEventListener('fit-view', onFit);
    (buttons?.[2] as HTMLButtonElement).click();
    expect(onFit).toHaveBeenCalledTimes(1);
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

    const schemaStyle = flow.shadowRoot?.querySelector(
      'lit-schema-node style',
    )?.textContent;
    expect(schemaStyle).toBeTruthy();
    expect(schemaStyle).not.toContain(':host');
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

    // Click-to-connect / keyboard-activate source then target handles
    const sourceHandle = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n1"] lit-handle[type="source"]',
    ) as HTMLElement;
    const targetHandle = flow.shadowRoot?.querySelector(
      '.xyflow__node[data-id="n2"] lit-handle[type="target"]',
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
    // Unknown type falls back to default bezier path
    expect(getD('e-unknown')).toBe(getD('e-bezier'));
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
  });
});
