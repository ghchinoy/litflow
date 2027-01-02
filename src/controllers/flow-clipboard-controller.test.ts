import {describe, test, expect, beforeAll, afterEach} from 'vitest';
import {html, render} from 'lit';
import {LitFlow} from '../lit-flow';
import {FlowHistoryController} from './flow-history-controller';
import {FlowClipboardController} from './flow-clipboard-controller';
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
  while (containers.length > 0) {
    containers.pop()?.remove();
  }
});

describe('FlowClipboardController', () => {
  test('copies selected nodes and only internal edges, remapping IDs and selecting clones on paste', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 10, y: 20}, selected: true, data: {label: 'One'}},
      {
        id: '2',
        position: {x: 110, y: 20},
        selected: true,
        data: {label: 'Two'},
      },
      {
        id: '3',
        position: {x: 210, y: 20},
        selected: false,
        data: {label: 'Three'},
      },
    ];
    flow.edges = [
      {id: 'e1-2', source: '1', target: '2'},
      {id: 'e2-3', source: '2', target: '3'},
    ];
    await flow.updateComplete;

    const clipboard = new FlowClipboardController(flow, {
      offset: {x: 30, y: 20},
    });
    expect(clipboard.isEmpty()).toBe(true);

    const copied = clipboard.copy();
    expect(copied).not.toBeNull();
    expect(copied!.nodes.map((n) => n.id)).toEqual(['1', '2']);
    expect(copied!.edges.map((e) => e.id)).toEqual(['e1-2']);
    expect(clipboard.isEmpty()).toBe(false);

    // First paste
    const pasted1 = clipboard.paste();
    expect(pasted1.nodes).toHaveLength(2);
    expect(pasted1.edges).toHaveLength(1);
    expect(flow.nodes).toHaveLength(5);
    expect(flow.edges).toHaveLength(3);

    // IDs must be unique and edge endpoints remapped to new node IDs
    const [p1n1, p1n2] = pasted1.nodes;
    expect(p1n1.id).not.toBe('1');
    expect(p1n2.id).not.toBe('2');
    expect(pasted1.edges[0].source).toBe(p1n1.id);
    expect(pasted1.edges[0].target).toBe(p1n2.id);

    // Offset applied on first paste
    expect(p1n1.position).toEqual({x: 40, y: 40});
    expect(p1n2.position).toEqual({x: 140, y: 40});

    // Only newly pasted elements are selected
    const selectedNodeIds = flow.nodes
      .filter((n) => n.selected)
      .map((n) => n.id);
    expect(selectedNodeIds).toEqual([p1n1.id, p1n2.id]);
    const selectedEdgeIds = flow.edges
      .filter((e) => e.selected)
      .map((e) => e.id);
    expect(selectedEdgeIds).toEqual([pasted1.edges[0].id]);

    // Second paste increments offset and avoids ID collisions
    const pasted2 = clipboard.paste();
    expect(pasted2.nodes[0].id).not.toBe(p1n1.id);
    expect(pasted2.nodes[0].position).toEqual({x: 70, y: 60});
    expect(pasted2.nodes[1].position).toEqual({x: 170, y: 60});

    // Clear empties clipboard
    clipboard.clear();
    expect(clipboard.isEmpty()).toBe(true);
    expect(clipboard.paste()).toEqual({nodes: [], edges: []});
  });

  test('respects snapToGrid and snapGrid when pasting', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.snapToGrid = true;
    flow.snapGrid = [20, 20];
    flow.nodes = [
      {id: 'a', position: {x: 10, y: 10}, selected: true, data: {label: 'A'}},
    ];
    await flow.updateComplete;

    const clipboard = new FlowClipboardController(flow, {
      offset: {x: 15, y: 15},
    });
    clipboard.copy();
    const pasted = clipboard.paste();
    // 10 + 15 = 25 -> snapped to 20 grid = 20
    expect(pasted.nodes[0].position).toEqual({x: 20, y: 20});
  });

  test('cut, paste, and duplicate record a single atomic history entry when paired with FlowHistoryController', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: true, data: {label: 'One'}},
      {id: '2', position: {x: 100, y: 0}, selected: true, data: {label: 'Two'}},
    ];
    flow.edges = [{id: 'e1-2', source: '1', target: '2'}];
    await flow.updateComplete;

    const history = new FlowHistoryController(flow);
    const clipboard = new FlowClipboardController(flow, {
      history,
      offset: {x: 25, y: 25},
    });

    // Duplicate -> 1 history entry
    const dup = clipboard.duplicate();
    expect(dup.nodes).toHaveLength(2);
    expect(dup.edges).toHaveLength(1);
    expect(flow.nodes).toHaveLength(4);
    expect(flow.edges).toHaveLength(2);
    expect(history.undoCount).toBe(1);

    // Undo duplicate in one step
    history.undo();
    expect(flow.nodes).toHaveLength(2);
    expect(flow.edges).toHaveLength(1);

    // Select nodes and cut -> 1 history entry
    flow.selectAll();
    const cut = clipboard.cut();
    expect(cut?.nodes).toHaveLength(2);
    expect(flow.nodes).toHaveLength(0);
    expect(flow.edges).toHaveLength(0);
    expect(history.undoCount).toBe(1);

    // Paste -> 1 history entry
    const pasted = clipboard.paste();
    expect(pasted.nodes).toHaveLength(2);
    expect(pasted.edges).toHaveLength(1);
    expect(history.undoCount).toBe(2);

    // Undo paste -> back to empty
    history.undo();
    expect(flow.nodes).toHaveLength(0);
    // Undo cut -> back to original 2 nodes + 1 edge
    history.undo();
    expect(flow.nodes.map((n) => n.id)).toEqual(['1', '2']);
    expect(flow.edges.map((e) => e.id)).toEqual(['e1-2']);
  });

  test('supports custom serialize/deserialize hooks and keyboard shortcuts with focus guard', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodes = [
      {id: '1', position: {x: 0, y: 0}, selected: true, data: {label: 'One'}},
    ];
    await flow.updateComplete;

    let serializeCalls = 0;
    let deserializeCalls = 0;
    const clipboard = new FlowClipboardController(flow, {
      serialize: (data) => {
        serializeCalls++;
        return JSON.stringify(data);
      },
      deserialize: (raw) => {
        deserializeCalls++;
        return JSON.parse(raw);
      },
    });

    const renderer = flow.shadowRoot!.querySelector(
      '.xyflow__renderer',
    ) as HTMLElement;

    // Input inside shadow DOM must ignore Cmd/Ctrl+D
    const input = document.createElement('input');
    renderer.appendChild(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'd',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes).toHaveLength(1);
    input.remove();

    // Ctrl+C then Ctrl+V
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'c',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(serializeCalls).toBe(1);
    expect(clipboard.isEmpty()).toBe(false);

    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'v',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(deserializeCalls).toBe(1);
    expect(flow.nodes).toHaveLength(2);

    // Ctrl+D duplicates current selection
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'd',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes).toHaveLength(3);

    // Disconnect detaches listeners
    flow.remove();
    renderer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'd',
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(flow.nodes).toHaveLength(3);
  });
});
