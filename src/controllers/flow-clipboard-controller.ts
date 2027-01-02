import type {ReactiveController} from 'lit';
import {snapPosition, type EdgeBase, type XYPosition} from '@xyflow/system';
import type {EdgeChange, NodeChange} from '../changes';
import type {LitFlow, LitFlowNode} from '../lit-flow';
import type {FlowHistoryController} from './flow-history-controller';

export interface FlowClipboardData {
  nodes: LitFlowNode[];
  edges: EdgeBase[];
}

export interface FlowClipboardPasteOptions {
  /** Explicit per-paste offset override. */
  offset?: XYPosition;
  /** Optional absolute top-left anchor position for pasted nodes. */
  position?: XYPosition;
}

export interface FlowClipboardOptions {
  /** Optional history controller to wrap cut, paste, and duplicate into a single atomic entry. */
  history?: FlowHistoryController;
  /** Default incremental offset applied on each paste/duplicate. Defaults to `{x: 24, y: 24}`. */
  offset?: XYPosition;
  /** Optional custom ID generator for cloned nodes and edges. */
  idGenerator?: (
    item: LitFlowNode | EdgeBase,
    existingIds: ReadonlySet<string>,
  ) => string;
  /** Optional serializer hook for clipboard data. */
  serialize?: (data: FlowClipboardData) => string;
  /** Optional deserializer hook for clipboard data. */
  deserialize?: (raw: string) => FlowClipboardData;
  /** Whether to bind Cmd/Ctrl+C, Cmd/Ctrl+X, Cmd/Ctrl+V, and Cmd/Ctrl+D shortcuts. Defaults to true. */
  enableShortcuts?: boolean;
}

function isEditableEventTarget(e: Event): boolean {
  const activeEl =
    (e.composedPath?.()[0] as HTMLElement | undefined) ||
    (e.target as HTMLElement | null);
  return (
    activeEl instanceof HTMLInputElement ||
    activeEl instanceof HTMLTextAreaElement ||
    activeEl instanceof HTMLSelectElement ||
    !!activeEl?.isContentEditable ||
    activeEl?.getAttribute?.('contenteditable') === 'true' ||
    activeEl?.getAttribute?.('contenteditable') === ''
  );
}

function deepClone<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}

function stripTransientNodeFlags(node: LitFlowNode): LitFlowNode {
  const clone = {...node};
  delete clone.dragging;
  delete (clone as Record<string, unknown>).resizing;
  return clone;
}

function generateUniqueId(baseId: string, existingIds: Set<string>): string {
  let candidate = `${baseId}-copy`;
  if (!existingIds.has(candidate)) {
    existingIds.add(candidate);
    return candidate;
  }
  let counter = 2;
  while (existingIds.has(`${baseId}-copy-${counter}`)) {
    counter++;
  }
  candidate = `${baseId}-copy-${counter}`;
  existingIds.add(candidate);
  return candidate;
}

/**
 * Opt-in Lit ReactiveController that adds in-memory copy, cut, paste, and
 * duplicate workflows with internal-edge remapping, collision-free IDs,
 * incremental positioning, and keyboard shortcuts to a `<lit-flow>` host.
 */
export class FlowClipboardController implements ReactiveController {
  private readonly _host: LitFlow;
  private readonly _history?: FlowHistoryController;
  private readonly _offset: XYPosition;
  private readonly _idGenerator?: FlowClipboardOptions['idGenerator'];
  private readonly _serialize?: FlowClipboardOptions['serialize'];
  private readonly _deserialize?: FlowClipboardOptions['deserialize'];
  private readonly _enableShortcuts: boolean;

  private _buffer: FlowClipboardData | null = null;
  private _serialized: string | null = null;
  private _pasteCount = 0;
  private _isConnected = false;

  private readonly _boundOnKeyDown = (e: KeyboardEvent) => this._onKeyDown(e);

  constructor(host: LitFlow, options: FlowClipboardOptions = {}) {
    this._host = host;
    this._history = options.history;
    this._offset = options.offset ? {...options.offset} : {x: 24, y: 24};
    this._idGenerator = options.idGenerator;
    this._serialize = options.serialize;
    this._deserialize = options.deserialize;
    this._enableShortcuts = options.enableShortcuts ?? true;
    this._host.addController(this);
  }

  hostConnected(): void {
    if (this._isConnected) return;
    this._isConnected = true;
    this._host.addEventListener('keydown', this._boundOnKeyDown, {
      capture: true,
    });
  }

  hostDisconnected(): void {
    if (!this._isConnected) return;
    this._isConnected = false;
    this._host.removeEventListener('keydown', this._boundOnKeyDown, {
      capture: true,
    });
  }

  /**
   * Returns true when the clipboard contains no copied nodes.
   */
  isEmpty(): boolean {
    if (this._serialized !== null && this._deserialize) {
      return false;
    }
    return !this._buffer || this._buffer.nodes.length === 0;
  }

  /**
   * Clears the clipboard contents and resets the incremental paste counter.
   */
  clear(): void {
    const wasEmpty = this.isEmpty();
    this._buffer = null;
    this._serialized = null;
    this._pasteCount = 0;
    if (!wasEmpty) {
      this._emitClipboardChange();
    }
  }

  /**
   * Copies all selected non-hidden nodes and any edges whose source and target
   * both belong to the selected node set.
   */
  copy(): FlowClipboardData | null {
    const selection = this._captureSelection();
    if (!selection) return null;

    this._pasteCount = 0;
    if (this._serialize) {
      this._serialized = this._serialize(deepClone(selection));
      this._buffer = deepClone(selection);
    } else {
      this._serialized = null;
      this._buffer = deepClone(selection);
    }
    this._emitClipboardChange();
    return deepClone(selection);
  }

  /**
   * Copies the current selection and removes the selected nodes and their
   * connected edges as a single atomic operation.
   */
  cut(): FlowClipboardData | null {
    const copied = this.copy();
    if (!copied) return null;

    const removeNodeIds = new Set(copied.nodes.map((n) => n.id));
    const currentNodes = this._host.nodes as LitFlowNode[];
    const currentEdges = this._host.edges as EdgeBase[];

    const removeEdgeIds = new Set<string>();
    for (const edge of currentEdges) {
      if (
        removeNodeIds.has(edge.source) ||
        removeNodeIds.has(edge.target) ||
        edge.selected
      ) {
        removeEdgeIds.add(edge.id);
      }
    }

    const nodeChanges: NodeChange[] = Array.from(removeNodeIds).map((id) => ({
      id,
      type: 'remove',
    }));
    const edgeChanges: EdgeChange[] = Array.from(removeEdgeIds).map((id) => ({
      id,
      type: 'remove',
    }));

    this._runAtomic(() => {
      this._host.nodes = currentNodes.filter((n) => !removeNodeIds.has(n.id));
      this._host.edges = currentEdges.filter((e) => !removeEdgeIds.has(e.id));
    }, 'Cut selection');

    this._emitChanges('nodes-change', nodeChanges);
    this._emitChanges('edges-change', edgeChanges);
    this._emitSelectionChange();
    return copied;
  }

  /**
   * Pastes the clipboard contents onto the canvas with unique IDs, remapped
   * internal edges, incremental offsets, and exclusive selection of the new elements.
   */
  paste(options?: FlowClipboardPasteOptions): FlowClipboardData {
    const data = this._readBuffer();
    if (!data || data.nodes.length === 0) {
      return {nodes: [], edges: []};
    }

    this._pasteCount++;
    return this._insertClones(data, this._pasteCount, options, 'Paste');
  }

  /**
   * Duplicates the current selection immediately without overwriting clipboard contents.
   */
  duplicate(options?: FlowClipboardPasteOptions): FlowClipboardData {
    const selection = this._captureSelection();
    if (!selection) {
      return {nodes: [], edges: []};
    }
    return this._insertClones(selection, 1, options, 'Duplicate');
  }

  private _captureSelection(): FlowClipboardData | null {
    const selectedNodes = (this._host.nodes as LitFlowNode[]).filter(
      (n) => n.selected && !n.hidden,
    );
    if (selectedNodes.length === 0) return null;

    const selectedIds = new Set(selectedNodes.map((n) => n.id));
    const internalEdges = (this._host.edges as EdgeBase[]).filter(
      (e) =>
        !e.hidden && selectedIds.has(e.source) && selectedIds.has(e.target),
    );

    return {
      nodes: deepClone(selectedNodes).map(stripTransientNodeFlags),
      edges: deepClone(internalEdges),
    };
  }

  private _readBuffer(): FlowClipboardData | null {
    if (this._serialized !== null && this._deserialize) {
      const deserialized = this._deserialize(this._serialized);
      return deepClone(deserialized);
    }
    return this._buffer ? deepClone(this._buffer) : null;
  }

  private _insertClones(
    data: FlowClipboardData,
    multiplier: number,
    options: FlowClipboardPasteOptions | undefined,
    label: string,
  ): FlowClipboardData {
    const currentNodes = this._host.nodes as LitFlowNode[];
    const currentEdges = this._host.edges as EdgeBase[];

    const existingNodeIds = new Set(currentNodes.map((n) => n.id));
    const existingEdgeIds = new Set(currentEdges.map((e) => e.id));

    let dx: number;
    let dy: number;
    if (options?.position) {
      let minX = Infinity;
      let minY = Infinity;
      for (const node of data.nodes) {
        const x = node.position?.x ?? 0;
        const y = node.position?.y ?? 0;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
      }
      dx = options.position.x - (Number.isFinite(minX) ? minX : 0);
      dy = options.position.y - (Number.isFinite(minY) ? minY : 0);
    } else {
      const step = options?.offset ?? this._offset;
      dx = step.x * multiplier;
      dy = step.y * multiplier;
    }

    const idMap = new Map<string, string>();
    for (const node of data.nodes) {
      const nextId = this._allocateId(node, existingNodeIds);
      idMap.set(node.id, nextId);
    }

    const newNodes: LitFlowNode[] = data.nodes.map((node) => {
      const nextId = idMap.get(node.id)!;
      const rawPos: XYPosition = {
        x: (node.position?.x ?? 0) + dx,
        y: (node.position?.y ?? 0) + dy,
      };
      const position = this._host.snapToGrid
        ? snapPosition(rawPos, this._host.snapGrid)
        : rawPos;
      const nextNode: LitFlowNode = {
        ...stripTransientNodeFlags(deepClone(node)),
        id: nextId,
        position,
        selected: true,
      };
      if (node.parentId && idMap.has(node.parentId)) {
        nextNode.parentId = idMap.get(node.parentId);
      }
      return nextNode;
    });

    const newEdges: EdgeBase[] = data.edges
      .filter((edge) => idMap.has(edge.source) && idMap.has(edge.target))
      .map((edge) => {
        const nextSource = idMap.get(edge.source)!;
        const nextTarget = idMap.get(edge.target)!;
        const nextId = this._allocateId(edge, existingEdgeIds);
        return {
          ...deepClone(edge),
          id: nextId,
          source: nextSource,
          target: nextTarget,
          selected: true,
        };
      });

    const nodeChanges: NodeChange[] = [];
    const deselectedNodes = currentNodes.map((n) => {
      if (n.selected) {
        nodeChanges.push({id: n.id, type: 'select', selected: false});
        return {...n, selected: false};
      }
      return n;
    });
    for (const node of newNodes) {
      nodeChanges.push({type: 'add', item: node});
    }

    const edgeChanges: EdgeChange[] = [];
    const deselectedEdges = currentEdges.map((e) => {
      if (e.selected) {
        edgeChanges.push({id: e.id, type: 'select', selected: false});
        return {...e, selected: false};
      }
      return e;
    });
    for (const edge of newEdges) {
      edgeChanges.push({type: 'add', item: edge});
    }

    this._runAtomic(() => {
      this._host.nodes = [...deselectedNodes, ...newNodes];
      this._host.edges = [...deselectedEdges, ...newEdges];
    }, label);

    this._emitChanges('nodes-change', nodeChanges);
    this._emitChanges('edges-change', edgeChanges);
    this._emitSelectionChange();

    return {
      nodes: deepClone(newNodes),
      edges: deepClone(newEdges),
    };
  }

  private _allocateId(
    item: LitFlowNode | EdgeBase,
    existingIds: Set<string>,
  ): string {
    if (this._idGenerator) {
      let generated = this._idGenerator(item, existingIds);
      if (existingIds.has(generated)) {
        generated = generateUniqueId(generated, existingIds);
      } else {
        existingIds.add(generated);
      }
      return generated;
    }
    return generateUniqueId(item.id, existingIds);
  }

  private _runAtomic(fn: () => void, label: string): void {
    if (this._history) {
      this._history.batch(fn, label);
    } else {
      fn();
    }
  }

  private _emitChanges(
    eventName: 'nodes-change' | 'edges-change',
    changes: NodeChange[] | EdgeChange[],
  ): void {
    if (changes.length === 0) return;
    this._host.dispatchEvent(
      new CustomEvent(eventName, {
        detail: {changes},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _emitClipboardChange(): void {
    this._host.dispatchEvent(
      new CustomEvent('clipboard-change', {
        detail: {
          isEmpty: this.isEmpty(),
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _emitSelectionChange(): void {
    const selectedNodes = (this._host.nodes as LitFlowNode[]).filter(
      (n) => n.selected,
    );
    const selectedEdges = (this._host.edges as EdgeBase[]).filter(
      (e) => e.selected,
    );
    this._host.dispatchEvent(
      new CustomEvent('selection-change', {
        detail: {
          nodes: selectedNodes,
          edges: selectedEdges,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onKeyDown(e: KeyboardEvent): void {
    if (!this._enableShortcuts) return;
    if (isEditableEventTarget(e)) return;

    const hasMod = e.metaKey || e.ctrlKey;
    if (!hasMod || e.altKey || e.shiftKey) return;

    const lowerKey = e.key.toLowerCase();
    if (lowerKey === 'c') {
      const hasSelectedNodes = (this._host.nodes as LitFlowNode[]).some(
        (n) => n.selected && !n.hidden,
      );
      if (hasSelectedNodes) {
        e.preventDefault();
        this.copy();
      }
      return;
    }

    if (lowerKey === 'x') {
      const hasSelectedNodes = (this._host.nodes as LitFlowNode[]).some(
        (n) => n.selected && !n.hidden,
      );
      if (hasSelectedNodes) {
        e.preventDefault();
        this.cut();
      }
      return;
    }

    if (lowerKey === 'v') {
      if (!this.isEmpty()) {
        e.preventDefault();
        this.paste();
      }
      return;
    }

    if (lowerKey === 'd') {
      e.preventDefault();
      this.duplicate();
    }
  }
}
