#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

export const MARKERS = {
  customElements: {
    start: '<!-- API-REF:CUSTOM-ELEMENTS:START -->',
    end: '<!-- API-REF:CUSTOM-ELEMENTS:END -->',
  },
  properties: {
    start: '<!-- API-REF:LIT-FLOW-PROPERTIES:START -->',
    end: '<!-- API-REF:LIT-FLOW-PROPERTIES:END -->',
  },
  methods: {
    start: '<!-- API-REF:LIT-FLOW-METHODS:START -->',
    end: '<!-- API-REF:LIT-FLOW-METHODS:END -->',
  },
  events: {
    start: '<!-- API-REF:EVENTS:START -->',
    end: '<!-- API-REF:EVENTS:END -->',
  },
};

const LIFECYCLE_METHODS = new Set([
  'connectedCallback',
  'disconnectedCallback',
  'adoptedCallback',
  'attributeChangedCallback',
  'createRenderRoot',
  'willUpdate',
  'update',
  'updated',
  'firstUpdated',
  'render',
  'shouldUpdate',
  'performUpdate',
  'scheduleUpdate',
  'requestUpdate',
  'getUpdateComplete',
]);

const CUSTOM_ELEMENT_DESCRIPTIONS = {
  'lit-flow':
    'Root interactive flow canvas managing viewport pan/zoom, nodes, edges, layouts, selection, history, and keyboard accessibility.',
  'lit-node':
    'Default Light DOM node card supporting Material 3 typography, inline label editing, optional resizing, and source/target handles.',
  'lit-group-node':
    'Collapsible container node for subflows with boundary edge proxying and expanded dimension caching.',
  'lit-handle':
    'Light DOM connection port with 24x24px pointer hit target and keyboard/click two-step connection support.',
  'lit-edge':
    'Standalone SVG edge helper element for rendering edges outside the built-in canvas edge layer.',
  'lit-background':
    'Composable canvas background grid (`dots`, `lines`, or `cross`) that synchronizes with the `<lit-flow>` viewport transform.',
  'lit-controls':
    'Interactive control panel for zoom, fit view, directional pan, selection mode, animations, and interactivity lock.',
  'lit-minimap':
    'Viewport overview minimap with click-to-center navigation, keyboard panning, and memoized node rectangles.',
  'lit-panel':
    'Positioned overlay container (`top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right`) anchored inside `<lit-flow>`.',
  'lit-node-resizer':
    'Standalone 8-handle node resizer built on `@xyflow/system` `XYResizer` with min/max bounds, aspect ratio lock, and grid snapping.',
  'lit-node-toolbar':
    'Portal-layered contextual toolbar that registers with `<lit-flow>` and mounts into `.xyflow__node-toolbars` so buttons stay unscaled across zoom.',
  'lit-sidebar':
    'Draggable and keyboard-accessible node palette emitting `palette-add-node` on click or keyboard activation.',
  'lit-schema-node':
    'Typed schema node rendering structured input/output ports with validation and retry support.',
  'lit-chiclet':
    'Compact pill/chip element used to display metadata badges or inline tokens inside nodes.',
  'lit-gemini-prompt-node':
    'Built-in prompt authoring node for AI workflows dispatching `gemini-generate` and `node-data-change`.',
  'lit-gemini-image-node':
    'Built-in image preview node for displaying generated or referenced media inside a flow.',
};

const PROPERTY_DESCRIPTIONS = {
  nodes: 'Array of node objects.',
  edges: 'Array of edge objects.',
  nodeTypes:
    'Mapping of node `type` keys to custom element tag names (defaults to `lit-node` and `lit-group-node`).',
  edgeTypes:
    'Mapping of custom edge `type` keys to custom element tag names or renderer functions.',
  showControls: 'Show/hide the built-in `<lit-controls>` panel.',
  showMinimap: 'Show/hide the built-in `<lit-minimap>` overview.',
  showGrid: 'Show/hide the background grid.',
  controlsPosition:
    'Corner or edge anchor position for the built-in `<lit-controls>` panel.',
  minimapPosition:
    'Corner or edge anchor position for the built-in `<lit-minimap>` overview.',
  nodesDraggable: 'Enable/disable dragging nodes on the canvas.',
  nodesConnectable: 'Enable/disable creating new connections from handles.',
  edgesReconnectable:
    'Enable/disable dragging existing edge endpoints to reconnect them to another handle.',
  reconnectRadius:
    'Hit-test radius (px) around edge endpoints when starting a reconnection drag.',
  panOnDrag: 'Enable/disable canvas panning when dragging the background pane.',
  panOnScroll:
    'Enable/disable panning the viewport with mouse wheel/trackpad scroll.',
  panOnScrollMode:
    'Axis constraint when `panOnScroll` is enabled (`free`, `vertical`, or `horizontal`).',
  panOnScrollSpeed: 'Multiplier controlling scroll-pan velocity.',
  preventScrolling:
    'Prevent wheel events over the canvas from scrolling the outer page.',
  translateExtent:
    'Bounding `[[minX, minY], [maxX, maxY]]` extent clamping viewport panning.',
  nodeExtent:
    'Bounding `[[minX, minY], [maxX, maxY]]` extent clamping node positions.',
  zoomOnScroll: 'Enable/disable zooming with the mouse wheel.',
  zoomOnPinch: 'Enable/disable touch/trackpad pinch-to-zoom.',
  zoomOnDoubleClick: 'Enable/disable zooming in on pane double-click.',
  promptOnDrop:
    'Opens an inline label editor on dropped or palette-added nodes instead of calling `window.prompt()`.',
  snapToGrid:
    'Snap dragged, dropped, resized, and keyboard-nudged node positions to `snapGrid`.',
  snapGrid: 'Grid `[x, y]` spacing used when `snapToGrid` is enabled.',
  isValidConnection:
    'Optional predicate validating connections during drag and on connect/reconnect.',
  selectionMode:
    'Default interaction mode for background dragging (`grab`/`grabbing` in `pan`, `crosshair` in `select`).',
  multiSelectMode:
    'Keep multi-selection active without holding Shift/Meta (useful for touch and single-pointer workflows).',
  marqueeMode:
    "Marquee selection intersection rule (`'partial'` intersects bounding boxes; `'full'` requires complete enclosure).",
  historyLimit:
    'Maximum number of snapshots retained in the built-in undo/redo stack.',
  disableHistory:
    'Disable built-in undo/redo history and keyboard shortcuts (recommended for controlled-state hosts).',
  colorMode:
    'Built-in Material 3 light/dark theme mode (`system` follows `prefers-color-scheme`).',
  animationsPaused:
    'Pause animated edge dashes and motion transitions across the canvas.',
  layoutEnabled: 'Enable/disable automatic layout engines.',
  layoutPadding: 'Padding (px) between nodes in automatic layout.',
  layoutStrategy:
    "Algorithm name used for automatic positioning (`'hierarchical'`, `'organic'`, `'tree'`, or a registered custom adapter).",
  layoutAdapters:
    'Registry of custom synchronous or async `LayoutAdapter` implementations keyed by strategy name.',
  layoutDirection:
    'Primary flow direction for hierarchical and tree layouts (`LR` or `TB`).',
  autoFit: 'Automatically trigger `fitView()` on graph changes.',
  minZoom:
    'Minimum allowed viewport zoom level (dynamically updates pan/zoom scale extent).',
  maxZoom:
    'Maximum allowed viewport zoom level (dynamically updates pan/zoom scale extent).',
  fitViewPadding: 'Default padding (px) used by `fitView()` and `auto-fit`.',
  fitViewDuration:
    'Default animation duration (ms) for `fitView()` (`0` for instant snap on load).',
  fitViewMinZoom: 'Optional minimum zoom bound during `fitView()`.',
  fitViewMaxZoom:
    "Maximum zoom bound during `fitView()` (defaults to `1` so small graphs don't over-zoom).",
  focusNode:
    'Declaratively focus or isolate a subgraph starting from this node ID.',
  focusDirection:
    'Traversal direction for declarative subgraph focus/isolation (`downstream`, `upstream`, or `both`).',
  viewportInsets:
    'Optional `{ top?, right?, bottom?, left? }` safe-viewport insets used when auto-panning focused nodes away from overlays.',
  focusMode:
    "Visual mode for declarative `focusNode` (`'hide'` hides non-matching elements; `'dim'` dims them non-destructively).",
  highlightedNodeIds:
    'Declarative set or array of node IDs to emphasize while dimming other nodes.',
  highlightedEdgeIds:
    'Declarative set or array of edge IDs to emphasize while dimming other edges.',
  edgeRouting:
    "Default edge anchor geometry (`'handles'` anchors to ports; `'floating'` routes dynamically to node perimeters).",
};

const PROPERTY_TYPE_OVERRIDES = {
  nodes: 'LitFlowNode[]',
  edges: 'EdgeBase[]',
  fitViewMinZoom: 'number | undefined',
  isValidConnection: 'IsValidConnection | undefined',
  viewportInsets: 'ViewportInsets | undefined',
};

const PROPERTY_DEFAULT_OVERRIDES = {
  nodes: '[]',
  edges: '[]',
  nodeTypes:
    "{default: 'lit-node', input: 'lit-node', output: 'lit-node', group: 'lit-group-node'}",
  translateExtent: 'infiniteExtent',
  nodeExtent: 'infiniteExtent',
  panOnScrollMode: "'free'",
  fitViewMinZoom: 'minZoom',
};

const METHOD_GROUPS = [
  {
    title: 'Graph Queries',
    names: [
      'getNodes',
      'getNode',
      'getEdges',
      'getEdge',
      'getNodesBounds',
      'getIntersectingNodes',
      'getNodeConnections',
    ],
  },
  {
    title: 'Graph Mutations & Serialization',
    names: [
      'setNodes',
      'setEdges',
      'addNodes',
      'addEdges',
      'updateNode',
      'updateNodeData',
      'updateEdge',
      'updateEdgeData',
      'deleteElements',
      'addNodeFromPalette',
      'toObject',
      'fromObject',
      'fromObjectValidated',
    ],
  },
  {
    title: 'Viewport, Camera & Coordinates',
    names: [
      'getViewport',
      'setViewport',
      'getZoom',
      'zoomIn',
      'zoomOut',
      'zoomTo',
      'setCenter',
      'fitBounds',
      'fitView',
      'screenToFlowPosition',
      'flowToScreenPosition',
      'project',
    ],
  },
  {
    title: 'Subgraph Isolation, Emphasis & Groups',
    names: [
      'focusSubgraph',
      'clearEmphasis',
      'isolateSubgraph',
      'clearIsolation',
      'toggleGroup',
      'expandAllGroups',
      'collapseAllGroups',
    ],
  },
  {
    title: 'History',
    names: ['undo', 'redo'],
  },
];

const METHOD_DESCRIPTIONS = {
  getNodes: 'Returns all current nodes (`NodeBase[]`).',
  getNode: 'Returns a single node by ID, or `undefined`.',
  getEdges: 'Returns all current edges (`EdgeBase[]`).',
  getEdge: 'Returns a single edge by ID, or `undefined`.',
  getNodesBounds:
    'Computes the bounding `Rect` enclosing the given nodes or node IDs.',
  getIntersectingNodes:
    'Returns nodes overlapping the target node or rectangle (`partially` defaults to `true`).',
  getNodeConnections:
    "Returns `NodeConnection[]` matching the optional node ID, handle type (`'source' | 'target'`), and handle ID.",
  setNodes: 'Replaces the nodes array directly or via a functional updater.',
  setEdges: 'Replaces the edges array directly or via a functional updater.',
  addNodes: 'Appends one or more nodes and emits `nodes-change` and `change`.',
  addEdges: 'Appends one or more edges and emits `edges-change` and `change`.',
  updateNode:
    'Merges or replaces fields on a node by ID and emits `nodes-change` and `change`.',
  updateNodeData:
    'Merges or replaces `node.data` by ID and emits `nodes-change` and `change`.',
  updateEdge:
    'Merges or replaces fields on an edge by ID and emits `edges-change` and `change`.',
  updateEdgeData:
    'Merges or replaces `edge.data` by ID and emits `edges-change` and `change`.',
  deleteElements:
    'Deletes nodes and edges (cascading removal to connected edges) and emits `nodes-change`, `edges-change`, `selection-change`, `nodes-delete`, `edges-delete`, and `change`. Resolves to `{ deletedNodes, deletedEdges }`.',
  addNodeFromPalette:
    'Adds a new node of the given type near the visible canvas center (staggered to avoid stacking) as a single-pointer alternative to dragging from `<lit-sidebar>`.',
  toObject:
    'Serializes the current graph and camera into `{ nodes, edges, viewport }` (`LitFlowObject`).',
  fromObject:
    'Restores `nodes`, `edges`, and synchronized `viewport` from a snapshot. Pass `{ validate: true, validator: validateFlow }` (or import `@ghchinoy/litflow/validate`) for synchronous validation diagnostics.',
  fromObjectValidated:
    'Lazily imports `@ghchinoy/litflow/validate` and restores `nodes`, `edges`, and synchronized `viewport` from a snapshot with validation enabled.',
  getViewport: 'Returns the current viewport `{ x, y, zoom }`.',
  setViewport:
    'Synchronizes the viewport (`XYPanZoom`, internal transform, and DOM) with optional animation (`{ duration }`).',
  getZoom: 'Returns the current viewport zoom level.',
  zoomIn: 'Zooms in by a factor of `1.2` with optional animation.',
  zoomOut: 'Zooms out by a factor of `1 / 1.2` with optional animation.',
  zoomTo: 'Zooms to an exact zoom level clamped to `[minZoom, maxZoom]`.',
  setCenter:
    'Centers the viewport on flow coordinates `(x, y)` with optional `zoom` and `duration`.',
  fitBounds: 'Fits the viewport to enclose the flow-space rectangle `bounds`.',
  fitView:
    'Centers and zooms the viewport to fit all visible nodes (`FitViewOptions`: `{ padding?, duration?, minZoom?, maxZoom? }`).',
  screenToFlowPosition:
    'Converts client/viewport coordinates (e.g. `event.clientX`, `event.clientY`) to flow coordinates by subtracting the renderer bounding rect.',
  flowToScreenPosition:
    'Converts flow coordinates back to client/viewport coordinates.',
  project: 'Translates container-relative coordinates to canvas coordinates.',
  focusSubgraph:
    "Focuses a subgraph starting from `nodeId` using non-destructive dimming (`'dim'`, default) or hide isolation (`'hide'`).",
  clearEmphasis:
    'Clears declarative highlight/dim emphasis (`highlightedNodeIds` / `highlightedEdgeIds`) without mutating nodes, edges, or viewport.',
  isolateSubgraph:
    'Programmatically hides all nodes and edges not connected to the target ID.',
  clearIsolation:
    'Restores visibility to all nodes and edges hidden by subgraph isolation.',
  toggleGroup:
    'Collapses or expands a group node by ID, dispatching a cancelable `group-collapse` event and preserving expanded dimensions.',
  expandAllGroups: 'Expands all collapsed group nodes in the flow.',
  collapseAllGroups: 'Collapses all expanded group nodes in the flow.',
  undo: 'Restores the previous `{ nodes, edges }` history snapshot (`canUndo` reports availability).',
  redo: 'Reapplies the next undone history snapshot (`canRedo` reports availability).',
};

const EVENT_METADATA = {
  change: {
    detail: '{ nodes, edges }',
    description:
      'Fired globally whenever the graph structure or data changes (drag, connect, delete).',
  },
  'nodes-change': {
    detail: '{ changes: NodeChange[] }',
    description:
      'Incremental node change events compatible with `applyNodeChanges`.',
  },
  'edges-change': {
    detail: '{ changes: EdgeChange[] }',
    description:
      'Incremental edge change events compatible with `applyEdgeChanges`.',
  },
  'selection-change': {
    detail: '{ nodes, edges }',
    description:
      'Fired when the selection changes via click, keyboard, marquee, or delete.',
  },
  'nodes-delete': {
    detail: '{ nodes }',
    description:
      'Fired when nodes are deleted via Backspace/Delete or `deleteElements()`.',
  },
  'edges-delete': {
    detail: '{ edges }',
    description:
      'Fired when edges are deleted via Backspace/Delete or `deleteElements()` (including cascaded connected edges).',
  },
  connect: {
    detail: 'Connection',
    description: 'Fired when a valid new connection is made.',
  },
  'connect-start': {
    detail: '{ event, nodeId, handleId, handleType }',
    description:
      'Fired when a user begins dragging a new connection from a handle (or starts reconnecting an edge).',
  },
  'connect-end': {
    detail: '{ event, connectionState }',
    description:
      'Fired when a connection drag ends, whether completed or cancelled.',
  },
  'connect-invalid': {
    detail: 'Connection',
    description:
      'Fired when a connection attempt is rejected by `isValidConnection`.',
  },
  reconnect: {
    detail: '{ edge, oldEdge, connection, newEdge, handleType }',
    description:
      'Fired when an existing edge is successfully reconnected to a new handle.',
  },
  'reconnect-start': {
    detail: '{ event, edge, handleType }',
    description: 'Fired when a user begins dragging an edge reconnect anchor.',
  },
  'reconnect-end': {
    detail: '{ event, edge, handleType, connectionState }',
    description: 'Fired when an edge reconnection drag ends.',
  },
  'node-drop': {
    detail: '{ node, event }',
    description: 'Fired when a node is dropped onto the canvas.',
  },
  'node-resize-end': {
    detail: '{ nodeId, width, height }',
    description: 'Fired when interactive or keyboard node resizing completes.',
  },
  'node-click': {
    detail: 'NodePointerEventDetail ({ node, event })',
    description: 'Fired when a node is clicked.',
  },
  'node-dblclick': {
    detail: 'NodePointerEventDetail ({ node, event })',
    description: 'Fired when a node is double-clicked.',
  },
  'node-mouseenter': {
    detail: 'NodePointerEventDetail ({ node, event })',
    description: 'Fired when the pointer enters a node.',
  },
  'node-mouseleave': {
    detail: 'NodePointerEventDetail ({ node, event })',
    description: 'Fired when the pointer leaves a node.',
  },
  'node-contextmenu': {
    detail: 'NodePointerEventDetail ({ node, event })',
    description:
      'Cancelable event fired when the context menu is triggered on a node.',
  },
  'edge-click': {
    detail: 'EdgePointerEventDetail ({ edge, event })',
    description: 'Fired when an edge is clicked.',
  },
  'edge-dblclick': {
    detail: 'EdgePointerEventDetail ({ edge, event })',
    description: 'Fired when an edge is double-clicked.',
  },
  'edge-mouseenter': {
    detail: 'EdgePointerEventDetail ({ edge, event })',
    description: 'Fired when the pointer enters an edge.',
  },
  'edge-mouseleave': {
    detail: 'EdgePointerEventDetail ({ edge, event })',
    description: 'Fired when the pointer leaves an edge.',
  },
  'edge-contextmenu': {
    detail: 'EdgePointerEventDetail ({ edge, event })',
    description:
      'Cancelable event fired when the context menu is triggered on an edge.',
  },
  'pane-click': {
    detail: 'PanePointerEventDetail ({ event, position })',
    description:
      'Fired when the empty canvas pane is clicked (includes flow-space `position`).',
  },
  'pane-dblclick': {
    detail: 'PanePointerEventDetail ({ event, position })',
    description:
      'Fired when the empty canvas pane is double-clicked (includes flow-space `position`).',
  },
  'pane-contextmenu': {
    detail: 'PanePointerEventDetail ({ event, position })',
    description:
      'Cancelable event fired when the context menu is triggered on the canvas pane.',
  },
  'group-collapse': {
    detail: 'GroupCollapseEventDetail ({ id, collapsed })',
    description:
      'Cancelable event fired when a group node is collapsed or expanded.',
  },
  'layout-complete': {
    detail: '{ strategy, direction? }',
    description:
      'Fired after the automatic layout engine finishes repositioning nodes.',
  },
  'flow-error': {
    detail: 'FlowErrorDetail ({ id, message, context? })',
    description:
      'Deduplicated, cancelable runtime diagnostic event from `FlowDiagnostics` (call `event.preventDefault()` to suppress `console.warn`).',
  },
  'palette-add-node': {
    detail: '{ type }',
    description:
      'Fired by `<lit-sidebar>` when a palette item button is activated (click or keyboard).',
  },
  'handle-activate': {
    detail: '{ handleId, nodeId, type, handleDomNode }',
    description:
      'Fired by `<lit-handle>` on click/tap or `Enter`/`Space` for single-pointer/keyboard two-step connections.',
  },
};

const EVENT_ORDER = Object.keys(EVENT_METADATA);

// Companion events from child elements historically documented in the main Events table
const COMPANION_EVENTS = [
  {name: 'palette-add-node', source: 'src/lit-sidebar.ts'},
  {name: 'handle-activate', source: 'src/lit-handle.ts'},
];

function escapeMarkdownCell(text) {
  return String(text).replace(/\|/g, '\\|');
}

function collapseWhitespace(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

function getJsDocSummary(node) {
  const docs = node.jsDoc;
  if (!Array.isArray(docs) || docs.length === 0) return '';
  for (const doc of docs) {
    if (typeof doc.comment === 'string' && doc.comment.trim()) {
      return collapseWhitespace(doc.comment);
    }
    if (Array.isArray(doc.comment)) {
      const joined = doc.comment
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('');
      if (joined.trim()) {
        return collapseWhitespace(joined);
      }
    }
  }
  return '';
}

function hasInternalTag(node) {
  const tags = ts.getJSDocTags(node);
  return tags.some((tag) => tag.tagName.text === 'internal');
}

function parsePropertyDecorator(dec, sf) {
  if (!ts.isCallExpression(dec.expression)) return null;
  if (dec.expression.expression.getText(sf) !== 'property') return null;

  let attribute = undefined;
  let litType = null;

  const arg = dec.expression.arguments[0];
  if (arg && ts.isObjectLiteralExpression(arg)) {
    for (const prop of arg.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const key = ts.isIdentifier(prop.name)
        ? prop.name.text
        : ts.isStringLiteral(prop.name)
          ? prop.name.text
          : null;
      if (key === 'attribute') {
        if (prop.initializer.kind === ts.SyntaxKind.FalseKeyword) {
          attribute = false;
        } else if (ts.isStringLiteral(prop.initializer)) {
          attribute = prop.initializer.text;
        }
      } else if (key === 'type' && ts.isIdentifier(prop.initializer)) {
        litType = prop.initializer.text;
      }
    }
  }

  return {attribute, litType};
}

function inferTypeFromLitOrInit(litType, initText) {
  if (litType === 'Boolean') return 'boolean';
  if (litType === 'Number') return 'number';
  if (litType === 'String') return 'string';
  if (litType === 'Array') return 'unknown[]';
  if (litType === 'Object') return 'Record<string, unknown>';
  if (initText === 'true' || initText === 'false') return 'boolean';
  if (initText && /^-?\d+(\.\d+)?$/.test(initText)) return 'number';
  if (initText && /^['"`]/.test(initText)) return 'string';
  return 'unknown';
}

function extractStringLiteralsFromTypeNode(typeNode) {
  const literals = [];
  function walk(node) {
    if (!node) return;
    if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) {
      literals.push(node.literal.text);
    } else if (ts.isUnionTypeNode(node)) {
      for (const member of node.types) {
        walk(member);
      }
    }
  }
  walk(typeNode);
  return literals;
}

function extractEventsFromSourceFile(sf, fileName) {
  const events = new Set();

  // Map method/function parameter string-literal unions so `new CustomEvent(param, ...)` resolves cleanly
  function visit(node, paramLiterals = new Map()) {
    let nextParamLiterals = paramLiterals;
    if (
      ts.isMethodDeclaration(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isArrowFunction(node)
    ) {
      nextParamLiterals = new Map(paramLiterals);
      for (const param of node.parameters) {
        if (ts.isIdentifier(param.name) && param.type) {
          const lits = extractStringLiteralsFromTypeNode(param.type);
          if (lits.length > 0) {
            nextParamLiterals.set(param.name.text, lits);
          }
        }
      }
    }

    if (
      ts.isNewExpression(node) &&
      node.expression.getText(sf) === 'CustomEvent' &&
      node.arguments &&
      node.arguments.length > 0
    ) {
      const arg0 = node.arguments[0];
      if (
        ts.isStringLiteral(arg0) ||
        ts.isNoSubstitutionTemplateLiteral(arg0)
      ) {
        events.add(arg0.text);
      } else if (ts.isIdentifier(arg0)) {
        const resolved = nextParamLiterals.get(arg0.text);
        if (resolved) {
          for (const ev of resolved) {
            events.add(ev);
          }
        }
      }
    }

    ts.forEachChild(node, (child) => visit(child, nextParamLiterals));
  }

  visit(sf);
  return [...events].sort().map((name) => ({name, source: `src/${fileName}`}));
}

export function extractApiMetadata(srcDir = path.resolve('src')) {
  const files = fs
    .readdirSync(srcDir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .sort();

  const customElements = [];
  const properties = [];
  const methods = [];
  const eventsMap = new Map();

  for (const file of files) {
    const fullPath = path.join(srcDir, file);
    const content = fs.readFileSync(fullPath, 'utf8');
    const sf = ts.createSourceFile(
      fullPath,
      content,
      ts.ScriptTarget.Latest,
      true,
    );

    if (file === 'lit-flow.ts' || file === 'diagnostics.ts') {
      for (const ev of extractEventsFromSourceFile(sf, file)) {
        if (!eventsMap.has(ev.name)) {
          eventsMap.set(ev.name, ev);
        }
      }
    }

    function visit(node) {
      if (ts.isClassDeclaration(node) && node.name) {
        const classDecs = ts.getDecorators(node) || [];
        for (const dec of classDecs) {
          if (
            ts.isCallExpression(dec.expression) &&
            dec.expression.expression.getText(sf) === 'customElement'
          ) {
            const arg = dec.expression.arguments[0];
            if (arg && ts.isStringLiteral(arg)) {
              customElements.push({
                tag: arg.text,
                className: node.name.text,
                file: `src/${file}`,
                description:
                  CUSTOM_ELEMENT_DESCRIPTIONS[arg.text] ||
                  getJsDocSummary(node) ||
                  `Custom element \`<${arg.text}>\`.`,
              });
            }
          }
        }

        if (file === 'lit-flow.ts' && node.name.text === 'LitFlow') {
          for (const member of node.members) {
            const mods = ts.getModifiers(member) || [];
            const isPrivate = mods.some(
              (m) =>
                m.kind === ts.SyntaxKind.PrivateKeyword ||
                m.kind === ts.SyntaxKind.ProtectedKeyword,
            );
            const isStatic = mods.some(
              (m) => m.kind === ts.SyntaxKind.StaticKeyword,
            );
            const name =
              member.name && ts.isIdentifier(member.name)
                ? member.name.text
                : null;
            if (!name || isPrivate || isStatic || hasInternalTag(member)) {
              continue;
            }

            const memberDecs = ts.getDecorators(member) || [];
            const propInfo = memberDecs
              .map((d) => parsePropertyDecorator(d, sf))
              .find(Boolean);

            if (propInfo) {
              const rawInit =
                ts.isPropertyDeclaration(member) && member.initializer
                  ? collapseWhitespace(member.initializer.getText(sf))
                  : null;
              const rawType =
                ts.isPropertyDeclaration(member) && member.type
                  ? collapseWhitespace(member.type.getText(sf))
                  : ts.isSetAccessorDeclaration(member) &&
                      member.parameters[0]?.type
                    ? collapseWhitespace(member.parameters[0].type.getText(sf))
                    : null;

              const type =
                PROPERTY_TYPE_OVERRIDES[name] ||
                rawType ||
                inferTypeFromLitOrInit(propInfo.litType, rawInit);

              const defaultValue =
                PROPERTY_DEFAULT_OVERRIDES[name] ??
                (rawInit !== null ? rawInit : 'undefined');

              // For Object/Array properties without an explicit attribute string, Lit documents them as JS-only (`-`)
              let attributeDisplay = '-';
              if (typeof propInfo.attribute === 'string') {
                attributeDisplay = propInfo.attribute;
              } else if (
                propInfo.attribute !== false &&
                propInfo.litType !== 'Object' &&
                propInfo.litType !== 'Array'
              ) {
                attributeDisplay = name.toLowerCase();
              }

              properties.push({
                name,
                attribute: attributeDisplay,
                type,
                defaultValue,
                description:
                  PROPERTY_DESCRIPTIONS[name] ||
                  getJsDocSummary(member) ||
                  `\`<lit-flow>\` property \`${name}\`.`,
              });
            } else if (
              ts.isMethodDeclaration(member) &&
              !name.startsWith('_') &&
              !LIFECYCLE_METHODS.has(name)
            ) {
              const params = member.parameters
                .map((p) => collapseWhitespace(p.getText(sf)))
                .join(', ');
              methods.push({
                name,
                arguments: params ? `(${params})` : '-',
                description:
                  METHOD_DESCRIPTIONS[name] ||
                  getJsDocSummary(member) ||
                  `\`<lit-flow>\` method \`${name}()\`.`,
              });
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    }

    visit(sf);
  }

  // Verify companion events exist in their source files before adding
  for (const companion of COMPANION_EVENTS) {
    const filePath = path.join(srcDir, path.basename(companion.source));
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      if (
        content.includes(`'${companion.name}'`) ||
        content.includes(`"${companion.name}"`)
      ) {
        if (!eventsMap.has(companion.name)) {
          eventsMap.set(companion.name, companion);
        }
      }
    }
  }

  // Deterministic ordering
  customElements.sort((a, b) => a.tag.localeCompare(b.tag));

  // Place `nodes` and `edges` first in properties table, preserve source order for the rest
  const priorityProps = ['nodes', 'edges'];
  const orderedProperties = [
    ...priorityProps
      .map((n) => properties.find((p) => p.name === n))
      .filter(Boolean),
    ...properties.filter((p) => !priorityProps.includes(p.name)),
  ];

  // Order events by curated order first, then alphabetically for any newly added events
  const orderedEvents = [...eventsMap.values()]
    .sort((a, b) => {
      const idxA = EVENT_ORDER.indexOf(a.name);
      const idxB = EVENT_ORDER.indexOf(b.name);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.name.localeCompare(b.name);
    })
    .map((ev) => ({
      ...ev,
      detail: EVENT_METADATA[ev.name]?.detail || 'unknown',
      description:
        EVENT_METADATA[ev.name]?.description ||
        `Custom event \`${ev.name}\` dispatched from \`${ev.source}\`.`,
    }));

  return {
    customElements,
    properties: orderedProperties,
    methods,
    events: orderedEvents,
  };
}

function renderCustomElementsSection(customElements) {
  const lines = [
    '| Element | Class | Source | Description |',
    '|---------|-------|--------|-------------|',
  ];
  for (const el of customElements) {
    lines.push(
      `| \`<${el.tag}>\` | \`${el.className}\` | \`${el.file}\` | ${escapeMarkdownCell(el.description)} |`,
    );
  }
  return lines.join('\n');
}

function renderPropertiesSection(properties) {
  const lines = [
    '| Property | Attribute | Type | Default | Description |',
    '|----------|-----------|------|---------|-------------|',
  ];
  for (const prop of properties) {
    const attrCell = prop.attribute === '-' ? '-' : `\`${prop.attribute}\``;
    lines.push(
      `| \`${prop.name}\` | ${attrCell} | \`${escapeMarkdownCell(prop.type)}\` | \`${escapeMarkdownCell(prop.defaultValue)}\` | ${escapeMarkdownCell(prop.description)} |`,
    );
  }
  return lines.join('\n');
}

function renderMethodsSection(methods) {
  const methodByName = new Map(methods.map((m) => [m.name, m]));
  const assigned = new Set();
  const sections = [];

  for (const group of METHOD_GROUPS) {
    const groupMethods = [];
    for (const name of group.names) {
      const m = methodByName.get(name);
      if (m) {
        groupMethods.push(m);
        assigned.add(name);
      }
    }
    if (groupMethods.length > 0) {
      sections.push({title: group.title, methods: groupMethods});
    }
  }

  const remaining = methods
    .filter((m) => !assigned.has(m.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (remaining.length > 0) {
    sections.push({title: 'Other Methods', methods: remaining});
  }

  const blocks = [];
  for (const section of sections) {
    const lines = [
      `### ${section.title}`,
      '',
      '| Method | Arguments | Description |',
      '|--------|-----------|-------------|',
    ];
    for (const m of section.methods) {
      const argsCell =
        m.arguments === '-' ? '-' : `\`${escapeMarkdownCell(m.arguments)}\``;
      lines.push(
        `| \`${m.name}\` | ${argsCell} | ${escapeMarkdownCell(m.description)} |`,
      );
    }
    blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n');
}

function renderEventsSection(events) {
  const lines = [
    '| Event | Detail | Description |',
    '|-------|--------|-------------|',
  ];
  for (const ev of events) {
    lines.push(
      `| \`${ev.name}\` | \`${escapeMarkdownCell(ev.detail)}\` | ${escapeMarkdownCell(ev.description)} |`,
    );
  }
  return lines.join('\n');
}

function replaceBoundedSection(
  markdown,
  marker,
  generatedContent,
  sectionName,
) {
  const startIdx = markdown.indexOf(marker.start);
  const endIdx = markdown.indexOf(marker.end);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `Missing or malformed marker pair for ${sectionName}: expected "${marker.start}" and "${marker.end}".`,
    );
  }
  const before = markdown.slice(0, startIdx + marker.start.length);
  const after = markdown.slice(endIdx);
  return `${before}\n${generatedContent}\n${after}`;
}

export function renderApiReference(existingMarkdown, metadata) {
  let updated = existingMarkdown;
  updated = replaceBoundedSection(
    updated,
    MARKERS.customElements,
    renderCustomElementsSection(metadata.customElements),
    'customElements',
  );
  updated = replaceBoundedSection(
    updated,
    MARKERS.properties,
    renderPropertiesSection(metadata.properties),
    'properties',
  );
  updated = replaceBoundedSection(
    updated,
    MARKERS.methods,
    renderMethodsSection(metadata.methods),
    'methods',
  );
  updated = replaceBoundedSection(
    updated,
    MARKERS.events,
    renderEventsSection(metadata.events),
    'events',
  );
  return updated;
}

export function syncApiReference({
  srcDir = path.resolve('src'),
  referencePath = path.resolve('docs/src/reference/index.md'),
  check = false,
} = {}) {
  const metadata = extractApiMetadata(srcDir);
  const current = fs.readFileSync(referencePath, 'utf8');
  const next = renderApiReference(current, metadata);
  const changed = current !== next;

  if (!check && changed) {
    fs.writeFileSync(referencePath, next, 'utf8');
  }

  return {
    ok: !changed,
    changed,
    metadata,
    current,
    next,
  };
}

function formatDiffSummary(current, next) {
  const currentLines = current.split('\n');
  const nextLines = next.split('\n');
  const maxLen = Math.max(currentLines.length, nextLines.length);
  const diffs = [];
  for (let i = 0; i < maxLen; i++) {
    if (currentLines[i] !== nextLines[i]) {
      diffs.push(
        `Line ${i + 1}:\n  - ${currentLines[i] ?? '<EOF>'}\n  + ${nextLines[i] ?? '<EOF>'}`,
      );
      if (diffs.length >= 12) {
        diffs.push('... (additional differences truncated)');
        break;
      }
    }
  }
  return diffs.join('\n');
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const check = process.argv.includes('--check');
  try {
    const result = syncApiReference({check});
    const {customElements, properties, methods, events} = result.metadata;
    const summary = `${customElements.length} custom elements, ${properties.length} <lit-flow> properties, ${methods.length} public methods, ${events.length} events`;

    if (check) {
      if (!result.ok) {
        console.error(
          `❌ API reference drift detected in docs/src/reference/index.md (${summary}).`,
        );
        console.error(formatDiffSummary(result.current, result.next));
        console.error(
          '\nRun `pnpm run docs:api:generate` to synchronize docs/src/reference/index.md with src/.',
        );
        process.exit(1);
      }
      console.log(`✅ API reference is in sync with src/ (${summary}).`);
    } else if (result.changed) {
      console.log(`✅ Updated docs/src/reference/index.md (${summary}).`);
    } else {
      console.log(
        `✅ docs/src/reference/index.md is already up to date (${summary}).`,
      );
    }
  } catch (err) {
    console.error(`❌ Failed to process API reference: ${err.message}`);
    process.exit(1);
  }
}
