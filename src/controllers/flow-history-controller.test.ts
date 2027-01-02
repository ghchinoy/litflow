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

  test('records a single undo entry when deleting a node with connected edges', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, data: {label: 'A'}, selected: true},
      {id: '2', position: {x: 200, y: 0}, data: {label: 'B'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    expect(history.undoCount).toBe(0);

    await flow.deleteElements({nodes: [{id: '1'}]});
    expect(flow.nodes.map((n) => n.id)).toEqual(['2']);
    expect(flow.edges).toHaveLength(0);
    expect(history.undoCount).toBe(1);

    // Single undo restores both the deleted node and its connected edge
    expect(history.undo()).toBe(true);
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
    expect(flow.edges.map((e) => e.id)).toEqual(['e1-2']);
    expect(history.canUndo).toBe(false);
  });

  test('pause() and resume() defer recording until checkpoint()', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [{id: '1', position: {x: 0, y: 0}, data: {label: 'Start'}}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);

    history.pause();
    expect(history.paused).toBe(true);
    for (const label of ['S', 'St', 'Ste', 'Step', 'Step 1']) {
      flow.nodes = flow.nodes.map((n) =>
        n.id === '1' ? {...n, data: {...n.data, label}} : n,
      );
    }
    expect(history.undoCount).toBe(0);

    history.resume();
    expect(history.paused).toBe(false);
    history.checkpoint('Edit node label');
    expect(history.undoCount).toBe(1);

    expect(history.undo()).toBe(true);
    expect(flow.nodes[0].data.label).toBe('Start');
  });
});
