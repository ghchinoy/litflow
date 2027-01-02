import {describe, expect, test} from 'vitest';
import {Position} from '@xyflow/system';
import {
  getEdgePosition,
  getFloatingEdgeParams,
  getNodeIntersection,
  type FloatingNodeLike,
} from './index';

function makeNode(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<FloatingNodeLike> = {},
): FloatingNodeLike {
  return {
    id,
    position: {x, y},
    measured: {width, height},
    internals: {
      positionAbsolute: {x, y},
    },
    ...extra,
  };
}

describe('floating-edges geometry helpers', () => {
  describe('getNodeIntersection (rectangular)', () => {
    const origin = makeNode('a', 0, 0, 100, 60); // center (50, 30), rx=50, ry=30

    test('computes cardinal intersections accurately', () => {
      const right = makeNode('r', 200, 0, 100, 60); // center (250, 30)
      expect(getNodeIntersection(origin, right)).toEqual({x: 100, y: 30});

      const left = makeNode('l', -200, 0, 100, 60); // center (-150, 30)
      expect(getNodeIntersection(origin, left)).toEqual({x: 0, y: 30});

      const bottom = makeNode('b', 0, 200, 100, 60); // center (50, 230)
      expect(getNodeIntersection(origin, bottom)).toEqual({x: 50, y: 60});

      const top = makeNode('t', 0, -200, 100, 60); // center (50, -170)
      expect(getNodeIntersection(origin, top)).toEqual({x: 50, y: 0});
    });

    test('computes intersections across all four quadrants', () => {
      // Q1 (top-right): dx = +200, dy = -60 => tX=50/200=0.25, tY=30/60=0.5 => right edge
      const q1 = makeNode('q1', 200, -60, 100, 60);
      const p1 = getNodeIntersection(origin, q1);
      expect(p1.x).toBeCloseTo(100, 5);
      expect(p1.y).toBeCloseTo(15, 5);

      // Q2 (top-left): dx = -50, dy = -120 => tX=1, tY=0.25 => top edge
      const q2 = makeNode('q2', -50, -120, 100, 60);
      const p2 = getNodeIntersection(origin, q2);
      expect(p2.x).toBeCloseTo(37.5, 5);
      expect(p2.y).toBeCloseTo(0, 5);

      // Q3 (bottom-left): dx = -200, dy = +60 => left edge
      const q3 = makeNode('q3', -200, 60, 100, 60);
      const p3 = getNodeIntersection(origin, q3);
      expect(p3.x).toBeCloseTo(0, 5);
      expect(p3.y).toBeCloseTo(45, 5);

      // Q4 (bottom-right): dx = +50, dy = +120 => bottom edge
      const q4 = makeNode('q4', 50, 120, 100, 60);
      const p4 = getNodeIntersection(origin, q4);
      expect(p4.x).toBeCloseTo(62.5, 5);
      expect(p4.y).toBeCloseTo(60, 5);
    });
  });

  describe('getNodeIntersection (circular and elliptical)', () => {
    test('attaches to exact circular border at 45-degree diagonals in all four quadrants', () => {
      const circle = makeNode('c', 0, 0, 100, 100, {data: {shape: 'circle'}}); // center (50, 50), r=50
      const diag = 50 / Math.SQRT2;

      const tr = makeNode('tr', 200, -200, 100, 100);
      const pTr = getNodeIntersection(circle, tr);
      expect(pTr.x).toBeCloseTo(50 + diag, 4);
      expect(pTr.y).toBeCloseTo(50 - diag, 4);

      const br = makeNode('br', 200, 200, 100, 100);
      const pBr = getNodeIntersection(circle, br);
      expect(pBr.x).toBeCloseTo(50 + diag, 4);
      expect(pBr.y).toBeCloseTo(50 + diag, 4);

      const bl = makeNode('bl', -200, 200, 100, 100);
      const pBl = getNodeIntersection(circle, bl);
      expect(pBl.x).toBeCloseTo(50 - diag, 4);
      expect(pBl.y).toBeCloseTo(50 + diag, 4);

      const tl = makeNode('tl', -200, -200, 100, 100);
      const pTl = getNodeIntersection(circle, tl);
      expect(pTl.x).toBeCloseTo(50 - diag, 4);
      expect(pTl.y).toBeCloseTo(50 - diag, 4);
    });

    test('detects circular/elliptical border from style.borderRadius="50%" and explicit shape option', () => {
      const styledEllipse = makeNode('e', 0, 0, 120, 80, {
        style: {borderRadius: '50%'},
      }); // center (60, 40), rx=60, ry=40
      const target = makeNode('t', 180, 120, 120, 80); // center (240, 160), dx=180, dy=120

      const pt = getNodeIntersection(styledEllipse, target);
      const ellipseEq = ((pt.x - 60) / 60) ** 2 + ((pt.y - 40) / 40) ** 2;
      expect(ellipseEq).toBeCloseTo(1, 6);

      const plainRect = makeNode('r', 0, 0, 120, 80);
      const ptOverride = getNodeIntersection(plainRect, target, {
        shape: 'ellipse',
      });
      expect(ptOverride.x).toBeCloseTo(pt.x, 6);
      expect(ptOverride.y).toBeCloseTo(pt.y, 6);
    });
  });

  describe('getEdgePosition', () => {
    test('detects all four sides for rectangular and circular nodes', () => {
      const rect = makeNode('r', 0, 0, 100, 60);
      expect(getEdgePosition(rect, {x: 100, y: 30})).toBe(Position.Right);
      expect(getEdgePosition(rect, {x: 0, y: 30})).toBe(Position.Left);
      expect(getEdgePosition(rect, {x: 50, y: 0})).toBe(Position.Top);
      expect(getEdgePosition(rect, {x: 50, y: 60})).toBe(Position.Bottom);

      // Circular perimeter points at 60 degrees (bottom-right, steeper vertically -> Bottom)
      // and 20 degrees (bottom-right, steeper horizontally -> Right)
      const circle = makeNode('c', 0, 0, 100, 100, {shape: 'circle'});
      const rad60 = Math.PI / 3;
      expect(
        getEdgePosition(circle, {
          x: 50 + 50 * Math.cos(rad60),
          y: 50 + 50 * Math.sin(rad60),
        }),
      ).toBe(Position.Bottom);

      const rad20 = Math.PI / 9;
      expect(
        getEdgePosition(circle, {
          x: 50 + 50 * Math.cos(rad20),
          y: 50 + 50 * Math.sin(rad20),
        }),
      ).toBe(Position.Right);

      // Top-left at -120 degrees -> Top
      const radNeg120 = (-2 * Math.PI) / 3;
      expect(
        getEdgePosition(circle, {
          x: 50 + 50 * Math.cos(radNeg120),
          y: 50 + 50 * Math.sin(radNeg120),
        }),
      ).toBe(Position.Top);

      // Left at 170 degrees -> Left
      const rad170 = (17 * Math.PI) / 18;
      expect(
        getEdgePosition(circle, {
          x: 50 + 50 * Math.cos(rad170),
          y: 50 + 50 * Math.sin(rad170),
        }),
      ).toBe(Position.Left);
    });
  });

  describe('getFloatingEdgeParams and degenerate fallbacks', () => {
    test('returns opposing coordinates and sides for separated nodes across quadrants', () => {
      const a = makeNode('a', 0, 0, 100, 60);
      const b = makeNode('b', 200, 0, 100, 60);
      const params = getFloatingEdgeParams(a, b);
      expect(params).toEqual({
        sx: 100,
        sy: 30,
        tx: 200,
        ty: 30,
        sourcePos: Position.Right,
        targetPos: Position.Left,
      });

      const above = makeNode('above', 0, -200, 100, 60);
      const verticalParams = getFloatingEdgeParams(a, above);
      expect(verticalParams).toEqual({
        sx: 50,
        sy: 0,
        tx: 50,
        ty: -140,
        sourcePos: Position.Top,
        targetPos: Position.Bottom,
      });
    });

    test('handles overlapping node centers and self-loops without NaN', () => {
      const a = makeNode('a', 100, 100, 80, 80, {shape: 'circle'});
      const b = makeNode('b', 100, 100, 80, 80, {shape: 'circle'});

      const overlap = getFloatingEdgeParams(a, b);
      expect(Number.isFinite(overlap.sx)).toBe(true);
      expect(Number.isFinite(overlap.sy)).toBe(true);
      expect(Number.isFinite(overlap.tx)).toBe(true);
      expect(Number.isFinite(overlap.ty)).toBe(true);
      expect(overlap.sx).toBe(180);
      expect(overlap.sy).toBe(140);
      expect(overlap.sourcePos).toBe(Position.Right);

      const selfLoop = getFloatingEdgeParams(a, a);
      expect(Number.isFinite(selfLoop.sx)).toBe(true);
      expect(Number.isFinite(selfLoop.sy)).toBe(true);
      expect(selfLoop.sourcePos).toBe(Position.Right);
    });

    test('handles zero-dimension unmeasured nodes without NaN', () => {
      const unmeasuredA: FloatingNodeLike = {
        id: 'u1',
        position: {x: 10, y: 20},
        measured: {width: 0, height: 0},
      };
      const unmeasuredB: FloatingNodeLike = {
        id: 'u2',
        position: {x: 210, y: 120},
        measured: {},
      };

      const params = getFloatingEdgeParams(unmeasuredA, unmeasuredB);
      expect(params.sx).toBe(10);
      expect(params.sy).toBe(20);
      expect(params.tx).toBe(210);
      expect(params.ty).toBe(120);
      expect(Number.isNaN(params.sx)).toBe(false);
      expect(Number.isNaN(params.sy)).toBe(false);
      expect(Number.isNaN(params.tx)).toBe(false);
      expect(Number.isNaN(params.ty)).toBe(false);

      // Single zero dimension (width=0, height=60)
      const zeroWidth = makeNode('zw', 50, 50, 0, 60, {shape: 'circle'});
      const target = makeNode('t', 200, 200, 100, 60);
      const zwPt = getNodeIntersection(zeroWidth, target);
      expect(Number.isFinite(zwPt.x)).toBe(true);
      expect(Number.isFinite(zwPt.y)).toBe(true);
      expect(zwPt.x).toBe(50);
    });
  });
});
