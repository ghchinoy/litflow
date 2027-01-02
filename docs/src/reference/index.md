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

### Custom Elements

<!-- API-REF:CUSTOM-ELEMENTS:START -->
| Element | Class | Source | Description |
|---------|-------|--------|-------------|
| `<lit-background>` | `LitBackground` | `src/lit-background.ts` | Composable canvas background grid (`dots`, `lines`, or `cross`) that synchronizes with the `<lit-flow>` viewport transform. |
| `<lit-chiclet>` | `LitChiclet` | `src/lit-chiclet.ts` | Compact pill/chip element used to display metadata badges or inline tokens inside nodes. |
| `<lit-controls>` | `LitControls` | `src/lit-controls.ts` | Interactive control panel for zoom, fit view, directional pan, selection mode, animations, and interactivity lock. |
| `<lit-edge>` | `LitEdge` | `src/lit-edge.ts` | Standalone SVG edge helper element for rendering edges outside the built-in canvas edge layer. |
| `<lit-flow>` | `LitFlow` | `src/lit-flow.ts` | Root interactive flow canvas managing viewport pan/zoom, nodes, edges, layouts, selection, history, and keyboard accessibility. |
| `<lit-gemini-image-node>` | `LitGeminiImageNode` | `src/lit-gemini-image-node.ts` | Built-in image preview node for displaying generated or referenced media inside a flow. |
| `<lit-gemini-prompt-node>` | `LitGeminiPromptNode` | `src/lit-gemini-prompt-node.ts` | Built-in prompt authoring node for AI workflows dispatching `gemini-generate` and `node-data-change`. |
| `<lit-group-node>` | `LitGroupNode` | `src/lit-group-node.ts` | Collapsible container node for subflows with boundary edge proxying and expanded dimension caching. |
| `<lit-handle>` | `LitHandle` | `src/lit-handle.ts` | Light DOM connection port with 24x24px pointer hit target and keyboard/click two-step connection support. |
| `<lit-minimap>` | `LitMinimap` | `src/lit-minimap.ts` | Viewport overview minimap with click-to-center navigation, keyboard panning, and memoized node rectangles. |
| `<lit-node>` | `LitNode` | `src/lit-node.ts` | Default Light DOM node card supporting Material 3 typography, inline label editing, optional resizing, and source/target handles. |
| `<lit-node-resizer>` | `LitNodeResizer` | `src/lit-node-resizer.ts` | Standalone 8-handle node resizer built on `@xyflow/system` `XYResizer` with min/max bounds, aspect ratio lock, and grid snapping. |
| `<lit-node-toolbar>` | `LitNodeToolbar` | `src/lit-node-toolbar.ts` | Portal-layered contextual toolbar that registers with `<lit-flow>` and mounts into `.xyflow__node-toolbars` so buttons stay unscaled across zoom. |
| `<lit-panel>` | `LitPanel` | `src/lit-panel.ts` | Positioned overlay container (`top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right`) anchored inside `<lit-flow>`. |
| `<lit-schema-node>` | `LitSchemaNode` | `src/lit-schema-node.ts` | Typed schema node rendering structured input/output ports with validation and retry support. |
| `<lit-sidebar>` | `LitSidebar` | `src/lit-sidebar.ts` | Draggable and keyboard-accessible node palette emitting `palette-add-node` on click or keyboard activation. |
<!-- API-REF:CUSTOM-ELEMENTS:END -->

## `<lit-flow>` Properties

<!-- API-REF:LIT-FLOW-PROPERTIES:START -->
| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `nodes` | - | `LitFlowNode[]` | `[]` | Array of node objects. |
| `edges` | - | `EdgeBase[]` | `[]` | Array of edge objects. |
| `nodeTypes` | - | `Record<string, string>` | `{default: 'lit-node', input: 'lit-node', output: 'lit-node', group: 'lit-group-node'}` | Mapping of node `type` keys to custom element tag names (defaults to `lit-node` and `lit-group-node`). |
| `edgeTypes` | - | `EdgeTypes` | `{}` | Mapping of custom edge `type` keys to custom element tag names or renderer functions. |
| `showControls` | `show-controls` | `boolean` | `false` | Show/hide the built-in `<lit-controls>` panel. |
| `showMinimap` | `show-minimap` | `boolean` | `false` | Show/hide the built-in `<lit-minimap>` overview. |
| `showGrid` | `show-grid` | `boolean` | `true` | Show/hide the background grid. |
| `controlsPosition` | `controls-position` | `PanelPosition` | `'bottom-left'` | Corner or edge anchor position for the built-in `<lit-controls>` panel. |
| `minimapPosition` | `minimap-position` | `PanelPosition` | `'bottom-right'` | Corner or edge anchor position for the built-in `<lit-minimap>` overview. |
| `nodesDraggable` | `nodes-draggable` | `boolean` | `true` | Enable/disable dragging nodes on the canvas. |
| `nodesConnectable` | `nodes-connectable` | `boolean` | `true` | Enable/disable creating new connections from handles. |
| `edgesReconnectable` | `edges-reconnectable` | `boolean` | `true` | Enable/disable dragging existing edge endpoints to reconnect them to another handle. |
| `reconnectRadius` | `reconnect-radius` | `number` | `12` | Hit-test radius (px) around edge endpoints when starting a reconnection drag. |
| `panOnDrag` | `pan-on-drag` | `boolean` | `true` | Enable/disable canvas panning when dragging the background pane. |
| `panOnScroll` | `pan-on-scroll` | `boolean` | `false` | Enable/disable panning the viewport with mouse wheel/trackpad scroll. |
| `panOnScrollMode` | `pan-on-scroll-mode` | `PanOnScrollMode` | `'free'` | Axis constraint when `panOnScroll` is enabled (`free`, `vertical`, or `horizontal`). |
| `panOnScrollSpeed` | `pan-on-scroll-speed` | `number` | `0.5` | Multiplier controlling scroll-pan velocity. |
| `preventScrolling` | `prevent-scrolling` | `boolean` | `true` | Prevent wheel events over the canvas from scrolling the outer page. |
| `translateExtent` | - | `CoordinateExtent` | `infiniteExtent` | Bounding `[[minX, minY], [maxX, maxY]]` extent clamping viewport panning. |
| `nodeExtent` | - | `CoordinateExtent` | `infiniteExtent` | Bounding `[[minX, minY], [maxX, maxY]]` extent clamping node positions. |
| `zoomOnScroll` | `zoom-on-scroll` | `boolean` | `true` | Enable/disable zooming with the mouse wheel. |
| `zoomOnPinch` | `zoom-on-pinch` | `boolean` | `true` | Enable/disable touch/trackpad pinch-to-zoom. |
| `zoomOnDoubleClick` | `zoom-on-double-click` | `boolean` | `true` | Enable/disable zooming in on pane double-click. |
| `promptOnDrop` | `prompt-on-drop` | `boolean` | `false` | Opens an inline label editor on dropped or palette-added nodes instead of calling `window.prompt()`. |
| `snapToGrid` | `snap-to-grid` | `boolean` | `false` | Snap dragged, dropped, resized, and keyboard-nudged node positions to `snapGrid`. |
| `snapGrid` | - | `[number, number]` | `[15, 15]` | Grid `[x, y]` spacing used when `snapToGrid` is enabled. |
| `isValidConnection` | - | `IsValidConnection \| undefined` | `undefined` | Optional predicate validating connections during drag and on connect/reconnect. |
| `selectionMode` | `selection-mode` | `'pan' \| 'select'` | `'pan'` | Default interaction mode for background dragging (`grab`/`grabbing` in `pan`, `crosshair` in `select`). |
| `multiSelectMode` | `multi-select-mode` | `boolean` | `false` | Keep multi-selection active without holding Shift/Meta (useful for touch and single-pointer workflows). |
| `marqueeMode` | `marquee-mode` | `'partial' \| 'full'` | `'partial'` | Marquee selection intersection rule (`'partial'` intersects bounding boxes; `'full'` requires complete enclosure). |
| `historyLimit` | `history-limit` | `number` | `50` | Maximum number of snapshots retained in the built-in undo/redo stack. |
| `disableHistory` | `disable-history` | `boolean` | `false` | Disable built-in undo/redo history and keyboard shortcuts (recommended for controlled-state hosts). |
| `colorMode` | `color-mode` | `'light' \| 'dark' \| 'system'` | `'light'` | Built-in Material 3 light/dark theme mode (`system` follows `prefers-color-scheme`). |
| `animationsPaused` | `animations-paused` | `boolean` | `false` | Pause animated edge dashes and motion transitions across the canvas. |
| `layoutEnabled` | `layout-enabled` | `boolean` | `false` | Enable/disable automatic layout engines. |
| `layoutPadding` | `layout-padding` | `number` | `40` | Padding (px) between nodes in automatic layout. |
| `layoutStrategy` | `layout-strategy` | `string` | `'hierarchical'` | Algorithm name used for automatic positioning (`'hierarchical'`, `'organic'`, `'tree'`, or a registered custom adapter). |
| `layoutAdapters` | - | `LayoutAdapterMap` | `{}` | Registry of custom synchronous or async `LayoutAdapter` implementations keyed by strategy name. |
| `layoutDirection` | `layout-direction` | `'LR' \| 'TB'` | `'LR'` | Primary flow direction for hierarchical and tree layouts (`LR` or `TB`). |
| `autoFit` | `auto-fit` | `boolean` | `false` | Automatically trigger `fitView()` on graph changes. |
| `minZoom` | `min-zoom` | `number` | `0.2` | Minimum allowed viewport zoom level (dynamically updates pan/zoom scale extent). |
| `maxZoom` | `max-zoom` | `number` | `2` | Maximum allowed viewport zoom level (dynamically updates pan/zoom scale extent). |
| `fitViewPadding` | `fit-view-padding` | `number` | `50` | Default padding (px) used by `fitView()` and `auto-fit`. |
| `fitViewDuration` | `fit-view-duration` | `number` | `400` | Default animation duration (ms) for `fitView()` (`0` for instant snap on load). |
| `fitViewMinZoom` | `fit-view-min-zoom` | `number \| undefined` | `minZoom` | Optional minimum zoom bound during `fitView()`. |
| `fitViewMaxZoom` | `fit-view-max-zoom` | `number` | `1` | Maximum zoom bound during `fitView()` (defaults to `1` so small graphs don't over-zoom). |
| `focusNode` | `focus-node` | `string \| null` | `null` | Declaratively focus or isolate a subgraph starting from this node ID. |
| `focusDirection` | `focus-direction` | `'downstream' \| 'upstream' \| 'both'` | `'downstream'` | Traversal direction for declarative subgraph focus/isolation (`downstream`, `upstream`, or `both`). |
| `viewportInsets` | - | `ViewportInsets \| undefined` | `undefined` | Optional `{ top?, right?, bottom?, left? }` safe-viewport insets used when auto-panning focused nodes away from overlays. |
| `focusMode` | `focus-mode` | `FocusMode` | `'hide'` | Visual mode for declarative `focusNode` (`'hide'` hides non-matching elements; `'dim'` dims them non-destructively). |
| `highlightedNodeIds` | - | `readonly string[] \| ReadonlySet<string>` | `[]` | Declarative set or array of node IDs to emphasize while dimming other nodes. |
| `highlightedEdgeIds` | - | `readonly string[] \| ReadonlySet<string>` | `[]` | Declarative set or array of edge IDs to emphasize while dimming other edges. |
| `edgeRouting` | `edge-routing` | `EdgeRoutingMode` | `'handles'` | Default edge anchor geometry (`'handles'` anchors to ports; `'floating'` routes dynamically to node perimeters). |
| `onlyRenderVisibleElements` | `only-render-visible-elements` | `boolean` | `false` | When `true`, only mounts nodes and edges intersecting the padded viewport (plus pinned interactive elements) using a spatial grid index. |
| `viewportPadding` | `viewport-padding` | `number` | `200` | Overscan margin in screen pixels added around the viewport when `onlyRenderVisibleElements` is enabled. |
<!-- API-REF:LIT-FLOW-PROPERTIES:END -->

## Methods

The `<lit-flow>` element exposes the following imperative methods:

<!-- API-REF:LIT-FLOW-METHODS:START -->
### Graph Queries

| Method | Arguments | Description |
|--------|-----------|-------------|
| `getNodes` | - | Returns all current nodes (`NodeBase[]`). |
| `getNode` | `(id: string)` | Returns a single node by ID, or `undefined`. |
| `getEdges` | - | Returns all current edges (`EdgeBase[]`). |
| `getEdge` | `(id: string)` | Returns a single edge by ID, or `undefined`. |
| `getNodesBounds` | `(nodes: (NodeBase \| InternalNodeBase \| string)[])` | Computes the bounding `Rect` enclosing the given nodes or node IDs. |
| `getIntersectingNodes` | `(node: NodeBase \| {id: string} \| Rect, partially = true, nodes?: NodeBase[])` | Returns nodes overlapping the target node or rectangle (`partially` defaults to `true`). |
| `getNodeConnections` | `(params?: { nodeId?: string; type?: HandleType; handleId?: string \| null; })` | Returns `NodeConnection[]` matching the optional node ID, handle type (`'source' \| 'target'`), and handle ID. |

### Graph Mutations & Serialization

| Method | Arguments | Description |
|--------|-----------|-------------|
| `setNodes` | `(payload: NodeBase[] \| ((nodes: NodeBase[]) => NodeBase[]))` | Replaces the nodes array directly or via a functional updater. |
| `setEdges` | `(payload: EdgeBase[] \| ((edges: EdgeBase[]) => EdgeBase[]))` | Replaces the edges array directly or via a functional updater. |
| `addNodes` | `(payload: NodeBase \| NodeBase[])` | Appends one or more nodes and emits `nodes-change` and `change`. |
| `addEdges` | `(payload: EdgeBase \| EdgeBase[])` | Appends one or more edges and emits `edges-change` and `change`. |
| `updateNode` | `(id: string, nodeUpdate: Partial<NodeBase> \| ((node: NodeBase) => Partial<NodeBase>), options?: {replace?: boolean})` | Merges or replaces fields on a node by ID and emits `nodes-change` and `change`. |
| `updateNodeData` | `(id: string, dataUpdate: Record<string, unknown> \| ((node: NodeBase) => Record<string, unknown>), options?: {replace?: boolean})` | Merges or replaces `node.data` by ID and emits `nodes-change` and `change`. |
| `updateEdge` | `(id: string, edgeUpdate: Partial<EdgeBase> \| ((edge: EdgeBase) => Partial<EdgeBase>), options?: {replace?: boolean})` | Merges or replaces fields on an edge by ID and emits `edges-change` and `change`. |
| `updateEdgeData` | `(id: string, dataUpdate: Record<string, unknown> \| ((edge: EdgeBase) => Record<string, unknown>), options?: {replace?: boolean})` | Merges or replaces `edge.data` by ID and emits `edges-change` and `change`. |
| `deleteElements` | `(params: { nodes?: (Partial<NodeBase> & {id: string})[]; edges?: (Partial<EdgeBase> & {id: string})[]; }, options?: DeleteElementsOptions)` | Deletes nodes and edges (cascading removal to connected edges) and emits `nodes-change`, `edges-change`, `selection-change`, `nodes-delete`, `edges-delete`, and `change`. Resolves to `{ deletedNodes, deletedEdges }`. |
| `addNodeFromPalette` | `(type = 'default', label?: string)` | Adds a new node of the given type near the visible canvas center (staggered to avoid stacking) as a single-pointer alternative to dragging from `<lit-sidebar>`. |
| `toObject` | - | Serializes the current graph and camera into `{ nodes, edges, viewport }` (`LitFlowObject`). |
| `fromObject` | `(snapshot: Partial<LitFlowObject>, options?: FromObjectOptions)` | Restores `nodes`, `edges`, and synchronized `viewport` from a snapshot. Pass `{ validate: true }` (optionally with a custom `validator`) for synchronous validation diagnostics. |
| `fromObjectValidated` | `(snapshot: Partial<LitFlowObject>, options?: ValidateFlowOptions \| FromObjectOptions)` | Lazily imports `@ghchinoy/litflow/validate` and restores `nodes`, `edges`, and synchronized `viewport` from a snapshot with validation enabled. |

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
| `fitView` | `(optionsOrPadding?: number \| FitViewOptions, durationArg?: number)` | Centers and zooms the viewport to fit all visible nodes (`FitViewOptions`: `{ padding?, duration?, minZoom?, maxZoom? }`). |
| `screenToFlowPosition` | `(clientPosition: XYPosition, options?: {snapToGrid?: boolean})` | Converts client/viewport coordinates (e.g. `event.clientX`, `event.clientY`) to flow coordinates by subtracting the renderer bounding rect. |
| `flowToScreenPosition` | `(flowPosition: XYPosition)` | Converts flow coordinates back to client/viewport coordinates. |
| `project` | `(position: {x: number; y: number})` | Translates container-relative coordinates to canvas coordinates. |

### Subgraph Isolation, Emphasis & Groups

| Method | Arguments | Description |
|--------|-----------|-------------|
| `focusSubgraph` | `(nodeId: string, direction: 'downstream' \| 'upstream' \| 'both' = 'downstream', options?: FocusSubgraphOptions)` | Focuses a subgraph starting from `nodeId` using non-destructive dimming (`'dim'`, default) or hide isolation (`'hide'`). |
| `clearEmphasis` | - | Clears declarative highlight/dim emphasis (`highlightedNodeIds` / `highlightedEdgeIds`) without mutating nodes, edges, or viewport. |
| `isolateSubgraph` | `(nodeId: string, direction: 'downstream' \| 'upstream' \| 'both' = 'downstream')` | Programmatically hides all nodes and edges not connected to the target ID. |
| `clearIsolation` | - | Restores visibility to all nodes and edges hidden by subgraph isolation. |
| `toggleGroup` | `(id: string, collapsed?: boolean)` | Collapses or expands a group node by ID, dispatching a cancelable `group-collapse` event and preserving expanded dimensions. |
| `expandAllGroups` | - | Expands all collapsed group nodes in the flow. |
| `collapseAllGroups` | - | Collapses all expanded group nodes in the flow. |

### History

| Method | Arguments | Description |
|--------|-----------|-------------|
| `undo` | - | Restores the previous `{ nodes, edges }` history snapshot (`canUndo` reports availability). |
| `redo` | - | Reapplies the next undone history snapshot (`canRedo` reports availability). |

### Other Methods

| Method | Arguments | Description |
|--------|-----------|-------------|
| `selectAll` | - | Selects all visible (non-hidden) nodes and edges, emitting `nodes-change`, `edges-change`, and `selection-change` events and announcing the selection. |
<!-- API-REF:LIT-FLOW-METHODS:END -->

### Snapshot Validation & Subpath Usage (`@ghchinoy/litflow/validate`)

`validateFlow()` remains re-exported from `@ghchinoy/litflow` and synchronous `flow.fromObject(snapshot, { validate: true })` continues to work out of the box in **v0.18.x**. Build-time JSON Schema generation (`schema-generator`) is isolated into a build-only internal module so it is tree-shaken out of both `@ghchinoy/litflow` and `@ghchinoy/litflow/validate`.

For forward compatibility with **v1.0.0** (when validation will move to opt-in subpath imports), you can adopt any of these patterns today:

- **Lazy async validation:** call `await flow.fromObjectValidated(snapshot, options)` to load `@ghchinoy/litflow/validate` on demand.
- **Explicit synchronous injection:** import `validateFlow` from `@ghchinoy/litflow/validate` and pass `flow.fromObject(snapshot, { validate: true, validator: validateFlow })`.
- **Upfront synchronous registration:** import `'@ghchinoy/litflow/validate'` (which automatically calls `registerFlowValidator(validateFlow)`) before calling `flow.fromObject(snapshot, { validate: true })`.

## Events

<!-- API-REF:EVENTS:START -->
| Event | Detail | Description |
|-------|--------|-------------|
| `change` | `{ nodes, edges }` | Fired globally whenever the graph structure or data changes (drag, connect, delete). |
| `nodes-change` | `{ changes: NodeChange[] }` | Incremental node change events compatible with `applyNodeChanges`. |
| `edges-change` | `{ changes: EdgeChange[] }` | Incremental edge change events compatible with `applyEdgeChanges`. |
| `selection-change` | `{ nodes, edges }` | Fired when the selection changes via click, keyboard, marquee, or delete. |
| `nodes-delete` | `{ nodes }` | Fired when nodes are deleted via Backspace/Delete or `deleteElements()`. |
| `edges-delete` | `{ edges }` | Fired when edges are deleted via Backspace/Delete or `deleteElements()` (including cascaded connected edges). |
| `connect` | `Connection` | Fired when a valid new connection is made. |
| `connect-start` | `{ event, nodeId, handleId, handleType }` | Fired when a user begins dragging a new connection from a handle (or starts reconnecting an edge). |
| `connect-end` | `{ event, connectionState }` | Fired when a connection drag ends, whether completed or cancelled. |
| `connect-invalid` | `Connection` | Fired when a connection attempt is rejected by `isValidConnection`. |
| `reconnect` | `{ edge, oldEdge, connection, newEdge, handleType }` | Fired when an existing edge is successfully reconnected to a new handle. |
| `reconnect-start` | `{ event, edge, handleType }` | Fired when a user begins dragging an edge reconnect anchor. |
| `reconnect-end` | `{ event, edge, handleType, connectionState }` | Fired when an edge reconnection drag ends. |
| `node-drop` | `{ node, event }` | Fired when a node is dropped onto the canvas. |
| `node-resize-end` | `{ nodeId, width, height }` | Fired when interactive or keyboard node resizing completes. |
| `node-click` | `NodePointerEventDetail ({ node, event })` | Fired when a node is clicked. |
| `node-dblclick` | `NodePointerEventDetail ({ node, event })` | Fired when a node is double-clicked. |
| `node-mouseenter` | `NodePointerEventDetail ({ node, event })` | Fired when the pointer enters a node. |
| `node-mouseleave` | `NodePointerEventDetail ({ node, event })` | Fired when the pointer leaves a node. |
| `node-contextmenu` | `NodePointerEventDetail ({ node, event })` | Cancelable event fired when the context menu is triggered on a node. |
| `edge-click` | `EdgePointerEventDetail ({ edge, event })` | Fired when an edge is clicked. |
| `edge-dblclick` | `EdgePointerEventDetail ({ edge, event })` | Fired when an edge is double-clicked. |
| `edge-mouseenter` | `EdgePointerEventDetail ({ edge, event })` | Fired when the pointer enters an edge. |
| `edge-mouseleave` | `EdgePointerEventDetail ({ edge, event })` | Fired when the pointer leaves an edge. |
| `edge-contextmenu` | `EdgePointerEventDetail ({ edge, event })` | Cancelable event fired when the context menu is triggered on an edge. |
| `pane-click` | `PanePointerEventDetail ({ event, position })` | Fired when the empty canvas pane is clicked (includes flow-space `position`). |
| `pane-dblclick` | `PanePointerEventDetail ({ event, position })` | Fired when the empty canvas pane is double-clicked (includes flow-space `position`). |
| `pane-contextmenu` | `PanePointerEventDetail ({ event, position })` | Cancelable event fired when the context menu is triggered on the canvas pane. |
| `group-collapse` | `GroupCollapseEventDetail ({ id, collapsed })` | Cancelable event fired when a group node is collapsed or expanded. |
| `layout-complete` | `{ strategy, direction? }` | Fired after the automatic layout engine finishes repositioning nodes. |
| `flow-error` | `FlowErrorDetail ({ id, message, context? })` | Deduplicated, cancelable runtime diagnostic event from `FlowDiagnostics` (call `event.preventDefault()` to suppress `console.warn`). |
| `palette-add-node` | `{ type }` | Fired by `<lit-sidebar>` when a palette item button is activated (click or keyboard). |
| `handle-activate` | `{ handleId, nodeId, type, handleDomNode }` | Fired by `<lit-handle>` on click/tap or `Enter`/`Space` for single-pointer/keyboard two-step connections. |
| `node-drag-start` | `unknown` | Custom event `node-drag-start` dispatched from `src/lit-flow.ts`. |
| `node-drag-stop` | `unknown` | Custom event `node-drag-stop` dispatched from `src/lit-flow.ts`. |
| `node-resize-start` | `unknown` | Custom event `node-resize-start` dispatched from `src/lit-flow.ts`. |
<!-- API-REF:EVENTS:END -->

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
