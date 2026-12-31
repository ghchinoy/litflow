import {expect, test, describe, beforeAll, afterEach, vi} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import './index';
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
      const laidOut = (flow as any)._performLayout(baseNodes, baseEdges);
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

  test('discovers declarative lit-node children without leaking them into the first rendered node slot', async () => {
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

    // Ensure the hidden <slot> at the root of <lit-flow>'s shadowRoot precedes
    // any <slot> rendered inside Light-DOM <lit-node> elements so declarative
    // children are never assigned into the first node's slot.
    const allSlots = Array.from(
      flow.shadowRoot?.querySelectorAll('slot') || [],
    );
    const unnamedSlots = allSlots.filter((s) => !s.getAttribute('name'));
    expect(unnamedSlots.length).toBeGreaterThanOrEqual(2);
    expect(unnamedSlots[0].closest('.xyflow__node')).toBeNull();
    expect(unnamedSlots[0].style.display).toBe('none');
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
    expect(node.querySelector('.node-toolbar-container')).not.toBeNull();
    expect(node.querySelector('.resize-handle')).not.toBeNull();

    const headline = node.querySelector('.headline') as HTMLElement | null;
    expect(headline?.style.whiteSpace).not.toBe('pre-line');
    const headlineSlot = node.querySelector(
      'slot[name="headline"]',
    ) as HTMLElement | null;
    expect(headlineSlot?.style.whiteSpace).toBe('pre-line');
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
});
