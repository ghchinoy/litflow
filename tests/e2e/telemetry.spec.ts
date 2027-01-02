import {test, expect, type Page} from '@playwright/test';

const TELEMETRY_ENDPOINT = 'https://telemetry.litflow.dev/collect';

async function setupHostedExampleRoute(
  page: Page,
  options: {endpoint: string; examplePath?: string},
) {
  const examplePath = options.examplePath ?? '/examples/basic/index.html';
  const beacons: Array<Record<string, unknown>> = [];

  await page.route(TELEMETRY_ENDPOINT, async (route) => {
    const postData = route.request().postData() ?? '';
    try {
      beacons.push(JSON.parse(postData) as Record<string, unknown>);
    } catch {
      beacons.push({raw: postData});
    }
    await route.fulfill({status: 204, body: ''});
  });

  await page.route('https://litflow.dev/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/public/telemetry.js') {
      const response = await page.request.fetch(
        'http://127.0.0.1:5173/docs/src/public/telemetry.js',
      );
      await route.fulfill({
        status: response.status(),
        contentType: 'application/javascript; charset=utf-8',
        body: await response.text(),
      });
      return;
    }

    const localUrl = `http://127.0.0.1:5173${url.pathname}${url.search}`;
    const accept = route.request().headers()['accept'];
    const response = await page.request.fetch(localUrl, {
      headers: accept ? {accept} : undefined,
    });
    const contentType =
      response.headers()['content-type'] ?? 'application/octet-stream';

    if (url.pathname === examplePath) {
      let html = await response.text();
      html = html.replace(
        /<script[^>]+src="\/@vite\/client"[^>]*><\/script>/gi,
        '',
      );
      const tag = `<script type="module" src="/public/telemetry.js" data-telemetry-endpoint="${options.endpoint}"></script>`;
      html = html.replace(/<head[^>]*>/i, (m) => `${m}\n    ${tag}`);
      await route.fulfill({
        status: response.status(),
        contentType,
        body: html,
      });
      return;
    }

    await route.fulfill({
      status: response.status(),
      contentType,
      body: await response.body(),
    });
  });

  return {
    url: `https://litflow.dev${examplePath}`,
    beacons,
  };
}

test.describe('Zero-cookie docs telemetry', () => {
  test('sends one pageview and one aggregated interaction beacon on page hide with zero cookies or storage', async ({
    page,
    context,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const {url, beacons} = await setupHostedExampleRoute(page, {
      endpoint: TELEMETRY_ENDPOINT,
    });

    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForSelector('lit-flow');
    await expect.poll(() => beacons.length, {timeout: 5000}).toBe(1);

    expect(beacons[0]).toEqual({
      type: 'pageview',
      path: '/examples/basic/',
      example: 'basic',
      viewport: 'lg',
      referrer: null,
    });

    // Interact with canvas controls via composed custom events
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow');
      flow?.dispatchEvent(
        new CustomEvent('fit-view', {bubbles: true, composed: true}),
      );
      flow?.dispatchEvent(
        new CustomEvent('reset-zoom', {bubbles: true, composed: true}),
      );
      flow?.dispatchEvent(
        new CustomEvent('toggle-lock', {bubbles: true, composed: true}),
      );
    });

    // Still only the pageview beacon before page hide
    expect(beacons).toHaveLength(1);

    // Trigger pagehide to flush batched interactions
    await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    await expect.poll(() => beacons.length, {timeout: 5000}).toBe(2);
    expect(beacons[1]).toEqual({
      type: 'interactions',
      path: '/examples/basic/',
      example: 'basic',
      counts: {
        'fit-view': 1,
        'reset-zoom': 1,
        'toggle-lock': 1,
      },
    });

    // Confirm zero cookies and zero storage keys
    const cookies = await context.cookies();
    expect(cookies).toEqual([]);
    const storageCounts = await page.evaluate(() => ({
      localStorage: window.localStorage.length,
      sessionStorage: window.sessionStorage.length,
      documentCookie: document.cookie,
    }));
    expect(storageCounts).toEqual({
      localStorage: 0,
      sessionStorage: 0,
      documentCookie: '',
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('sends zero telemetry requests when Global Privacy Control is enabled', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'globalPrivacyControl', {
        get: () => true,
        configurable: true,
      });
    });

    const {url, beacons} = await setupHostedExampleRoute(page, {
      endpoint: TELEMETRY_ENDPOINT,
    });

    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForSelector('lit-flow');
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow');
      flow?.dispatchEvent(
        new CustomEvent('fit-view', {bubbles: true, composed: true}),
      );
      window.dispatchEvent(new Event('pagehide'));
    });
    await page.waitForTimeout(200);

    expect(beacons).toEqual([]);
  });

  test('sends zero telemetry requests when endpoint is unset', async ({
    page,
  }) => {
    const {url, beacons} = await setupHostedExampleRoute(page, {
      endpoint: '',
    });

    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForSelector('lit-flow');
    await page.evaluate(() => {
      const flow = document.querySelector('lit-flow');
      flow?.dispatchEvent(
        new CustomEvent('fit-view', {bubbles: true, composed: true}),
      );
      window.dispatchEvent(new Event('pagehide'));
    });
    await page.waitForTimeout(200);

    expect(beacons).toEqual([]);
  });
});
