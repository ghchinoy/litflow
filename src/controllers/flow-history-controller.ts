import type {ReactiveController} from 'lit';
import type {EdgeBase} from '@xyflow/system';
import type {LitFlow, LitFlowNode} from '../lit-flow';

export interface FlowHistorySnapshot {
  nodes: LitFlowNode[];
  edges: EdgeBase[];
  label?: string;
}

export interface FlowHistoryOptions {
  /** Maximum number of undo/redo entries to retain. Defaults to 100. */
  maxStackSize?: number;
  /** Debounce duration in milliseconds for consecutive arrow-key nudges. Defaults to 300. */
  nudgeDebounceMs?: number;
  /** Whether to bind Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z / Ctrl+Y shortcuts. Defaults to true. */
  enableShortcuts?: boolean;
}

export interface FlowHistoryChangeDetail {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  label?: string;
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

function cloneNode(node: LitFlowNode): LitFlowNode {
  const cloned = deepClone(node);
  if ('dragging' in cloned) delete cloned.dragging;
  if ('resizing' in cloned) {
    delete (cloned as unknown as Record<string, unknown>).resizing;
  }
  return cloned;
}

function cloneSnapshot(
  nodes: LitFlowNode[],
  edges: EdgeBase[],
  label?: string,
): FlowHistorySnapshot {
  const clonedNodes = deepClone(nodes);
  for (let i = 0; i < clonedNodes.length; i++) {
    const node = clonedNodes[i];
    if ('dragging' in node) delete node.dragging;
    if ('resizing' in node) {
      delete (node as unknown as Record<string, unknown>).resizing;
    }
  }
  const clonedEdges = deepClone(edges);
  return label !== undefined
    ? {nodes: clonedNodes, edges: clonedEdges, label}
    : {nodes: clonedNodes, edges: clonedEdges};
}

function isIgnoredNodeKey(key: string): boolean {
  return (
    key === 'selected' ||
    key === 'dragging' ||
    key === 'resizing' ||
    key === 'measured'
  );
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') {
    return Number.isNaN(a) && Number.isNaN(b);
  }
  if (
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a === null ||
    b === null
  ) {
    return false;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (Array.isArray(b)) return false;

  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
    );
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return (
      a instanceof RegExp &&
      b instanceof RegExp &&
      a.source === b.source &&
      a.flags === b.flags
    );
  }

  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  let countA = 0;
  for (const key in objA) {
    if (!Object.hasOwn(objA, key)) continue;
    const valA = objA[key];
    if (valA === undefined) continue;
    countA++;
    if (!Object.hasOwn(objB, key)) return false;
    if (!deepEqual(valA, objB[key])) return false;
  }
  let countB = 0;
  for (const key in objB) {
    if (!Object.hasOwn(objB, key)) continue;
    if (objB[key] !== undefined) countB++;
  }
  return countA === countB;
}

function isNodeEqual(a: LitFlowNode, b: LitFlowNode): boolean {
  if (a === b) return true;
  if (a.id !== b.id) return false;
  const objA = a as unknown as Record<string, unknown>;
  const objB = b as unknown as Record<string, unknown>;
  let countA = 0;
  for (const key in objA) {
    if (!Object.hasOwn(objA, key)) continue;
    if (isIgnoredNodeKey(key)) continue;
    const valA = objA[key];
    if (valA === undefined) continue;
    countA++;
    if (!Object.hasOwn(objB, key)) return false;
    if (!deepEqual(valA, objB[key])) return false;
  }
  let countB = 0;
  for (const key in objB) {
    if (!Object.hasOwn(objB, key)) continue;
    if (isIgnoredNodeKey(key)) continue;
    if (objB[key] !== undefined) countB++;
  }
  return countA === countB;
}

function isEdgeEqual(a: EdgeBase, b: EdgeBase): boolean {
  if (a === b) return true;
  if (a.id !== b.id) return false;
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  let countA = 0;
  for (const key in objA) {
    if (!Object.hasOwn(objA, key)) continue;
    if (key === 'selected') continue;
    const valA = objA[key];
    if (valA === undefined) continue;
    countA++;
    if (!Object.hasOwn(objB, key)) return false;
    if (!deepEqual(valA, objB[key])) return false;
  }
  let countB = 0;
  for (const key in objB) {
    if (!Object.hasOwn(objB, key)) continue;
    if (key === 'selected') continue;
    if (objB[key] !== undefined) countB++;
  }
  return countA === countB;
}

function captureNextSnapshotIfChanged(
  prev: FlowHistorySnapshot,
  nextNodes: readonly LitFlowNode[],
  nextEdges: readonly EdgeBase[],
): FlowHistorySnapshot | null {
  const prevNodes = prev.nodes;
  const prevEdges = prev.edges;

  const minNodeLen = Math.min(prevNodes.length, nextNodes.length);
  let firstDiffNode = -1;
  for (let i = 0; i < minNodeLen; i++) {
    if (!isNodeEqual(prevNodes[i], nextNodes[i])) {
      firstDiffNode = i;
      break;
    }
  }
  const nodesChanged =
    firstDiffNode !== -1 || prevNodes.length !== nextNodes.length;

  const minEdgeLen = Math.min(prevEdges.length, nextEdges.length);
  let firstDiffEdge = -1;
  for (let i = 0; i < minEdgeLen; i++) {
    if (!isEdgeEqual(prevEdges[i], nextEdges[i])) {
      firstDiffEdge = i;
      break;
    }
  }
  const edgesChanged =
    firstDiffEdge !== -1 || prevEdges.length !== nextEdges.length;

  if (!nodesChanged && !edgesChanged) {
    return null;
  }

  let resultNodes: LitFlowNode[];
  if (!nodesChanged) {
    resultNodes = prevNodes;
  } else {
    const startIdx = firstDiffNode === -1 ? minNodeLen : firstDiffNode;
    resultNodes = new Array<LitFlowNode>(nextNodes.length);
    for (let i = 0; i < startIdx; i++) {
      resultNodes[i] = prevNodes[i];
    }
    let prevNodeById: Map<string, LitFlowNode> | null = null;
    for (let i = startIdx; i < nextNodes.length; i++) {
      const nextNode = nextNodes[i];
      const sameIdxPrev = i < prevNodes.length ? prevNodes[i] : undefined;
      if (sameIdxPrev && sameIdxPrev.id === nextNode.id) {
        resultNodes[i] = isNodeEqual(sameIdxPrev, nextNode)
          ? sameIdxPrev
          : cloneNode(nextNode);
        continue;
      }
      if (prevNodeById === null && prevNodes.length > 0) {
        prevNodeById = new Map<string, LitFlowNode>();
        for (let k = 0; k < prevNodes.length; k++) {
          prevNodeById.set(prevNodes[k].id, prevNodes[k]);
        }
      }
      const matchedPrev = prevNodeById?.get(nextNode.id);
      if (matchedPrev && isNodeEqual(matchedPrev, nextNode)) {
        resultNodes[i] = matchedPrev;
      } else {
        resultNodes[i] = cloneNode(nextNode);
      }
    }
  }

  let resultEdges: EdgeBase[];
  if (!edgesChanged) {
    resultEdges = prevEdges;
  } else {
    const startIdx = firstDiffEdge === -1 ? minEdgeLen : firstDiffEdge;
    resultEdges = new Array<EdgeBase>(nextEdges.length);
    for (let i = 0; i < startIdx; i++) {
      resultEdges[i] = prevEdges[i];
    }
    let prevEdgeById: Map<string, EdgeBase> | null = null;
    for (let i = startIdx; i < nextEdges.length; i++) {
      const nextEdge = nextEdges[i];
      const sameIdxPrev = i < prevEdges.length ? prevEdges[i] : undefined;
      if (sameIdxPrev && sameIdxPrev.id === nextEdge.id) {
        resultEdges[i] = isEdgeEqual(sameIdxPrev, nextEdge)
          ? sameIdxPrev
          : deepClone(nextEdge);
        continue;
      }
      if (prevEdgeById === null && prevEdges.length > 0) {
        prevEdgeById = new Map<string, EdgeBase>();
        for (let k = 0; k < prevEdges.length; k++) {
          prevEdgeById.set(prevEdges[k].id, prevEdges[k]);
        }
      }
      const matchedPrev = prevEdgeById?.get(nextEdge.id);
      if (matchedPrev && isEdgeEqual(matchedPrev, nextEdge)) {
        resultEdges[i] = matchedPrev;
      } else {
        resultEdges[i] = deepClone(nextEdge);
      }
    }
  }

  return {nodes: resultNodes, edges: resultEdges};
}

/**
 * Opt-in Lit ReactiveController that adds bounded undo/redo history,
 * drag coalescing, arrow-key nudge debouncing, batch grouping, and keyboard
 * shortcuts to a `<lit-flow>` host element.
 */
export class FlowHistoryController implements ReactiveController {
  private readonly _host: LitFlow;
  private readonly _maxStackSize: number;
  private readonly _nudgeDebounceMs: number;
  private readonly _enableShortcuts: boolean;

  private _undoStack: FlowHistorySnapshot[] = [];
  private _redoStack: FlowHistorySnapshot[] = [];
  private _currentSnapshot: FlowHistorySnapshot = {nodes: [], edges: []};

  private _isConnected = false;
  private _prevDisableHistory = false;
  private _isRestoring = false;
  private _isDragging = false;
  private _dragPreSnapshot: FlowHistorySnapshot | null = null;
  private _isResizing = false;
  private _resizePreSnapshot: FlowHistorySnapshot | null = null;

  private _batchDepth = 0;
  private _batchPreSnapshot: FlowHistorySnapshot | null = null;

  private _nudgePending = false;
  private _nudgePreSnapshot: FlowHistorySnapshot | null = null;
  private _nudgeTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly _boundOnChange = () => this._onChange();
  private readonly _boundOnDragStart = () => this._onDragStart();
  private readonly _boundOnDragStop = () => this._onDragStop();
  private readonly _boundOnResizeStart = () => this._onResizeStart();
  private readonly _boundOnResizeEnd = () => this._onResizeEnd();
  private readonly _boundOnKeyDown = (e: KeyboardEvent) => this._onKeyDown(e);

  constructor(host: LitFlow, options: FlowHistoryOptions = {}) {
    this._host = host;
    this._maxStackSize = Math.max(1, options.maxStackSize ?? 100);
    this._nudgeDebounceMs = Math.max(0, options.nudgeDebounceMs ?? 300);
    this._enableShortcuts = options.enableShortcuts ?? true;
    this._host.addController(this);
  }

  get maxStackSize(): number {
    return this._maxStackSize;
  }

  get canUndo(): boolean {
    return this._undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this._redoStack.length > 0;
  }

  get undoCount(): number {
    return this._undoStack.length;
  }

  get redoCount(): number {
    return this._redoStack.length;
  }

  hostConnected(): void {
    if (this._isConnected) return;
    this._isConnected = true;
    this._prevDisableHistory = this._host.disableHistory;
    this._host.disableHistory = true;
    this._syncCurrentSnapshot();

    this._host.addEventListener('change', this._boundOnChange);
    this._host.addEventListener('node-drag-start', this._boundOnDragStart);
    this._host.addEventListener('node-drag-stop', this._boundOnDragStop);
    this._host.addEventListener('node-resize-start', this._boundOnResizeStart);
    this._host.addEventListener('node-resize-end', this._boundOnResizeEnd);
    this._host.addEventListener('keydown', this._boundOnKeyDown, {
      capture: true,
    });
  }

  hostDisconnected(): void {
    if (!this._isConnected) return;
    this._isConnected = false;
    this._clearNudgeTimer();
    this._nudgePending = false;
    this._nudgePreSnapshot = null;
    this._isDragging = false;
    this._dragPreSnapshot = null;
    this._isResizing = false;
    this._resizePreSnapshot = null;

    this._host.removeEventListener('change', this._boundOnChange);
    this._host.removeEventListener('node-drag-start', this._boundOnDragStart);
    this._host.removeEventListener('node-drag-stop', this._boundOnDragStop);
    this._host.removeEventListener(
      'node-resize-start',
      this._boundOnResizeStart,
    );
    this._host.removeEventListener('node-resize-end', this._boundOnResizeEnd);
    this._host.removeEventListener('keydown', this._boundOnKeyDown, {
      capture: true,
    });
    this._host.disableHistory = this._prevDisableHistory;
  }

  /**
   * Undoes the most recent history entry and restores the previous snapshot.
   */
  undo(): boolean {
    this._flushNudge();
    if (!this.canUndo) return false;

    const previous = this._undoStack.pop()!;
    const current: FlowHistorySnapshot = {
      nodes: this._currentSnapshot.nodes,
      edges: this._currentSnapshot.edges,
    };
    this._pushToStack(this._redoStack, current);
    this._restoreSnapshot(previous);
    this._emitHistoryChange(previous.label);
    return true;
  }

  /**
   * Redoes the most recently undone history entry.
   */
  redo(): boolean {
    this._flushNudge();
    if (!this.canRedo) return false;

    const next = this._redoStack.pop()!;
    const current: FlowHistorySnapshot = {
      nodes: this._currentSnapshot.nodes,
      edges: this._currentSnapshot.edges,
    };
    this._pushToStack(this._undoStack, current);
    this._restoreSnapshot(next);
    this._emitHistoryChange(next.label);
    return true;
  }

  /**
   * Clears all undo and redo entries and resets the baseline to the current graph.
   */
  clear(): void {
    this._clearNudgeTimer();
    this._nudgePending = false;
    this._nudgePreSnapshot = null;
    this._isDragging = false;
    this._dragPreSnapshot = null;
    this._isResizing = false;
    this._resizePreSnapshot = null;

    const hadEntries = this._undoStack.length > 0 || this._redoStack.length > 0;
    this._undoStack = [];
    this._redoStack = [];
    this._syncCurrentSnapshot();
    if (hadEntries) {
      this._emitHistoryChange();
    }
  }

  /**
   * Commits any pending changes as a single history entry with an optional label.
   */
  checkpoint(label?: string): void {
    this._flushNudge();
    this._commitIfChanged(this._currentSnapshot, label);
  }

  /**
   * Executes `fn` while grouping all resulting graph mutations into a single
   * atomic undo entry.
   */
  batch<T>(fn: () => T, label?: string): T {
    if (this._batchDepth === 0) {
      this._flushNudge();
      this._batchPreSnapshot = this._currentSnapshot;
    }

    this._batchDepth++;
    try {
      return fn();
    } finally {
      this._batchDepth--;
      if (this._batchDepth === 0) {
        const preSnapshot = this._batchPreSnapshot ?? this._currentSnapshot;
        this._batchPreSnapshot = null;
        this._commitIfChanged(preSnapshot, label);
      }
    }
  }

  private _captureSnapshot(): FlowHistorySnapshot {
    return cloneSnapshot(
      this._host.nodes as LitFlowNode[],
      this._host.edges as EdgeBase[],
    );
  }

  private _syncCurrentSnapshot(): void {
    this._currentSnapshot = this._captureSnapshot();
  }

  private _commitIfChanged(
    preSnapshot: FlowHistorySnapshot,
    label?: string,
  ): void {
    const next = captureNextSnapshotIfChanged(
      preSnapshot,
      this._host.nodes as LitFlowNode[],
      this._host.edges as EdgeBase[],
    );
    if (!next) return;

    const entry = label !== undefined ? {...preSnapshot, label} : preSnapshot;
    this._pushToStack(this._undoStack, entry);
    this._redoStack = [];
    this._currentSnapshot = next;
    this._emitHistoryChange(label);
  }

  private _pushToStack(
    stack: FlowHistorySnapshot[],
    snapshot: FlowHistorySnapshot,
  ): void {
    stack.push(snapshot);
    while (stack.length > this._maxStackSize) {
      stack.shift();
    }
  }

  private _restoreSnapshot(snapshot: FlowHistorySnapshot): void {
    const restoredNodes = deepClone(snapshot.nodes);
    const restoredEdges = deepClone(snapshot.edges);
    this._isRestoring = true;
    try {
      this._host.nodes = restoredNodes;
      this._host.edges = restoredEdges;
      this._currentSnapshot = {
        nodes: snapshot.nodes,
        edges: snapshot.edges,
      };
    } finally {
      this._isRestoring = false;
    }
  }

  private _emitHistoryChange(label?: string): void {
    const detail: FlowHistoryChangeDetail = {
      canUndo: this.canUndo,
      canRedo: this.canRedo,
      undoCount: this.undoCount,
      redoCount: this.redoCount,
      ...(label !== undefined ? {label} : {}),
    };
    this._host.dispatchEvent(
      new CustomEvent<FlowHistoryChangeDetail>('history-change', {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onChange(): void {
    if (
      this._isRestoring ||
      this._batchDepth > 0 ||
      this._isDragging ||
      this._isResizing
    ) {
      return;
    }

    if (this._nudgePending) {
      this._scheduleNudgeFlush();
      return;
    }

    this._commitIfChanged(this._currentSnapshot);
  }

  private _onDragStart(): void {
    if (this._isRestoring) return;
    this._flushNudge();
    this._isDragging = true;
    this._dragPreSnapshot = this._currentSnapshot;
  }

  private _onDragStop(): void {
    if (!this._isDragging) return;
    this._isDragging = false;
    const preSnapshot = this._dragPreSnapshot ?? this._currentSnapshot;
    this._dragPreSnapshot = null;

    if (this._isRestoring || this._batchDepth > 0) return;

    this._commitIfChanged(preSnapshot);
  }

  private _onResizeStart(): void {
    if (this._isRestoring) return;
    this._flushNudge();
    if (!this._isResizing) {
      this._isResizing = true;
      this._resizePreSnapshot = this._currentSnapshot;
    }
  }

  private _onResizeEnd(): void {
    if (!this._isResizing) return;
    this._isResizing = false;
    const preSnapshot = this._resizePreSnapshot ?? this._currentSnapshot;
    this._resizePreSnapshot = null;

    if (this._isRestoring || this._batchDepth > 0) return;

    this._commitIfChanged(preSnapshot);
  }

  private _clearNudgeTimer(): void {
    if (this._nudgeTimer !== null) {
      clearTimeout(this._nudgeTimer);
      this._nudgeTimer = null;
    }
  }

  private _scheduleNudgeFlush(): void {
    this._clearNudgeTimer();
    this._nudgeTimer = setTimeout(() => {
      this._flushNudge();
    }, this._nudgeDebounceMs);
  }

  private _flushNudge(): void {
    this._clearNudgeTimer();
    if (!this._nudgePending) return;
    this._nudgePending = false;
    const preSnapshot = this._nudgePreSnapshot ?? this._currentSnapshot;
    this._nudgePreSnapshot = null;

    if (this._isRestoring || this._batchDepth > 0) return;

    this._commitIfChanged(preSnapshot);
  }

  private _onKeyDown(e: KeyboardEvent): void {
    if (isEditableEventTarget(e)) return;

    const hasMod = e.metaKey || e.ctrlKey;
    const lowerKey = e.key.toLowerCase();

    if (this._enableShortcuts && hasMod && !e.altKey) {
      if (lowerKey === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.undo();
        return;
      }
      if ((lowerKey === 'z' && e.shiftKey) || (e.ctrlKey && lowerKey === 'y')) {
        e.preventDefault();
        this.redo();
        return;
      }
    }

    if (
      !hasMod &&
      !e.altKey &&
      (e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight')
    ) {
      const hasSelectedNodes = this._host.nodes.some((n) => n.selected);
      if (hasSelectedNodes) {
        if (!this._nudgePending) {
          this._nudgePending = true;
          this._nudgePreSnapshot = this._currentSnapshot;
        }
        this._scheduleNudgeFlush();
      }
    }
  }
}
