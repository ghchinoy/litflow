---
layout: base.njk
title: Drag & Drop Guide
---

# Drag & Drop (Palette to Canvas)

This guide explains how to implement a "palette-to-canvas" interaction, allowing users to drag node types from a sidebar onto the flow or click/activate palette buttons to add nodes directly.

## 1. Using `<lit-sidebar>` (Built-In Palette)

LitFlow ships with `<lit-sidebar>`, a keyboard-accessible palette component that supports both drag-and-drop (`application/litflow`) and click/Enter activation via the `palette-add-node` event.

```html
<div style="display: flex; height: 500px;">
  <lit-sidebar id="sidebar"></lit-sidebar>
  <lit-flow id="my-flow" style="flex: 1;"></lit-flow>
</div>

<script type="module">
  import '@ghchinoy/litflow';
  import '@ghchinoy/litflow/sidebar';

  const flow = document.getElementById('my-flow');
  const sidebar = document.getElementById('sidebar');

  // Optional: customize the node types shown in the palette
  sidebar.nodeTypes = [
    { type: 'default', label: 'Default Node' },
    { type: 'input', label: 'Input Node' },
    { type: 'output', label: 'Output Node' },
  ];

  // Handle click and keyboard (Enter/Space) activation on palette buttons
  sidebar.addEventListener('palette-add-node', (event) => {
    const nodeType = event.detail?.type || 'default';
    flow.addNodeFromPalette(nodeType);
  });
</script>
```

For custom node types that need extra defaults (such as `width` and `height` for `group` nodes), append the node directly to `flow.nodes` inside your `palette-add-node` listener:

```javascript
sidebar.addEventListener('palette-add-node', (event) => {
  const nodeType = event.detail?.type || 'default';
  if (nodeType === 'group') {
    flow.nodes = [
      ...flow.nodes,
      {
        id: `group-${Date.now()}`,
        type: 'group',
        data: { label: 'Group', collapsed: false },
        position: { x: 160, y: 120 },
        width: 200,
        height: 150,
        zIndex: 0,
      },
    ];
    return;
  }
  flow.addNodeFromPalette(nodeType);
});
```

## 2. Custom Draggable Sidebar Elements

If you are building your own palette UI instead of using `<lit-sidebar>`, set `draggable="true"` on your elements and populate the `application/litflow` transfer type on `dragstart`:

```javascript
const onDragStart = (event, nodeType) => {
  event.dataTransfer.setData('application/litflow', nodeType);
  event.dataTransfer.effectAllowed = 'move';
};
```

In Lit:

```javascript
render() {
  return html`
    <div 
      draggable="true" 
      @dragstart="${(e) => onDragStart(e, 'input')}"
    >
      Input Node
    </div>
  `;
}
```

## 3. The Flow Component

The `<lit-flow>` component automatically handles `dragover` and `drop` events if the data type is `application/litflow`.

```html
<lit-flow id="my-flow"></lit-flow>
```

### Coordinate Projection
When a node is dropped, LitFlow uses its internal `project` method to convert the mouse screen coordinates into canvas coordinates, accounting for the current zoom and pan.

## 4. Customizing the Drop

You can listen for the `node-drop` event to perform custom logic after a node is added.

```javascript
const flow = document.getElementById('my-flow');

flow.addEventListener('node-drop', (event) => {
  const { node, event: originalEvent } = event.detail;
  console.log('New node added:', node);
});
```

## 5. Prompt for Naming

You can enable an automatic prompt for the node label by setting the `prompt-on-drop` attribute:

```html
<lit-flow prompt-on-drop="true"></lit-flow>
```

## 6. Example

Check out the [Drag & Drop Example](../../examples/drag-and-drop/) to see both dragging and `<lit-sidebar>` click-to-add in action.
