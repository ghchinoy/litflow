export const TRACKED_EVENTS = Object.freeze([
  'connect',
  'reconnect',
  'layout-complete',
  'node-resize-end',
  'node-drop',
  'selection-change',
  'fit-view',
  'reset-zoom',
  'toggle-lock',
]);

const LOCAL = /^(localhost|127\.0\.0\.1|\[?::1\]?|0\.0\.0\.0|.+\.localhost)$/i;
const initialized = new WeakSet();

export function isOptedOut(nav = globalThis.navigator, win = globalThis.window) {
  try {
    if (!nav) return true;
    const gpc = nav.globalPrivacyControl;
    const dnt = nav.doNotTrack ?? win?.doNotTrack ?? nav.msDoNotTrack;
    return gpc === true || gpc === '1' || dnt === '1' || dnt === 'yes';
  } catch {
    return true;
  }
}

export function isLocalHostname(host) {
  return !host || LOCAL.test(String(host));
}

export function resolveEndpoint(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return null;
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

export function normalizePath(pathname) {
  const clean = String(pathname || '/').split(/[?#]/)[0].replace(/\/{2,}/g, '/');
  const norm = clean.startsWith('/') ? clean : `/${clean}`;
  return norm === '/index.html' ? '/' : norm.replace(/\/index\.html$/, '/');
}

export function extractExampleSlug(path) {
  const m = String(path || '').match(/^\/examples\/(.+?)\/?$/);
  return m ? m[1].replace(/\.html$/, '') || null : null;
}

export function getViewportBucket(width) {
  const w = Number(width) || 0;
  return w < 640 ? 'sm' : w < 1024 ? 'md' : w < 1440 ? 'lg' : 'xl';
}

export function getReferrerHostname(ref) {
  if (!ref) return null;
  try {
    const u = new URL(ref);
    return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase() || null : null;
  } catch {
    return null;
  }
}

function send(url, data, nav) {
  try {
    return (
      typeof nav?.sendBeacon === 'function' &&
      nav.sendBeacon(
        url,
        new Blob([JSON.stringify(data)], {type: 'text/plain;charset=UTF-8'}),
      )
    );
  } catch {
    return false;
  }
}

export function initTelemetry(opts = {}) {
  try {
    const win = opts.win ?? globalThis.window;
    const doc = opts.doc ?? globalThis.document;
    const nav = opts.nav ?? globalThis.navigator;
    if (!win || !doc || !nav || initialized.has(doc)) return null;
    if (isOptedOut(nav, win) || isLocalHostname(win.location?.hostname)) return null;

    const endpoint = resolveEndpoint(
      opts.endpoint ??
        doc.querySelector('script[data-telemetry-endpoint]')?.getAttribute('data-telemetry-endpoint'),
    );
    if (!endpoint) return null;

    initialized.add(doc);
    const path = normalizePath(win.location?.pathname);
    const example = extractExampleSlug(path);
    const throttle = opts.throttleMs ?? 250;
    const now = opts.now ?? Date.now;

    send(
      endpoint,
      {
        type: 'pageview',
        path,
        example,
        viewport: getViewportBucket(win.innerWidth),
        referrer: getReferrerHostname(doc.referrer),
      },
      nav,
    );

    const counts = Object.create(null);
    const last = Object.create(null);
    let total = 0;

    const onEvent = (e) => {
      try {
        const k = e?.type;
        if (!k) return;
        const t = now();
        if (throttle > 0 && last[k] !== undefined && t - last[k] < throttle) return;
        last[k] = t;
        counts[k] = (counts[k] || 0) + 1;
        total += 1;
      } catch {}
    };

    const flush = () => {
      try {
        if (!total) return false;
        const snapshot = {...counts};
        for (const k of Object.keys(counts)) delete counts[k];
        total = 0;
        return send(endpoint, {type: 'interactions', path, example, counts: snapshot}, nav);
      } catch {
        return false;
      }
    };

    const onVis = () => {
      if (doc.visibilityState === 'hidden') flush();
    };

    for (const ev of TRACKED_EVENTS) doc.addEventListener(ev, onEvent, {capture: true, passive: true});
    doc.addEventListener('visibilitychange', onVis, {passive: true});
    win.addEventListener('pagehide', flush, {passive: true});

    return {
      flush,
      destroy() {
        try {
          for (const ev of TRACKED_EVENTS) doc.removeEventListener(ev, onEvent, {capture: true});
          doc.removeEventListener('visibilitychange', onVis);
          win.removeEventListener('pagehide', flush);
          initialized.delete(doc);
        } catch {}
      },
    };
  } catch {
    return null;
  }
}

try {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const start = () => window.setTimeout(() => initTelemetry(), 0);
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, {once: true, passive: true});
  }
} catch {}
