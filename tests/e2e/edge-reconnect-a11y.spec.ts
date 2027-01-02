import {test, expect} from '@playwright/test';

test.describe('Accessible edge reconnect anchors', () => {
  test('maintains >=24x24 CSS px targets across zoom levels and supports keyboard and click-to-connect reconnection', async ({
    page,
  }) => {
    await page.goto('/examples/basic/index.html');
    await page.waitForSelector('lit-flow');

    // Set up a clean 3-node graph with 1 edge
    await page.evaluate(async () => {
      const flow = document.querySelector('lit-flow') as any;
      flow.edges = [];
      flow.nodes = [
        {
          id: 'n1',
          type: 'input',
          position: {x: 120, y: 120},
          data: {label: 'Source A'},
        },
        {
          id: 'n2',
          type: 'output',
          position: {x: 420, y: 80},
          data: {label: 'Target B'},
        },
        {
          id: 'n3',
          type: 'output',
          position: {x: 420, y: 260},
          data: {label: 'Target C'},
        },
      ];
      flow.edges = [{id: 'e1-2', source: 'n1', target: 'n2', label: 'Link'}];
      flow.viewport = {x: 0, y: 0, zoom: 1};
      await flow.updateComplete;
    });

    // Wait for node measurement & edge path render
    await page.waitForTimeout(150);

    // 1. Check 1.0x zoom bounding box >= 24x24 CSS px and non-nested accessible semantics
    const metrics1x = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const edgeGroup = flow.shadowRoot.querySelector(
        'g.xyflow__edge[data-edge-id="e1-2"]',
      );
      const targetAnchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGCircleElement;
      const rect = targetAnchor.getBoundingClientRect();
      return {
        reconnectRadius: flow.reconnectRadius,
        nestedInButton: targetAnchor.closest('g[role="button"]') !== null,
        siblingOfEdge: targetAnchor.parentElement === edgeGroup.parentElement,
        role: targetAnchor.getAttribute('role'),
        tabindex: targetAnchor.getAttribute('tabindex'),
        ariaPressed: targetAnchor.getAttribute('aria-pressed'),
        ariaLabel: targetAnchor.getAttribute('aria-label'),
        width: rect.width,
        height: rect.height,
      };
    });

    expect(metrics1x.reconnectRadius).toBe(12);
    expect(metrics1x.nestedInButton).toBe(false);
    expect(metrics1x.siblingOfEdge).toBe(true);
    expect(metrics1x.role).toBe('button');
    expect(metrics1x.tabindex).toBe('0');
    expect(metrics1x.ariaPressed).toBe('false');
    expect(metrics1x.ariaLabel).toBe('Reconnect target of edge Link (e1-2)');
    expect(metrics1x.width).toBeGreaterThanOrEqual(23.99);
    expect(metrics1x.height).toBeGreaterThanOrEqual(23.99);

    // 2. Check 0.5x zoom bounding box >= 24x24 CSS px
    const metrics05x = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      flow.viewport = {x: 80, y: 80, zoom: 0.5};
      const targetAnchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGCircleElement;
      const rect = targetAnchor.getBoundingClientRect();
      return {
        r: Number(targetAnchor.getAttribute('r')),
        width: rect.width,
        height: rect.height,
      };
    });

    expect(metrics05x.r).toBe(24);
    expect(metrics05x.width).toBeGreaterThanOrEqual(23.99);
    expect(metrics05x.height).toBeGreaterThanOrEqual(23.99);

    // Reset to 1.0x zoom for keyboard & single-click reconnection
    await page.evaluate(async () => {
      const flow = document.querySelector('lit-flow') as any;
      flow.viewport = {x: 0, y: 0, zoom: 1};
      await flow.updateComplete;
    });

    // 3. Keyboard reconnection: focus target anchor -> Enter -> focus n3 target handle -> Space
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const targetAnchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGElement;
      targetAnchor.focus();
    });
    await page.keyboard.press('Enter');

    const pendingState = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const targetAnchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGCircleElement;
      const handle3 = flow.shadowRoot.querySelector(
        '.xyflow__node[data-id="n3"] .lit-flow__handle.target',
      ) as HTMLElement;
      const liveText =
        flow.shadowRoot.querySelector('[aria-live="polite"]')?.textContent ||
        '';
      return {
        ariaPressed: targetAnchor.getAttribute('aria-pressed'),
        candidateHighlighted: handle3.classList.contains('connect-candidate'),
        liveText: liveText.trim(),
      };
    });

    expect(pendingState.ariaPressed).toBe('true');
    expect(pendingState.candidateHighlighted).toBe(true);
    expect(pendingState.liveText).toContain('Reconnecting target of edge e1-2');

    // Focus n3 target handle and press Space to complete reconnection
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const handle3 = flow.shadowRoot.querySelector(
        '.xyflow__node[data-id="n3"] .lit-flow__handle.target',
      ) as HTMLElement;
      handle3.focus();
    });
    await page.keyboard.press('Space');

    const afterKeyboardReconnect = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const liveText =
        flow.shadowRoot.querySelector('[aria-live="polite"]')?.textContent ||
        '';
      return {
        edge: flow.edges[0],
        liveText: liveText.trim(),
      };
    });

    expect(afterKeyboardReconnect.edge.target).toBe('n3');
    expect(afterKeyboardReconnect.liveText).toContain(
      'Reconnected edge e1-2 from n1 to n3',
    );

    // 4. Single-pointer click reconnection back to n2 without dragging
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const anchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGCircleElement;
      const r = anchor.getBoundingClientRect();
      anchor.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          clientX: r.left + r.width / 2,
          clientY: r.top + r.height / 2,
        }),
      );
    });

    const handle2Pos = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const handle2 = flow.shadowRoot.querySelector(
        '.xyflow__node[data-id="n2"] .lit-flow__handle.target',
      ) as HTMLElement;
      const r = handle2.getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2};
    });
    await page.mouse.click(handle2Pos.x, handle2Pos.y);

    const afterClickReconnect = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      return flow.edges[0];
    });
    expect(afterClickReconnect.target).toBe('n2');

    // 5. Escape cancels pending reconnection without mutating edges
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const anchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGCircleElement;
      const r = anchor.getBoundingClientRect();
      anchor.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          clientX: r.left + r.width / 2,
          clientY: r.top + r.height / 2,
        }),
      );
    });
    await page.keyboard.press('Escape');

    const afterEscape = await page.evaluate(() => {
      const flow = document.querySelector('lit-flow') as any;
      const anchor = flow.shadowRoot.querySelector(
        '.xyflow__edgeupdater-target[data-edge-id="e1-2"]',
      ) as SVGCircleElement;
      const liveText =
        flow.shadowRoot.querySelector('[aria-live="polite"]')?.textContent ||
        '';
      return {
        edge: flow.edges[0],
        ariaPressed: anchor.getAttribute('aria-pressed'),
        liveText: liveText.trim(),
      };
    });

    expect(afterEscape.edge.target).toBe('n2');
    expect(afterEscape.ariaPressed).toBe('false');
    expect(afterEscape.liveText).toBe('Reconnection cancelled');
  });
});
