---
name: litflow-layout-theming
description: Use when enabling automatic graph layouts (hierarchical, organic, tree), registering custom layoutAdapters, isolating subgraphs, or theming <lit-flow> with Material 3 color-mode and --lit-flow-* tokens.
category: layout-theming
apis:
  - LitFlow
  - LayoutAdapter
  - LayoutAdapterMap
  - LayoutOptions
  - LayoutResult
  - LayoutNodeUpdate
  - FocusMode
  - FocusSubgraphOptions
  - m3Tokens
attributes:
  - layout-enabled
  - layout-strategy
  - layout-direction
  - layout-padding
  - auto-fit
  - color-mode
  - focus-node
  - focus-direction
---

# LitFlow Layout & Material 3 Theming

Use this skill when configuring automatic graph layouts, subgraph isolation, or dark/custom themes.

## 1. Built-In Automatic Layouts

Enable two-pass measure-then-layout positioning with `layout-enabled`:

```html
<lit-flow
  layout-enabled
  layout-strategy="hierarchical"
  layout-direction="LR"
  layout-padding="40"
  auto-fit
></lit-flow>
```

- `layout-strategy`: `'hierarchical'` (lazy-loaded Dagre), `'organic'` (lazy-loaded, rAF time-sliced D3-Force), or `'tree'` (lazy-loaded D3-Hierarchy). All three layout engines are dynamically imported on demand so core consumers pay zero layout bundle overhead unless enabled.
- `layout-direction`: `'LR'` (left-to-right) or `'TB'` (top-to-bottom).
- Listen to `layout-complete` (`e.detail`: `{ strategy, direction? }`) to react after nodes settle.

## 2. Custom `layoutAdapters`

Register synchronous or async custom layout functions on `flow.layoutAdapters`:

```ts
import type {LayoutAdapterMap, LitFlow} from '@ghchinoy/litflow';

const adapters: LayoutAdapterMap = {
  grid: (nodes, _edges, options) =>
    nodes.map((node, i) => ({
      id: node.id,
      position: {x: (i % 3) * (200 + options.padding), y: Math.floor(i / 3) * 140},
    })),
};

const flow = document.querySelector('lit-flow') as LitFlow;
flow.layoutAdapters = adapters;
flow.layoutStrategy = 'grid';
flow.layoutEnabled = true;
```

Check `options.signal.aborted` in async adapters so superseded layout runs exit cleanly.

## 3. Subgraph Isolation

- Declarative: set `focus-node="node-id"` and `focus-direction="downstream" | "upstream" | "both"`.
- Imperative: call `flow.isolateSubgraph(id, direction)` and `flow.clearIsolation()`.

## 4. Material 3 Theming (`color-mode` & `--lit-flow-*`)

- Set `color-mode="light" | "dark" | "system"` on `<lit-flow>` for built-in Material 3 light/dark palettes (plus automatic `@media (forced-colors: active)` and `prefers-reduced-motion` support).
- Import `m3Tokens` from `@ghchinoy/litflow/theme` when sharing LitFlow's Material 3 token stylesheet in custom Lit components.
- Override semantic tokens directly on `lit-flow`:

```css
lit-flow {
  --lit-flow-bg: #f8fafc;
  --lit-flow-node-bg: #ffffff;
  --lit-flow-node-border: #64748b;
  --lit-flow-node-selected-border: #2563eb;
  --lit-flow-edge-stroke: #64748b;
  --lit-flow-edge-selected-stroke: #2563eb;
}
```
