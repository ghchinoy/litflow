/* global HTMLElement, customElements, window, document */

/**
 * Ordered catalog of all live LitFlow examples.
 * Paths are relative to `examples/` so both local Vite dev (`pnpm dev`)
 * and the synced Eleventy docs site (`pnpm docs:build`) resolve identically.
 */
export const EXAMPLES = Object.freeze([
  {slug: 'basic', path: 'basic/index.html', title: 'Basic Flow'},
  {slug: 'overview', path: 'overview/index.html', title: 'Overview'},
  {
    slug: 'multiple-handles',
    path: 'multiple-handles/index.html',
    title: 'Multiple Handles',
  },
  {
    slug: 'dynamic-interactivity',
    path: 'dynamic-interactivity/index.html',
    title: 'Dynamic Interactivity',
  },
  {
    slug: 'custom-nodes',
    path: 'custom-nodes/index.html',
    title: 'Custom Nodes',
  },
  {
    slug: 'custom-edges',
    path: 'custom-edges/index.html',
    title: 'Custom Edges',
  },
  {
    slug: 'subflows',
    path: 'subflows/index.html',
    title: 'Subflows (Parent/Child)',
  },
  {
    slug: 'static-display',
    path: 'static-display/index.html',
    title: 'Static Documentation Display',
  },
  {
    slug: 'drag-and-drop',
    path: 'drag-and-drop/index.html',
    title: 'Drag & Drop',
  },
  {
    slug: 'edge-markers',
    path: 'edge-markers/index.html',
    title: 'Edge Markers',
  },
  {
    slug: 'marquee-selection',
    path: 'marquee-selection/index.html',
    title: 'Marquee Selection',
  },
  {
    slug: 'designer',
    path: 'designer/index.html',
    title: 'Inspector Designer',
  },
  {
    slug: 'designer/resizer',
    path: 'designer/resizer.html',
    title: 'Node Resizer & Toolbar',
  },
  {
    slug: 'auto-layout',
    path: 'auto-layout/index.html',
    title: 'Zero-Config Automatic Layout',
  },
  {
    slug: 'layout-adapters',
    path: 'layout-adapters/index.html',
    title: 'Layout Adapters & Compound Dagre',
  },
  {
    slug: 'dynamic-layout',
    path: 'dynamic-layout/index.html',
    title: 'Dynamic Orientation (LR/TB)',
  },
  {
    slug: 'org-chart',
    path: 'org-chart/index.html',
    title: 'Organizational Chart',
  },
  {
    slug: 'subgraph-isolation',
    path: 'subgraph-isolation/index.html',
    title: 'Subgraph Isolation API',
  },
  {
    slug: 'schema-node',
    path: 'schema-node/index.html',
    title: 'Schema-Driven Node',
  },
  {
    slug: 'validation',
    path: 'validation/index.html',
    title: 'Connection Validation & Snap-to-Grid',
  },
  {
    slug: 'theming',
    path: 'theming/index.html',
    title: 'Theming & Dark Mode',
  },
  {
    slug: 'keyhive-inspector',
    path: 'keyhive-inspector/index.html',
    title: 'Pointer & Hover Inspector (Keyhive)',
  },
  {
    slug: 'authority-multigraph',
    path: 'authority-multigraph/index.html',
    title: 'Authority Multigraph (Keyhive)',
  },
  {
    slug: 'causal-encryption',
    path: 'causal-encryption/index.html',
    title: 'Causal Encryption DAG (Keyhive)',
  },
  {
    slug: 'keyhive-beekem-paths',
    path: 'keyhive-beekem-paths/index.html',
    title: 'BeeKEM Direct Path & Copath (Keyhive)',
  },
  {
    slug: 'floating-edges',
    path: 'floating-edges/index.html',
    title: 'Floating Edges',
  },
]);

const DEFAULT_REPO = 'https://github.com/ghchinoy/litflow';
const DEFAULT_BRANCH = 'main';

const SHELL_STYLES = `
  :host {
    display: block;
    box-sizing: border-box;
    font-family: var(--example-font-family, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);
    color: var(--example-text, #212121);
    color-scheme: light;
    flex-shrink: 0;
    z-index: 30;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  nav.shell-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: var(--example-shell-height, 46px);
    padding: 6px 14px;
    background: var(--example-surface-header, #f3edf7);
    border-bottom: 1px solid var(--example-border, #e0e0e0);
    width: 100%;
  }

  .shell-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 0 1 auto;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--example-primary, #6750a4);
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    padding: 4px 6px;
    border-radius: 6px;
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .back-link:hover {
    background: var(--example-surface-control-hover, #eae2f2);
    color: var(--example-primary-hover, #4f378b);
    text-decoration: underline;
  }

  .divider {
    width: 1px;
    height: 18px;
    background: var(--example-border-strong, #c4bdd0);
    flex-shrink: 0;
  }

  .shell-title,
  ::slotted(h1) {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.25;
    color: var(--example-text, #212121);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .shell-controls {
    display: none;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    min-width: 0;
    flex: 1 1 auto;
  }

  .shell-controls.has-controls {
    display: flex;
  }

  .shell-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    margin-left: auto;
  }

  .switcher {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .nav-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 1px solid var(--example-border-strong, #c4bdd0);
    border-radius: 6px;
    background: var(--example-surface-control, #ffffff);
    color: var(--example-text, #212121);
    text-decoration: none;
    font-size: 16px;
    line-height: 1;
    font-weight: 600;
    flex-shrink: 0;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .nav-btn:hover {
    background: var(--example-surface-control-hover, #eae2f2);
    border-color: var(--example-primary, #6750a4);
    color: var(--example-primary-hover, #4f378b);
  }

  .example-select {
    height: 28px;
    max-width: 220px;
    min-width: 0;
    padding: 0 24px 0 8px;
    border: 1px solid var(--example-border-strong, #c4bdd0);
    border-radius: 6px;
    background: var(--example-surface-control, #ffffff);
    color: var(--example-text, #212121);
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    text-overflow: ellipsis;
  }

  .example-select:hover {
    border-color: var(--example-primary, #6750a4);
  }

  .source-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--example-border-strong, #c4bdd0);
    border-radius: 6px;
    background: var(--example-surface-control, #ffffff);
    color: var(--example-primary, #6750a4);
    text-decoration: none;
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .source-link:hover {
    background: var(--example-surface-control-hover, #eae2f2);
    border-color: var(--example-primary, #6750a4);
    color: var(--example-primary-hover, #4f378b);
  }

  .back-link:focus-visible,
  .nav-btn:focus-visible,
  .example-select:focus-visible,
  .source-link:focus-visible {
    outline: 2px solid var(--example-focus-ring, #6750a4);
    outline-offset: 2px;
  }

  @media (max-width: 900px) {
    nav.shell-nav {
      flex-wrap: wrap;
      row-gap: 6px;
      padding: 6px 12px;
    }

    .shell-controls.has-controls {
      order: 3;
      flex-basis: 100%;
      padding-top: 4px;
      border-top: 1px solid var(--example-border, #e0e0e0);
    }
  }

  @media (max-width: 600px) {
    nav.shell-nav {
      gap: 6px;
      padding: 6px 10px;
    }

    .shell-left {
      flex: 1 1 100%;
      gap: 8px;
    }

    .shell-title,
    ::slotted(h1) {
      font-size: 14px;
    }

    .shell-right {
      flex: 1 1 100%;
      margin-left: 0;
      justify-content: space-between;
      gap: 6px;
    }

    .switcher {
      flex: 1 1 auto;
      min-width: 0;
    }

    .example-select {
      flex: 1 1 auto;
      max-width: 100%;
      width: 100%;
    }

    .source-link {
      padding: 0 8px;
      font-size: 12px;
    }
  }

  @media (forced-colors: active) {
    nav.shell-nav {
      border-bottom: 1px solid CanvasText;
    }

    .nav-btn,
    .example-select,
    .source-link {
      border: 1px solid ButtonText;
    }

    .back-link:focus-visible,
    .nav-btn:focus-visible,
    .example-select:focus-visible,
    .source-link:focus-visible {
      outline: 2px solid Highlight;
    }
  }
`;

function resolveCurrentIndex(slugAttr, pathname) {
  if (slugAttr) {
    const bySlug = EXAMPLES.findIndex((item) => item.slug === slugAttr);
    if (bySlug !== -1) {
      return bySlug;
    }
  }

  const normalized = String(pathname || '').replace(/\\/g, '/');

  // Exact file match first (handles designer/resizer.html vs designer/index.html)
  for (let i = 0; i < EXAMPLES.length; i++) {
    if (normalized.endsWith('/' + EXAMPLES[i].path)) {
      return i;
    }
  }

  // Trailing slash match (e.g., /examples/basic/ on Eleventy docs site)
  for (let i = 0; i < EXAMPLES.length; i++) {
    if (EXAMPLES[i].path.endsWith('/index.html')) {
      const dir = EXAMPLES[i].path.slice(0, -'index.html'.length);
      if (
        normalized.endsWith('/' + dir) ||
        normalized.endsWith('/' + dir.slice(0, -1))
      ) {
        return i;
      }
    }
  }

  return 0;
}

export class LitFlowExampleShell extends HTMLElement {
  static get observedAttributes() {
    return ['example', 'slug', 'title', 'source-path', 'repo', 'branch'];
  }

  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this._onSelectChange = this._onSelectChange.bind(this);
    this._onControlsSlotChange = this._onControlsSlotChange.bind(this);
  }

  connectedCallback() {
    this._render();
  }

  attributeChangedCallback() {
    if (this.isConnected) {
      this._render();
    }
  }

  _onSelectChange(event) {
    const target = event.currentTarget;
    if (target && target.value) {
      window.location.href = target.value;
    }
  }

  _onControlsSlotChange() {
    const slot = this.shadowRoot.querySelector('slot[name="controls"]');
    const container = this.shadowRoot.querySelector('.shell-controls');
    if (!slot || !container) {
      return;
    }
    const hasNodes = slot
      .assignedNodes({flatten: true})
      .some(
        (node) =>
          node.nodeType === 1 ||
          (node.nodeType === 3 && node.textContent.trim().length > 0),
      );
    container.classList.toggle('has-controls', hasNodes);
  }

  _render() {
    const slugAttr = this.getAttribute('example') || this.getAttribute('slug');
    const currentIndex = resolveCurrentIndex(
      slugAttr,
      window.location.pathname,
    );
    const current = EXAMPLES[currentIndex];
    const prev =
      EXAMPLES[(currentIndex - 1 + EXAMPLES.length) % EXAMPLES.length];
    const next = EXAMPLES[(currentIndex + 1) % EXAMPLES.length];

    const headingText =
      this.getAttribute('title') ||
      current.title ||
      (document.title
        ? document.title.replace(/\s*-\s*LitFlow\s*$/i, '')
        : 'LitFlow Example');

    const repo = (this.getAttribute('repo') || DEFAULT_REPO).replace(
      /\/+$/,
      '',
    );
    const branch = this.getAttribute('branch') || DEFAULT_BRANCH;
    const sourcePath =
      this.getAttribute('source-path') || `examples/${current.path}`;
    const sourceUrl = `${repo}/blob/${branch}/${sourcePath}`;

    const root = this.shadowRoot;
    root.textContent = '';

    const style = document.createElement('style');
    style.textContent = SHELL_STYLES;
    root.appendChild(style);

    const nav = document.createElement('nav');
    nav.className = 'shell-nav';
    nav.setAttribute('aria-label', 'Example navigation');

    // Left section: back link + divider + h1 title slot
    const left = document.createElement('div');
    left.className = 'shell-left';

    const backLink = document.createElement('a');
    backLink.id = 'back-link';
    backLink.className = 'back-link';
    backLink.href = '../index.html';
    backLink.textContent = '← Examples';
    left.appendChild(backLink);

    const divider = document.createElement('span');
    divider.className = 'divider';
    divider.setAttribute('aria-hidden', 'true');
    left.appendChild(divider);

    const titleSlot = document.createElement('slot');
    titleSlot.name = 'title';
    const heading = document.createElement('h1');
    heading.className = 'shell-title';
    heading.textContent = headingText;
    titleSlot.appendChild(heading);
    left.appendChild(titleSlot);

    nav.appendChild(left);

    // Middle section: optional example-specific controls slot
    const controlsWrap = document.createElement('div');
    controlsWrap.className = 'shell-controls';
    const controlsSlot = document.createElement('slot');
    controlsSlot.name = 'controls';
    controlsSlot.addEventListener('slotchange', this._onControlsSlotChange);
    controlsWrap.appendChild(controlsSlot);
    nav.appendChild(controlsWrap);

    // Right section: example switcher (prev / select / next) + GitHub View Source
    const right = document.createElement('div');
    right.className = 'shell-right';

    const switcher = document.createElement('div');
    switcher.className = 'switcher';

    const prevLink = document.createElement('a');
    prevLink.className = 'nav-btn prev-link';
    prevLink.href = `../${prev.path}`;
    prevLink.setAttribute('aria-label', `Previous example: ${prev.title}`);
    prevLink.title = `Previous: ${prev.title}`;
    prevLink.textContent = '‹';
    switcher.appendChild(prevLink);

    const select = document.createElement('select');
    select.className = 'example-select';
    select.setAttribute('aria-label', 'Switch example');
    for (const item of EXAMPLES) {
      const option = document.createElement('option');
      option.value = `../${item.path}`;
      option.textContent = item.title;
      if (item.path === current.path) {
        option.selected = true;
      }
      select.appendChild(option);
    }
    select.addEventListener('change', this._onSelectChange);
    switcher.appendChild(select);

    const nextLink = document.createElement('a');
    nextLink.className = 'nav-btn next-link';
    nextLink.href = `../${next.path}`;
    nextLink.setAttribute('aria-label', `Next example: ${next.title}`);
    nextLink.title = `Next: ${next.title}`;
    nextLink.textContent = '›';
    switcher.appendChild(nextLink);

    right.appendChild(switcher);

    const sourceLink = document.createElement('a');
    sourceLink.className = 'source-link';
    sourceLink.href = sourceUrl;
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener noreferrer';
    sourceLink.textContent = 'View Source ↗';
    sourceLink.setAttribute(
      'aria-label',
      `View source code for ${current.title} on GitHub`,
    );
    right.appendChild(sourceLink);

    nav.appendChild(right);
    root.appendChild(nav);

    this._onControlsSlotChange();
  }
}

if (!customElements.get('litflow-example-shell')) {
  customElements.define('litflow-example-shell', LitFlowExampleShell);
}
