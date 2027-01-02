import {describe, test, expect, beforeAll, afterEach, vi} from 'vitest';
import {html, render} from 'lit';
import {LitFlow} from '../lit-flow';
import {
  FlowHistoryController,
  type FlowHistoryChangeDetail,
} from './flow-history-controller';
import '../lit-flow';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const containers: HTMLElement[] = [];

async function fixture<T extends HTMLElement>(
  template: ReturnType<typeof html>,
): Promise<T> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  render(template, container);
  const el = container.firstElementChild as T;
  if ('updateComplete' in el) {
    await (el as unknown as {updateComplete: Promise<boolean>}).updateComplete;
  }
  return el;
}

afterEach(() => {
  vi.useRealTimers();
  while (containers.length > 0) {
    containers.pop()?.remove();
  }
});

describe('FlowHistoryController', () => {
  test('supports undo, redo, counts, and history-change events', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [{id: '1', position: {x: 10, y: 20}, data: {label: 'One'}}];
    flow.edges = [];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(history.undoCount).toBe(0);
    expect(history.redoCount).toBe(0);
    expect(history.maxStackSize).toBe(100);

    const events: FlowHistoryChangeDetail[] = [];
    flow.addEventListener('history-change', (e) => {
      events.push((e as CustomEvent<FlowHistoryChangeDetail>).detail);
    });

    // Add a second node
    flow.nodes = [
      ...flow.nodes,
      {id: '2', position: {x: 200, y: 40}, data: {label: 'Two'}},
    ];
    expect(history.canUndo).toBe(true);
    expect(history.undoCount).toBe(1);
    expect(history.canRedo).toBe(false);
    expect(events[events.length - 1]).toMatchObject({
      canUndo: true,
      canRedo: false,
      undoCount: 1,
      redoCount: 0,
    });

    // Undo restores 1 node
    expect(history.undo()).toBe(true);
    expect(flow.nodes.map((n) => n.id)).toEqual(['1']);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(true);
    expect(history.undoCount).toBe(0);
    expect(history.redoCount).toBe(1);

    // Undo when empty returns false
    expect(history.undo()).toBe(false);

    // Redo restores 2 nodes
    expect(history.redo()).toBe(true);
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);

    // Redo when empty returns false
    expect(history.redo()).toBe(false);

    // Clear resets stacks
    history.clear();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(history.undoCount).toBe(0);
    expect(history.redoCount).toBe(0);
  });

  test('clamps stack size to maxStackSize', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [{id: '0', position: {x: 0, y: 0}, data: {label: '0'}}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow, {maxStackSize: 3});
    expect(history.maxStackSize).toBe(3);

    for (let i = 1; i <= 5; i++) {
      flow.nodes = [
        ...flow.nodes,
        {id: `${i}`, position: {x: i * 50, y: 0}, data: {label: `${i}`}},
      ];
    }

    expect(history.undoCount).toBe(3);
    expect(history.undo()).toBe(true);
    expect(history.undo()).toBe(true);
    expect(history.undo()).toBe(true);
    expect(history.undo()).toBe(false);
    expect(flow.nodes.map((n) => n.id)).toEqual(['0', '1', '2']);
  });

  test('groups multiple mutations in batch() into a single undo entry', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
      {id: '2', position: {x: 100, y: 0}, data: {label: 'Two'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);

    const result = history.batch(() => {
      flow.nodes = [];
      flow.edges = [];
      return 'cleared';
    }, 'Clear graph');

    expect(result).toBe('cleared');
    expect(history.undoCount).toBe(1);
    expect(flow.nodes).toHaveLength(0);
    expect(flow.edges).toHaveLength(0);

    expect(history.undo()).toBe(true);
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
    expect(flow.edges.map((e) => e.id)).toEqual(['e1-2']);
    expect(history.undoCount).toBe(0);
  });

  test('ignores selection-only updates and strips transient dragging/resizing flags', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 10, y: 20}, data: {label: 'One'}},
      {id: '2', position: {x: 120, y: 20}, data: {label: 'Two'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);

    // Selecting nodes and edges must NOT push history
    flow.selectAll();
    expect(history.canUndo).toBe(false);
    expect(history.undoCount).toBe(0);

    // Deselecting must NOT push history
    flow.nodes = flow.nodes.map((n) => ({...n, selected: false}));
    flow.edges = flow.edges.map((e) => ({...e, selected: false}));
    expect(history.canUndo).toBe(false);

    // Transient dragging/resizing flags are stripped from snapshots
    flow.nodes = [
      {
        id: '1',
        position: {x: 50, y: 60},
        dragging: true,
        resizing: true,
        data: {label: 'Moved'},
      } as unknown as (typeof flow.nodes)[number],
      flow.nodes[1],
    ];
    expect(history.undoCount).toBe(1);

    // Mutate position in place on host node to verify deep cloning
    flow.nodes[0].position.x = 999;

    history.undo();
    expect(flow.nodes[0].position).toEqual({x: 10, y: 20});
    expect(flow.nodes[0].dragging).toBeUndefined();

    history.redo();
    expect(flow.nodes[0].position).toEqual({x: 50, y: 60});
    expect(flow.nodes[0].dragging).toBeUndefined();
    expect(
      (flow.nodes[0] as unknown as Record<string, unknown>).resizing,
    ).toBeUndefined();
  });

  test('coalesces drag updates between node-drag-start and node-drag-stop into one undo entry', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [{id: '1', position: {x: 10, y: 20}, data: {label: 'One'}}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);

    flow.dispatchEvent(
      new CustomEvent('node-drag-start', {
        detail: {node: flow.nodes[0], nodes: flow.nodes},
        bubbles: true,
        composed: true,
      }),
    );

    // Simulate multiple drag frames mutating position in place + change events
    for (let step = 1; step <= 5; step++) {
      flow.nodes[0].position.x = 10 + step * 10;
      flow.nodes[0].position.y = 20 + step * 5;
      flow.dispatchEvent(
        new CustomEvent('change', {
          detail: {nodes: flow.nodes, edges: flow.edges},
          bubbles: true,
          composed: true,
        }),
      );
    }

    // Still 0 entries until drag stops
    expect(history.undoCount).toBe(0);

    flow.dispatchEvent(
      new CustomEvent('node-drag-stop', {
        detail: {node: flow.nodes[0], nodes: flow.nodes},
        bubbles: true,
        composed: true,
      }),
    );

    expect(history.undoCount).toBe(1);
    expect(flow.nodes[0].position).toEqual({x: 60, y: 45});

    history.undo();
    expect(flow.nodes[0].position).toEqual({x: 10, y: 20});
    expect(history.canUndo).toBe(false);
  });

  test('debounces consecutive arrow-key nudges into a single undo entry', async () => {
    vi.useFakeTimers();
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 10, y: 20}, selected: true, data: {label: 'One'}},
    ];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow, {nudgeDebounceMs: 200});
    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    for (let i = 0; i < 4; i++) {
      renderer.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'ArrowRight',
          bubbles: true,
          composed: true,
        }),
      );
      vi.advanceTimersByTime(50);
    }

    expect(flow.nodes[0].position.x).toBe(14);
    expect(history.undoCount).toBe(0);

    vi.advanceTimersByTime(250);
    expect(history.undoCount).toBe(1);

    history.undo();
    expect(flow.nodes[0].position.x).toBe(10);
  });

  test('handles Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y shortcuts and ignores editable targets', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'A'}}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    flow.nodes = [
      ...flow.nodes,
      {id: '2', position: {x: 100, y: 0}, data: {label: 'B'}},
    ];
    expect(history.undoCount).toBe(1);

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    // Focus guard: input inside shadow DOM must be ignored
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
    expect(flow.nodes).toHaveLength(2);
    input.remove();

    // Ctrl+Z undoes
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes.map((n) => n.id)).toEqual(['1']);

    // Ctrl+Shift+Z redoes
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);

    // Cmd+Z undoes and Ctrl+Y redoes
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        metaKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes.map((n) => n.id)).toEqual(['1']);

    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'y',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
  });

  test('detaches listeners on hostDisconnected()', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'A'}}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    flow.remove();

    // Mutations after disconnect must not be recorded
    flow.nodes = [
      ...flow.nodes,
      {id: '2', position: {x: 50, y: 50}, data: {label: 'B'}},
    ];
    expect(history.undoCount).toBe(0);
  });

  test('coalesces multiple _applyResizerChange frames followed by _finishResizerChange into 1 undo entry and restores pre-resize dimensions', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        width: 160,
        height: 60,
        style: {width: '160px', height: '60px'},
        data: {label: 'Resizable'},
      },
      {
        id: '2',
        position: {x: 300, y: 20},
        data: {label: 'Other'},
      },
    ];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    const resizeStartSpy = vi.fn();
    const resizeEndSpy = vi.fn();
    flow.addEventListener('node-resize-start', resizeStartSpy);
    flow.addEventListener('node-resize-end', resizeEndSpy);

    for (let frame = 1; frame <= 10; frame++) {
      flow._applyResizerChange(
        '1',
        {width: 160 + frame * 10, height: 60 + frame * 5},
        [],
      );
    }

    // Only one node-resize-start dispatched and zero undo entries mid-resize
    expect(resizeStartSpy).toHaveBeenCalledTimes(1);
    expect(history.undoCount).toBe(0);

    flow._finishResizerChange('1', {
      x: 10,
      y: 20,
      width: 260,
      height: 110,
    });

    expect(resizeEndSpy).toHaveBeenCalledTimes(1);
    expect(history.undoCount).toBe(1);
    expect(flow.nodes[0].width).toBe(260);
    expect(flow.nodes[0].height).toBe(110);

    // Single undo restores pre-resize dimensions
    expect(history.undo()).toBe(true);
    expect(flow.nodes[0].width).toBe(160);
    expect(flow.nodes[0].height).toBe(60);
    expect(flow.nodes[0].style).toEqual({width: '160px', height: '60px'});
    expect(history.canUndo).toBe(false);

    // Redo restores final resized dimensions
    expect(history.redo()).toBe(true);
    expect(flow.nodes[0].width).toBe(260);
    expect(flow.nodes[0].height).toBe(110);
  });

  test('coalesces pointer resize started via _onNodeResizeStart and preserves keyboard resize history', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        width: 150,
        height: 50,
        style: {width: '150px', height: '50px'},
        data: {label: 'Group'},
      },
    ];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    const resizeStartSpy = vi.fn();
    flow.addEventListener('node-resize-start', resizeStartSpy);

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

    // Event is stopped internally and re-dispatched once on host
    expect(resizeStartSpy).toHaveBeenCalledTimes(1);

    for (let step = 1; step <= 5; step++) {
      window.dispatchEvent(
        new MouseEvent('pointermove', {
          bubbles: true,
          clientX: 150 + step * 10,
          clientY: 50 + step * 10,
        }),
      );
    }
    expect(history.undoCount).toBe(0);

    window.dispatchEvent(new MouseEvent('pointerup', {bubbles: true}));
    expect(history.undoCount).toBe(1);
    expect(flow.nodes[0].width).toBe(200);
    expect(flow.nodes[0].height).toBe(100);

    // Keyboard resize step still records its own history entry
    nodesLayer.dispatchEvent(
      new CustomEvent('node-resize-step', {
        detail: {nodeId: '1', dw: 20, dh: 10},
        bubbles: true,
        composed: true,
      }),
    );
    expect(history.undoCount).toBe(2);
    expect(flow.nodes[0].width).toBe(220);
    expect(flow.nodes[0].height).toBe(110);

    expect(history.undo()).toBe(true);
    expect(flow.nodes[0].width).toBe(200);
    expect(flow.nodes[0].height).toBe(100);

    expect(history.undo()).toBe(true);
    expect(flow.nodes[0].width).toBe(150);
    expect(flow.nodes[0].height).toBe(50);
  });

  test('resets resize suppression cleanly on clear() and hostDisconnected()', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 0, y: 0},
        width: 150,
        height: 50,
        data: {label: 'A'},
      },
    ];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);

    // Start resize without finishing, then call clear()
    flow._applyResizerChange('1', {width: 200, height: 80}, []);
    expect(history.undoCount).toBe(0);
    history.clear();

    // Subsequent normal change must NOT be stuck suppressed
    flow.nodes = [
      ...flow.nodes,
      {id: '2', position: {x: 100, y: 0}, data: {label: 'B'}},
    ];
    expect(history.undoCount).toBe(1);

    // Start another resize on node 2 without finishing, verify suppression, then disconnect and reconnect
    flow._applyResizerChange('2', {width: 240, height: 90}, []);
    expect(history.undoCount).toBe(1);
    history.hostDisconnected();
    history.hostConnected();

    flow.nodes = [
      ...flow.nodes,
      {id: '3', position: {x: 200, y: 0}, data: {label: 'C'}},
    ];
    expect(history.undoCount).toBe(2);
  });

  test('preserves mutation isolation for host nodes when structural sharing is active', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {
        id: '1',
        position: {x: 10, y: 20},
        data: {label: 'Node 1', nested: {count: 1}},
      },
      {
        id: '2',
        position: {x: 100, y: 200},
        data: {label: 'Node 2', nested: {count: 2}},
      },
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2', data: {weight: 5}}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);

    // Edit only node 1 so node 2 and edge e1-2 are structurally shared across snapshots
    flow.nodes = [
      {
        ...flow.nodes[0],
        position: {x: 50, y: 60},
        data: {label: 'Node 1 updated', nested: {count: 10}},
      },
      flow.nodes[1],
    ];
    expect(history.undoCount).toBe(1);

    // Verify structural sharing: unchanged node 2 and edge e1-2 share object references
    // between the saved undo entry and the current snapshot
    const internal = history as unknown as {
      _undoStack: Array<{nodes: unknown[]; edges: unknown[]}>;
      _currentSnapshot: {nodes: unknown[]; edges: unknown[]};
    };
    expect(internal._undoStack[0].nodes[1]).toBe(
      internal._currentSnapshot.nodes[1],
    );
    expect(internal._undoStack[0].edges).toBe(internal._currentSnapshot.edges);
    expect(internal._undoStack[0].nodes[0]).not.toBe(
      internal._currentSnapshot.nodes[0],
    );

    // Mutate BOTH the modified host node and the shared/unchanged host node & edge in place
    flow.nodes[0].position.x = 9999;
    (flow.nodes[0].data as {nested: {count: number}}).nested.count = 9999;
    flow.nodes[1].position.y = 8888;
    (flow.nodes[1].data as {nested: {count: number}}).nested.count = 8888;
    (flow.edges[0].data as {weight: number}).weight = 7777;

    // Undo must restore uncorrupted initial state
    expect(history.undo()).toBe(true);
    expect(flow.nodes[0].position).toEqual({x: 10, y: 20});
    expect((flow.nodes[0].data as {nested: {count: number}}).nested.count).toBe(
      1,
    );
    expect(flow.nodes[1].position).toEqual({x: 100, y: 200});
    expect((flow.nodes[1].data as {nested: {count: number}}).nested.count).toBe(
      2,
    );
    expect((flow.edges[0].data as {weight: number}).weight).toBe(5);

    // Mutate restored host nodes in place again before redo
    flow.nodes[1].position.x = 5555;

    // Redo must restore uncorrupted updated state
    expect(history.redo()).toBe(true);
    expect(flow.nodes[0].position).toEqual({x: 50, y: 60});
    expect((flow.nodes[0].data as {nested: {count: number}}).nested.count).toBe(
      10,
    );
    expect(flow.nodes[1].position).toEqual({x: 100, y: 200});
    expect((flow.nodes[1].data as {nested: {count: number}}).nested.count).toBe(
      2,
    );
    expect((flow.edges[0].data as {weight: number}).weight).toBe(5);
  });
});
