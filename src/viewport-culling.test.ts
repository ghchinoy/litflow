import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import type {EdgeBase, NodeBase} from '@xyflow/system';
import './lit-flow';
import type {LitFlow} from './lit-flow';

class TrackingResizeObserver {
  static observed = new Set<Element>();
  static unobservedCount = 0;

  observe(target: Element) {
    TrackingResizeObserver.observed.add(target);
  }

  unobserve(target: Element) {
    if (TrackingResizeObserver.observed.delete(target)) {
      TrackingResizeObserver.unobservedCount++;
    }
  }

  disconnect() {
    TrackingResizeObserver.observed.clear();
  }
}

function createGridGraph(
  cols = 25,
  rows = 20,
  spacingX = 260,
  spacingY = 160,
): {nodes: NodeBase[]; edges: EdgeBase[]} {
  const nodes: NodeBase[] = [];
  const edges: EdgeBase[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const id = `n-${idx}`;
      nodes.push({
        id,
        position: {x: c * spacingX, y: r * spacingY},
        width: 150,
        height: 50,
        data: {label: `Node ${idx}`},
      });
      if (c > 0) {
        edges.push({
          id: `e-h-${idx}`,
          source: `n-${idx - 1}`,
          target: id,
        });
      }
      if (r > 0) {
        edges.push({
          id: `e-v-${idx}`,
          source: `n-${idx - cols}`,
          target: id,
        });
      }
    }
  }
  return {nodes, edges};
}

function mockViewportSize(flow: LitFlow, width: number, height: number) {
  (flow as any)._width = width;
  (flow as any)._height = height;
  Object.defineProperty(flow, 'offsetWidth', {
    configurable: true,
    value: width,
  });
  Object.defineProperty(flow, 'offsetHeight', {
    configurable: true,
    value: height,
  });
}

async function flushAnimationFrame(): Promise<void> {
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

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

describe('LitFlow viewport culling', () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    TrackingResizeObserver.observed.clear();
    TrackingResizeObserver.unobservedCount = 0;
    globalThis.ResizeObserver =
      TrackingResizeObserver as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    globalThis.ResizeObserver = originalResizeObserver;
    vi.restoreAllMocks();
  });

  test('defaults to disabled and honors boolean attribute converter', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        only-render-visible-elements="false"
        viewport-padding="150"
      ></lit-flow>
    `);
    expect(flow.onlyRenderVisibleElements).toBe(false);
    expect(flow.viewportPadding).toBe(150);

    const {nodes} = createGridGraph(10, 10);
    mockViewportSize(flow, 1280, 800);
    flow.nodes = nodes;
    await flow.updateComplete;

    const mountedNodes = flow.shadowRoot!.querySelectorAll('.xyflow__node');
    expect(mountedNodes.length).toBe(100);
  });

  test('culls offscreen nodes, edges, XYDrag controllers, and ResizeObserver targets on a 500-node graph', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow only-render-visible-elements viewport-padding="200"></lit-flow>
    `);
    mockViewportSize(flow, 1280, 800);

    const {nodes, edges} = createGridGraph(25, 20);
    flow.nodes = nodes;
    flow.edges = edges;
    await flow.updateComplete;

    const mountedNodes = flow.shadowRoot!.querySelectorAll('.xyflow__node');
    const mountedEdges = flow.shadowRoot!.querySelectorAll('g.xyflow__edge');
    const dragCount = (flow as any)._drags.size as number;
    const observedNodeCount = Array.from(
      TrackingResizeObserver.observed,
    ).filter((el) => el.classList?.contains('xyflow__node')).length;

    // 500 nodes total, ~25-50 inside padded 1280x800 viewport
    expect(mountedNodes.length).toBeGreaterThan(15);
    expect(mountedNodes.length).toBeLessThan(100);
    expect(dragCount).toBe(mountedNodes.length);
    expect(observedNodeCount).toBe(mountedNodes.length);
    expect(mountedEdges.length).toBeGreaterThan(0);
    expect(mountedEdges.length).toBeLessThan(200);
  });

  test('panning to (-5000, -5000) unmounts offscreen nodes, cleans up XYDrag & ResizeObserver, and mounts newly visible nodes', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow only-render-visible-elements viewport-padding="100"></lit-flow>
    `);
    mockViewportSize(flow, 1280, 800);

    const {nodes, edges} = createGridGraph(25, 25, 260, 260);
    flow.nodes = nodes;
    flow.edges = edges;
    await flow.updateComplete;

    const initialIds = new Set(
      Array.from(
        flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
      ).map((el) => el.dataset.id!),
    );
    expect(initialIds.has('n-0')).toBe(true);
    expect(initialIds.size).toBeLessThan(100);

    const initialDragCount = (flow as any)._drags.size;
    expect(initialDragCount).toBe(initialIds.size);

    // Pan viewport to (-5000, -5000) so flow region around (5000, 5000) is visible
    flow.viewport = {x: -5000, y: -5000, zoom: 1};
    await flushAnimationFrame();
    await flow.updateComplete;

    const pannedIds = new Set(
      Array.from(
        flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
      ).map((el) => el.dataset.id!),
    );
    expect(pannedIds.size).toBeGreaterThan(0);
    expect(pannedIds.size).toBeLessThan(100);
    expect(pannedIds.has('n-0')).toBe(false);

    // Stale drags destroyed and stale ResizeObserver targets unobserved
    expect((flow as any)._drags.has('n-0')).toBe(false);
    expect((flow as any)._drags.size).toBe(pannedIds.size);
    expect(TrackingResizeObserver.unobservedCount).toBeGreaterThanOrEqual(
      initialIds.size,
    );
    const observedNodeCount = Array.from(
      TrackingResizeObserver.observed,
    ).filter((el) => el.classList?.contains('xyflow__node')).length;
    expect(observedNodeCount).toBe(pannedIds.size);
  });

  test('throttles viewport reconciliation with hysteresis and requestAnimationFrame', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow only-render-visible-elements viewport-padding="200"></lit-flow>
    `);
    mockViewportSize(flow, 1280, 800);

    const {nodes} = createGridGraph(20, 20);
    flow.nodes = nodes;
    await flow.updateComplete;

    const renderSpy = vi.spyOn(flow, 'render');

    // Small pan steps under hysteresis threshold (50px for 200px padding) trigger 0 renders
    flow.viewport = {x: -10, y: -10, zoom: 1};
    flow.viewport = {x: -25, y: -20, zoom: 1};
    await flushAnimationFrame();
    await flow.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(0);

    // Multiple large pan steps in the same frame coalesce into a single rAF render
    flow.viewport = {x: -300, y: 0, zoom: 1};
    flow.viewport = {x: -600, y: 0, zoom: 1};
    flow.viewport = {x: -900, y: 0, zoom: 1};
    await flushAnimationFrame();
    await flow.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);
  });

  test('renders long edges crossing the viewport while skipping offscreen edges before geometry calculation', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow only-render-visible-elements viewport-padding="100"></lit-flow>
    `);
    mockViewportSize(flow, 1280, 800);

    flow.nodes = [
      {
        id: 'left',
        position: {x: -1000, y: 300},
        width: 150,
        height: 50,
        data: {label: 'Left'},
      },
      {
        id: 'right',
        position: {x: 2500, y: 300},
        width: 150,
        height: 50,
        data: {label: 'Right'},
      },
      {
        id: 'far-a',
        position: {x: -3000, y: -3000},
        width: 150,
        height: 50,
        data: {label: 'Far A'},
      },
      {
        id: 'far-b',
        position: {x: -2600, y: -3000},
        width: 150,
        height: 50,
        data: {label: 'Far B'},
      },
    ];

    const geomSpy = vi.spyOn(flow as any, '_computeEdgeGeometry');
    flow.edges = [
      {id: 'crossing', source: 'left', target: 'right'},
      {id: 'offscreen', source: 'far-a', target: 'far-b'},
    ];
    await flow.updateComplete;

    // Neither endpoint of 'crossing' is mounted, yet the crossing edge renders
    const mountedNodeIds = Array.from(
      flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
    ).map((el) => el.dataset.id);
    expect(mountedNodeIds).toEqual([]);

    const mountedEdgeIds = Array.from(
      flow.shadowRoot!.querySelectorAll<SVGGElement>('g.xyflow__edge'),
    ).map((el) => el.getAttribute('data-edge-id'));
    expect(mountedEdgeIds).toEqual(['crossing']);

    // Offscreen edge was filtered out before _computeEdgeGeometry()
    const computedIds = geomSpy.mock.calls.map((call) => (call[0] as any)?.id);
    expect(computedIds).toContain('crossing');
    expect(computedIds).not.toContain('offscreen');
  });

  test('keeps pinned nodes mounted even when offscreen (selected, dragged, edited, connecting, measuring)', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow only-render-visible-elements viewport-padding="50"></lit-flow>
    `);
    mockViewportSize(flow, 1280, 800);

    flow.nodes = [
      {
        id: 'in-view',
        position: {x: 100, y: 100},
        width: 150,
        height: 50,
        data: {label: 'In View'},
      },
      {
        id: 'selected-far',
        position: {x: 8000, y: 8000},
        width: 150,
        height: 50,
        selected: true,
        data: {label: 'Selected'},
      },
      {
        id: 'dragged-far',
        position: {x: 8500, y: 8000},
        width: 150,
        height: 50,
        data: {label: 'Dragged'},
      },
      {
        id: 'edited-far',
        position: {x: 9000, y: 8000},
        width: 150,
        height: 50,
        data: {label: 'Edited'},
      },
      {
        id: 'conn-far',
        position: {x: 9500, y: 8000},
        width: 150,
        height: 50,
        data: {label: 'Connecting'},
      },
      {
        id: 'plain-far',
        position: {x: 10000, y: 8000},
        width: 150,
        height: 50,
        data: {label: 'Plain Far'},
      },
    ];

    (flow as any)._draggingNodeIds.add('dragged-far');
    (flow as any)._editingNodeId = 'edited-far';
    (flow as any)._state.connectionInProgress.set({
      inProgress: true,
      from: {x: 9500, y: 8000},
      to: {x: 9600, y: 8050},
      fromPosition: 'right',
      toPosition: 'left',
      fromNode: {id: 'conn-far'},
      toNode: null,
    });
    flow.requestUpdate();
    await flow.updateComplete;

    const mountedIds = new Set(
      Array.from(
        flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
      ).map((el) => el.dataset.id!),
    );
    expect(mountedIds.has('in-view')).toBe(true);
    expect(mountedIds.has('selected-far')).toBe(true);
    expect(mountedIds.has('dragged-far')).toBe(true);
    expect(mountedIds.has('edited-far')).toBe(true);
    expect(mountedIds.has('conn-far')).toBe(true);
    expect(mountedIds.has('plain-far')).toBe(false);

    // During _isMeasuring, all nodes mount including plain-far
    (flow as any)._isMeasuring = true;
    await flow.updateComplete;
    const measuringIds = new Set(
      Array.from(
        flow.shadowRoot!.querySelectorAll<HTMLElement>('.xyflow__node'),
      ).map((el) => el.dataset.id!),
    );
    expect(measuringIds.has('plain-far')).toBe(true);
    expect(measuringIds.size).toBe(6);

    // Clean up measuring state before teardown
    (flow as any)._isMeasuring = false;
  });

  test('falls back safely without culling when container has zero width or height', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow only-render-visible-elements></lit-flow>
    `);
    mockViewportSize(flow, 0, 0);

    const {nodes} = createGridGraph(10, 5);
    flow.nodes = nodes;
    await flow.updateComplete;

    expect(flow.shadowRoot!.querySelectorAll('.xyflow__node').length).toBe(50);
  });

  test('keeps fitView, getNodesBounds, minimap, and undo/redo backed by the full graph', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow
        only-render-visible-elements
        show-minimap
        viewport-padding="100"
      ></lit-flow>
    `);
    mockViewportSize(flow, 1280, 800);

    const {nodes, edges} = createGridGraph(25, 20);
    flow.nodes = nodes;
    flow.edges = edges;
    await flow.updateComplete;

    // Verify culling is active
    expect(
      flow.shadowRoot!.querySelectorAll('.xyflow__node').length,
    ).toBeLessThan(100);

    // getNodesBounds operates on all 500 nodes
    const bounds = flow.getNodesBounds(flow.nodes);
    expect(bounds.x).toBe(0);
    expect(bounds.y).toBe(0);
    expect(bounds.width).toBe(24 * 260 + 150);
    expect(bounds.height).toBe(19 * 160 + 50);

    // Minimap receives the full 500-node nodeLookup
    const minimap = flow.shadowRoot!.querySelector('lit-minimap') as any;
    expect(minimap).toBeTruthy();
    expect(minimap.nodeLookup.size).toBe(500);

    // Undo / redo snapshots retain all 500 nodes while culling is active
    (flow as any)._pushHistorySnapshot();
    flow.edges = flow.edges.filter(
      (e) => e.source !== 'n-499' && e.target !== 'n-499',
    );
    flow.nodes = flow.nodes.slice(0, 499);
    await flow.updateComplete;
    expect(flow.nodes.length).toBe(499);
    flow.undo();
    await flow.updateComplete;
    expect(flow.nodes.length).toBe(500);

    // fitView computes viewport across all 500 nodes (zooms out below 1)
    await flow.fitView({duration: 0});
    expect(flow.viewport.zoom).toBeLessThan(0.5);
  });
});
