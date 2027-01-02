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

function stripTransientNodeFlags(node: LitFlowNode): LitFlowNode {
  const clone = {...node};
  delete clone.dragging;
  delete (clone as Record<string, unknown>).resizing;
  return clone;
}

function cloneSnapshot(
  nodes: LitFlowNode[],
  edges: EdgeBase[],
  label?: string,
): FlowHistorySnapshot {
  const clonedNodes = deepClone(nodes).map(stripTransientNodeFlags);
  const clonedEdges = deepClone(edges);
  return label !== undefined
    ? {nodes: clonedNodes, edges: clonedEdges, label}
    : {nodes: clonedNodes, edges: clonedEdges};
}

function normalizeForComparison(snapshot: FlowHistorySnapshot): string {
  const nodes = snapshot.nodes.map((node) => {
    const rest: Record<string, unknown> = {...node};
    delete rest.selected;
    delete rest.dragging;
    delete rest.resizing;
    delete rest.measured;
    return rest;
  });
  const edges = snapshot.edges.map((edge) => {
    const rest: Record<string, unknown> = {...edge};
    delete rest.selected;
    return rest;
  });
  return JSON.stringify({nodes, edges});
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
  private _currentKey = '';

  private _isConnected = false;
  private _prevDisableHistory = false;
  private _isRestoring = false;
  private _isPaused = false;
  private _isDragging = false;
  private _dragPreSnapshot: FlowHistorySnapshot | null = null;
  private _dragPreKey = '';

  private _batchDepth = 0;
  private _batchPreSnapshot: FlowHistorySnapshot | null = null;
  private _batchPreKey = '';

  private _nudgePending = false;
  private _nudgePreSnapshot: FlowHistorySnapshot | null = null;
  private _nudgePreKey = '';
  private _nudgeTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly _boundOnChange = () => this._onChange();
  private readonly _boundOnDragStart = () => this._onDragStart();
  private readonly _boundOnDragStop = () => this._onDragStop();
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

  /** Whether automatic recording of host `change` events is currently paused. */
  get paused(): boolean {
    return this._isPaused;
  }

  /**
   * Temporarily suppresses automatic history recording on host `change` events
   * until `resume()` is called. Useful for live-preview inputs that commit a
   * single entry via `checkpoint()` when editing completes.
   */
  pause(): void {
    this._isPaused = true;
  }

  /**
   * Resumes automatic history recording after `pause()`.
   */
  resume(): void {
    this._isPaused = false;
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
    this._isPaused = false;

    this._host.removeEventListener('change', this._boundOnChange);
    this._host.removeEventListener('node-drag-start', this._boundOnDragStart);
    this._host.removeEventListener('node-drag-stop', this._boundOnDragStop);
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
    const current = cloneSnapshot(
      this._currentSnapshot.nodes,
      this._currentSnapshot.edges,
    );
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
    const current = cloneSnapshot(
      this._currentSnapshot.nodes,
      this._currentSnapshot.edges,
    );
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
    this._isPaused = false;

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
    const next = this._captureSnapshot();
    const nextKey = normalizeForComparison(next);
    if (nextKey === this._currentKey) return;

    const entry =
      label !== undefined
        ? {...this._currentSnapshot, label}
        : this._currentSnapshot;
    this._pushToStack(this._undoStack, entry);
    this._redoStack = [];
    this._currentSnapshot = next;
    this._currentKey = nextKey;
    this._emitHistoryChange(label);
  }

  /**
   * Executes `fn` while grouping all resulting graph mutations into a single
   * atomic undo entry.
   */
  batch<T>(fn: () => T, label?: string): T {
    if (this._batchDepth === 0) {
      this._flushNudge();
      this._batchPreSnapshot = this._currentSnapshot;
      this._batchPreKey = this._currentKey;
    }

    this._batchDepth++;
    try {
      return fn();
    } finally {
      this._batchDepth--;
      if (this._batchDepth === 0) {
        const preSnapshot = this._batchPreSnapshot ?? this._currentSnapshot;
        const preKey = this._batchPreKey;
        this._batchPreSnapshot = null;
        this._batchPreKey = '';

        const next = this._captureSnapshot();
        const nextKey = normalizeForComparison(next);
        if (nextKey !== preKey) {
          const entry =
            label !== undefined ? {...preSnapshot, label} : preSnapshot;
          this._pushToStack(this._undoStack, entry);
          this._redoStack = [];
          this._currentSnapshot = next;
          this._currentKey = nextKey;
          this._emitHistoryChange(label);
        }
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
    this._currentKey = normalizeForComparison(this._currentSnapshot);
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
    const restored = cloneSnapshot(snapshot.nodes, snapshot.edges);
    this._isRestoring = true;
    try {
      this._host.nodes = restored.nodes;
      this._host.edges = restored.edges;
      this._currentSnapshot = cloneSnapshot(restored.nodes, restored.edges);
      this._currentKey = normalizeForComparison(this._currentSnapshot);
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
      this._isPaused
    ) {
      return;
    }

    if (this._nudgePending) {
      this._scheduleNudgeFlush();
      return;
    }

    const next = this._captureSnapshot();
    const nextKey = normalizeForComparison(next);
    if (nextKey === this._currentKey) {
      return;
    }

    this._pushToStack(this._undoStack, this._currentSnapshot);
    this._redoStack = [];
    this._currentSnapshot = next;
    this._currentKey = nextKey;
    this._emitHistoryChange();
  }

  private _onDragStart(): void {
    if (this._isRestoring) return;
    this._flushNudge();
    this._isDragging = true;
    this._dragPreSnapshot = this._currentSnapshot;
    this._dragPreKey = this._currentKey;
  }

  private _onDragStop(): void {
    if (!this._isDragging) return;
    this._isDragging = false;
    const preSnapshot = this._dragPreSnapshot ?? this._currentSnapshot;
    const preKey = this._dragPreKey;
    this._dragPreSnapshot = null;
    this._dragPreKey = '';

    if (this._isRestoring || this._batchDepth > 0) return;

    const next = this._captureSnapshot();
    const nextKey = normalizeForComparison(next);
    if (nextKey !== preKey) {
      this._pushToStack(this._undoStack, preSnapshot);
      this._redoStack = [];
      this._currentSnapshot = next;
      this._currentKey = nextKey;
      this._emitHistoryChange();
    }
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
    const preKey = this._nudgePreKey;
    this._nudgePreSnapshot = null;
    this._nudgePreKey = '';

    if (this._isRestoring || this._batchDepth > 0) return;

    const next = this._captureSnapshot();
    const nextKey = normalizeForComparison(next);
    if (nextKey !== preKey) {
      this._pushToStack(this._undoStack, preSnapshot);
      this._redoStack = [];
      this._currentSnapshot = next;
      this._currentKey = nextKey;
      this._emitHistoryChange();
    }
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
          this._nudgePreKey = this._currentKey;
        }
        this._scheduleNudgeFlush();
      }
    }
  }
}
