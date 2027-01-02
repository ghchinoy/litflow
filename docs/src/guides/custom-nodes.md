---
layout: base.njk
title: Creating Custom Nodes in LitFlow
---

# Creating Custom Nodes in LitFlow

Custom nodes allow you to build complex, interactive, and data-driven elements within your flow. Since LitFlow uses **Light DOM** for nodes, your custom components integrate seamlessly with the `@xyflow/system` core.

## 1. Basic Structure

Extend `LitFlowCustomNodeBase` from `@ghchinoy/litflow` to get Light DOM rendering, reflected `data-id` and state attributes, all nine properties injected by `<lit-flow>`, and the `emitDataChange()` helper out of the box:

```typescript
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import {
  LitFlowCustomNodeBase,
  Position,
} from '@ghchinoy/litflow';

interface MyNodeData extends Record<string, unknown> {
  label?: string;
}

@customElement('my-custom-node')
export class MyCustomNode extends LitFlowCustomNodeBase<MyNodeData> {
  render() {
    return html`
      <div class="node-container">
        <div>${this.data.label ?? this.label}</div>

        <!-- Add handles with data-handlepos, data-nodeid (and optional data-handleid for multiple ports) -->
        <lit-handle
          type="target"
          data-handlepos="${Position.Top}"
          data-nodeid="${this.nodeId}"
        ></lit-handle>

        <lit-handle
          type="source"
          data-handlepos="${Position.Bottom}"
          data-nodeid="${this.nodeId}"
        ></lit-handle>
      </div>
    `;
  }
}
```

### Properties injected by `<lit-flow>`

`<lit-flow>` binds the following nine runtime properties onto every custom node element. They are declared on `LitFlowCustomNodeBase<TData>` and typed by the `LitFlowCustomNodeProps<TData>` interface (which you can implement directly if you extend `LitElement` yourself):

| Property | Type | Reflected Attribute | Description |
| :--- | :--- | :--- | :--- |
| `nodeId` | `string` | `data-id` | Unique node identifier from `node.id`. |
| `data` | `TData` | — | Custom node payload from `node.data`. |
| `label` | `string` | — | Convenience label synced from `node.data.label`. |
| `type` | `string` | `type` | Registered node type (defaults to `'default'`). |
| `selected` | `boolean` | `selected` | Whether the node is currently selected. |
| `resizable` | `boolean` | `resizable` | Whether resizing is enabled for the node. |
| `collapsed` | `boolean` | `collapsed` | Whether the node/group is collapsed. |
| `editing` | `boolean` | `editing` | Whether inline label editing is active. |
| `orientation` | `'vertical' \| 'horizontal'` | `orientation` | Layout orientation (`'vertical'` or `'horizontal'`). |

If you prefer not to extend `LitFlowCustomNodeBase`, you can implement `LitFlowCustomNodeProps<TData>` on a plain `LitElement` (remembering to override `createRenderRoot() { return this; }` and reflect `data-id`).

## 2. Defining Schemas (Data Contracts)

Pass your data interface as the generic type parameter to `LitFlowCustomNodeBase<TData>` (or `LitFlowCustomNodeProps<TData>`) for full TypeScript type safety.

### Example: Prompt Node Schema
```typescript
interface PromptNodeData extends Record<string, unknown> {
  label: string;
  prompt: string;
  temperature: number;
  model: 'gemini-2.5-flash' | 'gemini-2.5-pro';
}
```

If you need to validate or sync derived fields whenever `data` changes, override the `data` getter/setter and delegate to `super.data`:

```typescript
@property({ type: Object })
get data(): PromptNodeData {
  return super.data;
}

set data(val: PromptNodeData) {
  super.data = val;
  // Perform internal updates based on new data
}
```

## 3. Communicating with the Flow

Custom nodes should not mutate the parent graph directly. Call `this.emitDataChange(patch)` to dispatch a bubbling, composed `node-data-change` event with `{ id: this.nodeId, data: patch }`:

```typescript
private _onInputChange(e: Event) {
  const newValue = (e.target as HTMLInputElement).value;
  this.emitDataChange({ prompt: newValue });
}
```

`<lit-flow>` automatically handles `node-data-change` events by calling `updateNodeData(id, data)` (merging the patch immutably into `flow.nodes` and emitting `nodes-change`). The event continues to bubble out of `<lit-flow>`, so host applications can still attach a `node-data-change` listener to observe or persist updates.

## 4. Registering the Node

In your main application, map a type string to your custom element tag:

```javascript
const flow = document.querySelector('lit-flow');

flow.nodeTypes = {
  ...flow.nodeTypes,
  'promptNode': 'my-custom-node'
};

flow.nodes = [
  { 
    id: '1', 
    type: 'promptNode', 
    data: { label: 'AI Prompt', prompt: 'Hello world' },
    position: { x: 100, y: 100 }
  }
];
```

## 5. Interactive State & Syncing

If your custom node has internal interactive state (e.g., a collapsed/expanded toggle), you must sync this state back to the `data` property. This ensures the state is preserved when the parent flow re-renders the `nodes` array.

```typescript
@property({ type: Object })
set data(val: any) {
  this._data = val;
  // Sync internal state from data
  this.collapsed = !!val.collapsed;
}

private _toggleCollapse() {
  // Dispatch event to parent to update the global nodes array
  this.dispatchEvent(new CustomEvent('group-collapse', {
    bubbles: true,
    composed: true,
    detail: {
      id: this.nodeId,
      collapsed: !this.collapsed
    }
  }));
}
```

## 6. Styling

Since custom nodes use Light DOM, their styles should be defined:
1.  **Globally** in your page's `<style>` tag.
2.  **Inlined** in the `render()` method.
3.  **In the parent** `<lit-flow>` component's styles (if you are extending the library).

The `.xyflow__node` class is automatically applied to all nodes for base positioning and selection borders.
