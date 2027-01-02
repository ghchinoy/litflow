import {
  getNodeDimensions,
  nodeToRect,
  type InternalNodeBase,
  type NodeBase,
  type Rect,
  type Viewport,
} from '@xyflow/system';

/** Fallback width (in flow-space pixels) for unmeasured nodes with no explicit width. */
export const DEFAULT_NODE_WIDTH = 150;

/** Fallback height (in flow-space pixels) for unmeasured nodes with no explicit height. */
export const DEFAULT_NODE_HEIGHT = 50;

/** Default cell size (in flow-space pixels) for the uniform spatial grid index. */
export const DEFAULT_SPATIAL_GRID_CELL_SIZE = 500;

/**
 * Computes a node's axis-aligned bounding rectangle in flow space using
 * `nodeToRect` and `getNodeDimensions`, falling back to conservative default
 * dimensions when the node has not been measured yet.
 */
export function getNodeBoundingRect(
  node: InternalNodeBase | NodeBase,
  nodeOrigin: [number, number] = [0, 0],
): Rect {
  const rect = nodeToRect(node, nodeOrigin);
  const dims = getNodeDimensions(node);
  return {
    x: rect.x,
    y: rect.y,
    width: dims.width > 0 ? dims.width : DEFAULT_NODE_WIDTH,
    height: dims.height > 0 ? dims.height : DEFAULT_NODE_HEIGHT,
  };
}

/**
 * Returns `true` when two axis-aligned rectangles overlap or touch.
 */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

/**
 * Computes the visible flow-space rectangle from the current viewport transform,
 * container dimensions (in screen pixels), and overscan padding (in screen pixels).
 */
export function getViewportRect(
  viewport: Viewport,
  width: number,
  height: number,
  padding = 0,
): Rect {
  const zoom =
    viewport.zoom > 0 && Number.isFinite(viewport.zoom) ? viewport.zoom : 1;
  const pad = padding > 0 && Number.isFinite(padding) ? padding : 0;
  const vx = Number.isFinite(viewport.x) ? viewport.x : 0;
  const vy = Number.isFinite(viewport.y) ? viewport.y : 0;

  return {
    x: (-pad - vx) / zoom || 0,
    y: (-pad - vy) / zoom || 0,
    width: (width + pad * 2) / zoom,
    height: (height + pad * 2) / zoom,
  };
}

/**
 * Uniform spatial hash grid indexing node bounding boxes in flow space for
 * O(visible cells) viewport culling queries and O(1) incremental updates.
 */
export class SpatialGrid {
  readonly cellSize: number;
  private _cells = new Map<number, Map<number, Set<string>>>();
  private _nodeRects = new Map<string, Rect>();

  constructor(cellSize = DEFAULT_SPATIAL_GRID_CELL_SIZE) {
    this.cellSize =
      cellSize > 0 && Number.isFinite(cellSize)
        ? cellSize
        : DEFAULT_SPATIAL_GRID_CELL_SIZE;
  }

  get size(): number {
    return this._nodeRects.size;
  }

  clear(): void {
    this._cells.clear();
    this._nodeRects.clear();
  }

  getRect(id: string): Rect | undefined {
    return this._nodeRects.get(id);
  }

  rebuild(
    nodeLookup: ReadonlyMap<string, InternalNodeBase>,
    nodeOrigin: [number, number] = [0, 0],
  ): void {
    this.clear();
    for (const [id, node] of nodeLookup) {
      this._insert(id, getNodeBoundingRect(node, nodeOrigin));
    }
  }

  upsert(id: string, rect: Rect): void {
    const existing = this._nodeRects.get(id);
    if (existing) {
      if (
        existing.x === rect.x &&
        existing.y === rect.y &&
        existing.width === rect.width &&
        existing.height === rect.height
      ) {
        return;
      }
      this._removeFromCells(id, existing);
    }
    this._insert(id, rect);
  }

  remove(id: string): void {
    const existing = this._nodeRects.get(id);
    if (!existing) return;
    this._removeFromCells(id, existing);
    this._nodeRects.delete(id);
  }

  query(rect: Rect): Set<string> {
    const result = new Set<string>();
    if (this._nodeRects.size === 0) return result;

    const inv = 1 / this.cellSize;
    const minCx = Math.floor(rect.x * inv);
    const maxCx = Math.floor((rect.x + rect.width) * inv);
    const minCy = Math.floor(rect.y * inv);
    const maxCy = Math.floor((rect.y + rect.height) * inv);

    for (let cx = minCx; cx <= maxCx; cx++) {
      const col = this._cells.get(cx);
      if (!col) continue;
      for (let cy = minCy; cy <= maxCy; cy++) {
        const cell = col.get(cy);
        if (!cell) continue;
        for (const id of cell) {
          if (result.has(id)) continue;
          const nodeRect = this._nodeRects.get(id);
          if (nodeRect && rectsIntersect(nodeRect, rect)) {
            result.add(id);
          }
        }
      }
    }

    return result;
  }

  private _insert(id: string, rect: Rect): void {
    this._nodeRects.set(id, rect);
    const inv = 1 / this.cellSize;
    const minCx = Math.floor(rect.x * inv);
    const maxCx = Math.floor((rect.x + rect.width) * inv);
    const minCy = Math.floor(rect.y * inv);
    const maxCy = Math.floor((rect.y + rect.height) * inv);

    for (let cx = minCx; cx <= maxCx; cx++) {
      let col = this._cells.get(cx);
      if (!col) {
        col = new Map<number, Set<string>>();
        this._cells.set(cx, col);
      }
      for (let cy = minCy; cy <= maxCy; cy++) {
        let cell = col.get(cy);
        if (!cell) {
          cell = new Set<string>();
          col.set(cy, cell);
        }
        cell.add(id);
      }
    }
  }

  private _removeFromCells(id: string, rect: Rect): void {
    const inv = 1 / this.cellSize;
    const minCx = Math.floor(rect.x * inv);
    const maxCx = Math.floor((rect.x + rect.width) * inv);
    const minCy = Math.floor(rect.y * inv);
    const maxCy = Math.floor((rect.y + rect.height) * inv);

    for (let cx = minCx; cx <= maxCx; cx++) {
      const col = this._cells.get(cx);
      if (!col) continue;
      for (let cy = minCy; cy <= maxCy; cy++) {
        const cell = col.get(cy);
        if (!cell) continue;
        cell.delete(id);
        if (cell.size === 0) {
          col.delete(cy);
        }
      }
      if (col.size === 0) {
        this._cells.delete(cx);
      }
    }
  }
}
