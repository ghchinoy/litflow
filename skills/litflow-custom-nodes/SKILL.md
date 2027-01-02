---
name: litflow-custom-nodes
description: Use when building custom LitFlow node components, configuring Light DOM rendering, placing <lit-handle> ports, registering nodeTypes safely, or updating node data and styles.
category: custom-nodes
apis:
  - LitFlow
  - LitNode
  - LitHandle
  - LitGroupNode
  - LitNodeToolbar
  - LitNodeResizer
attributes:
  - data-id
  - type
  - data-handlepos
  - data-handleid
  - data-nodeid
  - selected
  - resizable
diagnostics:
  - "003"
  - "008"
  - litflow-001
---

# LitFlow Custom Light DOM Nodes

Use this skill when creating custom node elements for `<lit-flow>`.

## 1. Light DOM Is Mandatory (`createRenderRoot`)

Custom node classes **must** override `createRenderRoot() { return this; }` so `@xyflow/system` can measure `<lit-handle>` elements and run `elementFromPoint` inside `<lit-flow>`'s Shadow Root. Omitting this triggers diagnostic `'litflow-001'`.

```ts
import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('my-custom-node')
export class MyCustomNode extends LitElement {
  @property({type: Object}) data: {label?: string} = {};
  @property({type: String, attribute: 'data-id', reflect: true}) nodeId = '';
  @property({type: Boolean, reflect: true}) selected = false;

  createRenderRoot() {
    return this;
  }

  render() {
    return html`
      <div class="my-node">
        <span>${this.data?.label ?? ''}</span>
        <lit-handle
          type="target"
          data-handlepos="left"
          data-handleid="in"
          data-nodeid="${this.nodeId}"
        ></lit-handle>
        <lit-handle
          type="source"
          data-handlepos="right"
          data-handleid="out"
          data-nodeid="${this.nodeId}"
        ></lit-handle>
      </div>
    `;
  }
}
```

## 2. Handle Rules (`<lit-handle>`)

- Always reflect `data-id` on the node and pass `data-nodeid="${this.nodeId}"` and `data-handlepos` (`top`, `right`, `bottom`, `left`) on every `<lit-handle>`.
- For nodes with multiple handles of the same `type`, give each handle a unique `data-handleid` matching `edge.sourceHandle` / `edge.targetHandle` (mismatches trigger diagnostic `'008'`).
- In Light DOM, use conditional rendering (`${this.selected ? html\`...\` : ''}`) for toolbars (`<lit-node-toolbar>`, imported from `@ghchinoy/litflow/node-toolbar`) or resizers (`<lit-node-resizer>`) rather than Shadow DOM slots.

## 3. Safe `nodeTypes` Registration & `node.style` Guards

Register custom tags on `flow.nodeTypes` using own properties and valid hyphenated custom element names (`/^[a-z][a-z0-9._-]*-[a-z0-9._-]*$/`):

```ts
flow.nodeTypes = {
  ...flow.nodeTypes,
  custom: 'my-custom-node',
};
```

- Built-in core keys are `default` (`lit-node`), `input` (`lit-node`), `output` (`lit-node`), and `group` (`lit-group-node`).
- Optional prebuilt nodes and accessories are published as dedicated subpath exports (not registered by `@ghchinoy/litflow`): import `@ghchinoy/litflow/nodes/schema` (`<lit-schema-node>`), `@ghchinoy/litflow/nodes/gemini` (`<lit-gemini-prompt-node>`, `<lit-gemini-image-node>`), `@ghchinoy/litflow/node-toolbar` (`<lit-node-toolbar>`), `@ghchinoy/litflow/chiclet` (`<lit-chiclet>`), or `@ghchinoy/litflow/all`, then register custom node tags in `flow.nodeTypes` as needed.
- Unknown `node.type` values or invalid non-hyphenated tag names fall back to `lit-node` and emit diagnostic `'003'`.
- `node.style` is sanitized to an explicit allowlist of safe CSS properties (`background`, `backgroundColor`, `border`, `borderColor`, `borderRadius`, `borderStyle`, `borderWidth`, `boxShadow`, `color`, `fontFamily`, `fontSize`, `fontWeight`, `height`, `maxHeight`, `maxWidth`, `minHeight`, `minWidth`, `opacity`, `padding`, `textAlign`, `width`, `zIndex`).

## 4. Persisting Node Edits

Never mutate leaf DOM state alone; emit `node-data-change` or call `flow.updateNodeData(nodeId, patch)` so `<lit-flow>` updates its signal store and dispatches `change`.
