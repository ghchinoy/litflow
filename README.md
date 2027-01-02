# LitFlow: xyflow + Lit WebComponents

[![npm version](https://img.shields.io/npm/v/@ghchinoy/litflow.svg)](https://www.npmjs.com/package/@ghchinoy/litflow)
[![license](https://img.shields.io/npm/l/@ghchinoy/litflow.svg)](https://github.com/ghchinoy/litflow/blob/main/LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ghchinoy-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/ghchinoy)

LitFlow integrates the [`@xyflow/system`](https://xyflow.com/) graph engine with [Lit 3](https://lit.dev/) WebComponents and `@lit-labs/signals` to build lightweight, framework-agnostic, Material 3 styled node-based UIs.

## 🚀 Quick Start

### 1. Install
```bash
pnpm add @ghchinoy/litflow
```

### 2. Basic Usage
Import the library in your main entry point to register the core custom elements (`<lit-flow>`, `<lit-node>`, `<lit-group-node>`, `<lit-node-resizer>`, `<lit-handle>`, `<lit-controls>`, `<lit-minimap>`, `<lit-background>`, `<lit-panel>`):

```javascript
import '@ghchinoy/litflow';
```

Optional UI panels and specialized nodes are published as dedicated subpath exports so core graph consumers do not pay for unused components (and layout engines `dagre`, `d3-force`, and `d3-hierarchy` are lazy-loaded on demand):

```javascript
// Optional subpath imports (import only what you render)
import '@ghchinoy/litflow/sidebar';       // <lit-sidebar>
import '@ghchinoy/litflow/node-toolbar';  // <lit-node-toolbar>
import '@ghchinoy/litflow/nodes/schema';  // <lit-schema-node> (+ <lit-handle>, <lit-chiclet>)
import '@ghchinoy/litflow/nodes/gemini';  // <lit-gemini-prompt-node>, <lit-gemini-image-node>
import '@ghchinoy/litflow/chiclet';       // <lit-chiclet>
import '@ghchinoy/litflow/edge';          // <lit-edge> (deprecated; prefer renderBaseEdge)

// Or use the compatibility barrel for a one-line migration:
import '@ghchinoy/litflow/all';
```

Then render `<lit-flow>` inside a container with an explicit height (or style `<lit-flow>` directly, since `:host` defaults to `height: 100%`):

```html
<div style="width: 100%; height: 500px;">
  <lit-flow id="my-flow" show-controls show-minimap layout-direction="LR"></lit-flow>
</div>

<script type="module">
  const flow = document.getElementById('my-flow');

  flow.nodes = [
    { id: '1', type: 'input', position: { x: 100, y: 100 }, data: { label: 'Hello' } },
    { id: '2', position: { x: 300, y: 100 }, data: { label: 'World' } }
  ];

  flow.edges = [
    { id: 'e1-2', source: '1', target: '2', markerEnd: 'arrow' }
  ];
</script>
```

### 3. Interactivity & Display
You can control the flow's behavior using attributes or properties:

| Attribute | Property | Default | Description |
|-----------|----------|---------|-------------|
| `color-mode` | `colorMode` | `'light'` | Built-in Material 3 theme (`'light'`, `'dark'`, `'system'`) |
| `show-controls` | `showControls` | `false` | Show zoom/fit controls |
| `show-minimap` | `showMinimap` | `false` | Show the minimap |
| `show-grid` | `showGrid` | `true` | Show the background grid |
| `layout-direction` | `layoutDirection` | `'LR'` | Default handle orientation (`'LR'` or `'TB'`) |
| `layout-strategy` | `layoutStrategy` | `'hierarchical'` | Automatic layout engine (`'hierarchical'`, `'organic'`, `'tree'`) |
| `layout-enabled` | `layoutEnabled` | `false` | Enable automatic layout positioning |
| `selection-mode` | `selectionMode` | `'pan'` | Background drag mode (`'pan'` or `'select'`) |
| `marquee-mode` | `marqueeMode` | `'partial'` | Marquee selection intersection mode (`'partial'` or `'full'`) |
| `history-limit` | `historyLimit` | `50` | Maximum snapshots kept in built-in undo/redo history |
| `disable-history` | `disableHistory` | `false` | Opt out of built-in undo/redo for controlled hosts |
| `nodes-draggable` | `nodesDraggable` | `true` | Allow dragging nodes |
| `nodes-connectable` | `nodesConnectable` | `true` | Allow connecting node handles |
| `pan-on-drag` | `panOnDrag` | `true` | Allow panning the canvas |
| `zoom-on-scroll` | `zoomOnScroll` | `true` | Allow zooming the viewport with the mouse wheel |
| `snap-to-grid` | `snapToGrid` | `false` | Snap dragged nodes to `snapGrid` (default `[15, 15]`) |
| `prompt-on-drop` | `promptOnDrop` | `false` | Prompt for a label when dropping a node onto the canvas |
| `auto-fit` | `autoFit` | `false` | Automatically fit view on graph changes |
| `focus-node` | `focusNode` | `null` | Node ID to isolate/focus via subgraph isolation |
| `focus-direction` | `focusDirection` | `'downstream'` | Subgraph traversal direction (`'downstream'`, `'upstream'`, `'both'`) |

### 4. Custom Nodes
To create a custom node, define a Lit component using **Light DOM**, declare the `data` and `nodeId` properties, and register it with the flow:

```typescript
import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('my-custom-node')
class MyNode extends LitElement {
  @property({ type: Object }) data: { label?: string } = {};
  @property({ type: String, attribute: 'data-id', reflect: true }) nodeId = '';

  createRenderRoot() { return this; } // Required for xyflow compatibility

  render() {
    return html`
      <div class="my-node-content">
        ${this.data?.label}
        <lit-handle type="target" data-handlepos="left" data-nodeid="${this.nodeId}"></lit-handle>
        <lit-handle type="source" data-handlepos="right" data-nodeid="${this.nodeId}"></lit-handle>
      </div>
    `;
  }
}

// Register the type
const flow = document.querySelector('lit-flow');
flow.nodeTypes = {
  ...flow.nodeTypes,
  'special': 'my-custom-node'
};
```

## 💻 Local Development

To run the examples and contribute to this repository locally:

### Prerequisites
- Node.js (`>=22.23.4`)
- pnpm (`v10+` local, `v12+` CI)

### Setup, Dev Server & Verification
```bash
git clone https://github.com/ghchinoy/litflow.git
cd litflow
pnpm install
./start-server.sh   # or: pnpm dev
```
This installs workspace dependencies, starts the Vite development server, and opens the examples gallery.

Common verification commands:
```bash
pnpm run build      # Vite bundle, .d.ts declarations, JSON Schemas, and custom-elements.json
pnpm test           # Typecheck, Vitest unit tests, and strict ESLint (--max-warnings=0)
pnpm run test:e2e   # Playwright E2E suite across all examples
pnpm run docs:build # Eleventy docs site, manifest sync, llms.txt, and API reference check
```

## 🤝 Contributing & Releases

Issues and pull requests are welcome! Before opening a PR, run `pnpm run build && pnpm test && pnpm run docs:build` (Lefthook automatically runs staged ESLint and TypeScript checks on commit). See [AGENTS.md](./AGENTS.md) for maintainer conventions and architecture rules.

Releases are published automatically to npm via GitHub Actions OIDC Trusted Publishing (`--provenance --access public`) when a matching annotated `vX.Y.Z` tag is pushed to `main`.

## 🏗️ Architecture

LitFlow leverages `@xyflow/system`, the same headless core that powers React Flow and Svelte Flow.

- **`examples/`**: Comprehensive implementation showcase.
  - `auto-layout/`: Zero-config topological layout engines (lazy-loaded `dagre` + rAF time-sliced D3-Force).
  - `designer/`: Responsive authoring tool with live Properties/JSON inspector and keyboard palette support.
  - `subgraph-isolation/`: API for focusing on specific graph sections.
  - `schema-node/`: UI generation from JSON Schema with status pills.
  - `gemini-workflow/`: Minimal zero-dep Gemini AI primitives wired to a pluggable runner callback.
  - `theming/`: Built-in `color-mode` (`light`, `dark`, `system`) & custom `--lit-flow-*` brand presets.
  - `validation/`: Live `isValidConnection` rules and configurable snap-to-grid.
  - `org-chart/`: Specialized tree layouts using D3-Hierarchy.
  - `subflows/`: Nested nodes and parent-child relationships.
  - `marquee-selection/`: Bulk selection and viewport interaction patterns.
- **`benchmarks/`**: Quantitative Chromium performance, bundle-size, security, and accessibility regression suite (`pnpm run benchmark`).
- **`<lit-flow>`**: The root component. Manages the `XYPanZoom` instance, layout engines, and graph state.
- **`<lit-node>`**: Base reactive component for nodes. Uses **Light DOM** for xyflow utility compatibility.
- **`<lit-handle>`**: Connection port component.
- **`<lit-minimap>` & `<lit-controls>`**: Built-in utility components for navigation and overview.
- **`store.ts`**: High-performance state container powered by `@lit-labs/signals`.

## 🛠️ Key Features
- **Automatic Layout Engines**: Built-in support for Hierarchical (Dagre), Organic (D3-Force), and Tree (D3-Hierarchy) layouts.
- **Subgraph Isolation**: Focus and isolate specific parts of the graph programmatically.
- **Reactive UI-from-Schema**: `lit-schema-node` for generating complex node UIs from JSON Schema.
- **Panning & Zooming**: Full viewport manipulation support via d3-zoom (via xyflow).
- **Global Change Observability**: A robust `change` event for external state syncing and persistence.
- **Marquee Selection**: Bulk select nodes and edges (Shift + Drag).
- **Manual Connections**: Drag-to-connect or two-step click/keyboard (`Enter`/`Space`) connections with `24×24px` accessible handle targets.
- **Material 3 & WCAG 2.2 Accessibility**: Built-in `color-mode` (`light`/`dark`/`system`), `@media (forced-colors: active)`, keyboard node/edge navigation, focus rings, and `aria-live` status announcements.
- **Light DOM Architecture**: Optimized for `@xyflow/system` compatibility.

## 📖 Documentation

Explore our comprehensive documentation following the [Diataxis](https://diataxis.fr/) framework:

- **[Tutorials](./docs/src/tutorials/index.md)**: Step-by-step guides to get you started.
- **[Guides](./docs/src/guides/index.md)**: Practical instructions for common tasks.
- **[Explanation](./docs/src/explanation/index.md)**: Deep dives into the architecture and concepts.
- **[Reference](./docs/src/reference/index.md)**: Technical API documentation.
- **[Usage & Interaction Conventions](./docs/USAGE_CONVENTIONS.md)**: Standardized selection, inline editing, undo/redo, and toolbar conventions.
- **[Examples](./docs/src/examples/index.md)**: Live interactive showcases.
- **[Agent Skills](./skills/)**: Modular consumer `SKILL.md` modules (setup, custom Light DOM nodes, layout/theming, diagnostics) with JSON Schemas and Claude/Cursor plugin manifests.
- **[llms.txt](https://litflow.dev/llms.txt)** & **[llms-full.txt](https://litflow.dev/llms-full.txt)**: Machine-readable Diataxis index and full markdown reference for AI coding agents.
- **[AGENTS.md](./AGENTS.md)**: Internal maintainer conventions, Beads/Lefthook setup, CI verification, and release workflows for repository contributors.

## 🔒 Privacy & Telemetry (Docs Site)

The hosted documentation and live examples site (`litflow.dev`) includes a lightweight, first-party, zero-cookie telemetry module (`docs/src/public/telemetry.js`). When a collector endpoint is configured at build time (`LITFLOW_TELEMETRY_ENDPOINT`), it collects only:

- Normalized page path, example slug, viewport breakpoint bucket (`sm`/`md`/`lg`/`xl`), and referrer hostname (no query parameters, URL fragments, node labels, graph data, or IP addresses).
- Aggregated counts of coarse canvas interactions (`connect`, `reconnect`, `layout-complete`, `node-resize-end`, `node-drop`, `selection-change`, `fit-view`, `reset-zoom`, `toggle-lock`), batched in memory and sent once on page hide via `navigator.sendBeacon`.

It sets **zero cookies** and never reads or writes `localStorage`, `sessionStorage`, or `IndexedDB`. Collection is automatically disabled on `localhost` and whenever `LITFLOW_TELEMETRY_ENDPOINT` is unset. Visitors can opt out at any time by enabling **Global Privacy Control (GPC)** or **Do Not Track (DNT)** in their browser settings.

## ☕ Support

If you find LitFlow useful, you can support its development on [Buy Me a Coffee](https://buymeacoffee.com/ghchinoy).

## License

LitFlow is [MIT licensed](./LICENSE).
