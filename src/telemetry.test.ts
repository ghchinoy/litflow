import {describe, it, expect, vi, beforeEach} from 'vitest';

interface TelemetryHandle {
  flush: () => boolean;
  destroy: () => void;
}

interface TelemetryModule {
  TRACKED_EVENTS: readonly string[];
  isOptedOut: (
    nav?: Record<string, unknown>,
    win?: Record<string, unknown>,
  ) => boolean;
  isLocalHostname: (hostname?: string) => boolean;
  resolveEndpoint: (raw?: string) => string | null;
  normalizePath: (pathname?: string) => string;
  extractExampleSlug: (normalizedPath?: string) => string | null;
  getViewportBucket: (width?: number) => string;
  getReferrerHostname: (referrer?: string) => string | null;
  initTelemetry: (options?: Record<string, unknown>) => TelemetryHandle | null;
}

const telemetryPath = '../docs/src/public/telemetry.js';

async function loadTelemetry(): Promise<TelemetryModule> {
  return (await import(telemetryPath)) as TelemetryModule;
}

async function decodeBeaconPayload(
  body: unknown,
): Promise<Record<string, unknown>> {
  if (typeof body === 'string') {
    return JSON.parse(body) as Record<string, unknown>;
  }
  if (body instanceof Blob) {
    return JSON.parse(await body.text()) as Record<string, unknown>;
  }
  throw new Error('Unsupported beacon body');
}

function createFakeEnv(overrides?: {
  hostname?: string;
  pathname?: string;
  innerWidth?: number;
  referrer?: string;
  endpoint?: string;
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean | string;
  sendBeaconImpl?: (url: string, data: BodyInit) => boolean;
}) {
  const doc = document.implementation.createHTMLDocument('LitFlow Test');
  if (overrides?.endpoint !== undefined) {
    const script = doc.createElement('script');
    script.type = 'module';
    script.setAttribute('data-telemetry-endpoint', overrides.endpoint);
    doc.head.appendChild(script);
  }
  Object.defineProperty(doc, 'referrer', {
    value: overrides?.referrer ?? '',
    configurable: true,
  });

  let visibilityState = 'visible';
  Object.defineProperty(doc, 'visibilityState', {
    get: () => visibilityState,
    configurable: true,
  });

  const winTarget = new EventTarget();
  const win = Object.assign(winTarget, {
    location: {
      hostname: overrides?.hostname ?? 'litflow.dev',
      pathname: overrides?.pathname ?? '/examples/auto-layout/',
    },
    innerWidth: overrides?.innerWidth ?? 1280,
    doNotTrack: overrides?.doNotTrack ?? null,
  });

  const beacons: Array<{url: string; body: unknown}> = [];
  const sendBeacon = vi.fn((url: string, data: BodyInit) => {
    beacons.push({url, body: data});
    if (overrides?.sendBeaconImpl) {
      return overrides.sendBeaconImpl(url, data);
    }
    return true;
  });

  const nav = {
    doNotTrack: overrides?.doNotTrack ?? null,
    globalPrivacyControl: overrides?.globalPrivacyControl ?? false,
    sendBeacon,
  };

  return {
    doc,
    win,
    nav,
    beacons,
    sendBeacon,
    setVisibility(state: 'visible' | 'hidden') {
      visibilityState = state;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

describe('docs/src/public/telemetry.js', () => {
  let telemetry: TelemetryModule;

  beforeEach(async () => {
    telemetry = await loadTelemetry();
  });

  it('never reads or writes cookies, localStorage, or sessionStorage', () => {
    const localStorageSet = vi.spyOn(Storage.prototype, 'setItem');
    const localStorageGet = vi.spyOn(Storage.prototype, 'getItem');
    const env = createFakeEnv({
      endpoint: 'https://telemetry.litflow.dev/collect',
    });

    const handle = telemetry.initTelemetry({
      win: env.win,
      doc: env.doc,
      nav: env.nav,
    });
    expect(handle).not.toBeNull();
    env.doc.dispatchEvent(new CustomEvent('fit-view'));
    env.setVisibility('hidden');

    expect(env.doc.cookie).toBe('');
    expect(localStorageSet).not.toHaveBeenCalled();
    expect(localStorageGet).not.toHaveBeenCalled();
    handle?.destroy();
    localStorageSet.mockRestore();
    localStorageGet.mockRestore();
  });

  it('normalizes paths, extracts example slugs, buckets viewports, and strips referrer paths', () => {
    expect(
      telemetry.normalizePath('/examples/auto-layout/index.html?foo=bar#hash'),
    ).toBe('/examples/auto-layout/');
    expect(telemetry.normalizePath('/index.html')).toBe('/');
    expect(telemetry.normalizePath('//guides//getting-started/')).toBe(
      '/guides/getting-started/',
    );

    expect(telemetry.extractExampleSlug('/examples/auto-layout/')).toBe(
      'auto-layout',
    );
    expect(
      telemetry.extractExampleSlug('/examples/designer/resizer.html'),
    ).toBe('designer/resizer');
    expect(telemetry.extractExampleSlug('/examples/')).toBeNull();
    expect(telemetry.extractExampleSlug('/guides/')).toBeNull();

    expect(telemetry.getViewportBucket(390)).toBe('sm');
    expect(telemetry.getViewportBucket(768)).toBe('md');
    expect(telemetry.getViewportBucket(1280)).toBe('lg');
    expect(telemetry.getViewportBucket(1600)).toBe('xl');

    expect(
      telemetry.getReferrerHostname(
        'https://github.com/ghchinoy/litflow?tab=readme#top',
      ),
    ).toBe('github.com');
    expect(telemetry.getReferrerHostname('javascript:alert(1)')).toBeNull();
    expect(telemetry.getReferrerHostname('')).toBeNull();
  });

  it('disables collection when endpoint is empty, invalid, or on localhost', () => {
    const emptyEnv = createFakeEnv({endpoint: ''});
    expect(
      telemetry.initTelemetry({
        win: emptyEnv.win,
        doc: emptyEnv.doc,
        nav: emptyEnv.nav,
      }),
    ).toBeNull();
    expect(emptyEnv.sendBeacon).not.toHaveBeenCalled();

    const invalidEnv = createFakeEnv({endpoint: 'javascript:alert(1)'});
    expect(
      telemetry.initTelemetry({
        win: invalidEnv.win,
        doc: invalidEnv.doc,
        nav: invalidEnv.nav,
      }),
    ).toBeNull();
    expect(invalidEnv.sendBeacon).not.toHaveBeenCalled();

    for (const host of [
      'localhost',
      '127.0.0.1',
      '::1',
      '[::1]',
      '0.0.0.0',
      'docs.localhost',
    ]) {
      const localEnv = createFakeEnv({
        hostname: host,
        endpoint: 'https://telemetry.litflow.dev/collect',
      });
      expect(
        telemetry.initTelemetry({
          win: localEnv.win,
          doc: localEnv.doc,
          nav: localEnv.nav,
        }),
      ).toBeNull();
      expect(localEnv.sendBeacon).not.toHaveBeenCalled();
    }
  });

  it('honors Global Privacy Control and Do Not Track before attaching listeners or sending beacons', () => {
    const gpcEnv = createFakeEnv({
      endpoint: 'https://telemetry.litflow.dev/collect',
      globalPrivacyControl: true,
    });
    expect(
      telemetry.initTelemetry({
        win: gpcEnv.win,
        doc: gpcEnv.doc,
        nav: gpcEnv.nav,
      }),
    ).toBeNull();
    gpcEnv.doc.dispatchEvent(new CustomEvent('fit-view'));
    gpcEnv.setVisibility('hidden');
    expect(gpcEnv.sendBeacon).not.toHaveBeenCalled();

    const dntEnv = createFakeEnv({
      endpoint: 'https://telemetry.litflow.dev/collect',
      doNotTrack: '1',
    });
    expect(
      telemetry.initTelemetry({
        win: dntEnv.win,
        doc: dntEnv.doc,
        nav: dntEnv.nav,
      }),
    ).toBeNull();
    dntEnv.doc.dispatchEvent(new CustomEvent('connect'));
    dntEnv.win.dispatchEvent(new Event('pagehide'));
    expect(dntEnv.sendBeacon).not.toHaveBeenCalled();
  });

  it('records one anonymous pageview and flushes aggregated throttled feature counts once on page hide', async () => {
    let clock = 1000;
    const env = createFakeEnv({
      hostname: 'litflow.dev',
      pathname: '/examples/auto-layout/index.html',
      innerWidth: 1280,
      referrer: 'https://news.ycombinator.com/item?id=12345',
      endpoint: 'https://telemetry.litflow.dev/collect',
    });

    const handle = telemetry.initTelemetry({
      win: env.win,
      doc: env.doc,
      nav: env.nav,
      throttleMs: 250,
      now: () => clock,
    });
    expect(handle).not.toBeNull();

    // 1. Pageview sent immediately on init
    expect(env.beacons).toHaveLength(1);
    expect(env.beacons[0].url).toBe('https://telemetry.litflow.dev/collect');
    const pageview = await decodeBeaconPayload(env.beacons[0].body);
    expect(pageview).toEqual({
      type: 'pageview',
      path: '/examples/auto-layout/',
      example: 'auto-layout',
      viewport: 'lg',
      referrer: 'news.ycombinator.com',
    });

    // 2. Dispatch feature events including non-bubbling events on a child element
    const flowEl = env.doc.createElement('div');
    env.doc.body.appendChild(flowEl);

    flowEl.dispatchEvent(
      new CustomEvent('connect', {
        detail: {source: 'secret-node', label: 'PII Label'},
        bubbles: true,
        composed: true,
      }),
    );
    // High-frequency burst within 250ms throttle window should be deduplicated
    clock += 50;
    flowEl.dispatchEvent(
      new CustomEvent('connect', {bubbles: true, composed: true}),
    );
    clock += 300;
    flowEl.dispatchEvent(
      new CustomEvent('connect', {bubbles: true, composed: true}),
    );

    // Non-bubbling event (e.g. node-drop) captured via capture: true
    flowEl.dispatchEvent(
      new CustomEvent('node-drop', {detail: {label: 'Should Not Leak'}}),
    );
    flowEl.dispatchEvent(
      new CustomEvent('fit-view', {bubbles: true, composed: true}),
    );
    flowEl.dispatchEvent(
      new CustomEvent('reset-zoom', {bubbles: true, composed: true}),
    );
    flowEl.dispatchEvent(
      new CustomEvent('toggle-lock', {bubbles: true, composed: true}),
    );

    // No network calls during interactions
    expect(env.beacons).toHaveLength(1);

    // 3. Flush once on visibilitychange -> hidden
    env.setVisibility('hidden');
    expect(env.beacons).toHaveLength(2);
    const interactions = await decodeBeaconPayload(env.beacons[1].body);
    expect(interactions).toEqual({
      type: 'interactions',
      path: '/examples/auto-layout/',
      example: 'auto-layout',
      counts: {
        connect: 2,
        'node-drop': 1,
        'fit-view': 1,
        'reset-zoom': 1,
        'toggle-lock': 1,
      },
    });
    expect(JSON.stringify(interactions)).not.toContain('PII');
    expect(JSON.stringify(interactions)).not.toContain('Should Not Leak');

    // Subsequent pagehide with no new interactions sends nothing
    env.win.dispatchEvent(new Event('pagehide'));
    expect(env.beacons).toHaveLength(2);

    handle?.destroy();
  });

  it('fails silently when sendBeacon throws', () => {
    const env = createFakeEnv({
      endpoint: 'https://telemetry.litflow.dev/collect',
      sendBeaconImpl: () => {
        throw new Error('Blocked by extension');
      },
    });
    const handle = telemetry.initTelemetry({
      win: env.win,
      doc: env.doc,
      nav: env.nav,
    });
    expect(handle).not.toBeNull();
    expect(() => {
      env.doc.dispatchEvent(new CustomEvent('fit-view'));
      env.setVisibility('hidden');
    }).not.toThrow();
    handle?.destroy();
  });
});
