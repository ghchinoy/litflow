import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

interface NodeBox {
  id: string;
  type: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function attachInvariants(page: Page) {
  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    } else if (msg.type() === 'warning') {
      const text = msg.text();
      if (!text.includes('Lit is in dev mode')) {
        consoleWarnings.push(text);
      }
    }
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  return () => {
    expect(consoleErrors, 'console errors').toEqual([]);
    expect(consoleWarnings, 'console warnings').toEqual([]);
    expect(pageErrors, 'page errors').toEqual([]);
    expect(failedRequests, 'HTTP >=400 responses').toEqual([]);
  };
}

async function getNodeBoxes(page: Page): Promise<NodeBox[]> {
  return page.evaluate(() => {
    const flow = document.querySelector('lit-flow');
    if (!flow?.shadowRoot) return [];
    const nodes = Array.from(
      flow.shadowRoot.querySelectorAll<HTMLElement>('.xyflow__node'),
    );
    return nodes.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.dataset.id || '',
        type: el.getAttribute('type') || 'default',
        text: (el.textContent || '').trim(),
        x: Math.round(r.x),
        y: Math.round(r.y),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });
  });
}

async function getRenderedEdgeCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const flow = document.querySelector('lit-flow');
    if (!flow?.shadowRoot) return 0;
    return Array.from(
      flow.shadowRoot.querySelectorAll<SVGPathElement>('.xyflow__edge-path'),
    ).filter((p) => (p.getAttribute('d') || '').length > 5).length;
  });
}

function expectNoSiblingOverlap(boxes: NodeBox[]) {
  const leafNodes = boxes.filter((b) => b.type !== 'group');
  for (let i = 0; i < leafNodes.length; i++) {
    for (let j = i + 1; j < leafNodes.length; j++) {
      const a = leafNodes[i];
      const b = leafNodes[j];
      const overlap =
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;
      expect(
        overlap,
        `Nodes "${a.id}" (${a.x},${a.y} ${a.width}x${a.height}) and "${b.id}" (${b.x},${b.y} ${b.width}x${b.height}) overlap`,
      ).toBe(false);
    }
  }
}

const ALL_EXAMPLES: Array<{
  name: string;
  path: string;
  expectedNodes: number;
  expectedEdges: number;
  waitMs?: number;
}> = [
  {
    name: 'basic',
    path: '/examples/basic/index.html',
    expectedNodes: 4,
    expectedEdges: 4,
  },
  {
    name: 'overview',
    path: '/examples/overview/index.html',
    expectedNodes: 9,
    expectedEdges: 7,
  },
  {
    name: 'multiple-handles',
    path: '/examples/multiple-handles/index.html',
    expectedNodes: 4,
    expectedEdges: 3,
  },
  {
    name: 'dynamic-interactivity',
    path: '/examples/dynamic-interactivity/index.html',
    expectedNodes: 2,
    expectedEdges: 1,
  },
  {
    name: 'custom-nodes',
    path: '/examples/custom-nodes/index.html',
    expectedNodes: 4,
    expectedEdges: 4,
  },
  {
    name: 'custom-edges',
    path: '/examples/custom-edges/index.html',
    expectedNodes: 5,
    expectedEdges: 4,
  },
  {
    name: 'subflows',
    path: '/examples/subflows/index.html',
    expectedNodes: 4,
    expectedEdges: 2,
  },
  {
    name: 'static-display',
    path: '/examples/static-display/index.html',
    expectedNodes: 4,
    expectedEdges: 2,
  },
  {
    name: 'drag-and-drop',
    path: '/examples/drag-and-drop/index.html',
    expectedNodes: 1,
    expectedEdges: 0,
  },
  {
    name: 'edge-markers',
    path: '/examples/edge-markers/index.html',
    expectedNodes: 6,
    expectedEdges: 3,
  },
  {
    name: 'marquee-selection',
    path: '/examples/marquee-selection/index.html',
    expectedNodes: 5,
    expectedEdges: 4,
  },
  {
    name: 'designer',
    path: '/examples/designer/index.html',
    expectedNodes: 3,
    expectedEdges: 2,
  },
  {
    name: 'designer/resizer',
    path: '/examples/designer/resizer.html',
    expectedNodes: 2,
    expectedEdges: 1,
    waitMs: 700,
  },
  {
    name: 'auto-layout',
    path: '/examples/auto-layout/index.html',
    expectedNodes: 7,
    expectedEdges: 7,
    waitMs: 700,
  },
  {
    name: 'dynamic-layout',
    path: '/examples/dynamic-layout/index.html',
    expectedNodes: 5,
    expectedEdges: 4,
    waitMs: 700,
  },
  {
    name: 'org-chart',
    path: '/examples/org-chart/index.html',
    expectedNodes: 11,
    expectedEdges: 10,
    waitMs: 700,
  },
  {
    name: 'subgraph-isolation',
    path: '/examples/subgraph-isolation/index.html',
    expectedNodes: 7,
    expectedEdges: 6,
    waitMs: 700,
  },
  {
    name: 'schema-node',
    path: '/examples/schema-node/index.html',
    expectedNodes: 3,
    expectedEdges: 2,
  },
  {
    name: 'validation',
    path: '/examples/validation/index.html',
    expectedNodes: 5,
    expectedEdges: 2,
  },
  {
    name: 'theming',
    path: '/examples/theming/index.html',
    expectedNodes: 3,
    expectedEdges: 2,
  },
  {
    name: 'keyhive-inspector',
    path: '/examples/keyhive-inspector/index.html',
    expectedNodes: 7,
    expectedEdges: 6,
  },
  {
    name: 'authority-multigraph',
    path: '/examples/authority-multigraph/index.html',
    expectedNodes: 5,
    expectedEdges: 8,
  },
  {
    name: 'layout-adapters',
    path: '/examples/layout-adapters/index.html',
    expectedNodes: 11,
    expectedEdges: 5,
    waitMs: 700,
  },
  {
    name: 'keyhive-beekem-paths',
    path: '/examples/keyhive-beekem-paths/index.html',
    expectedNodes: 7,
    expectedEdges: 6,
  },
  {
    name: 'floating-edges',
    path: '/examples/floating-edges/index.html',
    expectedNodes: 8,
    expectedEdges: 9,
  },
];

test.describe('All 25 LitFlow examples smoke & geometry invariants', () => {
  for (const example of ALL_EXAMPLES) {
    test(`${example.name} renders without errors or overlapping nodes`, async ({
      page,
    }) => {
      const assertClean = attachInvariants(page);
      await page.goto(example.path);
      await page.waitForTimeout(example.waitMs ?? 350);

      const boxes = await getNodeBoxes(page);
      expect(boxes).toHaveLength(example.expectedNodes);
      for (const box of boxes) {
        expect(box.width, `node "${box.id}" width`).toBeGreaterThan(20);
        expect(box.height, `node "${box.id}" height`).toBeGreaterThan(20);
      }
      expectNoSiblingOverlap(boxes);

      const edgeCount = await getRenderedEdgeCount(page);
      expect(edgeCount).toBe(example.expectedEdges);

      assertClean();
    });
  }
});

test.describe('Deep behavioral & regression tests', () => {
  test('auto-layout orders left-to-right and reflows on Organic strategy', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/auto-layout/index.html');
    await page.waitForTimeout(700);

    const hierarchical = await getNodeBoxes(page);
    const start = hierarchical.find((n) => n.id === 'start')!;
    const end = hierarchical.find((n) => n.id === 'end')!;
    expect(start.x).toBeLessThan(end.x);

    await page.selectOption('#strategy', 'organic');
    await page.waitForTimeout(700);

    const organic = await getNodeBoxes(page);
    const moved = organic.filter((o) => {
      const h = hierarchical.find((x) => x.id === o.id)!;
      return Math.abs(o.x - h.x) > 5 || Math.abs(o.y - h.y) > 5;
    });
    expect(moved.length).toBeGreaterThanOrEqual(4);
    assertClean();
  });

  test('designer/resizer hides toolbar until selection and drags to resize', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/designer/resizer.html');
    await page.waitForTimeout(700);

    const inspect = () =>
      page.evaluate(() => {
        const flow = document.querySelector('lit-flow')!;
        const node1 = flow.shadowRoot!.querySelector<HTMLElement>(
          '.xyflow__node[data-id="1"]',
        )!;
        const node2 = flow.shadowRoot!.querySelector<HTMLElement>(
          '.xyflow__node[data-id="2"]',
        )!;
        const toolbar = node1.querySelector('lit-node-toolbar');
        const resizeHandle = node1.querySelector<HTMLElement>('.resize-handle');
        const r1 = node1.getBoundingClientRect();
        const rh = resizeHandle ? resizeHandle.getBoundingClientRect() : null;
        return {
          hasToolbar: !!toolbar,
          hasResizeHandle: !!resizeHandle,
          sourcePos: node1
            .querySelector('lit-handle[type="source"]')
            ?.getAttribute('data-handlepos'),
          targetPos: node2
            .querySelector('lit-handle[type="target"]')
            ?.getAttribute('data-handlepos'),
          width: Math.round(r1.width),
          height: Math.round(r1.height),
          center: {x: r1.x + r1.width / 2, y: r1.y + r1.height / 2},
          handleCenter: rh
            ? {x: rh.x + rh.width / 2, y: rh.y + rh.height / 2}
            : null,
        };
      });

    const before = await inspect();
    expect(before.hasToolbar).toBe(false);
    expect(before.hasResizeHandle).toBe(false);
    expect(before.sourcePos).toBe('right');
    expect(before.targetPos).toBe('left');

    await page.mouse.click(before.center.x, before.center.y);
    await page.waitForTimeout(150);

    const selected = await inspect();
    expect(selected.hasToolbar).toBe(true);
    expect(selected.hasResizeHandle).toBe(true);
    expect(selected.handleCenter).not.toBeNull();

    await page.mouse.move(selected.handleCenter!.x, selected.handleCenter!.y);
    await page.mouse.down();
    await page.mouse.move(
      selected.handleCenter!.x + 60,
      selected.handleCenter!.y + 60,
      {steps: 8},
    );
    await page.mouse.up();
    await page.waitForTimeout(150);

    const resized = await inspect();
    expect(resized.width).toBeGreaterThan(selected.width + 40);
    expect(resized.height).toBeGreaterThan(selected.height + 40);
    assertClean();
  });

  test('schema-node exposes horizontal ports and runs MockRunner live', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/schema-node/index.html');
    await page.waitForTimeout(400);

    const handles = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow')!;
      return Array.from(
        flow.shadowRoot!.querySelectorAll('lit-schema-node lit-handle'),
      ).map((h) => ({
        type: h.getAttribute('type'),
        pos: h.getAttribute('data-handlepos'),
      }));
    });
    expect(
      handles.filter((h) => h.type === 'target').every((h) => h.pos === 'left'),
    ).toBe(true);
    expect(
      handles
        .filter((h) => h.type === 'source')
        .every((h) => h.pos === 'right'),
    ).toBe(true);

    await page.click('#run-btn');
    await page.waitForFunction(
      () => {
        const flow = document.querySelector('lit-flow')!;
        const chiclets = Array.from(
          flow.shadowRoot!.querySelectorAll<any>('lit-chiclet'),
        );
        const texts = chiclets.map((c) => `${c.label}: ${c.value}`);
        return (
          texts.some((t) => t.includes('Response: Hello from Gemini!')) &&
          texts.some((t) => t.includes('Final Text: Hello from Gemini!'))
        );
      },
      {timeout: 5000},
    );
    assertClean();
  });

  test('multiple-handles binds distinct data-handleid ports', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/multiple-handles/index.html');
    await page.waitForTimeout(400);

    const handleIds = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow')!;
      return Array.from(
        flow.shadowRoot!.querySelectorAll('multiple-handles-node lit-handle'),
      ).map((h) => h.getAttribute('data-handleid'));
    });
    expect(handleIds).toEqual(['a', 'b', 'out']);
    assertClean();
  });

  test('org-chart renders top-down with CEO above reports', async ({page}) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/org-chart/index.html');
    await page.waitForTimeout(700);

    const boxes = await getNodeBoxes(page);
    const ceo = boxes.find((n) => n.id === 'ceo')!;
    const cto = boxes.find((n) => n.id === 'cto')!;
    const mgr = boxes.find((n) => n.id === 'eng-m1')!;
    expect(ceo.y).toBeLessThan(cto.y);
    expect(cto.y).toBeLessThan(mgr.y);
    assertClean();
  });

  test('dynamic-layout toggles LR to TB orientation cleanly', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/dynamic-layout/index.html');
    await page.waitForTimeout(700);

    const lrBoxes = await getNodeBoxes(page);
    expect(lrBoxes.find((n) => n.id === '1')!.x).toBeLessThan(
      lrBoxes.find((n) => n.id === '4')!.x,
    );

    await page.click('#btn-tb');
    await page.waitForTimeout(700);

    const tbBoxes = await getNodeBoxes(page);
    expect(tbBoxes.find((n) => n.id === '1')!.y).toBeLessThan(
      tbBoxes.find((n) => n.id === '4')!.y,
    );
    assertClean();
  });

  test('subgraph-isolation hides unrelated nodes and clears cleanly', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/subgraph-isolation/index.html');
    await page.waitForTimeout(700);

    expect((await getNodeBoxes(page)).length).toBe(7);
    await page.click('#isolate-process');
    await page.waitForTimeout(300);

    const isolatedIds = (await getNodeBoxes(page)).map((n) => n.id);
    expect(isolatedIds).toContain('b');
    expect(isolatedIds).not.toContain('orphan');

    await page.click('#clear');
    await page.waitForTimeout(300);
    expect((await getNodeBoxes(page)).length).toBe(7);
    assertClean();
  });

  test('validation enforces isValidConnection rules and snap-to-grid toggle', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/validation/index.html');
    await page.waitForTimeout(400);

    const results = await page.evaluate(() => {
      const flow = document.getElementById('flow') as any;
      return {
        snapInitial: flow.snapToGrid,
        selfLoop: flow.isValidConnection({
          source: 'processor',
          target: 'processor',
        }),
        lockedTarget: flow.isValidConnection({
          source: 'source-b',
          target: 'locked',
        }),
        duplicateEdge: flow.isValidConnection({
          source: 'source-a',
          target: 'processor',
        }),
        validEdge: flow.isValidConnection({
          source: 'source-b',
          target: 'processor',
        }),
      };
    });

    expect(results.snapInitial).toBe(true);
    expect(results.selfLoop).toBe(false);
    expect(results.lockedTarget).toBe(false);
    expect(results.duplicateEdge).toBe(false);
    expect(results.validEdge).toBe(true);

    await page.uncheck('#snap-toggle');
    const snapAfter = await page.evaluate(
      () => (document.getElementById('flow') as any).snapToGrid,
    );
    expect(snapAfter).toBe(false);

    // Record connect and connect-invalid events during real pointer drags
    await page.evaluate(() => {
      const flow = document.getElementById('flow')!;
      (window as any).__connectEvents = [];
      (window as any).__connectInvalidEvents = [];
      flow.addEventListener('connect', (e: Event) => {
        (window as any).__connectEvents.push((e as CustomEvent).detail);
      });
      flow.addEventListener('connect-invalid', (e: Event) => {
        (window as any).__connectInvalidEvents.push((e as CustomEvent).detail);
      });
    });

    const getHandleCenter = async (
      nodeId: string,
      type: 'source' | 'target',
    ) => {
      return page.evaluate(
        ({nodeId, type}) => {
          const flow = document.getElementById('flow');
          const handle = flow?.shadowRoot?.querySelector(
            `.xyflow__node[data-id="${nodeId}"] lit-handle[type="${type}"]`,
          );
          if (!handle) {
            throw new Error(`Handle not found for ${nodeId} (${type})`);
          }
          const r = handle.getBoundingClientRect();
          return {x: r.left + r.width / 2, y: r.top + r.height / 2};
        },
        {nodeId, type},
      );
    };

    const dragBetween = async (
      from: {x: number; y: number},
      to: {x: number; y: number},
    ) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, {steps: 10});
      await page.mouse.up();
      await page.waitForTimeout(100);
    };

    const sourceBOut = await getHandleCenter('source-b', 'source');
    const lockedIn = await getHandleCenter('locked', 'target');
    const sourceAOut = await getHandleCenter('source-a', 'source');
    const processorIn = await getHandleCenter('processor', 'target');
    const processorOut = await getHandleCenter('processor', 'source');

    // Invalid drag 1: locked target (source-b -> locked)
    await dragBetween(sourceBOut, lockedIn);
    // Invalid drag 2: duplicate edge (source-a -> processor)
    await dragBetween(sourceAOut, processorIn);
    // Invalid drag 3: self-loop (processor -> processor)
    await dragBetween(processorOut, processorIn);
    // Empty-canvas drop: should not emit connect-invalid
    await dragBetween(sourceBOut, {x: sourceBOut.x, y: sourceBOut.y + 140});
    // Valid drag: source-b -> processor
    await dragBetween(sourceBOut, processorIn);

    const dragResults = await page.evaluate(() => ({
      connect: (window as any).__connectEvents,
      connectInvalid: (window as any).__connectInvalidEvents,
      logItems: Array.from(document.querySelectorAll('#log-list li')).map(
        (li) => (li.textContent || '').trim(),
      ),
    }));

    expect(dragResults.connectInvalid).toEqual([
      {
        source: 'source-b',
        sourceHandle: null,
        target: 'locked',
        targetHandle: null,
      },
      {
        source: 'source-a',
        sourceHandle: null,
        target: 'processor',
        targetHandle: null,
      },
      {
        source: 'processor',
        sourceHandle: null,
        target: 'processor',
        targetHandle: null,
      },
    ]);
    expect(dragResults.connect).toEqual([
      expect.objectContaining({
        source: 'source-b',
        target: 'processor',
      }),
    ]);
    expect(dragResults.logItems).toContain('Rejected: source-b → locked');
    expect(dragResults.logItems).toContain('Rejected: source-a → processor');
    expect(dragResults.logItems).toContain('Rejected: processor → processor');
    expect(dragResults.logItems).toContain('Accepted: source-b → processor');
    expect(await getRenderedEdgeCount(page)).toBe(3);

    assertClean();
  });

  test('designer property inspector, edge config UI, and canvas actions toolbar work live', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(400);

    // Select node 1 and edit its label via Properties tab
    const box1 = (await getNodeBoxes(page)).find((n) => n.id === '1')!;
    await page.mouse.click(box1.x + box1.width / 2, box1.y + box1.height / 2);
    await page.waitForTimeout(150);

    await expect(page.locator('#node-props-form')).toBeVisible();
    await expect(page.locator('#action-delete')).toBeEnabled();
    await page.fill('#prop-node-label', 'Renamed Input');
    await page.waitForTimeout(150);

    const updatedBox1 = (await getNodeBoxes(page)).find((n) => n.id === '1')!;
    expect(updatedBox1.text).toContain('Renamed Input');

    // Switch to Raw JSON tab and verify live sync
    await page.click('#tab-json');
    await expect(page.locator('#json-editor')).toBeVisible();
    expect(await page.locator('#json-editor').inputValue()).toContain(
      'Renamed Input',
    );
    await page.click('#tab-properties');

    // Select edge e1-2 programmatically via click on its interaction path and edit edge props
    await page.evaluate(() => {
      const flow = document.getElementById('flow')!;
      const hit = flow.shadowRoot!.querySelector(
        'g[data-edge-id="e1-2"] .xyflow__edge-interaction',
      ) as SVGPathElement;
      hit.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });
    await page.waitForTimeout(150);

    await expect(page.locator('#edge-props-form')).toBeVisible();
    await page.fill('#prop-edge-label', 'Data Stream');
    await page.selectOption('#prop-edge-type', 'smoothstep');
    await page.check('#prop-edge-animated');
    await page.waitForTimeout(150);

    const edgeState = await page.evaluate(() => {
      const flow = document.getElementById('flow') as any;
      const edge = flow.edges.find((e: any) => e.id === 'e1-2');
      const path = flow.shadowRoot.querySelector(
        'g[data-edge-id="e1-2"] .xyflow__edge-path',
      );
      return {
        label: edge.label,
        type: edge.type,
        animated: edge.animated,
        hasAnimatedClass: path?.classList.contains('animated'),
      };
    });
    expect(edgeState).toEqual({
      label: 'Data Stream',
      type: 'smoothstep',
      animated: true,
      hasAnimatedClass: true,
    });

    // Open and close Help modal via Canvas Actions Toolbar
    await page.click('#action-help');
    await expect(page.locator('#help-modal')).toHaveClass(/open/);
    await page.click('#close-help');
    await expect(page.locator('#help-modal')).not.toHaveClass(/open/);

    // Clear Graph empties canvas
    await page.click('#action-clear');
    await page.waitForTimeout(150);
    expect((await getNodeBoxes(page)).length).toBe(0);
    assertClean();
  });

  test('designer interim connection line tracks mouse pointer accurately under pan/zoom', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/designer/index.html');
    // Wait for Designer's initial setTimeout(() => flow.fitView(), 150) + 400ms transition to settle
    await page.waitForFunction(
      () => {
        const flow = document.getElementById('flow') as any;
        return Boolean(flow && flow.viewport && flow.viewport.x > 0);
      },
      {timeout: 5000},
    );
    await page.waitForTimeout(450);

    const handleCenter = await page.evaluate(() => {
      const flow = document.getElementById('flow')!;
      const handle = flow.shadowRoot!.querySelector(
        '.xyflow__node[data-id="1"] lit-handle[type="source"]',
      ) as HTMLElement;
      const r = handle.getBoundingClientRect();
      return {x: r.x + r.width / 2, y: r.y + r.height / 2};
    });

    // Drag 120px right and 90px down from the handle
    const targetX = handleCenter.x + 120;
    const targetY = handleCenter.y + 90;

    await page.mouse.move(handleCenter.x, handleCenter.y);
    await page.mouse.down();
    await page.mouse.move(targetX, targetY, {steps: 8});
    await page.waitForFunction(
      () => {
        const flow = document.getElementById('flow');
        return !!flow?.shadowRoot?.querySelector('.xyflow__connection-path');
      },
      {timeout: 3000},
    );

    const endpoint = await page.evaluate(() => {
      const flow = document.getElementById('flow')!;
      const path = flow.shadowRoot!.querySelector(
        '.xyflow__connection-path',
      ) as SVGPathElement | null;
      if (!path) return null;
      const len = path.getTotalLength();
      const pt = path.getPointAtLength(len);
      const ctm = path.getScreenCTM();
      if (!ctm) return null;
      return {
        screenX: pt.x * ctm.a + pt.y * ctm.c + ctm.e,
        screenY: pt.x * ctm.b + pt.y * ctm.d + ctm.f,
      };
    });

    await page.mouse.up();

    expect(endpoint).not.toBeNull();
    expect(Math.abs(endpoint!.screenX - targetX)).toBeLessThan(8);
    expect(Math.abs(endpoint!.screenY - targetY)).toBeLessThan(8);
    assertClean();
  });

  test('theming switches color-mode dark and custom brand presets across nodes and controls', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.emulateMedia({colorScheme: 'light'});
    await page.goto('/examples/theming/index.html');
    await page.waitForTimeout(400);

    const parseRgb = (color: string): [number, number, number] => {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!match) {
        throw new Error(`Unexpected RGB color: ${color}`);
      }
      return [Number(match[1]), Number(match[2]), Number(match[3])];
    };

    const relativeLuminance = ([r, g, b]: [number, number, number]): number => {
      const toLinear = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    };

    const contrastRatio = (fg: string, bg: string): number => {
      const l1 = relativeLuminance(parseRgb(fg));
      const l2 = relativeLuminance(parseRgb(bg));
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    };

    const getThemeState = () =>
      page.evaluate(() => {
        const flow = document.getElementById('flow')!;
        const node = flow.shadowRoot!.querySelector(
          '.xyflow__node[data-id="start"]',
        ) as HTMLElement;
        const schemaBox = flow.shadowRoot!.querySelector(
          'lit-schema-node .node-container',
        ) as HTMLElement;
        const toolbar = document.querySelector('.toolbar') as HTMLElement;
        const toolbarLabel = document.querySelector(
          '.toolbar .toolbar-label',
        ) as HTMLElement;
        const activeBtn = document.querySelector(
          '.toolbar button.active',
        ) as HTMLElement;
        const inactiveBtn = document.querySelector(
          '.toolbar button:not(.active)',
        ) as HTMLElement;

        return {
          colorMode: flow.getAttribute('color-mode'),
          dataTheme: document.documentElement.getAttribute('data-theme'),
          colorScheme: getComputedStyle(document.documentElement).colorScheme,
          pageBg: getComputedStyle(document.body).backgroundColor,
          hostBg: getComputedStyle(flow).backgroundColor,
          nodeBg: getComputedStyle(node).backgroundColor,
          schemaBg: getComputedStyle(schemaBox).backgroundColor,
          toolbarBg: getComputedStyle(toolbar).backgroundColor,
          linkColor: getComputedStyle(toolbarLabel).color,
          activeBtnBg: getComputedStyle(activeBtn).backgroundColor,
          activeBtnColor: getComputedStyle(activeBtn).color,
          inactiveBtnBg: getComputedStyle(inactiveBtn).backgroundColor,
          inactiveBtnColor: getComputedStyle(inactiveBtn).color,
        };
      });

    const expectAccessibleChrome = (
      state: Awaited<ReturnType<typeof getThemeState>>,
      label: string,
    ) => {
      expect(
        contrastRatio(state.linkColor, state.toolbarBg),
        `${label}: back-link contrast`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(state.inactiveBtnColor, state.inactiveBtnBg),
        `${label}: inactive button contrast`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(state.activeBtnColor, state.activeBtnBg),
        `${label}: active button contrast`,
      ).toBeGreaterThanOrEqual(4.5);
    };

    const light = await getThemeState();
    expect(light.colorMode).toBe('light');
    expect(light.dataTheme).toBe('light');
    expect(light.colorScheme).toBe('light');
    expectAccessibleChrome(light, 'light');

    await page.click('#preset-dark');
    await page.waitForTimeout(150);
    const dark = await getThemeState();
    expect(dark.colorMode).toBe('dark');
    expect(dark.dataTheme).toBe('dark');
    expect(dark.colorScheme).toBe('dark');
    expect(dark.hostBg).not.toBe(light.hostBg);
    expect(dark.nodeBg).not.toBe(light.nodeBg);
    expect(dark.schemaBg).not.toBe(light.schemaBg);
    expect(dark.toolbarBg).not.toBe(light.toolbarBg);
    expect(dark.linkColor).not.toBe(light.linkColor);
    expect(dark.inactiveBtnBg).not.toBe(light.inactiveBtnBg);
    expect(dark.activeBtnBg).not.toBe(light.activeBtnBg);
    expectAccessibleChrome(dark, 'dark');

    await page.click('#preset-blueprint');
    await page.waitForTimeout(150);
    const blueprint = await getThemeState();
    expect(blueprint.colorMode).toBe('dark');
    expect(blueprint.dataTheme).toBe('blueprint');
    expect(blueprint.colorScheme).toBe('dark');
    expect(blueprint.hostBg).toBe('rgb(7, 25, 47)');
    expect(blueprint.nodeBg).toBe('rgb(12, 39, 72)');
    expect(blueprint.toolbarBg).toBe('rgb(12, 39, 72)');
    expectAccessibleChrome(blueprint, 'blueprint');

    await page.click('#preset-editorial');
    await page.waitForTimeout(150);
    const editorial = await getThemeState();
    expect(editorial.colorMode).toBe('light');
    expect(editorial.dataTheme).toBe('editorial');
    expect(editorial.colorScheme).toBe('light');
    expect(editorial.hostBg).toBe('rgb(250, 246, 240)');
    expect(editorial.toolbarBg).toBe('rgb(255, 253, 249)');
    expectAccessibleChrome(editorial, 'editorial');

    await page.click('#preset-system');
    await page.waitForTimeout(150);
    const systemLight = await getThemeState();
    expect(systemLight.colorMode).toBe('system');
    expect(systemLight.dataTheme).toBe('system');
    expect(systemLight.colorScheme).toBe('light');
    expect(systemLight.toolbarBg).toBe(light.toolbarBg);
    expect(systemLight.hostBg).toBe(light.hostBg);
    expectAccessibleChrome(systemLight, 'system (light)');

    // Live OS prefers-color-scheme change updates toolbar chrome & lit-flow without reload
    await page.emulateMedia({colorScheme: 'dark'});
    await page.waitForTimeout(150);
    const systemDark = await getThemeState();
    expect(systemDark.colorMode).toBe('system');
    expect(systemDark.dataTheme).toBe('system');
    expect(systemDark.colorScheme).toBe('dark');
    expect(systemDark.toolbarBg).toBe(dark.toolbarBg);
    expect(systemDark.linkColor).toBe(dark.linkColor);
    expect(systemDark.hostBg).toBe(dark.hostBg);
    expectAccessibleChrome(systemDark, 'system (dark)');

    await page.emulateMedia({colorScheme: 'light'});
    await page.waitForTimeout(150);
    const systemLightAgain = await getThemeState();
    expect(systemLightAgain.colorScheme).toBe('light');
    expect(systemLightAgain.toolbarBg).toBe(light.toolbarBg);
    expect(systemLightAgain.hostBg).toBe(light.hostBg);

    assertClean();
  });

  test('marquee selection persists after mouseup and Designer reflows at 320px', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/marquee-selection/index.html');
    await page.waitForTimeout(400);

    await page.keyboard.down('Shift');
    await page.mouse.move(40, 70);
    await page.mouse.down();
    await page.mouse.move(1100, 720, {steps: 6});
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.waitForTimeout(150);

    const selectedNodes = await page.evaluate(() => {
      const flow = document.getElementById('selection-flow') as any;
      return (flow?.nodes || []).filter((n: any) => n.selected).length;
    });
    expect(selectedNodes).toBeGreaterThan(0);

    // Verify keyboard palette button + 320px mobile responsive layout in Designer
    await page.setViewportSize({width: 320, height: 800});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(350);

    const mobileMetrics = await page.evaluate(() => {
      const flow = document.getElementById('flow')!;
      const rect = flow.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        canvasWidth: Math.round(rect.width),
        canvasHeight: Math.round(rect.height),
        hasH1: !!document.querySelector('h1'),
        hasMain: !!document.querySelector('main'),
      };
    });
    expect(mobileMetrics.scrollWidth).toBeLessThanOrEqual(320);
    expect(mobileMetrics.canvasWidth).toBeGreaterThanOrEqual(280);
    expect(mobileMetrics.canvasHeight).toBeGreaterThanOrEqual(350);
    expect(mobileMetrics.hasH1).toBe(true);
    expect(mobileMetrics.hasMain).toBe(true);

    // Verify invalid JSON shows inline role=alert banner instead of blocking alert
    await page.click('#tab-json');
    await page.fill('#json-editor', '{invalid-json');
    await page.click('#apply-btn');
    const errorVisible = await page.locator('#json-error').isVisible();
    expect(errorVisible).toBe(true);
    assertClean();
  });

  test('overview controls zoom and minimap pan work on initial load and after dynamic toggling', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/overview/index.html');
    await page.waitForTimeout(400);

    const getViewport = () =>
      page.evaluate(() => {
        const flow = document.querySelector('lit-flow') as any;
        return {...flow.viewport};
      });

    const clickControl = async (label: string) => {
      await page.evaluate((ariaLabel) => {
        const flow = document.querySelector('lit-flow')!;
        const controls = flow.shadowRoot!.querySelector('lit-controls')!;
        const btn = controls.shadowRoot!.querySelector(
          `button[aria-label="${ariaLabel}"]`,
        ) as HTMLButtonElement;
        btn.click();
      }, label);
      await page.waitForTimeout(150);
    };

    const dragMinimap = async () => {
      const box = await page.evaluate(() => {
        const flow = document.querySelector('lit-flow')!;
        const minimap = flow.shadowRoot!.querySelector('lit-minimap')!;
        const svg = minimap.shadowRoot!.querySelector('svg')!;
        const r = svg.getBoundingClientRect();
        return {cx: r.x + r.width / 2, cy: r.y + r.height / 2};
      });
      await page.mouse.move(box.cx, box.cy);
      await page.mouse.down();
      await page.mouse.move(box.cx + 30, box.cy + 20, {steps: 5});
      await page.mouse.up();
      await page.waitForTimeout(150);
    };

    // 1. Initial load: controls zoom in & out
    const initial = await getViewport();
    await clickControl('Zoom In');
    const zoomedIn = await getViewport();
    expect(zoomedIn.zoom).toBeGreaterThan(initial.zoom);

    await clickControl('Zoom Out');
    const zoomedOut = await getViewport();
    expect(zoomedOut.zoom).toBeLessThan(zoomedIn.zoom);

    // 2. Initial load: minimap pan
    const beforePan = await getViewport();
    await dragMinimap();
    const afterPan = await getViewport();
    expect(
      Math.abs(afterPan.x - beforePan.x) > 1 ||
        Math.abs(afterPan.y - beforePan.y) > 1,
    ).toBe(true);

    // 3. Dynamically toggle controls off and back on, then zoom again
    await page.uncheck('#toggle-controls');
    await page.waitForTimeout(100);
    await page.check('#toggle-controls');
    await page.waitForTimeout(150);

    const beforeToggledZoom = await getViewport();
    await clickControl('Zoom In');
    const afterToggledZoom = await getViewport();
    expect(afterToggledZoom.zoom).toBeGreaterThan(beforeToggledZoom.zoom);

    // 4. Dynamically toggle minimap off and back on, then pan again
    await page.uncheck('#toggle-minimap');
    await page.waitForTimeout(100);
    await page.check('#toggle-minimap');
    await page.waitForTimeout(150);

    const beforeToggledPan = await getViewport();
    await dragMinimap();
    const afterToggledPan = await getViewport();
    expect(
      Math.abs(afterToggledPan.x - beforeToggledPan.x) > 1 ||
        Math.abs(afterToggledPan.y - beforeToggledPan.y) > 1,
    ).toBe(true);

    assertClean();
  });

  test('designer desktop drawers, sidebar seam fix, Clear Graph Undo, JSON round-trip, and dynamic sync badge', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(400);

    // 1. Standalone Back link visible and no duplicate Fit View button
    const backLink = page.locator('#back-link');
    await expect(backLink).toBeVisible();
    await expect(backLink).toHaveAttribute('href', '../index.html');
    await expect(page.locator('#action-fit')).toHaveCount(0);

    // 2. <lit-sidebar> fills .palette-pane width with no right border seam
    const sidebarFit = await page.evaluate(() => {
      const pane = document.getElementById('palette-pane')!;
      const sidebar = document.getElementById('sidebar')!;
      const paneRect = pane.getBoundingClientRect();
      const sidebarRect = sidebar.getBoundingClientRect();
      const borderRightWidth = getComputedStyle(sidebar).borderRightWidth;
      return {
        paneWidth: Math.round(paneRect.width),
        sidebarWidth: Math.round(sidebarRect.width),
        borderRightWidth,
      };
    });
    expect(
      Math.abs(sidebarFit.paneWidth - sidebarFit.sidebarWidth),
    ).toBeLessThanOrEqual(2);
    expect(sidebarFit.borderRightWidth).toBe('0px');

    // 3. Collapsible palette and inspector drawers toggle cleanly
    const initialCanvasWidth = await page.evaluate(
      () =>
        document.querySelector('.canvas-pane')!.getBoundingClientRect().width,
    );
    await page.click('#toggle-palette');
    await expect(page.locator('#palette-pane')).toBeHidden();
    await expect(page.locator('#toggle-palette')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await page.click('#toggle-inspector');
    await expect(page.locator('#inspector-pane')).toBeHidden();
    await expect(page.locator('#toggle-inspector')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const expandedCanvasWidth = await page.evaluate(
      () =>
        document.querySelector('.canvas-pane')!.getBoundingClientRect().width,
    );
    expect(expandedCanvasWidth).toBeGreaterThan(initialCanvasWidth + 500);

    // Re-expand both drawers
    await page.click('#toggle-palette');
    await page.click('#toggle-inspector');
    await expect(page.locator('#palette-pane')).toBeVisible();
    await expect(page.locator('#inspector-pane')).toBeVisible();

    // 4. Clear Graph empties canvas and Undo toast restores exact prior nodes and edges
    const beforeClear = await page.evaluate(() => {
      const flow = document.getElementById('flow') as any;
      return {
        nodes: flow.nodes.map((n: any) => ({id: n.id, width: n.width})),
        edges: flow.edges.map((e: any) => e.id),
      };
    });
    await page.click('#action-clear');
    await page.waitForTimeout(150);
    expect((await getNodeBoxes(page)).length).toBe(0);
    await expect(page.locator('#toast')).toHaveClass(/show/);
    await expect(page.locator('#toast-undo')).toBeVisible();

    await page.click('#toast-undo');
    await page.waitForTimeout(200);
    const afterUndo = await page.evaluate(() => {
      const flow = document.getElementById('flow') as any;
      return {
        nodes: flow.nodes.map((n: any) => ({id: n.id, width: n.width})),
        edges: flow.edges.map((e: any) => e.id),
      };
    });
    expect(afterUndo).toEqual(beforeClear);

    // 5. Dynamic #sync-indicator and JSON round-trip preserving width, height, resizable
    await page.click('#tab-json');
    await expect(page.locator('#sync-indicator')).toHaveText('MANUAL APPLY');

    await page.check('#auto-apply');
    await expect(page.locator('#sync-indicator')).toHaveText('LIVE SYNC ON');

    await page.uncheck('#auto-apply');
    await expect(page.locator('#sync-indicator')).toHaveText('MANUAL APPLY');

    const initialJson = JSON.parse(
      await page.locator('#json-editor').inputValue(),
    );
    expect(initialJson.nodes[0].width).toBe(150);
    initialJson.nodes[0].height = 92;
    initialJson.nodes[0].resizable = true;

    await page.fill('#json-editor', JSON.stringify(initialJson, null, 2));
    await page.click('#apply-btn');
    await page.waitForTimeout(150);

    const roundTripped = await page.evaluate(() => {
      const flow = document.getElementById('flow') as any;
      const n1 = flow.nodes.find((n: any) => n.id === '1');
      return {width: n1.width, height: n1.height, resizable: n1.resizable};
    });
    expect(roundTripped).toEqual({width: 150, height: 92, resizable: true});

    // Invalid JSON immediately updates #sync-indicator to JSON ERROR
    await page.fill('#json-editor', '{bad-json');
    await expect(page.locator('#sync-indicator')).toHaveText('JSON ERROR');

    assertClean();
  });

  test('designer mobile 390x844 layout renders without clipping or overlap and keeps toast in viewport', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 390, height: 844});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(400);

    const metrics = await page.evaluate(() => {
      const palette = document.getElementById('palette-pane')!;
      const paletteRect = palette.getBoundingClientRect();
      const checkboxes = [
        document.getElementById('toggle-orientation')!,
        document.getElementById('toggle-minimap')!,
        document.getElementById('toggle-snap')!,
      ];
      const allCheckboxesVisible = checkboxes.every((cb) => {
        const r = cb.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.bottom <= paletteRect.bottom + 2 &&
          r.right <= window.innerWidth
        );
      });
      const toolbarRect = document
        .querySelector('.canvas-toolbar')!
        .getBoundingClientRect();
      const flowRect = document.getElementById('flow')!.getBoundingClientRect();
      const inspectorRect = document
        .getElementById('inspector-pane')!
        .getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        allCheckboxesVisible,
        toolbarInsideFlowTop:
          toolbarRect.width > 0 &&
          toolbarRect.top >= flowRect.top - 1 &&
          toolbarRect.left >= flowRect.left - 1 &&
          toolbarRect.right <= flowRect.right + 1,
        inspectorHeight: Math.round(inspectorRect.height),
      };
    });

    expect(metrics.scrollWidth).toBeLessThanOrEqual(390);
    expect(metrics.allCheckboxesVisible).toBe(true);
    expect(metrics.toolbarInsideFlowTop).toBe(true);
    expect(metrics.inspectorHeight).toBeGreaterThanOrEqual(300);

    // Trigger Clear Graph toast and verify it stays inside the 390x844 viewport
    await page.click('#action-clear');
    await page.waitForTimeout(150);
    const toastBox = await page.locator('#toast').boundingBox();
    expect(toastBox).not.toBeNull();
    expect(toastBox!.x).toBeGreaterThanOrEqual(0);
    expect(toastBox!.x + toastBox!.width).toBeLessThanOrEqual(390);
    expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(844);

    assertClean();
  });

  test('designer embedded in 600px iframe hides Back link, fills sidebar, and toggles drawers', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/index.html');
    await page.setContent(`
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:16px;">
          <iframe
            id="designer-frame"
            src="/examples/designer/index.html"
            style="width:100%;height:600px;border:none;display:block;"
            title="LitFlow Designer"
          ></iframe>
        </body>
      </html>
    `);

    const frame = page.frameLocator('#designer-frame');
    await expect(frame.locator('#toggle-palette')).toBeVisible();
    await expect(frame.locator('#back-link')).toBeHidden();

    // Collapse and expand both drawers inside the iframe
    await frame.locator('#toggle-palette').click();
    await expect(frame.locator('#palette-pane')).toBeHidden();
    await frame.locator('#toggle-inspector').click();
    await expect(frame.locator('#inspector-pane')).toBeHidden();
    await frame.locator('#toggle-palette').click();
    await frame.locator('#toggle-inspector').click();
    await expect(frame.locator('#palette-pane')).toBeVisible();
    await expect(frame.locator('#inspector-pane')).toBeVisible();

    assertClean();
  });

  test('drag-and-drop palette adds nodes via mouse click and Enter key', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/drag-and-drop/index.html');
    await page.waitForTimeout(350);

    const getNodes = () =>
      page.evaluate(() => {
        const flow = document.getElementById('flow') as any;
        return flow.nodes.map((n: any) => ({
          id: n.id,
          type: n.type,
          x: n.position.x,
          y: n.position.y,
        }));
      });

    expect(await getNodes()).toHaveLength(1);

    // Click first palette button (Default Node)
    const defaultBtn = page.locator('lit-sidebar .palette-item').nth(0);
    await defaultBtn.click();
    await page.waitForTimeout(150);

    const afterClick = await getNodes();
    expect(afterClick).toHaveLength(2);
    expect(afterClick[1].type).toBe('default');

    // Focus second palette button (Input Node) and press Enter
    const inputBtn = page.locator('lit-sidebar .palette-item').nth(1);
    await inputBtn.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);

    const afterEnter = await getNodes();
    expect(afterEnter).toHaveLength(3);
    expect(afterEnter[2].type).toBe('input');

    // Verify unique IDs and staggered positions
    const ids = new Set(afterEnter.map((n: any) => n.id));
    expect(ids.size).toBe(3);
    expect(
      afterEnter[1].x !== afterEnter[2].x ||
        afterEnter[1].y !== afterEnter[2].y,
    ).toBe(true);

    assertClean();
  });

  test('overview palette adds nodes via click and Enter with group dimensions and custom defaults', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/overview/index.html');
    await page.waitForTimeout(400);

    const getNodes = () =>
      page.evaluate(() => {
        const flow = document.getElementById('overview-flow') as any;
        return flow.nodes.map((n: any) => ({
          id: n.id,
          type: n.type,
          width: n.width,
          height: n.height,
          data: n.data,
          x: n.position.x,
          y: n.position.y,
        }));
      });

    expect(await getNodes()).toHaveLength(9);

    // Click Default Node
    await page.locator('#overview-sidebar .palette-item').nth(0).click();
    await page.waitForTimeout(150);
    const afterDefault = await getNodes();
    expect(afterDefault).toHaveLength(10);
    expect(afterDefault[9].type).toBe('default');

    // Focus Gemini Image and activate via Enter
    const geminiImageBtn = page.locator(
      '#overview-sidebar .palette-item[aria-label="Add Gemini Image"]',
    );
    await geminiImageBtn.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const afterGeminiImage = await getNodes();
    expect(afterGeminiImage).toHaveLength(11);
    expect(afterGeminiImage[10].type).toBe('geminiImage');
    expect(afterGeminiImage[10].data.status).toBe('idle');

    // Click Group Container and verify non-zero dimensions and collapsed default
    const groupBtn = page.locator(
      '#overview-sidebar .palette-item[aria-label="Add Group Container"]',
    );
    await groupBtn.click();
    await page.waitForTimeout(150);
    const afterGroup = await getNodes();
    expect(afterGroup).toHaveLength(12);
    const addedGroup = afterGroup[11];
    expect(addedGroup.type).toBe('group');
    expect(addedGroup.width).toBe(200);
    expect(addedGroup.height).toBe(150);
    expect(addedGroup.data.collapsed).toBe(false);

    const groupBox = (await getNodeBoxes(page)).find(
      (b) => b.id === addedGroup.id,
    );
    expect(groupBox).toBeDefined();
    expect(groupBox!.width).toBeGreaterThan(0);
    expect(groupBox!.height).toBeGreaterThan(0);

    // Verify unique IDs and staggered coordinates across added nodes
    const ids = new Set(afterGroup.map((n: any) => n.id));
    expect(ids.size).toBe(12);
    expect(
      afterGroup[9].x !== afterGroup[10].x ||
        afterGroup[9].y !== afterGroup[10].y,
    ).toBe(true);

    assertClean();
  });

  test('keyhive-inspector: hover BeeKEM path without selection, trace Keyline routes on click, and open custom context menu', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/keyhive-inspector/index.html');
    await page.waitForTimeout(300);

    // Explicit Ink & Switch Keyhive attribution is visible
    await expect(page.locator('header.toolbar')).toContainText('Ink & Switch');
    await expect(page.locator('header.toolbar')).toContainText('Keyhive');

    // Complementary landmark has an accessible name and mode buttons expose aria-pressed
    await expect(page.locator('aside.inspector')).toHaveAttribute(
      'aria-label',
      'Cryptographic path inspector',
    );
    await expect(page.locator('#tab-beekem')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#tab-keyline')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // Zero WCAG 2.2 A/AA axe-core violations in default state
    const initialAxe = await new AxeBuilder({page})
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('lit-flow')
      .analyze();
    expect(initialAxe.violations).toEqual([]);

    // Hover over Leaf: Alice in BeeKEM mode -> updates hover preview without changing selection
    const aliceNode = page.locator('lit-flow .xyflow__node[data-id="alice"]');
    await aliceNode.hover();
    await page.waitForTimeout(150);

    await expect(page.locator('#hover-details')).toContainText('alice');
    await expect(page.locator('#hover-details')).toContainText('root');
    await expect(page.locator('#selection-indicator')).toContainText('none');

    // Switch to Keyline mode and click Bob (Read) -> traces both LIVE and REVOKED routes
    await page.click('#tab-keyline');
    await page.waitForTimeout(200);
    await expect(page.locator('#tab-beekem')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('#tab-keyline')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const bobNode = page.locator('lit-flow .xyflow__node[data-id="bob-cap"]');
    await bobNode.click();
    await page.waitForTimeout(150);

    await expect(page.locator('#trace-details')).toContainText('LIVE');
    await expect(page.locator('#trace-details')).toContainText('REVOKED');

    // Right-click Bob opens the custom context menu with valid ARIA roles and focus management
    await bobNode.click({button: 'right'});
    await page.waitForTimeout(100);
    const contextMenu = page.locator('#context-menu');
    await expect(contextMenu).toBeVisible();
    await expect(contextMenu).toContainText('Node: bob-cap');
    await expect(contextMenu.locator('.menu-header')).toHaveAttribute(
      'role',
      'presentation',
    );
    const menuItems = contextMenu.locator('[role="menuitem"]');
    await expect(menuItems).toHaveCount(3);
    await expect(menuItems.nth(0)).toBeFocused();
    await expect(menuItems.nth(0)).toHaveAttribute('tabindex', '0');
    await expect(menuItems.nth(1)).toHaveAttribute('tabindex', '-1');

    // Zero WCAG 2.2 A/AA axe-core violations while #context-menu is open
    const menuOpenAxe = await new AxeBuilder({page})
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('lit-flow')
      .analyze();
    expect(menuOpenAxe.violations).toEqual([]);

    // Keyboard navigation: ArrowDown, End, Home, ArrowUp wrap around with roving tabindex
    await page.keyboard.press('ArrowDown');
    await expect(menuItems.nth(1)).toBeFocused();
    await expect(menuItems.nth(1)).toHaveAttribute('tabindex', '0');
    await expect(menuItems.nth(0)).toHaveAttribute('tabindex', '-1');

    await page.keyboard.press('End');
    await expect(menuItems.nth(2)).toBeFocused();

    await page.keyboard.press('Home');
    await expect(menuItems.nth(0)).toBeFocused();

    await page.keyboard.press('ArrowUp');
    await expect(menuItems.nth(2)).toBeFocused();

    // Escape closes context menu and restores focus to #flow
    await page.keyboard.press('Escape');
    await expect(contextMenu).toBeHidden();
    await expect(page.locator('#flow')).toBeFocused();

    // Tab also closes the context menu and restores focus
    await bobNode.click({button: 'right'});
    await expect(menuItems.nth(0)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(contextMenu).toBeHidden();
    await expect(page.locator('#flow')).toBeFocused();

    // Focus restoration returns to a previously focused control when menu closes
    await page.locator('#tab-keyline').focus();
    await bobNode.dispatchEvent('contextmenu', {
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    await expect(menuItems.nth(0)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(contextMenu).toBeHidden();
    await expect(page.locator('#tab-keyline')).toBeFocused();

    assertClean();
  });

  test('designer validates JSON schema on Apply, surfaces Format errors, and handles clipboard failure', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(300);

    // Switch to JSON tab
    await page.click('#tab-json');
    await expect(page.locator('#json-editor')).toBeVisible();

    // Invalid schema: nodes is not an array
    await page.fill('#json-editor', '{"nodes": "bad"}');
    await page.click('#apply-btn');
    await expect(page.locator('#json-error')).toBeVisible();
    await expect(page.locator('#json-error')).toContainText(
      '"nodes" must be an array.',
    );

    // Invalid schema: node missing id
    await page.fill('#json-editor', '{"nodes": [{}]}');
    await page.click('#apply-btn');
    await expect(page.locator('#json-error')).toContainText(
      'nodes[0] must have a non-empty string "id".',
    );

    // Invalid JSON syntax on Format surfaces error in #json-error
    await page.fill('#json-editor', '{invalid json');
    await page.click('#format-btn');
    await expect(page.locator('#json-error')).toBeVisible();
    await expect(page.locator('#json-error')).toContainText('Invalid JSON:');

    // Valid partial graph without node.data renders safely
    await page.fill(
      '#json-editor',
      JSON.stringify({nodes: [{id: 'partial-1', position: {x: 50, y: 50}}]}),
    );
    await page.click('#apply-btn');
    await expect(page.locator('#json-error')).toBeHidden();
    const partialRendered = await page.evaluate(() => {
      const flow = document.getElementById('flow')!;
      return (
        flow.shadowRoot!.querySelector('.xyflow__node[data-id="partial-1"]') !==
        null
      );
    });
    expect(partialRendered).toBe(true);

    // Clipboard rejection shows visible inline fallback message
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.reject(new Error('Permission denied')),
        },
      });
    });
    await page.click('#copy-btn');
    await expect(page.locator('#json-error')).toBeVisible();
    await expect(page.locator('#json-error')).toContainText(
      'Failed to copy to clipboard',
    );

    assertClean();
  });

  test('layout-adapters renders compound Dagre and switches to custom binary-tree adapter with attribution', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/layout-adapters/index.html');
    await page.waitForTimeout(700);

    // Attribution must be visible in UI
    await expect(page.locator('.attribution-bar')).toContainText(
      'Ink & Switch',
    );
    await expect(page.locator('.attribution-bar')).toContainText('Keyhive');

    // Compound DAG mode: nested containers wrap their children
    const compoundBoxes = await getNodeBoxes(page);
    expect(compoundBoxes).toHaveLength(11);
    expectNoSiblingOverlap(compoundBoxes);
    const byId = new Map(compoundBoxes.map((b) => [b.id, b]));
    const blockB = byId.get('block-b')!;
    const ancestors = byId.get('ancestors')!;
    const ptr1 = byId.get('ptr-1')!;
    expect(ancestors.x).toBeGreaterThanOrEqual(blockB.x - 2);
    expect(ancestors.y).toBeGreaterThanOrEqual(blockB.y - 2);
    expect(ancestors.x + ancestors.width).toBeLessThanOrEqual(
      blockB.x + blockB.width + 2,
    );
    expect(ptr1.x).toBeGreaterThanOrEqual(ancestors.x - 2);
    expect(ptr1.y).toBeGreaterThanOrEqual(ancestors.y - 2);

    // Switch to custom binary-tree adapter mode
    await page.click('#mode-binary');
    await page.waitForTimeout(700);

    await expect(page.locator('#layout-status')).toContainText('binary-tree');
    const treeBoxes = await getNodeBoxes(page);
    expect(treeBoxes).toHaveLength(7);
    expectNoSiblingOverlap(treeBoxes);
    expect(await getRenderedEdgeCount(page)).toBe(6);

    // Deterministic in-order x ordering in TB mode: 0 < 1 < 2 < 3 < 4 < 5 < 6
    const treeById = new Map(treeBoxes.map((b) => [b.id, b]));
    const orderedIds = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
    for (let i = 0; i < orderedIds.length - 1; i++) {
      expect(treeById.get(orderedIds[i])!.x).toBeLessThan(
        treeById.get(orderedIds[i + 1])!.x,
      );
    }

    // Switch direction to LR and verify status updates cleanly
    await page.selectOption('#direction-select', 'LR');
    await page.waitForTimeout(500);
    await expect(page.locator('#layout-status')).toContainText('LR');
    expectNoSiblingOverlap(await getNodeBoxes(page));

    assertClean();
  });

  test('WCAG 2.2 target sizes (>=24x24px under zoom-out) and single-pointer pan, minimap, multi-select, move, resize, and palette add', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);

    // 1. Zoomed-out org-chart keeps all <lit-handle> host boxes >= 24x24px
    await page.goto('/examples/org-chart/index.html');
    await page.waitForTimeout(750);
    const orgStats = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const handles = Array.from(
        flow.shadowRoot.querySelectorAll('lit-handle'),
      ) as HTMLElement[];
      return {
        zoom: flow.viewport.zoom,
        count: handles.length,
        minW: Math.min(...handles.map((h) => h.getBoundingClientRect().width)),
        minH: Math.min(...handles.map((h) => h.getBoundingClientRect().height)),
      };
    });
    expect(orgStats.count).toBeGreaterThan(0);
    expect(orgStats.zoom).toBeLessThan(1);
    expect(orgStats.minW).toBeGreaterThanOrEqual(24);
    expect(orgStats.minH).toBeGreaterThanOrEqual(24);

    // 2. designer/resizer: >= 24x24px resize button, toolbar buttons, single-pointer move & resize
    await page.goto('/examples/designer/resizer.html');
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.shadowRoot.querySelector('.xyflow__node[data-id="1"]')?.click();
    });
    await page.waitForTimeout(150);

    const resizerMetrics = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const resizeBtn = flow.shadowRoot.querySelector(
        'button.resize-handle',
      ) as HTMLButtonElement;
      const rr = resizeBtn.getBoundingClientRect();
      const toolbarBtns = Array.from(
        flow.shadowRoot.querySelectorAll('lit-node-toolbar button'),
      ) as HTMLButtonElement[];
      const n = flow.nodes.find((x: any) => x.id === '1');
      return {
        resizeW: rr.width,
        resizeH: rr.height,
        toolbarMinH: Math.min(
          ...toolbarBtns.map((b) => b.getBoundingClientRect().height),
        ),
        x: n.position.x,
        w: n.measured?.width || n.width,
        h: n.measured?.height || n.height,
      };
    });
    expect(resizerMetrics.resizeW).toBeGreaterThanOrEqual(24);
    expect(resizerMetrics.resizeH).toBeGreaterThanOrEqual(24);
    expect(resizerMetrics.toolbarMinH).toBeGreaterThanOrEqual(24);

    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.shadowRoot
        .querySelector('.lit-flow__selection-toolbar button.move-right')
        .click();
      flow.shadowRoot
        .querySelector('.lit-flow__selection-toolbar button.resize-w-plus')
        .click();
      flow.shadowRoot
        .querySelector('.lit-flow__selection-toolbar button.resize-h-plus')
        .click();
    });
    await page.waitForTimeout(150);
    const afterResizer = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const n = flow.nodes.find((x: any) => x.id === '1');
      return {
        x: n.position.x,
        w: n.measured?.width || n.width,
        h: n.measured?.height || n.height,
      };
    });
    expect(afterResizer.x).toBeGreaterThan(resizerMetrics.x);
    expect(afterResizer.w).toBeGreaterThan(resizerMetrics.w);
    expect(afterResizer.h).toBeGreaterThan(resizerMetrics.h);

    // 3. overview: LitControls pan, LitMinimap click-to-center, Multi-Select toggle
    await page.goto('/examples/overview/index.html');
    await page.waitForTimeout(500);
    const vpBefore = await page.evaluate(
      () => (document.querySelector('lit-flow') as any).viewport,
    );
    await page.evaluate(() => {
      const controls = document
        .querySelector('lit-flow')!
        .shadowRoot!.querySelector('lit-controls')!;
      (
        controls.shadowRoot!.querySelector(
          'button.pan-right',
        ) as HTMLButtonElement
      ).click();
    });
    await page.waitForTimeout(100);
    const vpAfterPan = await page.evaluate(
      () => (document.querySelector('lit-flow') as any).viewport,
    );
    expect(vpAfterPan.x).toBeLessThan(vpBefore.x);

    const mmPoint = await page.evaluate(() => {
      const mm = document
        .querySelector('lit-flow')!
        .shadowRoot!.querySelector('lit-minimap')!;
      const r = mm.shadowRoot!.querySelector('svg')!.getBoundingClientRect();
      return {x: r.left + r.width * 0.25, y: r.top + r.height * 0.25};
    });
    await page.mouse.click(mmPoint.x, mmPoint.y);
    await page.waitForTimeout(100);
    const vpAfterMinimap = await page.evaluate(
      () => (document.querySelector('lit-flow') as any).viewport,
    );
    expect(vpAfterMinimap.x).not.toBe(vpAfterPan.x);

    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const controls = flow.shadowRoot.querySelector('lit-controls');
      controls.shadowRoot.querySelector('button.multi-select-toggle').click();
      const nodes = flow.shadowRoot.querySelectorAll('.xyflow__node');
      nodes[0].click();
      nodes[1].click();
    });
    await page.waitForTimeout(100);
    const selectedCount = await page.evaluate(
      () =>
        (document.querySelector('lit-flow') as any).nodes.filter(
          (n: any) => n.selected,
        ).length,
    );
    expect(selectedCount).toBe(2);

    // 4. drag-and-drop: clicking LitSidebar palette button adds node + announces
    await page.goto('/examples/drag-and-drop/index.html');
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const sidebar = document.querySelector('lit-sidebar')!;
      (
        sidebar.shadowRoot!.querySelector(
          'button.palette-item',
        ) as HTMLButtonElement
      ).click();
    });
    await page.waitForTimeout(150);
    const dndResult = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      return {
        count: flow.nodes.length,
        live: flow.shadowRoot
          .querySelector('[aria-live="polite"]')
          ?.textContent?.trim(),
      };
    });
    expect(dndResult.count).toBe(2);
    expect(dndResult.live).toContain('Added');

    assertClean();
  });

  test('designer supports middle-button pan, Space+Drag pan, and Pan/Select toolbar toggle', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/designer/index.html');
    // Wait for Designer's initial fitView() transition to settle
    await page.waitForFunction(
      () => {
        const flow = document.getElementById('flow') as any;
        return Boolean(flow && flow.viewport && flow.viewport.x > 0);
      },
      {timeout: 5000},
    );
    await page.waitForTimeout(450);

    const getViewport = () =>
      page.evaluate(() => {
        const flow = document.getElementById('flow') as any;
        return {...flow.viewport};
      });

    const getEmptyPaneStart = () =>
      page.evaluate(() => {
        const flow = document.getElementById('flow')!;
        const rect = flow
          .shadowRoot!.querySelector('.xyflow__renderer')!
          .getBoundingClientRect();
        // Top-left quadrant of the canvas is empty pane area
        return {x: rect.left + 40, y: rect.top + 40};
      });

    const hasMarqueeBox = () =>
      page.evaluate(() => {
        const flow = document.getElementById('flow')!;
        return !!flow.shadowRoot!.querySelector('.xyflow__selection');
      });

    // Initial toolbar state: Select active, Pan inactive
    await expect(page.locator('#mode-select')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#mode-pan')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    const start = await getEmptyPaneStart();

    // 1. Default Select mode: left-drag draws marquee selection and keeps viewport fixed
    const vpBeforeSelectDrag = await getViewport();
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({button: 'left'});
    await page.mouse.move(start.x + 80, start.y + 60, {steps: 6});
    expect(await hasMarqueeBox()).toBe(true);
    await page.mouse.up({button: 'left'});
    await page.waitForTimeout(100);
    const vpAfterSelectDrag = await getViewport();
    expect(Math.abs(vpAfterSelectDrag.x - vpBeforeSelectDrag.x)).toBeLessThan(
      1,
    );
    expect(Math.abs(vpAfterSelectDrag.y - vpBeforeSelectDrag.y)).toBeLessThan(
      1,
    );

    // 2. Middle-button drag in Select mode pans the viewport without marquee selection
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({button: 'middle'});
    await page.mouse.move(start.x + 90, start.y + 50, {steps: 8});
    expect(await hasMarqueeBox()).toBe(false);
    await page.mouse.up({button: 'middle'});
    await page.waitForTimeout(100);
    const vpAfterMiddlePan = await getViewport();
    expect(vpAfterMiddlePan.x - vpAfterSelectDrag.x).toBeGreaterThan(40);
    expect(vpAfterMiddlePan.y - vpAfterSelectDrag.y).toBeGreaterThan(20);

    // 3. Space + left-drag in Select mode pans the viewport without marquee selection
    await page.keyboard.down('Space');
    await page.mouse.move(start.x + 120, start.y + 80);
    await page.mouse.down({button: 'left'});
    await page.mouse.move(start.x + 40, start.y + 30, {steps: 8});
    expect(await hasMarqueeBox()).toBe(false);
    await page.mouse.up({button: 'left'});
    await page.keyboard.up('Space');
    await page.waitForTimeout(100);
    const vpAfterSpacePan = await getViewport();
    expect(vpAfterMiddlePan.x - vpAfterSpacePan.x).toBeGreaterThan(40);
    expect(vpAfterMiddlePan.y - vpAfterSpacePan.y).toBeGreaterThan(20);

    // 4. Pan/Select toolbar toggle switches flow.selectionMode and enables left-drag pan
    await page.click('#mode-pan');
    await expect(page.locator('#mode-pan')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#mode-select')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const modeAfterPanClick = await page.evaluate(
      () => (document.getElementById('flow') as any).selectionMode,
    );
    expect(modeAfterPanClick).toBe('pan');

    await page.mouse.move(start.x, start.y);
    await page.mouse.down({button: 'left'});
    await page.mouse.move(start.x + 70, start.y + 40, {steps: 8});
    expect(await hasMarqueeBox()).toBe(false);
    await page.mouse.up({button: 'left'});
    await page.waitForTimeout(100);
    const vpAfterToolbarPan = await getViewport();
    expect(vpAfterToolbarPan.x - vpAfterSpacePan.x).toBeGreaterThan(30);
    expect(vpAfterToolbarPan.y - vpAfterSpacePan.y).toBeGreaterThan(15);

    // Toggle back to Select mode and verify marquee selection works again
    await page.click('#mode-select');
    await expect(page.locator('#mode-select')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#mode-pan')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await page.mouse.move(start.x, start.y);
    await page.mouse.down({button: 'left'});
    await page.mouse.move(start.x + 60, start.y + 50, {steps: 6});
    expect(await hasMarqueeBox()).toBe(true);
    await page.mouse.up({button: 'left'});

    // 5. Help modal documents Pan/Select mode, Space + Drag, and Middle-Drag
    await page.click('#action-help');
    const helpText = await page.locator('#help-modal').textContent();
    expect(helpText).toContain('Space + Drag');
    expect(helpText).toContain('Middle-Drag');
    expect(helpText).toContain('Select / Pan Toggle');
    await page.click('#close-help');

    assertClean();
  });

  test('focus auto-pan clears floating overlays and off-screen nodes, and delete hands off focus cleanly', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);

    // 1. Designer: safe-viewport focus auto-pan + keyboard delete handoff
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(400);

    // Verify Designer sets --lit-flow-safe-inset-top
    const designerInset = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow')!;
      return getComputedStyle(flow)
        .getPropertyValue('--lit-flow-safe-inset-top')
        .trim();
    });
    expect(Number.parseFloat(designerInset)).toBeGreaterThanOrEqual(40);

    // Place nodes behind minimap, behind controls, behind top safe inset, and off-screen
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const rendererRect = flow.shadowRoot
        .querySelector('.xyflow__renderer')
        .getBoundingClientRect();
      const minimapRect = flow.shadowRoot
        .querySelector('lit-minimap')
        .getBoundingClientRect();
      const controlsRect = flow.shadowRoot
        .querySelector('lit-controls')
        .getBoundingClientRect();

      flow.viewport = {x: 0, y: 0, zoom: 1};
      flow.nodes = [
        {
          id: 'behind-minimap',
          type: 'default',
          position: {
            x: Math.round(minimapRect.left - rendererRect.left + 12),
            y: Math.round(minimapRect.top - rendererRect.top + 20),
          },
          data: {label: 'Behind Minimap'},
        },
        {
          id: 'behind-controls',
          type: 'default',
          position: {
            x: Math.round(controlsRect.left - rendererRect.left + 4),
            y: Math.round(controlsRect.top - rendererRect.top + 20),
          },
          data: {label: 'Behind Controls'},
        },
        {
          id: 'behind-top-inset',
          type: 'default',
          position: {x: 260, y: 4},
          data: {label: 'Top Inset'},
        },
        {
          id: 'offscreen-node',
          type: 'default',
          position: {x: 1900, y: 1200},
          data: {label: 'Off Screen'},
        },
      ];
      flow.edges = [];
    });
    await page.waitForTimeout(200);

    const focusAndMeasure = async (nodeId: string) => {
      await page.evaluate((id) => {
        const flow = document.querySelector('lit-flow') as any;
        const el = Array.from(
          flow.shadowRoot.querySelectorAll('.xyflow__node'),
        ).find((n: any) => n.dataset.id === id) as HTMLElement;
        el.focus();
      }, nodeId);
      await page.waitForTimeout(260);
      return page.evaluate((id) => {
        const flow = document.querySelector('lit-flow') as any;
        const sr = flow.shadowRoot as ShadowRoot;
        const rendererRect = sr
          .querySelector('.xyflow__renderer')!
          .getBoundingClientRect();
        const nodeEl = Array.from(
          sr.querySelectorAll<HTMLElement>('.xyflow__node'),
        ).find((n) => n.dataset.id === id)!;
        const nr = nodeEl.getBoundingClientRect();

        const overlapRatio = (a: DOMRect, b: DOMRect) => {
          const x = Math.max(
            0,
            Math.min(a.right, b.right) - Math.max(a.left, b.left),
          );
          const y = Math.max(
            0,
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
          );
          const area = a.width * a.height;
          return area > 0 ? (x * y) / area : 0;
        };

        const minimapRect = sr
          .querySelector('lit-minimap')!
          .getBoundingClientRect();
        const controlsRect = sr
          .querySelector('lit-controls')!
          .getBoundingClientRect();
        const toolbarRect = document
          .querySelector('.canvas-toolbar')!
          .getBoundingClientRect();

        return {
          minimapOcclusion: overlapRatio(nr, minimapRect),
          controlsOcclusion: overlapRatio(nr, controlsRect),
          toolbarOcclusion: overlapRatio(nr, toolbarRect),
          visibleRatio: overlapRatio(nr, rendererRect),
          zoom: flow.viewport.zoom,
        };
      }, nodeId);
    };

    for (const id of [
      'behind-minimap',
      'behind-controls',
      'behind-top-inset',
      'offscreen-node',
    ]) {
      const m = await focusAndMeasure(id);
      expect(m.minimapOcclusion, `${id} minimap occlusion`).toBe(0);
      expect(m.controlsOcclusion, `${id} controls occlusion`).toBe(0);
      expect(m.toolbarOcclusion, `${id} toolbar occlusion`).toBe(0);
      expect(m.visibleRatio, `${id} visible ratio`).toBeGreaterThanOrEqual(
        0.99,
      );
      expect(m.zoom).toBe(1);
    }

    // Keyboard Delete / Backspace focus handoff: next -> previous -> renderer
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.nodes = [
        {
          id: 'k1',
          type: 'default',
          position: {x: 160, y: 160},
          data: {label: 'K1'},
          selected: true,
        },
        {
          id: 'k2',
          type: 'default',
          position: {x: 360, y: 160},
          data: {label: 'K2'},
        },
        {
          id: 'k3',
          type: 'default',
          position: {x: 560, y: 160},
          data: {label: 'K3'},
        },
      ];
    });
    await page.waitForTimeout(150);

    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const k1 = Array.from(
        flow.shadowRoot.querySelectorAll('.xyflow__node'),
      ).find((n: any) => n.dataset.id === 'k1') as HTMLElement;
      k1.focus();
    });
    await page.keyboard.press('Delete');
    await page.waitForTimeout(100);

    const afterFirstDelete = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const active = flow.shadowRoot.activeElement as HTMLElement | null;
      const live = flow.shadowRoot
        .querySelector('[aria-live="polite"]')
        ?.textContent?.trim();
      return {
        activeId: active?.dataset?.id ?? null,
        bodyActive: document.activeElement?.tagName,
        live,
      };
    });
    expect(afterFirstDelete.activeId).toBe('k2');
    expect(afterFirstDelete.live).toContain('Deleted 1 node');

    // Select last node k3 and delete with Backspace -> moves to previous (k2)
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.nodes = flow.nodes.map((n: any) => ({
        ...n,
        selected: n.id === 'k3',
      }));
    });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const k3 = Array.from(
        flow.shadowRoot.querySelectorAll('.xyflow__node'),
      ).find((n: any) => n.dataset.id === 'k3') as HTMLElement;
      k3.focus();
    });
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(100);

    const afterLastDelete = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const active = flow.shadowRoot.activeElement as HTMLElement | null;
      return active?.dataset?.id ?? null;
    });
    expect(afterLastDelete).toBe('k2');

    // Delete final node k2 -> focus moves to .xyflow__renderer
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.nodes = flow.nodes.map((n: any) => ({...n, selected: true}));
    });
    await page.waitForTimeout(100);
    await page.keyboard.press('Delete');
    await page.waitForTimeout(100);

    const afterEmptyDelete = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const active = flow.shadowRoot.activeElement as HTMLElement | null;
      return {
        isRenderer: active?.classList.contains('xyflow__renderer') ?? false,
        nodeCount: flow.nodes.length,
      };
    });
    expect(afterEmptyDelete.nodeCount).toBe(0);
    expect(afterEmptyDelete.isRenderer).toBe(true);

    // 2. Resizer example: CustomToolbarNode toolbar button auto-pan + Delete focus handoff
    await page.goto('/examples/designer/resizer.html');
    await page.waitForTimeout(700);

    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.style.setProperty('--lit-flow-safe-inset-top', '60px');
      flow.viewport = {x: 0, y: 0, zoom: 1};
      flow.edges = [];
      flow.nodes = [
        {
          id: 't1',
          type: 'default',
          data: {label: 'Top Toolbar Node'},
          position: {x: 200, y: 20},
          resizable: true,
          selected: true,
        },
        {
          id: 't2',
          type: 'default',
          data: {label: 'Second Node'},
          position: {x: 460, y: 200},
          resizable: true,
        },
      ];
    });
    await page.waitForTimeout(150);

    // Focus Delete button inside <lit-node-toolbar> -> keeps both toolbar button & host node below top inset
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const delBtn = Array.from(
        flow.shadowRoot.querySelectorAll('lit-node-toolbar button'),
      ).find((b: any) =>
        b.textContent?.trim().includes('Delete'),
      ) as HTMLButtonElement;
      delBtn.focus();
    });
    await page.waitForTimeout(260);

    const toolbarClearance = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const sr = flow.shadowRoot as ShadowRoot;
      const rr = sr.querySelector('.xyflow__renderer')!.getBoundingClientRect();
      const delBtn = Array.from(
        sr.querySelectorAll<HTMLButtonElement>('lit-node-toolbar button'),
      ).find((b) => b.textContent?.trim().includes('Delete'))!;
      const nodeEl = sr.querySelector<HTMLElement>(
        '.xyflow__node[data-id="t1"]',
      )!;
      return {
        btnTopRelative: delBtn.getBoundingClientRect().top - rr.top,
        nodeTopRelative: nodeEl.getBoundingClientRect().top - rr.top,
      };
    });
    expect(toolbarClearance.btnTopRelative).toBeGreaterThanOrEqual(58);
    expect(toolbarClearance.nodeTopRelative).toBeGreaterThan(
      toolbarClearance.btnTopRelative,
    );

    // Activate Delete button in CustomToolbarNode -> focus moves to surviving node 't2'
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);

    const afterToolbarDelete = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const active = flow.shadowRoot.activeElement as HTMLElement | null;
      return {
        remainingIds: flow.nodes.map((n: any) => n.id),
        activeId: active?.dataset?.id ?? null,
        docActiveTag: document.activeElement?.tagName,
      };
    });
    expect(afterToolbarDelete.remainingIds).toEqual(['t2']);
    expect(afterToolbarDelete.activeId).toBe('t2');
    expect(afterToolbarDelete.docActiveTag).toBe('LIT-FLOW');

    assertClean();
  });

  test('keyhive-beekem-paths steps through emphasis sets without viewport jumps', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/keyhive-beekem-paths/index.html');
    await page.waitForTimeout(350);

    // Attribution to Ink & Switch's Keyhive project is visible
    await expect(page.locator('.attribution')).toContainText('Ink & Switch');
    await expect(page.locator('.attribution')).toContainText('Keyhive');

    // Semantic ordered list structure for #step-list
    const stepListTag = await page.evaluate(
      () => document.getElementById('step-list')?.tagName,
    );
    expect(stepListTag).toBe('OL');
    await expect(
      page.locator('#step-list > li > button.step-item'),
    ).toHaveCount(5);

    // Inline links in .credit and .attribution are underlined by default
    const linkUnderlines = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll('.title-group .credit a, .attribution a'),
      ).map((a) => getComputedStyle(a).textDecorationLine),
    );
    expect(linkUnderlines).toHaveLength(5);
    for (const line of linkUnderlines) {
      expect(line).toContain('underline');
    }

    // Zero WCAG 2.2 A/AA axe-core violations
    const axeResults = await new AxeBuilder({page})
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('lit-flow')
      .analyze();
    expect(axeResults.violations).toEqual([]);

    const viewportBefore = await page.evaluate(() =>
      (document.querySelector('lit-flow') as any).getViewport(),
    );

    // Activating a step button via keyboard retains focus on that button
    const step2Btn = page.locator('#step-list button.step-item[data-step="2"]');
    await step2Btn.focus();
    await page.keyboard.press('Enter');
    await expect(step2Btn).toBeFocused();
    await expect(step2Btn).toHaveAttribute('aria-current', 'step');

    // Reset to step 0 before stepping with #next-step
    await page.click('#step-list button.step-item[data-step="0"]');

    // Step 1: Alice's Direct Path
    await page.click('#next-step');
    await page.waitForTimeout(150);

    const step1 = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const nodes = Array.from(
        flow.shadowRoot.querySelectorAll('.xyflow__node'),
      ).map((el: any) => ({
        id: el.dataset.id,
        emphasis: el.getAttribute('data-emphasis'),
      }));
      const edges = Array.from(
        flow.shadowRoot.querySelectorAll('g.xyflow__edge'),
      ).map((el: any) => ({
        id: el.getAttribute('data-edge-id'),
        emphasis: el.getAttribute('data-emphasis'),
      }));
      return {
        nodes,
        edges,
        viewport: flow.getViewport(),
        anyHidden:
          flow.nodes.some((n: any) => n.hidden) ||
          flow.edges.some((e: any) => e.hidden),
      };
    });

    expect(step1.anyHidden).toBe(false);
    expect(step1.viewport).toEqual(viewportBefore);
    expect(
      step1.nodes
        .filter((n) => n.emphasis === 'highlighted')
        .map((n) => n.id)
        .sort(),
    ).toEqual(['alice', 'n0', 'r']);
    expect(step1.nodes.filter((n) => n.emphasis === 'dimmed').length).toBe(4);
    expect(
      step1.edges
        .filter((e) => e.emphasis === 'highlighted')
        .map((e) => e.id)
        .sort(),
    ).toEqual(['e-n0-alice', 'e-r-n0']);

    // Focus Left Subtree (Dim) clears aria-current without recreating step buttons
    await page.click('#focus-left');
    await page.waitForTimeout(150);
    await expect(
      page.locator('#step-list button.step-item[aria-current]'),
    ).toHaveCount(0);
    const focusState = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      return {
        highlightedNodes: Array.from(
          flow.shadowRoot.querySelectorAll(
            '.xyflow__node[data-emphasis="highlighted"]',
          ),
        )
          .map((el: any) => el.dataset.id)
          .sort(),
        viewport: flow.getViewport(),
      };
    });
    expect(focusState.highlightedNodes).toEqual(['alice', 'bob', 'n0']);
    expect(focusState.viewport).toEqual(viewportBefore);

    // Clear Emphasis
    await page.click('#clear-emphasis');
    await page.waitForTimeout(100);
    const remainingEmphasis = await page.evaluate(
      () =>
        document
          .querySelector('lit-flow')!
          .shadowRoot!.querySelectorAll('[data-emphasis]').length,
    );
    expect(remainingEmphasis).toBe(0);

    assertClean();
  });

  test('floating-edges: live perimeter updates on drag, edge-type switching, and organic layout', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/floating-edges/index.html');
    await page.waitForSelector('lit-flow');
    await page.waitForTimeout(450);

    const initialPath = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow')!;
      return (
        flow.shadowRoot
          ?.querySelector('g[data-edge-id="root-alice"] .xyflow__edge-path')
          ?.getAttribute('d') || ''
      );
    });
    expect(initialPath.length).toBeGreaterThan(5);
    expect(initialPath).not.toContain('NaN');

    // Drag Alice node to a new angle and verify floating edge path updates live
    const aliceBox = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow')!;
      const el = flow.shadowRoot!.querySelector<HTMLElement>(
        '.xyflow__node[data-id="alice"]',
      )!;
      const r = el.getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2};
    });
    await page.mouse.move(aliceBox.x, aliceBox.y);
    await page.mouse.down();
    await page.mouse.move(aliceBox.x + 140, aliceBox.y + 80, {steps: 8});
    await page.mouse.up();
    await page.waitForTimeout(150);

    const afterDragPath = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow')!;
      return (
        flow.shadowRoot
          ?.querySelector('g[data-edge-id="root-alice"] .xyflow__edge-path')
          ?.getAttribute('d') || ''
      );
    });
    expect(afterDragPath).not.toBe(initialPath);
    expect(afterDragPath).not.toContain('NaN');

    // Switch edge types and verify all 9 paths remain valid
    for (const type of ['straight', 'smoothstep', 'step', 'bezier']) {
      await page.selectOption('#edge-type', type);
      await page.waitForTimeout(80);
      const invalidCount = await page.evaluate(() => {
        const flow = document.querySelector('lit-flow')!;
        return Array.from(
          flow.shadowRoot!.querySelectorAll<SVGPathElement>(
            '.xyflow__edge-path',
          ),
        ).filter((p) => {
          const d = p.getAttribute('d') || '';
          return d.length <= 5 || d.includes('NaN');
        }).length;
      });
      expect(invalidCount, `invalid paths for ${type}`).toBe(0);
    }

    // Switch to Organic (D3-Force) layout and verify valid rendering
    await page.click('#layout-organic');
    await page.waitForTimeout(600);
    const organicEdges = await getRenderedEdgeCount(page);
    expect(organicEdges).toBe(9);

    assertClean();
  });

  test('designer toolbar, help modal, inspector tablist, toast, and node ID meet accessibility contracts', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(400);

    // 1. #action-help accessible name matches visible text (WCAG 2.5.3)
    const helpBtn = page.locator('#action-help');
    await expect(helpBtn).toHaveText('Help / Shortcuts');
    expect(await helpBtn.getAttribute('aria-label')).toBeNull();
    await expect(
      page.getByRole('button', {name: 'Help / Shortcuts'}),
    ).toBeVisible();

    // 2. #help-modal focus entry, inert background, Tab/Shift+Tab trapping, and Escape restoration (WCAG 2.4.3)
    await helpBtn.focus();
    await helpBtn.click();
    await expect(page.locator('#help-modal')).toHaveClass(/open/);
    await expect(page.locator('#close-help')).toBeFocused();
    const inertWhileOpen = await page.evaluate(() => ({
      containerInert: Boolean(
        (document.getElementById('designer-container') as HTMLElement)?.inert,
      ),
      statusBarInert: Boolean(
        (document.querySelector('.status-bar') as HTMLElement)?.inert,
      ),
    }));
    expect(inertWhileOpen).toEqual({
      containerInert: true,
      statusBarInert: true,
    });

    await page.keyboard.press('Tab');
    await expect(page.locator('#close-help')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#close-help')).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(page.locator('#help-modal')).not.toHaveClass(/open/);
    await expect(helpBtn).toBeFocused();
    const inertAfterClose = await page.evaluate(() => ({
      containerInert: Boolean(
        (document.getElementById('designer-container') as HTMLElement)?.inert,
      ),
      statusBarInert: Boolean(
        (document.querySelector('.status-bar') as HTMLElement)?.inert,
      ),
    }));
    expect(inertAfterClose).toEqual({
      containerInert: false,
      statusBarInert: false,
    });

    // Pressing Escape when closed should not hijack focus back to #action-help
    await page.locator('#tab-properties').focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('#tab-properties')).toBeFocused();

    // 3. .inspector-tabs ARIA semantics and roving tabindex keyboard navigation (WCAG 4.1.2)
    const tablist = page.locator('.inspector-tabs');
    const tabProperties = page.locator('#tab-properties');
    const tabJson = page.locator('#tab-json');
    const panelProperties = page.locator('#panel-properties');
    const panelJson = page.locator('#panel-json');

    await expect(tablist).toHaveAttribute('role', 'tablist');
    await expect(tablist).toHaveAttribute('aria-label', 'Inspector Views');
    await expect(tabProperties).toHaveAttribute(
      'aria-controls',
      'panel-properties',
    );
    await expect(tabProperties).toHaveAttribute('aria-selected', 'true');
    await expect(tabProperties).toHaveAttribute('tabindex', '0');
    await expect(tabJson).toHaveAttribute('aria-controls', 'panel-json');
    await expect(tabJson).toHaveAttribute('aria-selected', 'false');
    await expect(tabJson).toHaveAttribute('tabindex', '-1');
    await expect(panelProperties).toHaveAttribute(
      'aria-labelledby',
      'tab-properties',
    );
    await expect(panelJson).toHaveAttribute('aria-labelledby', 'tab-json');

    await tabProperties.focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabJson).toBeFocused();
    await expect(tabJson).toHaveAttribute('aria-selected', 'true');
    await expect(tabJson).toHaveAttribute('tabindex', '0');
    await expect(tabProperties).toHaveAttribute('aria-selected', 'false');
    await expect(tabProperties).toHaveAttribute('tabindex', '-1');
    await expect(panelJson).toHaveClass(/active/);

    await page.keyboard.press('Home');
    await expect(tabProperties).toBeFocused();
    await expect(tabProperties).toHaveAttribute('aria-selected', 'true');
    await expect(tabProperties).toHaveAttribute('tabindex', '0');
    await expect(tabJson).toHaveAttribute('tabindex', '-1');

    await page.keyboard.press('End');
    await expect(tabJson).toBeFocused();
    await expect(tabJson).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowLeft');
    await expect(tabProperties).toBeFocused();
    await expect(tabProperties).toHaveAttribute('aria-selected', 'true');

    // 4. #toast live-region attributes, empty initial text, and copy announcements (WCAG 4.1.3)
    const toast = page.locator('#toast');
    const toastMessage = page.locator('#toast-message');
    await expect(toast).toHaveAttribute('role', 'status');
    await expect(toast).toHaveAttribute('aria-live', 'polite');
    await expect(toast).toHaveAttribute('aria-atomic', 'true');
    await expect(toastMessage).toHaveText('');

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.resolve(),
        },
      });
    });
    await tabJson.click();
    await page.click('#copy-btn');
    await expect(toast).toHaveClass(/show/);
    await expect(toastMessage).toHaveText('Copied to clipboard!');
    // Rapid second copy clears and re-assigns text for repeat announcements
    await page.click('#copy-btn');
    await expect(toastMessage).toHaveText('Copied to clipboard!');

    // 5. #prop-node-id inline error identification and clearing (WCAG 3.3.1)
    await tabProperties.click();
    const box1 = (await getNodeBoxes(page)).find((n) => n.id === '1')!;
    await page.mouse.click(box1.x + box1.width / 2, box1.y + box1.height / 2);
    await expect(page.locator('#node-props-form')).toBeVisible();

    const propNodeId = page.locator('#prop-node-id');
    const propNodeIdError = page.locator('#prop-node-id-error');
    await expect(propNodeId).toHaveAttribute(
      'aria-describedby',
      'prop-node-id-error',
    );
    await expect(propNodeIdError).toHaveAttribute('role', 'alert');
    expect(await propNodeId.getAttribute('aria-invalid')).toBeNull();

    // Duplicate ID sets aria-invalid, displays alert, and restores value
    await propNodeId.fill('2');
    await propNodeId.dispatchEvent('change');
    await expect(propNodeId).toHaveAttribute('aria-invalid', 'true');
    await expect(propNodeIdError).toBeVisible();
    await expect(propNodeIdError).toContainText('already exists');
    await expect(propNodeId).toHaveValue('1');

    // Empty ID also reports an error
    await propNodeId.fill('   ');
    await propNodeId.dispatchEvent('change');
    await expect(propNodeId).toHaveAttribute('aria-invalid', 'true');
    await expect(propNodeIdError).toContainText('cannot be empty');
    await expect(propNodeId).toHaveValue('1');

    // Selecting a different node clears aria-invalid and error message
    const box2 = (await getNodeBoxes(page)).find((n) => n.id === '2')!;
    await page.mouse.click(box2.x + box2.width / 2, box2.y + box2.height / 2);
    await expect(propNodeId).toHaveValue('2');
    expect(await propNodeId.getAttribute('aria-invalid')).toBeNull();
    await expect(propNodeIdError).toBeHidden();
    await expect(propNodeIdError).toHaveText('');

    // Trigger error again and verify a valid rename clears it
    await propNodeId.fill('1');
    await propNodeId.dispatchEvent('change');
    await expect(propNodeId).toHaveAttribute('aria-invalid', 'true');
    await propNodeId.fill('node-2');
    await propNodeId.dispatchEvent('change');
    expect(await propNodeId.getAttribute('aria-invalid')).toBeNull();
    await expect(propNodeIdError).toBeHidden();
    await expect(propNodeId).toHaveValue('node-2');

    assertClean();
  });

  test('WCAG 2.2 form control labels pass Playwright accessible-name and axe checks on custom-nodes, overview, and dynamic-layout', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);

    // 1. examples/custom-nodes: both ColorPickerNode inputs have unique IDs and programmatic labels
    await page.goto('/examples/custom-nodes/index.html');
    await page.waitForTimeout(350);

    const pickerA = page.getByLabel('Picker A', {exact: true});
    const pickerB = page.getByLabel('Picker B', {exact: true});
    await expect(pickerA).toHaveAttribute('type', 'color');
    await expect(pickerB).toHaveAttribute('type', 'color');
    await expect(pickerA).toHaveAccessibleName('Picker A');
    await expect(pickerB).toHaveAccessibleName('Picker B');

    const pickerAId = await pickerA.getAttribute('id');
    const pickerBId = await pickerB.getAttribute('id');
    expect(pickerAId).toBeTruthy();
    expect(pickerBId).toBeTruthy();
    expect(pickerAId).not.toBe(pickerBId);

    // Verify color input change still propagates via node-data-change
    await pickerA.fill('#12ab34');
    await page.waitForTimeout(100);
    const updatedColor = await page.evaluate(() => {
      const flow = document.getElementById('custom-flow') as any;
      return flow.nodes.find((n: any) => n.id === '2')?.data?.color;
    });
    expect(updatedColor).toBe('#12ab34');

    // Verify blank label falls back to 'Color Picker'
    await page.evaluate(() => {
      const flow = document.getElementById('custom-flow')!;
      const picker = flow.shadowRoot!.querySelector('color-picker-node') as any;
      picker.label = '   ';
    });
    await page.waitForTimeout(100);
    await expect(
      page.getByLabel('Color Picker', {exact: true}),
    ).toHaveAttribute('type', 'color');

    const customNodesAxe = await new AxeBuilder({page})
      .withRules(['label', 'select-name'])
      .analyze();
    expect(customNodesAxe.violations).toEqual([]);

    // 2. examples/overview: initial and dynamically added ColorPickerNode inputs are labeled with unique IDs
    await page.goto('/examples/overview/index.html');
    await page.waitForTimeout(400);

    const overviewPicker = page.getByLabel('Custom Node', {exact: true});
    await expect(overviewPicker).toHaveAttribute('type', 'color');
    await expect(overviewPicker).toHaveAccessibleName('Custom Node');

    await page.evaluate(() => {
      const sidebar = document.getElementById('overview-sidebar')!;
      const buttons = Array.from(
        sidebar.shadowRoot!.querySelectorAll<HTMLButtonElement>(
          'button.palette-item',
        ),
      );
      buttons.find((b) => b.textContent?.includes('Color Picker'))?.click();
    });
    await page.waitForTimeout(200);

    const addedPicker = page.getByLabel('Color Picker 1', {exact: true});
    await expect(addedPicker).toHaveAttribute('type', 'color');
    await expect(addedPicker).toHaveAccessibleName('Color Picker 1');
    expect(await addedPicker.getAttribute('id')).not.toBe(
      await overviewPicker.getAttribute('id'),
    );

    const overviewAxe = await new AxeBuilder({page})
      .withRules(['label', 'select-name'])
      .analyze();
    expect(overviewAxe.violations).toEqual([]);

    // 3. examples/dynamic-layout: #strategy select has an explicit programmatic label and switches strategy
    await page.goto('/examples/dynamic-layout/index.html');
    await page.waitForTimeout(700);

    const strategySelect = page.getByLabel('Strategy:', {exact: true});
    await expect(strategySelect).toHaveAttribute('id', 'strategy');
    await expect(strategySelect).toHaveAccessibleName('Strategy:');

    await strategySelect.selectOption('tree');
    await page.waitForTimeout(300);
    const activeStrategy = await page.evaluate(
      () => (document.getElementById('my-flow') as any).layoutStrategy,
    );
    expect(activeStrategy).toBe('tree');

    const dynamicLayoutAxe = await new AxeBuilder({page})
      .withRules(['label', 'select-name'])
      .analyze();
    expect(dynamicLayoutAxe.violations).toEqual([]);

    assertClean();
  });

  test('designer/resizer isolates resize from drag, clamps to 120px, flips top-edge toolbar, and deletes connected edges', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/designer/resizer.html');
    await page.waitForTimeout(700);

    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.viewport = {x: 0, y: 0, zoom: 1};
      flow.nodes = [
        {
          id: '1',
          type: 'default',
          data: {label: 'Top Edge Node'},
          position: {x: 120, y: 16},
          width: 180,
          height: 80,
          resizable: true,
          selected: true,
        },
        {
          id: '2',
          type: 'default',
          data: {label: 'Connected Node'},
          position: {x: 420, y: 140},
          resizable: true,
        },
      ];
      flow.edges = [
        {id: 'e1-2', source: '1', target: '2', markerEnd: 'arrowclosed'},
      ];
    });
    await page.waitForTimeout(200);

    // 1. Top-edge node flips its toolbar to bottom inside the visible canvas bounds
    const toolbarState = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const sr = flow.shadowRoot as ShadowRoot;
      const flowRect = sr
        .querySelector('.xyflow__renderer')!
        .getBoundingClientRect();
      const portal = sr.querySelector<HTMLElement>(
        '.xyflow__node-toolbars lit-node-toolbar[data-portal]',
      )!;
      const portalRect = portal.getBoundingClientRect();
      const handle = sr
        .querySelector('.xyflow__node[data-id="1"] .resize-handle')!
        .getBoundingClientRect();
      return {
        position: portal.dataset.position,
        visibleInFlow:
          portalRect.width > 0 &&
          portalRect.height > 0 &&
          portalRect.top >= flowRect.top - 1 &&
          portalRect.bottom <= flowRect.bottom + 1,
        handleCenter: {
          x: handle.x + handle.width / 2,
          y: handle.y + handle.height / 2,
        },
        nodePosition: {...flow.nodes[0].position},
      };
    });
    expect(toolbarState.position).toBe('bottom');
    expect(toolbarState.visibleInFlow).toBe(true);

    // 2. Dragging .resize-handle inward shrinks to 120px without shifting node.position
    await page.mouse.move(
      toolbarState.handleCenter.x,
      toolbarState.handleCenter.y,
    );
    await page.mouse.down();
    await page.mouse.move(
      toolbarState.handleCenter.x - 140,
      toolbarState.handleCenter.y + 30,
      {steps: 8},
    );
    await page.mouse.up();
    await page.waitForTimeout(150);

    const afterShrink = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const sr = flow.shadowRoot as ShadowRoot;
      const nodeEl = sr.querySelector<HTMLElement>(
        '.xyflow__node[data-id="1"]',
      )!;
      const rect = nodeEl.getBoundingClientRect();
      return {
        position: {...flow.nodes[0].position},
        measuredWidth: Math.round(flow.nodes[0].measured?.width ?? 0),
        renderedWidth: Math.round(rect.width),
      };
    });
    expect(afterShrink.position).toEqual(toolbarState.nodePosition);
    expect(afterShrink.measuredWidth).toBe(120);
    expect(afterShrink.renderedWidth).toBe(120);

    // 3. Clicking Delete in CustomToolbarNode removes node and all connected edges
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const sr = flow.shadowRoot as ShadowRoot;
      const delBtn = Array.from(
        sr.querySelectorAll<HTMLButtonElement>('lit-node-toolbar button'),
      ).find((b) => b.textContent?.trim().includes('Delete'))!;
      delBtn.click();
    });
    await page.waitForTimeout(150);

    const afterDelete = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      return {
        nodeIds: flow.nodes.map((n: any) => n.id),
        edgeIds: flow.edges.map((e: any) => e.id),
      };
    });
    expect(afterDelete.nodeIds).toEqual(['2']);
    expect(afterDelete.edgeIds).toEqual([]);

    assertClean();
  });

  test('shared responsive stylesheet fixes mobile 390x844 layout across validation, drag-and-drop, overview, dynamic-interactivity, and authority-multigraph', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 390, height: 844});

    const rectsIntersect = (
      a: {left: number; right: number; top: number; bottom: number},
      b: {left: number; right: number; top: number; bottom: number},
    ) =>
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top;

    const getCanvasAndOverlayMetrics = () =>
      page.evaluate(() => {
        const flow = document.querySelector('lit-flow')!;
        const flowRect = flow.getBoundingClientRect();
        const controls = flow.shadowRoot?.querySelector('lit-controls');
        const minimap = flow.shadowRoot?.querySelector('lit-minimap');
        const controlsRect = controls?.getBoundingClientRect() ?? null;
        const minimapRect = minimap?.getBoundingClientRect() ?? null;
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          flow: {
            width: Math.round(flowRect.width),
            height: Math.round(flowRect.height),
          },
          controls: controlsRect
            ? {
                left: controlsRect.left,
                right: controlsRect.right,
                top: controlsRect.top,
                bottom: controlsRect.bottom,
                width: controlsRect.width,
                height: controlsRect.height,
              }
            : null,
          minimap: minimapRect
            ? {
                left: minimapRect.left,
                right: minimapRect.right,
                top: minimapRect.top,
                bottom: minimapRect.bottom,
                width: minimapRect.width,
                height: minimapRect.height,
              }
            : null,
        };
      });

    // 1. validation: full-width canvas >= 350x380, log panel stacked below
    await page.goto('/examples/validation/index.html');
    await page.waitForTimeout(350);
    const valMetrics = await getCanvasAndOverlayMetrics();
    expect(valMetrics.scrollWidth).toBeLessThanOrEqual(
      valMetrics.clientWidth + 1,
    );
    expect(valMetrics.flow.width).toBeGreaterThanOrEqual(350);
    expect(valMetrics.flow.height).toBeGreaterThanOrEqual(380);

    // 2. drag-and-drop: full-width canvas >= 350x380, minimap hidden on <=420px
    await page.goto('/examples/drag-and-drop/index.html');
    await page.waitForTimeout(350);
    const dndMetrics = await getCanvasAndOverlayMetrics();
    expect(dndMetrics.scrollWidth).toBeLessThanOrEqual(
      dndMetrics.clientWidth + 1,
    );
    expect(dndMetrics.flow.width).toBeGreaterThanOrEqual(350);
    expect(dndMetrics.flow.height).toBeGreaterThanOrEqual(380);
    expect(dndMetrics.minimap).toBeNull();

    // 3. overview: full-width canvas >= 350x380, minimap unchecked by default on <=420px
    await page.goto('/examples/overview/index.html');
    await page.waitForTimeout(400);
    const overviewMetrics = await getCanvasAndOverlayMetrics();
    expect(overviewMetrics.scrollWidth).toBeLessThanOrEqual(
      overviewMetrics.clientWidth + 1,
    );
    expect(overviewMetrics.flow.width).toBeGreaterThanOrEqual(350);
    expect(overviewMetrics.flow.height).toBeGreaterThanOrEqual(380);
    expect(overviewMetrics.minimap).toBeNull();
    expect(await page.isChecked('#toggle-minimap')).toBe(false);

    // 4. dynamic-interactivity: all 5 toolbar buttons and back link fit inside 390px
    await page.goto('/examples/dynamic-interactivity/index.html');
    await page.waitForTimeout(350);
    const dynMetrics = await getCanvasAndOverlayMetrics();
    expect(dynMetrics.scrollWidth).toBeLessThanOrEqual(
      dynMetrics.clientWidth + 1,
    );
    expect(dynMetrics.flow.width).toBeGreaterThanOrEqual(350);
    expect(dynMetrics.flow.height).toBeGreaterThanOrEqual(380);

    const toolbarItems = await page.evaluate(() => {
      const shell = document.querySelector('litflow-example-shell');
      const backLink =
        shell?.shadowRoot?.querySelector<HTMLElement>('.back-link');
      const buttons = Array.from(
        document.querySelectorAll<HTMLElement>('.toolbar button'),
      );
      const els = backLink ? [backLink, ...buttons] : buttons;
      return els.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          text: (el.textContent || '').trim(),
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
        };
      });
    });
    expect(toolbarItems).toHaveLength(6);
    for (const item of toolbarItems) {
      expect(item.left, `${item.text} left`).toBeGreaterThanOrEqual(0);
      expect(item.right, `${item.text} right`).toBeLessThanOrEqual(390);
      expect(item.width, `${item.text} width`).toBeGreaterThan(0);
      expect(item.height, `${item.text} height`).toBeGreaterThan(0);
    }

    // 5. authority-multigraph: .legend does not intersect lit-controls and shows all 5 capability states
    await page.goto('/examples/authority-multigraph/index.html');
    await page.waitForTimeout(400);
    const authMetrics = await getCanvasAndOverlayMetrics();
    expect(authMetrics.scrollWidth).toBeLessThanOrEqual(
      authMetrics.clientWidth + 1,
    );
    expect(authMetrics.flow.width).toBeGreaterThanOrEqual(350);
    expect(authMetrics.flow.height).toBeGreaterThanOrEqual(380);
    expect(authMetrics.controls).not.toBeNull();

    const legendInfo = await page.evaluate(() => {
      const legend = document.querySelector('.legend')!;
      const r = legend.getBoundingClientRect();
      const items = Array.from(legend.querySelectorAll('.legend-item')).map(
        (el) => (el.textContent || '').trim(),
      );
      return {
        rect: {left: r.left, right: r.right, top: r.top, bottom: r.bottom},
        items,
      };
    });
    expect(legendInfo.items).toHaveLength(5);
    expect(rectsIntersect(legendInfo.rect, authMetrics.controls!)).toBe(false);

    assertClean();
  });

  test('shared litflow-example-shell renders header, skip link, nav, main, h1 outside nav, Go switcher, source link, and favicon across all examples', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.setViewportSize({width: 1280, height: 800});

    const allExamplePages = [
      ...ALL_EXAMPLES.map((e) => ({name: e.name, path: e.path})),
      {
        name: 'causal-encryption',
        path: '/examples/causal-encryption/index.html',
      },
    ];

    for (const example of allExamplePages) {
      await page.goto(example.path);
      await page.waitForSelector('litflow-example-shell');

      const expectedRelPath = example.path.replace(/^\/examples\//, '');
      const info = await page.evaluate(() => {
        const shell = document.querySelector('litflow-example-shell');
        const sr = shell?.shadowRoot;
        const topLevelLightHeaders = Array.from(
          document.querySelectorAll('header'),
        ).filter((el) => !el.closest('main, article, aside, nav, section'));
        const shadowHeaders = sr
          ? Array.from(sr.querySelectorAll('header.shell-header'))
          : [];
        const navs = [
          ...document.querySelectorAll('nav'),
          ...(sr ? sr.querySelectorAll('nav') : []),
        ];
        const mains = Array.from(document.querySelectorAll('main'));
        const mainEl = document.getElementById('main-content');
        const lightH1s = Array.from(document.querySelectorAll('h1'));
        const shadowH1s = sr ? Array.from(sr.querySelectorAll('h1')) : [];
        const titleSlot =
          sr?.querySelector<HTMLSlotElement>('slot[name="title"]');
        const slottedH1s = titleSlot
          ? titleSlot.assignedElements().filter((el) => el.tagName === 'H1')
          : [];
        const effectiveH1Count =
          slottedH1s.length > 0
            ? lightH1s.length
            : lightH1s.length + shadowH1s.length;
        const h1InNav = [
          ...lightH1s.filter((el) => Boolean(el.closest('nav'))),
          ...shadowH1s.filter((el) => Boolean(el.closest('nav'))),
        ].length;

        const skipLink = sr?.querySelector<HTMLAnchorElement>('.skip-link');
        const backLink = sr?.querySelector<HTMLAnchorElement>('.back-link');
        const prevLink = sr?.querySelector<HTMLAnchorElement>('.prev-link');
        const nextLink = sr?.querySelector<HTMLAnchorElement>('.next-link');
        const switcherForm =
          sr?.querySelector<HTMLFormElement>('form.switcher-form');
        const select = sr?.querySelector<HTMLSelectElement>('.example-select');
        const goBtn = sr?.querySelector<HTMLButtonElement>('button.go-btn');
        const sourceLink = sr?.querySelector<HTMLAnchorElement>('.source-link');
        const favicon =
          document.querySelector<HTMLLinkElement>('link[rel="icon"]');

        return {
          bannerCount: topLevelLightHeaders.length + shadowHeaders.length,
          navCount: navs.length,
          mainCount: mains.length,
          hasMainId: mainEl?.tagName === 'MAIN',
          effectiveH1Count,
          h1InNav,
          skipText: skipLink?.textContent?.trim() ?? null,
          backHref: backLink?.getAttribute('href') ?? null,
          prevHref: prevLink?.getAttribute('href') ?? null,
          nextHref: nextLink?.getAttribute('href') ?? null,
          hasSwitcherForm: Boolean(switcherForm),
          goBtnText: goBtn?.textContent?.trim() ?? null,
          optionCount: select ? select.options.length : 0,
          selectedValue: select ? select.value : null,
          sourceHref: sourceLink?.getAttribute('href') ?? null,
          sourceTarget: sourceLink?.getAttribute('target') ?? null,
          faviconHref: favicon?.getAttribute('href') ?? null,
          shellHeight: shell
            ? Math.round(shell.getBoundingClientRect().height)
            : 0,
        };
      });

      expect(
        info.bannerCount,
        `${example.name} top-level header banner count`,
      ).toBe(1);
      expect(info.navCount, `${example.name} nav landmark count`).toBe(1);
      expect(info.mainCount, `${example.name} main landmark count`).toBe(1);
      expect(info.hasMainId, `${example.name} #main-content is <main>`).toBe(
        true,
      );
      expect(info.effectiveH1Count, `${example.name} h1 count`).toBe(1);
      expect(info.h1InNav, `${example.name} h1 inside nav count`).toBe(0);
      expect(info.skipText, `${example.name} skip link text`).toBe(
        'Skip to main content',
      );
      expect(info.hasSwitcherForm, `${example.name} switcher form`).toBe(true);
      expect(info.goBtnText, `${example.name} Go button text`).toBe('Go');
      expect(info.backHref, `${example.name} back link`).toBe('../index.html');
      expect(info.optionCount, `${example.name} switcher options`).toBe(
        allExamplePages.length,
      );
      expect(info.selectedValue, `${example.name} selected route`).toBe(
        `../${expectedRelPath}`,
      );
      expect(info.prevHref, `${example.name} prev link`).toBeTruthy();
      expect(info.nextHref, `${example.name} next link`).toBeTruthy();
      expect(info.sourceHref, `${example.name} GitHub source link`).toBe(
        `https://github.com/ghchinoy/litflow/blob/main/examples/${expectedRelPath}`,
      );
      expect(info.sourceTarget, `${example.name} source link target`).toBe(
        '_blank',
      );
      expect(info.faviconHref, `${example.name} favicon`).toBe(
        '../shared/favicon.svg',
      );
    }

    // Verify compact desktop shell height (44-48px) on basic
    await page.goto('/examples/basic/index.html');
    const basicShellHeight = await page.evaluate(() =>
      Math.round(
        document.querySelector('litflow-example-shell')!.getBoundingClientRect()
          .height,
      ),
    );
    expect(basicShellHeight).toBeGreaterThanOrEqual(44);
    expect(basicShellHeight).toBeLessThanOrEqual(48);

    // Verify first Tab reveals skip link and Enter moves focus to #main-content
    await page.keyboard.press('Tab');
    const skipState = await page.evaluate(() => {
      const sr = document.querySelector('litflow-example-shell')?.shadowRoot;
      const active = sr?.activeElement as HTMLElement | null;
      const rect = active?.getBoundingClientRect();
      return {
        className: active?.className ?? '',
        width: rect ? rect.width : 0,
        height: rect ? rect.height : 0,
      };
    });
    expect(skipState.className).toBe('skip-link');
    expect(skipState.width).toBeGreaterThan(50);
    expect(skipState.height).toBeGreaterThan(20);

    await page.keyboard.press('Enter');
    const focusedMainId = await page.evaluate(
      () => (document.activeElement as HTMLElement | null)?.id ?? '',
    );
    expect(focusedMainId).toBe('main-content');

    // Verify keyboard tab navigation through skip link, back link, prev, select, Go, next, and source link
    await page.locator('litflow-example-shell').locator('.skip-link').focus();
    const tabOrder: string[] = [];
    for (let i = 0; i < 7; i++) {
      const cls = await page.evaluate(() => {
        const sr = document.querySelector('litflow-example-shell')?.shadowRoot;
        return (sr?.activeElement as HTMLElement | null)?.className ?? '';
      });
      tabOrder.push(cls);
      await page.keyboard.press('Tab');
    }
    expect(tabOrder).toEqual([
      'skip-link',
      'back-link',
      'nav-btn prev-link',
      'example-select',
      'go-btn',
      'nav-btn next-link',
      'source-link',
    ]);

    // Verify changing <select> does NOT navigate until Go button is activated (WCAG 3.2.2)
    const beforeUrl = page.url();
    await page
      .locator('litflow-example-shell')
      .locator('.example-select')
      .selectOption('../overview/index.html');
    await page.waitForTimeout(150);
    expect(page.url()).toBe(beforeUrl);

    await Promise.all([
      page.waitForURL('**/examples/overview/index.html'),
      page.locator('litflow-example-shell').locator('.go-btn').click(),
    ]);
    expect(page.url()).toContain('/examples/overview/index.html');

    // Verify embedded mode hides shell while keeping <main> and <lit-flow> visible
    await page.goto('/examples/basic/index.html');
    await page.evaluate(() => document.body.classList.add('embedded'));
    const embeddedState = await page.evaluate(() => {
      const shell = document.querySelector('litflow-example-shell')!;
      const main = document.getElementById('main-content')!;
      const flow = document.querySelector('lit-flow')!;
      return {
        shellDisplay: getComputedStyle(shell).display,
        mainHeight: main.getBoundingClientRect().height,
        flowHeight: flow.getBoundingClientRect().height,
      };
    });
    expect(embeddedState.shellDisplay).toBe('none');
    expect(embeddedState.mainHeight).toBeGreaterThan(400);
    expect(embeddedState.flowHeight).toBeGreaterThan(400);

    // Verify axe-core passes with zero landmark or bypass violations on basic
    await page.goto('/examples/basic/index.html');
    const basicAxe = await new AxeBuilder({page})
      .withRules([
        'bypass',
        'landmark-one-main',
        'landmark-no-duplicate-banner',
        'landmark-no-duplicate-main',
        'landmark-banner-is-top-level',
        'landmark-main-is-top-level',
      ])
      .analyze();
    expect(basicAxe.violations).toEqual([]);

    // Verify custom-header pages (examples/index.html and gemini-workflow) skip links and landmarks
    for (const customPath of [
      '/examples/index.html',
      '/examples/gemini-workflow/index.html',
    ]) {
      await page.goto(customPath);
      await page.keyboard.press('Tab');
      const customSkip = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        const rect = active?.getBoundingClientRect();
        return {
          className: active?.className ?? '',
          text: active?.textContent?.trim() ?? '',
          width: rect ? rect.width : 0,
          height: rect ? rect.height : 0,
          headerCount: document.querySelectorAll('header').length,
          navCount: document.querySelectorAll('nav').length,
          mainCount: document.querySelectorAll('main').length,
          h1Count: document.querySelectorAll('h1').length,
          h1InNav: Array.from(document.querySelectorAll('h1')).filter((el) =>
            Boolean(el.closest('nav')),
          ).length,
        };
      });
      expect(customSkip.className, `${customPath} first Tab focus`).toBe(
        'skip-link',
      );
      expect(customSkip.text, `${customPath} skip link text`).toBe(
        'Skip to main content',
      );
      expect(
        customSkip.width,
        `${customPath} skip link visible width`,
      ).toBeGreaterThan(50);
      expect(
        customSkip.height,
        `${customPath} skip link visible height`,
      ).toBeGreaterThan(20);
      expect(customSkip.headerCount, `${customPath} header count`).toBe(1);
      expect(customSkip.navCount, `${customPath} nav count`).toBe(1);
      expect(customSkip.mainCount, `${customPath} main count`).toBe(1);
      expect(customSkip.h1Count, `${customPath} h1 count`).toBe(1);
      expect(customSkip.h1InNav, `${customPath} h1 in nav`).toBe(0);

      await page.keyboard.press('Enter');
      const customMainFocused = await page.evaluate(
        () => (document.activeElement as HTMLElement | null)?.id ?? '',
      );
      expect(
        customMainFocused,
        `${customPath} focus moved to #main-content`,
      ).toBe('main-content');
    }

    // Verify mobile 390px layout has zero horizontal overflow
    await page.setViewportSize({width: 390, height: 844});
    await page.goto('/examples/basic/index.html');
    await page.waitForTimeout(200);
    const mobileOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(
      mobileOverflow.clientWidth + 1,
    );

    // Verify designer standalone keeps all 3 panes and bottom status bar unclipped
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/designer/index.html');
    await page.waitForTimeout(300);
    const designerRects = await page.evaluate(() => {
      const shell = document
        .querySelector('litflow-example-shell')!
        .getBoundingClientRect();
      const palette = document
        .getElementById('palette-pane')!
        .getBoundingClientRect();
      const canvas = document
        .querySelector('.canvas-pane')!
        .getBoundingClientRect();
      const inspector = document
        .getElementById('inspector-pane')!
        .getBoundingClientRect();
      const status = document
        .querySelector('.status-bar')!
        .getBoundingClientRect();
      return {
        shellHeight: Math.round(shell.height),
        paletteTop: Math.round(palette.top),
        canvasWidth: Math.round(canvas.width),
        inspectorWidth: Math.round(inspector.width),
        statusBottom: Math.round(status.bottom),
      };
    });
    expect(designerRects.shellHeight).toBeGreaterThanOrEqual(44);
    expect(designerRects.shellHeight).toBeLessThanOrEqual(48);
    expect(designerRects.paletteTop).toBeGreaterThanOrEqual(44);
    expect(designerRects.canvasWidth).toBeGreaterThan(400);
    expect(designerRects.inspectorWidth).toBeGreaterThan(300);
    expect(designerRects.statusBottom).toBeLessThanOrEqual(800);

    assertClean();
  });

  test('examples gallery renders all manifest cards with working filters, search, and responsive layout', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);

    // Desktop viewport (1280px)
    await page.setViewportSize({width: 1280, height: 800});
    await page.goto('/examples/index.html');

    const cards = page.locator('#examples-grid .example-card');
    await expect(cards).toHaveCount(27);
    await expect(page.locator('#examples-status')).toContainText(
      'Showing 27 of 27 examples',
    );
    await expect(
      page.locator('a.example-card-link[href="designer/index.html"]'),
    ).toBeVisible();
    await expect(
      page.locator('a.example-card-link[href="auto-layout/index.html"]'),
    ).toBeVisible();
    await expect(
      page.locator('a.example-card-link[href="theming/index.html"]'),
    ).toBeVisible();
    await expect(
      page.locator('a.example-card-link[href="keyhive-inspector/index.html"]'),
    ).toBeVisible();
    await expect(
      page.locator('a.example-card-link[href="designer/resizer.html"]'),
    ).toBeVisible();

    // No horizontal overflow at 1280px
    const desktopOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(desktopOverflow).toBeLessThanOrEqual(1);

    // Category filter via keyboard activation toggles aria-pressed and filters cards
    const allChip = page.locator('button[data-category="all"]');
    const toolsChip = page.locator('button[data-category="Tools & Editors"]');
    await expect(allChip).toHaveAttribute('aria-pressed', 'true');
    await expect(toolsChip).toHaveAttribute('aria-pressed', 'false');
    await toolsChip.focus();
    await page.keyboard.press('Enter');
    await expect(toolsChip).toHaveAttribute('aria-pressed', 'true');
    await expect(allChip).toHaveAttribute('aria-pressed', 'false');
    await expect(
      page.locator('#examples-grid .example-card:not([hidden])'),
    ).toHaveCount(4);
    await expect(page.locator('#examples-status')).toContainText(
      'Showing 4 of 27 examples',
    );

    // Combine with difficulty filter
    await page.locator('button[data-difficulty="intermediate"]').click();
    await expect(
      page.locator('#examples-grid .example-card:not([hidden])'),
    ).toHaveCount(2);
    await expect(
      page.locator('a.example-card-link[href="designer/resizer.html"]'),
    ).toBeVisible();
    await expect(
      page.locator('a.example-card-link[href="gemini-workflow/index.html"]'),
    ).toBeVisible();

    // Reset filters
    await page.locator('#examples-reset-inline').click();
    await expect(
      page.locator('#examples-grid .example-card:not([hidden])'),
    ).toHaveCount(27);

    // Search filter
    await page.locator('#examples-search').fill('hover inspector');
    await expect(
      page.locator('#examples-grid .example-card:not([hidden])'),
    ).toHaveCount(1);
    await expect(
      page.locator('a.example-card-link[href="keyhive-inspector/index.html"]'),
    ).toBeVisible();

    // Empty state
    await page.locator('#examples-search').fill('nonexistent-xyz-term');
    await expect(page.locator('#examples-empty')).toBeVisible();
    await page.locator('#examples-reset-empty').click();
    await expect(
      page.locator('#examples-grid .example-card:not([hidden])'),
    ).toHaveCount(27);

    // Run axe-core WCAG 2.2 AA check on gallery page
    const axeResults = await new AxeBuilder({page}).analyze();
    expect(axeResults.violations).toEqual([]);

    // Mobile viewport (390px) — zero horizontal overflow
    await page.setViewportSize({width: 390, height: 844});
    const mobileOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBeLessThanOrEqual(1);

    assertClean();
  });

  test('gemini-workflow has semantic h1, keyboard-scrollable snippets drawer, zero axe violations, and zero 320px overflow', async ({
    page,
  }) => {
    const assertClean = attachInvariants(page);
    await page.goto('/examples/gemini-workflow/index.html');
    await page.waitForSelector('lit-flow');
    await page.waitForTimeout(400);

    // Semantic level-one heading
    const h1 = page.locator('h1.title');
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText('Gemini AI Workflow');

    // Open snippets drawer and verify keyboard-focusable scrollable regions
    const toggleBtn = page.locator('#toggle-snippets');
    const drawer = page.locator('#snippets-drawer');
    await expect(drawer).toBeHidden();
    await toggleBtn.click();
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('tabindex', '0');

    const codeRegions = drawer.locator('pre');
    await expect(codeRegions).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const pre = codeRegions.nth(i);
      await expect(pre).toHaveAttribute('tabindex', '0');
      await expect(pre).toHaveAttribute('role', 'region');
      await expect(pre).toHaveAttribute('aria-labelledby', /.+/);
    }

    // Verify keyboard focus and horizontal arrow scrolling on a scrollable <pre>
    const firstPre = codeRegions.first();
    await firstPre.focus();
    await expect(firstPre).toBeFocused();
    const canScrollPre = await firstPre.evaluate(
      (el) => el.scrollWidth > el.clientWidth,
    );
    if (canScrollPre) {
      await page.keyboard.press('ArrowRight');
      await expect
        .poll(() => firstPre.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(0);
    }

    // Run axe-core WCAG 2.2 check with snippets drawer open
    const axeResults = await new AxeBuilder({page}).analyze();
    expect(axeResults.violations).toEqual([]);

    // Narrow viewport (320x800) — zero horizontal overflow with drawer open
    await page.setViewportSize({width: 320, height: 800});
    await page.waitForTimeout(100);
    const openMetrics = await page.evaluate(() => {
      const flowRect = document
        .querySelector('.flow-container')!
        .getBoundingClientRect();
      return {
        docOverflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
        bodyOverflow:
          document.body.scrollWidth - document.documentElement.clientWidth,
        flowWidth: flowRect.width,
      };
    });
    expect(openMetrics.docOverflow).toBeLessThanOrEqual(0);
    expect(openMetrics.bodyOverflow).toBeLessThanOrEqual(0);
    expect(openMetrics.flowWidth).toBeGreaterThan(200);

    // Narrow viewport (320x800) — zero horizontal overflow with drawer closed
    await toggleBtn.click();
    await expect(drawer).toBeHidden();
    await page.waitForTimeout(100);
    const closedMetrics = await page.evaluate(() => ({
      docOverflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
      bodyOverflow:
        document.body.scrollWidth - document.documentElement.clientWidth,
    }));
    expect(closedMetrics.docOverflow).toBeLessThanOrEqual(0);
    expect(closedMetrics.bodyOverflow).toBeLessThanOrEqual(0);

    assertClean();
  });
});
