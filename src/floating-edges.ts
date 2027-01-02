import {Position, type InternalNodeBase, type XYPosition} from '@xyflow/system';

/**
 * Edge endpoint routing mode for `<lit-flow>`.
 * - `'handles'` (default): anchors edges to static node handle bounds.
 * - `'floating'`: computes dynamic perimeter intersection points between node borders.
 */
export type EdgeRoutingMode = 'handles' | 'floating';

/**
 * Supported node perimeter shapes for floating edge intersection math.
 */
export type FloatingNodeShape = 'rectangle' | 'circle' | 'ellipse';

/**
 * Minimal node shape accepted by floating-edge geometry helpers.
 * Compatible with `@xyflow/system` `InternalNodeBase` as well as plain node objects.
 */
export interface FloatingNodeLike {
  id?: string;
  position?: XYPosition;
  width?: number;
  height?: number;
  initialWidth?: number;
  initialHeight?: number;
  measured?: {
    width?: number;
    height?: number;
  };
  shape?: FloatingNodeShape;
  data?: Record<string, unknown>;
  style?: Record<string, unknown>;
  internals?: {
    positionAbsolute?: XYPosition;
    userNode?: {
      shape?: FloatingNodeShape;
      data?: Record<string, unknown>;
      style?: Record<string, unknown>;
    };
  };
}

export interface NodeIntersectionOptions {
  /** Override the perimeter shape used for `intersectionNode`. */
  shape?: FloatingNodeShape;
}

export interface FloatingEdgeParamsOptions {
  /** Override the perimeter shape used for the source node. */
  sourceShape?: FloatingNodeShape;
  /** Override the perimeter shape used for the target node. */
  targetShape?: FloatingNodeShape;
}

export interface FloatingEdgeParams {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  sourcePos: Position;
  targetPos: Position;
}

const EPSILON = 1e-6;

function finiteOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function positiveFinite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

function getNodeBox(node: FloatingNodeLike | InternalNodeBase): {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
} {
  const rawPos = node.internals?.positionAbsolute ?? node.position;
  const x = finiteOrZero(rawPos?.x);
  const y = finiteOrZero(rawPos?.y);

  const width =
    positiveFinite(node.measured?.width) ??
    positiveFinite(node.width) ??
    positiveFinite(node.initialWidth) ??
    0;
  const height =
    positiveFinite(node.measured?.height) ??
    positiveFinite(node.height) ??
    positiveFinite(node.initialHeight) ??
    0;

  const rx = width / 2;
  const ry = height / 2;

  return {
    x,
    y,
    width,
    height,
    cx: x + rx,
    cy: y + ry,
    rx,
    ry,
  };
}

function isFloatingNodeShape(value: unknown): value is FloatingNodeShape {
  return value === 'rectangle' || value === 'circle' || value === 'ellipse';
}

function resolveNodeShape(
  node: FloatingNodeLike | InternalNodeBase,
  override?: FloatingNodeShape,
): FloatingNodeShape {
  if (isFloatingNodeShape(override)) {
    return override;
  }

  const candidate = node as FloatingNodeLike;
  if (isFloatingNodeShape(candidate.shape)) {
    return candidate.shape;
  }

  const dataShape = candidate.data?.shape;
  if (isFloatingNodeShape(dataShape)) {
    return dataShape;
  }

  const userNode = candidate.internals?.userNode;
  if (isFloatingNodeShape(userNode?.shape)) {
    return userNode.shape;
  }
  if (isFloatingNodeShape(userNode?.data?.shape)) {
    return userNode.data.shape;
  }

  const borderRadius =
    candidate.style?.borderRadius ?? userNode?.style?.borderRadius;
  if (typeof borderRadius === 'string') {
    const normalized = borderRadius.trim();
    if (normalized === '50%' || normalized === '100%') {
      return 'ellipse';
    }
  }

  return 'rectangle';
}

/**
 * Computes the intersection point on `intersectionNode`'s outer perimeter along
 * the ray from `intersectionNode`'s center toward `targetNode`'s center.
 *
 * Supports rectangular bounding boxes (modeled on `xyflow/xyflow`
 * `FloatingEdges/utils.ts`) as well as circular and elliptical perimeters.
 * Safely handles degenerate cases (overlapping centers, zero-dimension
 * unmeasured nodes, and self-loops) without producing `NaN`.
 */
export function getNodeIntersection(
  intersectionNode: FloatingNodeLike | InternalNodeBase,
  targetNode: FloatingNodeLike | InternalNodeBase,
  options?: NodeIntersectionOptions,
): XYPosition {
  const source = getNodeBox(intersectionNode);
  const target = getNodeBox(targetNode);

  if (source.rx <= 0 && source.ry <= 0) {
    return {x: source.cx, y: source.cy};
  }

  const dx = target.cx - source.cx;
  const dy = target.cy - source.cy;
  const dist = Math.hypot(dx, dy);

  // Overlapping node centers or self-loop: anchor deterministically on the
  // outer perimeter (0-radian right border, or top border if width is 0).
  if (dist < EPSILON) {
    if (source.rx > 0) {
      return {x: source.cx + source.rx, y: source.cy};
    }
    return {x: source.cx, y: source.cy - source.ry};
  }

  const shape = resolveNodeShape(intersectionNode, options?.shape);

  if (shape === 'circle' || shape === 'ellipse') {
    if (source.rx <= 0) {
      return {
        x: source.cx,
        y: source.cy + (dy === 0 ? 0 : Math.sign(dy) * source.ry),
      };
    }
    if (source.ry <= 0) {
      return {
        x: source.cx + (dx === 0 ? 0 : Math.sign(dx) * source.rx),
        y: source.cy,
      };
    }

    const denom = Math.hypot(dx / source.rx, dy / source.ry);
    if (denom < EPSILON) {
      return {x: source.cx + source.rx, y: source.cy};
    }
    const t = 1 / denom;
    return {
      x: source.cx + dx * t,
      y: source.cy + dy * t,
    };
  }

  // Rectangular bounding box ray-intersection:
  // smallest t >= 0 such that |t * dx| = rx or |t * dy| = ry.
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const tX = absDx > EPSILON ? source.rx / absDx : Infinity;
  const tY = absDy > EPSILON ? source.ry / absDy : Infinity;
  const t = Math.min(tX, tY);

  if (!Number.isFinite(t)) {
    return {x: source.cx + source.rx, y: source.cy};
  }

  return {
    x: source.cx + dx * t,
    y: source.cy + dy * t,
  };
}

/**
 * Determines the nearest cardinal side (`Position.Left`, `Right`, `Top`, or
 * `Bottom`) on `node` for a given perimeter `intersectionPoint`.
 *
 * Uses normalized center offsets so side detection is accurate for both
 * rectangular bounding boxes and circular/elliptical borders.
 */
export function getEdgePosition(
  node: FloatingNodeLike | InternalNodeBase,
  intersectionPoint: XYPosition,
): Position {
  const box = getNodeBox(node);
  const px = finiteOrZero(intersectionPoint.x);
  const py = finiteOrZero(intersectionPoint.y);
  const dx = px - box.cx;
  const dy = py - box.cy;

  if (box.rx > 0 && box.ry > 0) {
    const nx = dx / box.rx;
    const ny = dy / box.ry;
    if (Math.abs(nx) >= Math.abs(ny)) {
      return nx >= 0 ? Position.Right : Position.Left;
    }
    return ny >= 0 ? Position.Bottom : Position.Top;
  }

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? Position.Right : Position.Left;
  }
  return dy >= 0 ? Position.Bottom : Position.Top;
}

/**
 * Computes floating edge attachment coordinates and nearest cardinal sides for
 * a pair of nodes.
 */
export function getFloatingEdgeParams(
  source: FloatingNodeLike | InternalNodeBase,
  target: FloatingNodeLike | InternalNodeBase,
  options?: FloatingEdgeParamsOptions,
): FloatingEdgeParams {
  const sourceIntersectionPoint = getNodeIntersection(
    source,
    target,
    options?.sourceShape ? {shape: options.sourceShape} : undefined,
  );
  const targetIntersectionPoint = getNodeIntersection(
    target,
    source,
    options?.targetShape ? {shape: options.targetShape} : undefined,
  );

  const sourcePos = getEdgePosition(source, sourceIntersectionPoint);
  const targetPos = getEdgePosition(target, targetIntersectionPoint);

  return {
    sx: sourceIntersectionPoint.x,
    sy: sourceIntersectionPoint.y,
    tx: targetIntersectionPoint.x,
    ty: targetIntersectionPoint.y,
    sourcePos,
    targetPos,
  };
}
