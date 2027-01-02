import {describe, expect, test} from 'vitest';
import type {InternalNodeBase} from '@xyflow/system';
import {
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  SpatialGrid,
  getNodeBoundingRect,
  getViewportRect,
  rectsIntersect,
} from './spatial-grid';

function makeInternalNode(
  id: string,
  x: number,
  y: number,
  width?: number,
  height?: number,
): InternalNodeBase {
  return {
    id,
    position: {x, y},
    data: {},
    measured: {width, height},
    internals: {
      positionAbsolute: {x, y},
      z: 0,
      isParent: false,
      userNode: {id, position: {x, y}, data: {}},
    },
  };
}

describe('spatial-grid helpers', () => {
  test('getNodeBoundingRect uses measured dimensions and falls back to defaults', () => {
    const measured = makeInternalNode('a', 100, 200, 220, 80);
    expect(getNodeBoundingRect(measured)).toEqual({
      x: 100,
      y: 200,
      width: 220,
      height: 80,
    });

    const unmeasured = makeInternalNode('b', -50, 75);
    expect(getNodeBoundingRect(unmeasured)).toEqual({
      x: -50,
      y: 75,
      width: DEFAULT_NODE_WIDTH,
      height: DEFAULT_NODE_HEIGHT,
    });
  });

  test('rectsIntersect handles overlapping, touching, and disjoint rects', () => {
    const a = {x: 0, y: 0, width: 100, height: 100};
    expect(rectsIntersect(a, {x: 50, y: 50, width: 100, height: 100})).toBe(
      true,
    );
    expect(rectsIntersect(a, {x: 100, y: 100, width: 10, height: 10})).toBe(
      true,
    );
    expect(rectsIntersect(a, {x: 101, y: 0, width: 50, height: 50})).toBe(
      false,
    );
    expect(rectsIntersect(a, {x: 0, y: -60, width: 50, height: 50})).toBe(
      false,
    );
  });

  test('getViewportRect converts screen bounds + padding into flow coordinates', () => {
    expect(getViewportRect({x: 0, y: 0, zoom: 1}, 1280, 800, 200)).toEqual({
      x: -200,
      y: -200,
      width: 1680,
      height: 1200,
    });

    expect(
      getViewportRect({x: -500, y: -250, zoom: 2}, 1000, 600, 100),
    ).toEqual({
      x: 200,
      y: 75,
      width: 600,
      height: 400,
    });

    // Negative or invalid padding clamps to 0; invalid zoom falls back to 1
    expect(getViewportRect({x: 0, y: 0, zoom: 0}, 800, 600, -50)).toEqual({
      x: 0,
      y: 0,
      width: 800,
      height: 600,
    });
  });
});

describe('SpatialGrid', () => {
  test('rebuilds from nodeLookup and queries only intersecting nodes', () => {
    const grid = new SpatialGrid(250);
    const lookup = new Map<string, InternalNodeBase>([
      ['n1', makeInternalNode('n1', 0, 0, 150, 50)],
      ['n2', makeInternalNode('n2', 400, 400, 150, 50)],
      ['n3', makeInternalNode('n3', 2000, 2000, 150, 50)],
      ['neg', makeInternalNode('neg', -400, -300, 150, 50)],
    ]);

    grid.rebuild(lookup);
    expect(grid.size).toBe(4);

    const hits = grid.query({x: -100, y: -100, width: 700, height: 700});
    expect(hits).toEqual(new Set(['n1', 'n2']));

    const negHits = grid.query({x: -500, y: -400, width: 300, height: 200});
    expect(negHits).toEqual(new Set(['neg']));
  });

  test('supports multi-cell nodes, incremental upsert, and remove', () => {
    const grid = new SpatialGrid(200);
    // Large group node spanning multiple cells
    grid.upsert('group', {x: -50, y: -50, width: 600, height: 600});
    expect(grid.query({x: 450, y: 450, width: 50, height: 50})).toEqual(
      new Set(['group']),
    );

    // Move group far away
    grid.upsert('group', {x: 3000, y: 3000, width: 200, height: 200});
    expect(grid.query({x: 450, y: 450, width: 50, height: 50}).size).toBe(0);
    expect(grid.query({x: 2950, y: 2950, width: 100, height: 100})).toEqual(
      new Set(['group']),
    );

    // Remove
    grid.remove('group');
    expect(grid.size).toBe(0);
    expect(grid.query({x: 2950, y: 2950, width: 100, height: 100}).size).toBe(
      0,
    );
  });
});
