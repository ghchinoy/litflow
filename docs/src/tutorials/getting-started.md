---
layout: base.njk
title: Getting Started
---

# Getting Started

Welcome to LitFlow! This tutorial will show you the fastest way to get a graph up and running using the **Zero-Config Automatic Layout** feature.

## 1. Installation

Install LitFlow using pnpm (or your preferred package manager):

```bash
pnpm add @ghchinoy/litflow
```

## 2. Basic HTML Structure

Create an HTML file and import the LitFlow library. Adding the `<lit-flow>` tag is all you need to get started.

```html
<!DOCTYPE html>
<html>
<body>
  <div style="width: 100vw; height: 100vh;">
    <lit-flow id="my-flow" layout-enabled auto-fit show-controls></lit-flow>
  </div>

  <script type="module">
    import '@ghchinoy/litflow';
    
    const flow = document.getElementById('my-flow');
    
    // Define your nodes without needing to worry about X/Y positions!
    flow.nodes = [
      { id: 'start', type: 'input', data: { label: 'Start' } },
      { id: 'a', data: { label: 'Process A' } },
      { id: 'b', data: { label: 'Process B' } },
      { id: 'end', type: 'output', data: { label: 'End' } },
    ];

    // Define your connections
    flow.edges = [
      { id: 'e1', source: 'start', target: 'a', markerEnd: 'arrowclosed' },
      { id: 'e2', source: 'a', target: 'b', markerEnd: 'arrowclosed' },
      { id: 'e3', source: 'b', target: 'end', markerEnd: 'arrowclosed' },
    ];
  </script>
</body>
</html>
```

## 3. Key Concepts

### Automatic Layout
By adding the `layout-enabled` attribute, LitFlow will automatically calculate the positions of your nodes. This is ideal for dependency graphs or any data where the relationships (topology) are more important than the specific coordinates.

### Declarative vs. Programmatic
You can define nodes and edges programmatically via the `.nodes` and `.edges` properties (as shown above), or declaratively using HTML tags inside the `<lit-flow>` component.

### Material 3 Integration
`<lit-node>` renders in **Light DOM** (returning `this` from `createRenderRoot()`) with no Shadow DOM `<slot>` elements, styled with Material 3 typography and color tokens. Pass `label` and `supportingText` via `flow.nodes` (recommended for programmatic graphs) or as attributes on declarative `<lit-node>` elements:

```javascript
flow.nodes = [
  {
    id: 'm3-node',
    position: { x: 0, y: 0 },
    data: {
      label: 'M3 Node',
      supportingText: 'Rendered in Light DOM with Material 3 tokens.',
    },
  },
];
```

```html
<lit-flow>
  <lit-node
    id="m3-node"
    label="M3 Node"
    supporting-text="Rendered in Light DOM with Material 3 tokens."
  ></lit-node>
</lit-flow>
```

> **Note on `[slot="headline"]` and `[slot="supporting-text"]`:** If you place child elements with `slot="headline"` or `slot="supporting-text"` inside a declarative `<lit-node>`, `<lit-flow>` scrapes their text once during initial `_discoverNodes()` startup (only when `flow.nodes` is empty). Because `<lit-node>` has no `<slot>` element, those child elements are not projected live via Shadow DOM—use `data.label` / `data.supportingText` (or `label` / `supporting-text` attributes) for reactive updates, or create a custom Light DOM node component for richer markup.

## Next Steps

Now that you have your first graph, check out the [Examples](../../examples/) to see more advanced features like subgraph isolation, custom nodes, and Breadboard integration.
