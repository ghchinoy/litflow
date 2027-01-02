---
name: litflow-setup
description: Use when installing @ghchinoy/litflow, importing core or optional subpath exports, scaffolding a <lit-flow> canvas, configuring boolean attributes, or wiring controlled/uncontrolled graph state and imperative viewport methods.
category: setup
apis:
  - LitFlow
  - LitFlowObject
  - FitViewOptions
  - applyNodeChanges
  - applyEdgeChanges
  - addEdge
  - reconnectEdge
  - getIncomers
  - getOutgoers
  - getConnectedEdges
attributes:
  - show-controls
  - show-minimap
  - show-grid
  - layout-direction
  - auto-fit
  - nodes-draggable
  - nodes-connectable
  - pan-on-drag
  - zoom-on-scroll
  - disable-history
diagnostics:
  - "004"
---

# LitFlow Setup & Graph State

Use this skill when adding `<lit-flow>` to an application or managing nodes, edges, and viewport state.

## 1. Install and Register

```bash
pnpm add @ghchinoy/litflow
```

Import the root entry point once to register the core custom elements (`<lit-flow>`, `<lit-node>`, `<lit-group-node>`, `<lit-node-resizer>`, `<lit-handle>`, `<lit-controls>`, `<lit-minimap>`, `<lit-background>`, `<lit-panel>`). Layout engines (`dagre`, `d3-force`, `d3-hierarchy`) are lazy-loaded on demand:

```ts
import '@ghchinoy/litflow';
```

Optional UI panels and specialized nodes are published as dedicated subpath exports (not registered by the root entry) so core consumers only bundle what they render:

```ts
import '@ghchinoy/litflow/sidebar';       // <lit-sidebar>
import '@ghchinoy/litflow/node-toolbar';  // <lit-node-toolbar>
import '@ghchinoy/litflow/nodes/schema';  // <lit-schema-node> (+ <lit-handle>, <lit-chiclet>)
import '@ghchinoy/litflow/nodes/gemini';  // <lit-gemini-prompt-node>, <lit-gemini-image-node>
import '@ghchinoy/litflow/chiclet';       // <lit-chiclet>
import '@ghchinoy/litflow/edge';          // <lit-edge> (deprecated; prefer renderBaseEdge)
import '@ghchinoy/litflow/theme';         // m3Tokens

// Or import the compatibility barrel for core + all optional components:
import '@ghchinoy/litflow/all';
```

## 2. Explicit Container Dimensions (Required)

`<lit-flow>` defaults to `:host { height: 100% }`. Always wrap it in a container with an explicit non-zero width and height (or size `<lit-flow>` directly), otherwise LitFlow emits diagnostic code `'004'`.

```html
<div style="width: 100%; height: 500px;">
  <lit-flow id="flow" show-controls show-minimap layout-direction="LR"></lit-flow>
</div>
```

## 3. Boolean Attributes (`boolConverter`)

All boolean attributes on `<lit-flow>` (`show-controls`, `show-minimap`, `show-grid`, `nodes-draggable`, `nodes-connectable`, `pan-on-drag`, `zoom-on-scroll`, `auto-fit`, `disable-history`) use `boolConverter`:
- Omitted: uses default (`show-grid`, `nodes-draggable`, `nodes-connectable`, `pan-on-drag`, `zoom-on-scroll` default to `true`).
- Bare attribute (`show-controls`) or `show-controls="true"`: sets `true`.
- Explicit `show-grid="false"` or `pan-on-drag="false"`: sets `false` (unlike raw Lit boolean attributes).

## 4. Setting Graph Data & Controlled Updates

Assign `nodes` and `edges` as arrays (never mutate in place):

```ts
import {
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type LitFlow,
} from '@ghchinoy/litflow';

const flow = document.getElementById('flow') as LitFlow;

flow.nodes = [
  {id: '1', type: 'input', position: {x: 80, y: 120}, data: {label: 'Start'}},
  {id: '2', type: 'output', position: {x: 340, y: 120}, data: {label: 'End'}},
];

flow.edges = [
  {id: 'e1-2', source: '1', target: '2', markerEnd: 'arrowclosed'},
];
```

- **Uncontrolled persistence**: listen to the bubbling, composed `change` event (`e.detail` has `{ nodes, edges }`).
- **Controlled hosts**: set `disable-history` on `<lit-flow>` and handle `nodes-change` (`applyNodeChanges`), `edges-change` (`applyEdgeChanges`), and `connect` (`addEdge`), or use `reconnectEdge` for edge reconnections.
- **Imperative helpers**: `flow.fitView()`, `flow.toObject()` / `flow.fromObject(snapshot)`, `flow.deleteElements({ nodes, edges })`, `flow.screenToFlowPosition({ x, y })`, and graph traversal utilities `getIncomers`, `getOutgoers`, `getConnectedEdges`.
