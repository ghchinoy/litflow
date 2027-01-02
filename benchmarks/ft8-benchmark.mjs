import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const {chromium} = require('@playwright/test');

function parseArgs(argv) {
  const opts = {out: null, compare: null, port: '5179'};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (argv[i] === '--compare' && argv[i + 1]) opts.compare = argv[++i];
    else if (argv[i] === '--port' && argv[i + 1]) opts.port = argv[++i];
  }
  return opts;
}

function getDistMetrics() {
  const litflowBuf = fs.readFileSync('dist/litflow.js');
  const gzipBuf = zlib.gzipSync(litflowBuf);
  return {
    litflowRawKB: +(litflowBuf.length / 1024).toFixed(2),
    litflowGzipKB: +(gzipBuf.length / 1024).toFixed(2),
  };
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet; retry until timeout.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function printComparison(before, after) {
  const rows = [
    [
      'dist/litflow.js raw (KB)',
      before.distMetrics?.litflowRawKB,
      after.distMetrics.litflowRawKB,
    ],
    [
      'dist/litflow.js gzip (KB)',
      before.distMetrics?.litflowGzipKB,
      after.distMetrics.litflowGzipKB,
    ],
    [
      'r50 mount (ms)',
      before.perfMetrics?.r50?.mountMs,
      after.perfMetrics.r50.mountMs,
    ],
    [
      'r200 mount (ms)',
      before.perfMetrics?.r200?.mountMs,
      after.perfMetrics.r200.mountMs,
    ],
    [
      'r200 slotCount',
      before.perfMetrics?.r200?.slotCount,
      after.perfMetrics.r200.slotCount,
    ],
    [
      'r200 mountChangeEvents',
      before.perfMetrics?.r200?.mountChangeEvents,
      after.perfMetrics.r200.mountChangeEvents,
    ],
    [
      'r200 panZoom 20f (ms)',
      before.perfMetrics?.r200?.panZoomMs,
      after.perfMetrics.r200.panZoomMs,
    ],
    [
      'r200 panFlowRenders',
      before.perfMetrics?.r200?.panFlowRenders,
      after.perfMetrics.r200.panFlowRenders,
    ],
    [
      '200-node organic block (ms)',
      before.perfMetrics?.organicSyncBlockMs,
      after.perfMetrics.organicSyncBlockMs,
    ],
    [
      'marqueeSelectedCount',
      before.marqueeSelectedCount,
      after.marqueeSelectedCount,
    ],
    [
      'handleHitSize',
      before.perfMetrics?.handleHitSize ?? 'n/a',
      after.perfMetrics.handleHitSize,
    ],
    [
      'designer320 canvasWidth',
      before.designer320?.canvasWidth,
      after.designer320.canvasWidth,
    ],
  ];
  console.error('\n| Metric | Baseline | Current |\n|---|---:|---:|');
  for (const [label, b, a] of rows) {
    console.error(`| ${label} | ${b} | ${a} |`);
  }
}

const opts = parseArgs(process.argv.slice(2));
const baseUrl = `http://127.0.0.1:${opts.port}`;
const viteBin = path.join(process.cwd(), 'node_modules/.bin/vite');
const server = spawn(
  viteBin,
  ['--host', '127.0.0.1', '--port', opts.port, '--strictPort'],
  {stdio: 'ignore', detached: true},
);

try {
  await waitForServer(`${baseUrl}/examples/index.html`);
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 1280, height: 800}});

  const distMetrics = getDistMetrics();

  await page.goto(`${baseUrl}/examples/basic/index.html`, {
    waitUntil: 'networkidle',
  });
  await page.waitForTimeout(300);

  const perfMetrics = await page.evaluate(async () => {
    function makeGraph(n) {
      const nodes = [];
      const edges = [];
      const cols = Math.ceil(Math.sqrt(n));
      for (let i = 0; i < n; i++) {
        nodes.push({
          id: `n-${i}`,
          type: i === 0 ? 'input' : i === n - 1 ? 'output' : 'default',
          position: {x: (i % cols) * 180, y: Math.floor(i / cols) * 90},
          data: {label: `Node ${i}`},
        });
        if (i > 0) {
          edges.push({
            id: `e-${i - 1}-${i}`,
            source: `n-${i - 1}`,
            target: `n-${i}`,
          });
        }
      }
      return {nodes, edges};
    }

    async function benchMountAndPan(n) {
      const host = document.createElement('lit-flow');
      host.style.cssText = 'width: 1000px; height: 700px; display: block;';
      host.showMinimap = true;
      document.body.appendChild(host);
      await host.updateComplete;

      let changeEvents = 0;
      host.addEventListener('change', () => changeEvents++);

      const flowProto = Object.getPrototypeOf(host);
      const origFlowRender = flowProto.render;
      let flowRenders = 0;
      flowProto.render = function (...args) {
        if (this === host) flowRenders++;
        return origFlowRender.apply(this, args);
      };

      const minimap = host.shadowRoot.querySelector('lit-minimap');
      const minimapProto = minimap ? Object.getPrototypeOf(minimap) : null;
      const origMinimapRender = minimapProto ? minimapProto.render : null;
      let minimapRenders = 0;
      if (minimapProto) {
        minimapProto.render = function (...args) {
          if (this === minimap) minimapRenders++;
          return origMinimapRender.apply(this, args);
        };
      }

      const {nodes, edges} = makeGraph(n);
      const t0 = performance.now();
      host.nodes = nodes;
      host.edges = edges;
      await host.updateComplete;
      await new Promise((r) => setTimeout(r, 150));
      const mountMs = +(performance.now() - t0).toFixed(2);
      const slotCount = host.shadowRoot.querySelectorAll('slot').length;
      const mountChangeEvents = changeEvents;

      flowRenders = 0;
      minimapRenders = 0;
      const panStart = performance.now();
      for (let i = 1; i <= 20; i++) {
        await host._panZoom.setViewport(
          {x: i * 10, y: i * 5, zoom: 1 + i * 0.01},
          {duration: 0},
        );
        await host.updateComplete;
        if (minimap) await minimap.updateComplete;
      }
      const panZoomMs = +(performance.now() - panStart).toFixed(2);
      const panFlowRenders = flowRenders;
      const panMinimapRenders = minimapRenders;

      const selStart = performance.now();
      host.nodes = host.nodes.map((nd, idx) =>
        idx === 0 ? {...nd, selected: true} : nd,
      );
      await host.updateComplete;
      const selectMs = +(performance.now() - selStart).toFixed(2);

      flowProto.render = origFlowRender;
      if (minimapProto && origMinimapRender)
        minimapProto.render = origMinimapRender;
      host.remove();
      return {
        n,
        mountMs,
        slotCount,
        mountChangeEvents,
        panZoomMs,
        panFlowRenders,
        panMinimapRenders,
        selectMs,
      };
    }

    const r50 = await benchMountAndPan(50);
    const r200 = await benchMountAndPan(200);

    const orgHost = document.createElement('lit-flow');
    orgHost.style.cssText = 'width: 1000px; height: 700px; display: block;';
    document.body.appendChild(orgHost);
    await orgHost.updateComplete;
    const g200 = makeGraph(200);
    orgHost.nodes = g200.nodes.map((n) => ({
      ...n,
      measured: {width: 150, height: 50},
    }));
    orgHost.edges = g200.edges;
    orgHost.layoutStrategy = 'organic';
    await orgHost.updateComplete;
    const orgT0 = performance.now();
    orgHost.layoutEnabled = true;
    await orgHost.updateComplete;
    const organicSyncBlockMs = +(performance.now() - orgT0).toFixed(2);
    orgHost.remove();

    const flow = document.createElement('lit-flow');
    flow.style.cssText = 'width: 800px; height: 600px; display: block;';
    document.body.appendChild(flow);
    flow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'A'}},
      {id: 'b', position: {x: 150, y: 0}, data: {label: 'B'}},
      {id: 'c', position: {x: 150, y: 150}, data: {label: 'C'}},
      {id: 'd', position: {x: 300, y: 0}, data: {label: 'D'}},
    ];
    flow.edges = [
      {id: 'e1', source: 'a', target: 'b'},
      {id: 'e2', source: 'a', target: 'c'},
      {id: 'e3', source: 'b', target: 'd'},
    ];
    await flow.updateComplete;
    flow.isolateSubgraph('b', 'both');
    const isolateBothVisible = flow.nodes
      .filter((n) => !n.hidden)
      .map((n) => n.id);

    flow.nodeTypes = Object.create({inherited: 'script'});
    flow.nodeTypes.custom = 'div data-injected="1"';
    flow.nodes = [
      {
        id: 'sec',
        type: 'custom',
        position: {x: 0, y: 0},
        data: {label: 'Sec'},
        style: {background: 'url(https://evil.example/track.png); --x: 1'},
      },
    ];
    await flow.updateComplete;
    const secNode = flow.shadowRoot.querySelector(
      '.xyflow__node[data-id="sec"]',
    );
    const styleInjectionPresent = (
      secNode?.getAttribute('style') || ''
    ).includes('evil.example');
    const unsafeTagInjected = !!secNode?.hasAttribute('data-injected');
    flow.remove();

    const a11yFlow = document.createElement('lit-flow');
    a11yFlow.style.cssText = 'width: 800px; height: 600px; display: block;';
    document.body.appendChild(a11yFlow);
    a11yFlow.nodes = [
      {id: 'a', position: {x: 0, y: 0}, data: {label: 'Node A'}},
      {id: 'b', position: {x: 200, y: 0}, data: {label: 'Node B'}},
    ];
    a11yFlow.edges = [{id: 'e1', source: 'a', target: 'b'}];
    await a11yFlow.updateComplete;
    const handle = a11yFlow.shadowRoot.querySelector('lit-handle');
    const handleRect = handle ? handle.getBoundingClientRect() : null;
    const handleAfterSize = handle
      ? (() => {
          const cs = getComputedStyle(handle, '::after');
          return cs.width && cs.height && cs.width !== 'auto'
            ? `${Math.round(parseFloat(cs.width))}x${Math.round(parseFloat(cs.height))}`
            : null;
        })()
      : null;
    const renderedNodeEl = a11yFlow.shadowRoot.querySelector('.xyflow__node');
    const nodeTabIndex = renderedNodeEl?.getAttribute('tabindex') ?? null;
    const nodeBorderColor = renderedNodeEl
      ? getComputedStyle(renderedNodeEl).borderColor
      : '';
    a11yFlow.remove();

    return {
      r50,
      r200,
      organicSyncBlockMs,
      isolateBothVisible,
      styleInjectionPresent,
      unsafeTagInjected,
      outlineVariantBorder: nodeBorderColor,
      nodeTabIndex,
      handleVisualSize: handleRect
        ? `${Math.round(handleRect.width)}x${Math.round(handleRect.height)}`
        : null,
      handleHitSize: handleAfterSize,
    };
  });

  await page.goto(`${baseUrl}/examples/marquee-selection/index.html`, {
    waitUntil: 'networkidle',
  });
  await page.waitForTimeout(350);
  await page.keyboard.down('Shift');
  await page.mouse.move(50, 80);
  await page.mouse.down();
  await page.mouse.move(950, 650, {steps: 5});
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForTimeout(100);
  const marqueeSelectedCount = await page.evaluate(() => {
    const flow = document.querySelector('lit-flow');
    return (flow?.nodes || []).filter((n) => n.selected).length;
  });

  await page.setViewportSize({width: 320, height: 800});
  await page.goto(`${baseUrl}/examples/designer/index.html`, {
    waitUntil: 'networkidle',
  });
  await page.waitForTimeout(300);
  const designer320 = await page.evaluate(() => {
    const flow = document.getElementById('flow');
    const rect = flow?.getBoundingClientRect();
    return {
      docScrollWidth: document.documentElement.scrollWidth,
      canvasWidth: rect ? Math.round(rect.width) : 0,
      hasH1: !!document.querySelector('h1'),
      hasMain: !!document.querySelector('main'),
    };
  });

  await browser.close();
  const report = {
    timestamp: new Date().toISOString(),
    distMetrics,
    perfMetrics,
    marqueeSelectedCount,
    designer320,
  };
  const json = JSON.stringify(report, null, 2);
  if (opts.out) {
    fs.mkdirSync(path.dirname(opts.out), {recursive: true});
    fs.writeFileSync(opts.out, `${json}\n`);
  }
  console.log(json);
  if (opts.compare) {
    const baseline = JSON.parse(fs.readFileSync(opts.compare, 'utf8'));
    printComparison(baseline, report);
  }
} finally {
  try {
    process.kill(-server.pid);
  } catch {
    // Ignore cleanup errors if the dev server already exited.
  }
}
