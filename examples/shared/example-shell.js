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

  header.shell-header {
    position: relative;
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

  .skip-link {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
    text-decoration: none;
  }

  .skip-link:focus,
  .skip-link:focus-visible {
    position: absolute;
    top: 6px;
    left: 10px;
    z-index: 100;
    width: auto;
    height: auto;
    margin: 0;
    padding: 6px 12px;
    overflow: visible;
    clip-path: none;
    background: var(--example-primary, #6750a4);
    color: #ffffff;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.25;
    outline: 2px solid var(--example-focus-ring, #6750a4);
    outline-offset: 2px;
  }

  .shell-brand {
    display: flex;
    align-items: center;
    min-width: 0;
    flex: 0 1 auto;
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

  nav.shell-nav {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
    margin-left: auto;
    min-width: 0;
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

  .switcher {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .switcher-form {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    margin: 0;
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
    max-width: 200px;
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

  .go-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--example-primary, #6750a4);
    border-radius: 6px;
    background: var(--example-primary, #6750a4);
    color: #ffffff;
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .go-btn:hover {
    background: var(--example-primary-hover, #4f378b);
    border-color: var(--example-primary-hover, #4f378b);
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
  .go-btn:focus-visible,
  .source-link:focus-visible {
    outline: 2px solid var(--example-focus-ring, #6750a4);
    outline-offset: 2px;
  }

  @media (max-width: 900px) {
    header.shell-header {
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
    header.shell-header {
      gap: 6px;
      padding: 6px 10px;
    }

    .shell-brand {
      flex: 1 1 100%;
    }

    .shell-title,
    ::slotted(h1) {
      font-size: 14px;
    }

    nav.shell-nav {
      flex: 1 1 100%;
      flex-wrap: wrap;
      margin-left: 0;
      justify-content: space-between;
      gap: 6px;
    }

    .divider {
      display: none;
    }

    .switcher {
      flex: 1 1 200px;
      min-width: 0;
    }

    .switcher-form {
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
    header.shell-header {
      border-bottom: 1px solid CanvasText;
    }

    .nav-btn,
    .example-select,
    .go-btn,
    .source-link {
      border: 1px solid ButtonText;
    }

    .skip-link:focus,
    .skip-link:focus-visible {
      background: Canvas;
      color: CanvasText;
      border: 2px solid Highlight;
      outline: 2px solid Highlight;
    }

    .back-link:focus-visible,
    .nav-btn:focus-visible,
    .example-select:focus-visible,
    .go-btn:focus-visible,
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
    this._onSkipLinkClick = this._onSkipLinkClick.bind(this);
    this._onSwitcherSubmit = this._onSwitcherSubmit.bind(this);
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

  _onSkipLinkClick(event) {
    event.preventDefault();
    const target =
      document.getElementById('main-content') || document.querySelector('main');
    if (!target) {
      return;
    }
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({block: 'start'});
    }
  }

  _onSwitcherSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const select = form?.querySelector('.example-select');
    if (select && select.value) {
      window.location.href = select.value;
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

    const header = document.createElement('header');
    header.className = 'shell-header';

    const skipLink = document.createElement('a');
    skipLink.className = 'skip-link';
    skipLink.href = '#main-content';
    skipLink.textContent = 'Skip to main content';
    skipLink.addEventListener('click', this._onSkipLinkClick);
    header.appendChild(skipLink);

    // Brand section: h1 title slot inside <header> and outside <nav>
    const brand = document.createElement('div');
    brand.className = 'shell-brand';

    const titleSlot = document.createElement('slot');
    titleSlot.name = 'title';
    const heading = document.createElement('h1');
    heading.className = 'shell-title';
    heading.textContent = headingText;
    titleSlot.appendChild(heading);
    brand.appendChild(titleSlot);
    header.appendChild(brand);

    // Middle section: optional example-specific controls slot
    const controlsWrap = document.createElement('div');
    controlsWrap.className = 'shell-controls';
    const controlsSlot = document.createElement('slot');
    controlsSlot.name = 'controls';
    controlsSlot.addEventListener('slotchange', this._onControlsSlotChange);
    controlsWrap.appendChild(controlsSlot);
    header.appendChild(controlsWrap);

    // Navigation landmark: back link, example switcher (prev / form(select + Go) / next), and GitHub View Source
    const nav = document.createElement('nav');
    nav.className = 'shell-nav';
    nav.setAttribute('aria-label', 'Example navigation');

    const backLink = document.createElement('a');
    backLink.id = 'back-link';
    backLink.className = 'back-link';
    backLink.href = '../index.html';
    backLink.textContent = '← Examples';
    nav.appendChild(backLink);

    const divider = document.createElement('span');
    divider.className = 'divider';
    divider.setAttribute('aria-hidden', 'true');
    nav.appendChild(divider);

    const switcher = document.createElement('div');
    switcher.className = 'switcher';

    const prevLink = document.createElement('a');
    prevLink.className = 'nav-btn prev-link';
    prevLink.href = `../${prev.path}`;
    prevLink.setAttribute('aria-label', `Previous example: ${prev.title}`);
    prevLink.title = `Previous: ${prev.title}`;
    prevLink.textContent = '‹';
    switcher.appendChild(prevLink);

    const switcherForm = document.createElement('form');
    switcherForm.className = 'switcher-form';
    switcherForm.addEventListener('submit', this._onSwitcherSubmit);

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
    switcherForm.appendChild(select);

    const goBtn = document.createElement('button');
    goBtn.type = 'submit';
    goBtn.className = 'go-btn';
    goBtn.textContent = 'Go';
    switcherForm.appendChild(goBtn);

    switcher.appendChild(switcherForm);

    const nextLink = document.createElement('a');
    nextLink.className = 'nav-btn next-link';
    nextLink.href = `../${next.path}`;
    nextLink.setAttribute('aria-label', `Next example: ${next.title}`);
    nextLink.title = `Next: ${next.title}`;
    nextLink.textContent = '›';
    switcher.appendChild(nextLink);

    nav.appendChild(switcher);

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
    nav.appendChild(sourceLink);

    header.appendChild(nav);
    root.appendChild(header);

    this._onControlsSlotChange();
  }
}

if (!customElements.get('litflow-example-shell')) {
  customElements.define('litflow-example-shell', LitFlowExampleShell);
}
