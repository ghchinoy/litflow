import {expect, test, describe, afterEach, vi} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import {signal} from '@lit-labs/signals';
import type {InternalNodeBase, Transform} from '@xyflow/system';
import './lit-minimap';
import type {LitMinimap} from './lit-minimap';

async function fixture<T extends HTMLElement>(
  template: TemplateResult,
): Promise<T> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  render(template, container);
  const el = container.firstElementChild as T & {
    updateComplete?: Promise<boolean>;
  };
  if (el?.updateComplete) {
    await el.updateComplete;
  }
  return el;
}

function makeInternalNode(
  id: string,
  x: number,
  y: number,
  width = 150,
  height = 60,
): InternalNodeBase {
  return {
    id,
    position: {x, y},
    data: {},
    measured: {width, height},
    internals: {
      positionAbsolute: {x, y},
      z: 0,
      userNode: {id, position: {x, y}, data: {}},
      isParent: false,
    },
  };
}

interface MinimapCacheInternals {
  _cachedRects: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }>;
}

describe('LitMinimap', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('transform-only updates preserve rect DOM nodes, skip guarded rect mapping, and update viewBox and mask', async () => {
    const transformSignal = signal<Transform>([0, 0, 1]);
    const nodeLookup = new Map<string, InternalNodeBase>([
      ['n1', makeInternalNode('n1', 0, 0, 120, 50)],
      ['n2', makeInternalNode('n2', 300, 150, 140, 70)],
    ]);

    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap
        .nodeLookup="${nodeLookup}"
        .nodesVersion="${1}"
        .transformSignal="${transformSignal}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>
    `);

    const svgEl = minimap.shadowRoot?.querySelector('svg');
    const maskEl = minimap.shadowRoot?.querySelector('.minimap-mask');
    const viewportEl = minimap.shadowRoot?.querySelector('.minimap-viewport');
    const initialRects = Array.from(
      minimap.shadowRoot?.querySelectorAll('rect.minimap-node') ?? [],
    );

    expect(initialRects).toHaveLength(2);
    const initialViewBox = svgEl?.getAttribute('viewBox');
    const initialMaskPath = maskEl?.getAttribute('d');
    const initialViewportX = viewportEl?.getAttribute('x');

    const cachedRectsRef = (minimap as unknown as MinimapCacheInternals)
      ._cachedRects;
    const mapSpy = vi.spyOn(cachedRectsRef, 'map');

    // Perform several transform-only pan and zoom updates
    transformSignal.set([-120, -80, 1.5]);
    await minimap.updateComplete;
    transformSignal.set([200, -40, 0.75]);
    await minimap.updateComplete;

    expect(mapSpy).not.toHaveBeenCalled();
    expect((minimap as unknown as MinimapCacheInternals)._cachedRects).toBe(
      cachedRectsRef,
    );

    const updatedRects = Array.from(
      minimap.shadowRoot?.querySelectorAll('rect.minimap-node') ?? [],
    );
    expect(updatedRects).toHaveLength(2);
    expect(updatedRects[0]).toBe(initialRects[0]);
    expect(updatedRects[1]).toBe(initialRects[1]);

    expect(svgEl?.getAttribute('viewBox')).not.toBe(initialViewBox);
    expect(maskEl?.getAttribute('d')).not.toBe(initialMaskPath);
    expect(viewportEl?.getAttribute('x')).not.toBe(initialViewportX);
  });

  test('empty graph keeps a stable _cachedRects reference across transform updates', async () => {
    const transformSignal = signal<Transform>([0, 0, 1]);
    const nodeLookup = new Map<string, InternalNodeBase>();

    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap
        .nodeLookup="${nodeLookup}"
        .nodesVersion="${0}"
        .transformSignal="${transformSignal}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>
    `);

    expect(
      minimap.shadowRoot?.querySelectorAll('rect.minimap-node'),
    ).toHaveLength(0);

    const initialCachedRects = (minimap as unknown as MinimapCacheInternals)
      ._cachedRects;
    const mapSpy = vi.spyOn(initialCachedRects, 'map');

    transformSignal.set([-50, 30, 1.25]);
    await minimap.updateComplete;
    transformSignal.set([100, -20, 0.8]);
    await minimap.updateComplete;

    expect((minimap as unknown as MinimapCacheInternals)._cachedRects).toBe(
      initialCachedRects,
    );
    expect(mapSpy).not.toHaveBeenCalled();
  });

  test('incrementing nodesVersion updates rendered rect coordinates', async () => {
    const nodeLookup = new Map<string, InternalNodeBase>([
      ['n1', makeInternalNode('n1', 10, 20, 100, 40)],
    ]);

    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap
        .nodeLookup="${nodeLookup}"
        .nodesVersion="${1}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>
    `);

    const rectBefore = minimap.shadowRoot?.querySelector('rect.minimap-node');
    expect(rectBefore?.getAttribute('x')).toBe('10');
    expect(rectBefore?.getAttribute('y')).toBe('20');
    expect(rectBefore?.getAttribute('width')).toBe('100');
    expect(rectBefore?.getAttribute('height')).toBe('40');

    // Mutate nodeLookup in place (same Map, same size) and bump nodesVersion
    nodeLookup.set('n1', makeInternalNode('n1', 250, 180, 160, 90));
    minimap.nodesVersion = 2;
    await minimap.updateComplete;

    const rectAfter = minimap.shadowRoot?.querySelector('rect.minimap-node');
    expect(rectAfter?.getAttribute('x')).toBe('250');
    expect(rectAfter?.getAttribute('y')).toBe('180');
    expect(rectAfter?.getAttribute('width')).toBe('160');
    expect(rectAfter?.getAttribute('height')).toBe('90');
  });

  test('changing nodeLookup.size adds rects and clears them when the last node is removed', async () => {
    const nodeLookup = new Map<string, InternalNodeBase>([
      ['n1', makeInternalNode('n1', 0, 0, 100, 50)],
    ]);

    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap
        .nodeLookup="${nodeLookup}"
        .nodesVersion="${1}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>
    `);

    expect(
      minimap.shadowRoot?.querySelectorAll('rect.minimap-node'),
    ).toHaveLength(1);

    // Add a node without bumping nodesVersion
    nodeLookup.set('n2', makeInternalNode('n2', 200, 100, 80, 40));
    minimap.requestUpdate();
    await minimap.updateComplete;

    const twoRects = minimap.shadowRoot?.querySelectorAll('rect.minimap-node');
    expect(twoRects).toHaveLength(2);
    expect(twoRects?.[1]?.getAttribute('data-node-id')).toBe('n2');

    // Remove all nodes without bumping nodesVersion
    nodeLookup.clear();
    minimap.requestUpdate();
    await minimap.updateComplete;

    expect(
      minimap.shadowRoot?.querySelectorAll('rect.minimap-node'),
    ).toHaveLength(0);

    // Subsequent transform update on empty graph keeps stable empty cache
    const emptyCacheRef = (minimap as unknown as MinimapCacheInternals)
      ._cachedRects;
    minimap.transform = [-40, -20, 1.2];
    await minimap.updateComplete;
    expect((minimap as unknown as MinimapCacheInternals)._cachedRects).toBe(
      emptyCacheRef,
    );
  });

  test('swapping nodeLookup to a new same-sized Map without incrementing nodesVersion rebuilds rects', async () => {
    const firstLookup = new Map<string, InternalNodeBase>([
      ['a', makeInternalNode('a', 0, 0, 100, 50)],
      ['b', makeInternalNode('b', 150, 50, 100, 50)],
    ]);

    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap
        .nodeLookup="${firstLookup}"
        .nodesVersion="${1}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>
    `);

    const secondLookup = new Map<string, InternalNodeBase>([
      ['c', makeInternalNode('c', 400, 300, 200, 80)],
      ['d', makeInternalNode('d', 700, 450, 180, 70)],
    ]);

    // Same size (2) and same nodesVersion (1), but new Map reference
    minimap.nodeLookup = secondLookup;
    await minimap.updateComplete;

    const rects = Array.from(
      minimap.shadowRoot?.querySelectorAll('rect.minimap-node') ?? [],
    );
    expect(rects).toHaveLength(2);
    expect(rects[0].getAttribute('data-node-id')).toBe('c');
    expect(rects[0].getAttribute('x')).toBe('400');
    expect(rects[0].getAttribute('y')).toBe('300');
    expect(rects[0].getAttribute('width')).toBe('200');
    expect(rects[1].getAttribute('data-node-id')).toBe('d');
    expect(rects[1].getAttribute('x')).toBe('700');
    expect(rects[1].getAttribute('y')).toBe('450');
  });

  test('updateNodeBounds updates rect attributes imperatively and persists across transform-only frames', async () => {
    const transformSignal = signal<Transform>([0, 0, 1]);
    const nodeLookup = new Map<string, InternalNodeBase>([
      ['n1', makeInternalNode('n1', 0, 0, 100, 50)],
    ]);

    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap
        .nodeLookup="${nodeLookup}"
        .nodesVersion="${1}"
        .transformSignal="${transformSignal}"
        .width="${800}"
        .height="${600}"
      ></lit-minimap>
    `);

    minimap.updateNodeBounds([
      {id: 'n1', x: 500, y: 400, width: 130, height: 65},
    ]);

    const rect = minimap.shadowRoot?.querySelector('rect.minimap-node');
    expect(rect?.getAttribute('x')).toBe('500');
    expect(rect?.getAttribute('y')).toBe('400');
    expect(rect?.getAttribute('width')).toBe('130');
    expect(rect?.getAttribute('height')).toBe('65');

    // Transform-only frame must not overwrite the imperatively updated rect
    transformSignal.set([-30, -20, 1.1]);
    await minimap.updateComplete;

    expect(rect?.getAttribute('x')).toBe('500');
    expect(rect?.getAttribute('y')).toBe('400');
    expect(rect?.getAttribute('width')).toBe('130');
    expect(rect?.getAttribute('height')).toBe('65');
  });
});
