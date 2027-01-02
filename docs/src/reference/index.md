---
layout: base.njk
title: API Reference
needsLitFlow: true
---

# Reference

Technical documentation for the LitFlow API, components, and properties.

<lit-flow id="reference-diagram" style="height: 280px; display: block; border: 1px solid #eee; border-radius: 8px;" layout-direction="TB" auto-fit nodes-draggable="false" nodes-connectable="false" pan-on-drag="false" zoom-on-scroll="false">
  <lit-node id="api" type="input" label="<lit-flow>" position-x="250" position-y="20"></lit-node>
  <lit-node id="props" type="output" label="Properties" position-x="60" position-y="160"></lit-node>
  <lit-node id="methods" type="output" label="Methods" position-x="250" position-y="160"></lit-node>
  <lit-node id="events" type="output" label="Events" position-x="440" position-y="160"></lit-node>
</lit-flow>
<script type="module">
  customElements.whenDefined('lit-flow').then(() => {
    const flow = document.getElementById('reference-diagram');
    flow.edges = [
      { id: 'e-props', source: 'api', target: 'props', markerEnd: 'arrowclosed' },
      { id: 'e-methods', source: 'api', target: 'methods', markerEnd: 'arrowclosed' },
      { id: 'e-events', source: 'api', target: 'events', markerEnd: 'arrowclosed' },
    ];
  });
</script>

## Component API & Package Exports

### Core Entry (`@ghchinoy/litflow`)

The root entry registers only the core graph elements and helpers so core consumers avoid downloading optional UI panels, specialized nodes, or unused layout libraries (`d3-force`, `d3-hierarchy`, and `dagre` are loaded lazily on demand):

- `<lit-flow>`
- `<lit-node>`, `<lit-group-node>`, `<lit-node-resizer>`
- `<lit-handle>`
- `<lit-controls>`, `<lit-minimap>`, `<lit-background>`, `<lit-panel>`
- State, change, edge, and theme helpers (`createInitialState`, `applyNodeChanges`, `applyEdgeChanges`, `renderBaseEdge` / `BaseEdge`, `m3Tokens`, and `@xyflow/system` utilities)

### Optional Subpath Exports

Import only the optional custom elements your application uses:

| Subpath | Custom Elements / Exports |
|---------|---------------------------|
| `@ghchinoy/litflow/sidebar` | `<lit-sidebar>` (`LitSidebar`) |
| `@ghchinoy/litflow/node-toolbar` | `<lit-node-toolbar>` (`LitNodeToolbar`) |
| `@ghchinoy/litflow/nodes/schema` | `<lit-schema-node>` (`LitSchemaNode`, `Schema`; also registers `<lit-handle>` and `<lit-chiclet>`) |
| `@ghchinoy/litflow/nodes/gemini` | `<lit-gemini-prompt-node>`, `<lit-gemini-image-node>` (also registers `<lit-handle>`) |
| `@ghchinoy/litflow/chiclet` | `<lit-chiclet>` (`LitChiclet`) |
| `@ghchinoy/litflow/edge` | `<lit-edge>` (`LitEdge`, deprecated; prefer `renderBaseEdge` / `BaseEdge` from `@ghchinoy/litflow`) |
| `@ghchinoy/litflow/theme` | `m3Tokens` Material 3 CSS tokens |
| `@ghchinoy/litflow/all` | Compatibility barrel exporting core + all optional components |

> **Breaking Change / Migration:** Optional components (`<lit-sidebar>`, `<lit-node-toolbar>`, `<lit-schema-node>`, `<lit-chiclet>`, `<lit-gemini-prompt-node>`, `<lit-gemini-image-node>`, and `<lit-edge>`) are no longer registered by the root `@ghchinoy/litflow` entry. Import the matching subpath export above, or switch to `import '@ghchinoy/litflow/all';` for a one-line migration.

## `<lit-flow>` Properties

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `nodes` | - | `Node[]` | `[]` | Array of node objects. |
| `edges` | - | `Edge[]` | `[]` | Array of edge objects. |
| `nodeTypes` | - | `Record` | `{...}` | Mapping of node types to tag names. |
| `showControls` | `show-controls` | `boolean` | `false` | Show/hide the control panel. |
| `showMinimap` | `show-minimap` | `boolean` | `false` | Show/hide the minimap. |
| `showGrid` | `show-grid` | `boolean` | `true` | Show/hide the background grid. |
| `nodesDraggable` | `nodes-draggable` | `boolean` | `true` | Enable/disable node dragging. |
| `nodesConnectable` | `nodes-connectable` | `boolean` | `true` | Enable/disable manual connections. |
| `panOnDrag` | `pan-on-drag` | `boolean` | `true` | Enable/disable canvas panning. |
| `zoomOnScroll` | `zoom-on-scroll` | `boolean` | `true` | Enable/disable zoom on scroll. |
| `zoomOnPinch` | `zoom-on-pinch` | `boolean` | `true` | Enable/disable zoom on pinch. |
| `zoomOnDoubleClick` | `zoom-on-double-click` | `boolean` | `true` | Enable/disable zoom on double click. |
| `selectionMode` | `selection-mode` | `'pan' \| 'select'` | `'pan'` | Default interaction mode for background dragging (`grab`/`grabbing` in `pan`, `crosshair` in `select`). |
| `marqueeMode` | `marquee-mode` | `'partial' \| 'full'` | `'partial'` | Marquee selection intersection rule (`'partial'` intersects bounding boxes; `'full'` requires complete enclosure). |
| `historyLimit` | `history-limit` | `number` | `50` | Maximum number of snapshots retained in the built-in undo/redo stack. |
| `disableHistory` | `disable-history` | `boolean` | `false` | Disable built-in undo/redo history and keyboard shortcuts (recommended for controlled-state hosts). |
| `colorMode` | `color-mode` | `'light' \| 'dark' \| 'system'` | `'light'` | Built-in Material 3 light/dark theme mode (`system` follows `prefers-color-scheme`). |
| `promptOnDrop` | `prompt-on-drop` | `boolean` | `false` | Opens an inline label editor on dropped nodes instead of calling `window.prompt()`. |
| `snapToGrid` | `snap-to-grid` | `boolean` | `false` | Snap dragged, dropped, and keyboard-nudged node positions to `snapGrid`. |
| `snapGrid` | - | `[number, number]` | `[15, 15]` | Grid `[x, y]` spacing used when `snapToGrid` is enabled. |
| `isValidConnection` | - | `(conn: Connection) => boolean` | `undefined` | Optional predicate validating connections during drag and on connect. |
| `layoutEnabled` | `layout-enabled` | `boolean` | `false` | Enable/disable automatic layout engines. |
| `layoutStrategy` | `layout-strategy` | `'hierarchical' \| 'organic' \| 'tree'` | `'hierarchical'` | The algorithm used for automatic positioning. |
| `layoutDirection` | `layout-direction` | `'LR' \| 'TB'` | `'LR'` | The primary flow direction for hierarchical/tree layouts. |
| `layoutPadding` | `layout-padding` | `number` | `40` | Padding between nodes in automatic layout. |
| `autoFit` | `auto-fit` | `boolean` | `false` | Automatically trigger `fitView` on graph changes. |
| `minZoom` | `min-zoom` | `number` | `0.2` | Minimum allowed viewport zoom level (dynamically updates pan/zoom scale extent). |
| `maxZoom` | `max-zoom` | `number` | `2` | Maximum allowed viewport zoom level (dynamically updates pan/zoom scale extent). |
| `fitViewPadding` | `fit-view-padding` | `number` | `50` | Default padding (px) used by `fitView()` and `auto-fit`. |
| `fitViewDuration` | `fit-view-duration` | `number` | `400` | Default animation duration (ms) for `fitView()` (`0` for instant snap on load). |
| `fitViewMinZoom` | `fit-view-min-zoom` | `number \| undefined` | `minZoom` | Optional minimum zoom bound during `fitView()`. |
| `fitViewMaxZoom` | `fit-view-max-zoom` | `number` | `1` | Maximum zoom bound during `fitView()` (defaults to `1` so small graphs don't over-zoom). |
| `focusNode` | `focus-node` | `string` | `null` | Declaratively isolate a subgraph starting from this node ID. |
| `focusDirection` | `focus-direction` | `'downstream' \| 'upstream' \| 'both'` | `'downstream'` | The direction of traversal for declarative isolation. |

## Methods

The `<lit-flow>` element exposes the following imperative methods:

### Graph Queries

| Method | Arguments | Description |
|--------|-----------|-------------|
| `getNodes` | - | Returns all current nodes (`NodeBase[]`). |
| `getNode` | `(id: string)` | Returns a single node by ID, or `undefined`. |
| `getEdges` | - | Returns all current edges (`EdgeBase[]`). |
| `getEdge` | `(id: string)` | Returns a single edge by ID, or `undefined`. |
| `getNodesBounds` | `(nodes: (NodeBase \| InternalNodeBase \| string)[])` | Computes the bounding `Rect` enclosing the given nodes or node IDs. |
| `getIntersectingNodes` | `(node: NodeBase \| {id: string} \| Rect, partially?: boolean, nodes?: NodeBase[])` | Returns nodes overlapping the target node or rectangle (`partially` defaults to `true`). |
| `getNodeConnections` | `(params?: { nodeId?, type?, handleId? })` | Returns `NodeConnection[]` matching the optional node ID, handle type (`'source' \| 'target'`), and handle ID. |

### Graph Mutations & Serialization

| Method | Arguments | Description |
|--------|-----------|-------------|
| `setNodes` | `(payload: NodeBase[] \| ((nodes: NodeBase[]) => NodeBase[]))` | Replaces the nodes array directly or via a functional updater. |
| `setEdges` | `(payload: EdgeBase[] \| ((edges: EdgeBase[]) => EdgeBase[]))` | Replaces the edges array directly or via a functional updater. |
| `addNodes` | `(payload: NodeBase \| NodeBase[])` | Appends one or more nodes and emits `nodes-change` and `change`. |
| `addEdges` | `(payload: EdgeBase \| EdgeBase[])` | Appends one or more edges and emits `edges-change` and `change`. |
| `updateNode` | `(id: string, update: Partial<NodeBase> \| ((node: NodeBase) => Partial<NodeBase>), options?: { replace?: boolean })` | Merges or replaces fields on a node by ID and emits `nodes-change` and `change`. |
| `updateNodeData` | `(id: string, update: Record<string, unknown> \| ((node: NodeBase) => Record<string, unknown>), options?: { replace?: boolean })` | Merges or replaces `node.data` by ID and emits `nodes-change` and `change`. |
| `updateEdge` | `(id: string, update: Partial<EdgeBase> \| ((edge: EdgeBase) => Partial<EdgeBase>), options?: { replace?: boolean })` | Merges or replaces fields on an edge by ID and emits `edges-change` and `change`. |
| `updateEdgeData` | `(id: string, update: Record<string, unknown> \| ((edge: EdgeBase) => Record<string, unknown>), options?: { replace?: boolean })` | Merges or replaces `edge.data` by ID and emits `edges-change` and `change`. |
| `deleteElements` | `({ nodes?, edges? })` | Deletes nodes and edges (cascading removal to connected edges) and emits `nodes-change`, `edges-change`, `selection-change`, `nodes-delete`, `edges-delete`, and `change`. Resolves to `{ deletedNodes, deletedEdges }`. |
| `toObject` | - | Serializes the current graph and camera into `{ nodes, edges, viewport }` (`LitFlowObject`). |
| `fromObject` | `(snapshot: Partial<LitFlowObject>)` | Restores `nodes`, `edges`, and synchronized `viewport` from a snapshot. |

### Viewport, Camera & Coordinates

| Method | Arguments | Description |
|--------|-----------|-------------|
| `getViewport` | - | Returns the current viewport `{ x, y, zoom }`. |
| `setViewport` | `(viewport: Viewport, options?: ViewportHelperFunctionOptions)` | Synchronizes the viewport (`XYPanZoom`, internal transform, and DOM) with optional animation (`{ duration }`). |
| `getZoom` | - | Returns the current viewport zoom level. |
| `zoomIn` | `(options?: ViewportHelperFunctionOptions)` | Zooms in by a factor of `1.2` with optional animation. |
| `zoomOut` | `(options?: ViewportHelperFunctionOptions)` | Zooms out by a factor of `1 / 1.2` with optional animation. |
| `zoomTo` | `(zoomLevel: number, options?: ViewportHelperFunctionOptions)` | Zooms to an exact zoom level clamped to `[minZoom, maxZoom]`. |
| `setCenter` | `(x: number, y: number, options?: SetCenterOptions)` | Centers the viewport on flow coordinates `(x, y)` with optional `zoom` and `duration`. |
| `fitBounds` | `(bounds: Rect, options?: FitBoundsOptions)` | Fits the viewport to enclose the flow-space rectangle `bounds`. |
| `fitView` | `(optionsOrPadding?: number \| FitViewOptions, duration?: number)` | Centers and zooms the viewport to fit all visible nodes (`FitViewOptions`: `{ padding?, duration?, minZoom?, maxZoom? }`). |
| `screenToFlowPosition` | `(clientPos: {x, y}, options?: { snapToGrid?: boolean })` | Converts client/viewport coordinates (e.g. `event.clientX`, `event.clientY`) to flow coordinates by subtracting the renderer bounding rect. |
| `flowToScreenPosition` | `(flowPos: {x, y})` | Converts flow coordinates back to client/viewport coordinates. |
| `project` | `(pos: {x, y})` | Translates container-relative coordinates to canvas coordinates. |

### Subgraph Isolation

| Method | Arguments | Description |
|--------|-----------|-------------|
| `isolateSubgraph` | `(id: string, dir?: string)` | Programmatically hide all nodes not connected to the target ID. |
| `clearIsolation` | - | Restores visibility to all hidden nodes and edges. |
| `undo` | - | Restores the previous `{ nodes, edges }` history snapshot (`canUndo` reports availability). |
| `redo` | - | Reapplies the next undone history snapshot (`canRedo` reports availability). |

## Events

| Event | Detail | Description |
|-------|--------|-------------|
| `change` | `{ nodes, edges }` | Fired globally whenever the graph structure or data changes (drag, connect, delete). |
| `connect` | `Connection` | Fired when a valid new connection is made. |
| `connect-invalid` | `Connection` | Fired when a connection attempt is rejected by `isValidConnection`. |
| `node-drop` | `{ node, event }` | Fired when a node is dropped onto the canvas. |
| `palette-add-node` | `{ type }` | Fired by `<lit-sidebar>` when a palette item button is activated (click or keyboard). |
| `handle-activate` | `{ handleId, nodeId, type, handleDomNode }` | Fired by `<lit-handle>` on click/tap or `Enter`/`Space` for single-pointer/keyboard two-step connections. |
| `selection-change` | `{ nodes, edges }` | Fired when the selection changes via click, keyboard, marquee, or delete. |
| `nodes-change` | `{ changes: NodeChange[] }` | Incremental node change events compatible with `applyNodeChanges`. |
| `edges-change` | `{ changes: EdgeChange[] }` | Incremental edge change events compatible with `applyEdgeChanges`. |
| `group-collapse` | `{ id, collapsed }` | Fired when a group node is collapsed or expanded. |
| `layout-complete` | `{ strategy, direction? }` | Fired after the automatic layout engine finishes repositioning nodes. |
| `nodes-delete` | `{ nodes }` | Fired when nodes are deleted via Backspace/Delete or `deleteElements()`. |
| `edges-delete` | `{ edges }` | Fired when edges are deleted via Backspace/Delete or `deleteElements()` (including cascaded connected edges). |

## `<lit-node>` Properties

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `nodeId` | `data-id` | `string` | `''` | Unique node identifier reflected to `data-id`. |
| `label` | `label` | `string` | `''` | The text label for the node. |
| `type` | `type` | `string` | `'default'` | The node type (`input`, `output`, `default`). |
| `selected` | `selected` | `boolean` | `false` | Whether the node is currently selected. |
| `resizable` | `resizable` | `boolean` | `false` | Whether to show the resize handle on selection. |
| `orientation` | `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Placement of source/target handles. |

## `<lit-handle>` Properties

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `type` | `type` | `'source' \| 'target'` | `'source'` | Whether this port emits or accepts edges. |
| `position` | `data-handlepos` | `'top' \| 'right' \| 'bottom' \| 'left'` | `'top'` | Side of the node where the handle attaches (controls Bezier curve tangent). |
| `handleId` | `data-handleid` | `string \| undefined` | `undefined` | Optional port ID for nodes with multiple handles (matched by `sourceHandle` / `targetHandle`). |
| `nodeId` | `data-nodeid` | `string \| undefined` | `undefined` | Owning node ID required for interactive drag-to-connect. |

## `<lit-node>` Events

| Event | Detail | Description |
|-------|--------|-------------|
| `node-resize-start` | `{ nodeId, event }` | Fired when a user starts dragging the resize handle. |
| `node-resize-end` | `{ nodeId, width, height }` | Fired when resizing is completed. |

## Edge Properties

Edges in LitFlow support the following properties:

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier for the edge. |
| `source` | `string` | ID of the source node. |
| `target` | `string` | ID of the target node. |
| `sourceHandle` | `string` | Optional `data-handleid` of a specific output port. |
| `targetHandle` | `string` | Optional `data-handleid` of a specific input port. |
| `type` | `string` | Edge type: `bezier`, `straight`, `step`, `smoothstep`. |
| `markerEnd` | `string \| object` | Marker at the end of the edge (`'arrow'` open chevron or `'arrowclosed'` filled triangle). |
| `markerStart` | `string \| object` | Marker at the start of the edge (`'arrow'` or `'arrowclosed'`). |
| `label` | `string` | Text label rendered at the path midpoint (supports `\n` multi-line labels). |
| `animated` | `boolean` | Renders an animated dashed stroke along the edge when `true`. |
| `selected` | `boolean` | Whether the edge is currently selected (clickable via `.xyflow__edge-interaction`). |

## Change Helpers & Graph Utilities

LitFlow exports xyflow-compatible immutable change reducers and `@xyflow/system` graph utilities directly from `@ghchinoy/litflow`:

- `applyNodeChanges(changes, nodes)` — applies `'position'`, `'dimensions'`, `'select'`, `'remove'`, `'add'`, and `'replace'` changes.
- `applyEdgeChanges(changes, edges)` — applies `'select'`, `'remove'`, `'add'`, and `'replace'` changes.
- `getIncomers(node, nodes, edges)` — returns all upstream nodes with an edge targeting `node`.
- `getOutgoers(node, nodes, edges)` — returns all downstream nodes targeted by an edge from `node`.
- `getConnectedEdges(nodes, edges)` — returns all edges connected as source or target to any node in `nodes`.
- `getNodesBounds(nodes, params?)` — computes the bounding `Rect` enclosing the given nodes.
- `getViewportForBounds(bounds, width, height, minZoom, maxZoom, padding)` — calculates the `{ x, y, zoom }` viewport that fits `bounds` inside a container.
- `addEdge(edgeParams, edges, options?)` — upgrades a `Connection` or `Edge` and immutably appends it to `edges` (deduplicating identical connections).
- `reconnectEdge(oldEdge, newConnection, edges, options?)` — immutably updates an existing edge to point to `newConnection`.

## Theming & CSS Custom Properties

Set `color-mode="dark"` or `color-mode="system"` on `<lit-flow>` for built-in Material 3 dark theming, or override semantic `--lit-flow-*` tokens directly on `lit-flow`:

| Token | Default | Description |
|-------|---------|-------------|
| `--lit-flow-bg` | `var(--md-sys-color-background)` | Canvas background color. |
| `--lit-flow-grid-dot-color` | `var(--md-sys-color-outline-variant)` | Background grid dot color. |
| `--lit-flow-node-bg` | `var(--md-sys-color-surface)` | Default and schema node card surface. |
| `--lit-flow-node-border` | `var(--md-sys-color-outline)` | Node border color (WCAG 2.2 >= 3:1 default contrast). |
| `--lit-flow-node-selected-border` | `var(--md-sys-color-primary)` | Selected node border color. |
| `--lit-flow-node-text` | `var(--md-sys-color-on-surface)` | Node label text color. |
| `--lit-flow-node-input-accent` | `var(--md-sys-color-primary)` | Top border accent for `type="input"` nodes. |
| `--lit-flow-node-output-accent` | `var(--md-sys-color-secondary)` | Bottom border accent for `type="output"` nodes. |
| `--lit-flow-node-padding` | `12px` | Inner padding for default `<lit-node>` cards. |
| `--lit-flow-node-radius` | `var(--md-sys-shape-corner-small)` | Node card corner radius. |
| `--lit-flow-edge-stroke` | `var(--md-sys-color-outline)` | Edge line and arrow marker color. |
| `--lit-flow-edge-selected-stroke` | `var(--md-sys-color-primary)` | Selected edge line and marker color. |
| `--lit-flow-edge-label-bg` / `-text` / `-border` | M3 surface/on-surface/outline | Edge midpoint label pill tokens. |
| `--lit-flow-handle-source` / `-target` / `-outline` | M3 secondary/primary/surface | Port dot fill and outline ring colors (`24×24px` pointer hit target). |
| `--lit-flow-controls-bg` / `-border` / `-button-text` | M3 surface/outline/on-surface-variant | `<lit-controls>` panel and icon colors. |
| `--lit-flow-minimap-bg` / `-border` / `-node-fill` / `-mask` | M3 surface/outline/`#8e9099` | `<lit-minimap>` styling tokens (plus `@media (forced-colors: active)` support). |
