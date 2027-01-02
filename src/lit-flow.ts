import {
  css,
  nothing,
  render as litRender,
  svg,
  type SVGTemplateResult,
  type TemplateResult,
} from 'lit';
import {html, unsafeStatic} from 'lit/static-html.js';
import {styleMap, type StyleInfo} from 'lit/directives/style-map.js';
import {repeat} from 'lit/directives/repeat.js';
import {createRef, ref} from 'lit/directives/ref.js';
import {customElement, property, query, state} from 'lit/decorators.js';
import {Signal} from '@lit-labs/signals';
import {
  XYPanZoom,
  XYDrag,
  XYHandle,
  ConnectionMode,
  PanOnScrollMode,
  Position,
  type PanZoomInstance,
  type XYDragInstance,
  type Viewport,
  type Transform,
  type ConnectionInProgress,
  type NodeBase,
  type InternalNodeBase,
  type EdgeBase,
  type Connection,
  type Rect,
  type XYPosition,
  type NodeConnection,
  type ViewportHelperFunctionOptions,
  type SetCenterOptions,
  type FitBoundsOptions,
  type FinalConnectionState,
  type Align,
  type HandleType,
  type IsValidConnection,
  type XYResizerChange,
  type XYResizerChildChange,
  adoptUserNodes,
  updateAbsolutePositions,
  clampPosition,
  clampPositionToParent,
  getNodeDimensions,
  getNodePositionWithOrigin,
  getNodesBounds as getSystemNodesBounds,
  getNodeToolbarTransform,
  getViewportForBounds,
  getOverlappingArea,
  infiniteExtent,
  isRectFullyOverlapped,
  isRectObject,
  nodeToRect,
  isCoordinateExtent,
  type CoordinateExtent,
  getHandlePosition,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  pointToRendererPoint,
  rendererPointToPoint,
  snapPosition,
} from '@xyflow/system';
import {SignalLitElement} from './signal-lit-element';
import type {LitMinimap} from './lit-minimap';
import type {LitNodeToolbar} from './lit-node-toolbar';
import {
  NodeToolbarFocusController,
  type FocusableElement,
} from './controllers/node-toolbar-focus-controller';
import './lit-background';
import type {LitBackground} from './lit-background';
import './lit-panel';
import type {PanelPosition} from './lit-panel';
import {createInitialState, type FlowState} from './store';
import {
  applyNodeChanges,
  applyEdgeChanges,
  type NodeChange,
  type EdgeChange,
} from './changes';
import {m3Tokens} from './theme';
import {FlowDiagnostics} from './diagnostics';
import {
  ALLOWED_EDGE_STYLE_PROPS,
  ALLOWED_NODE_STYLE_PROPS,
  BUILT_IN_EDGE_TYPES,
  BUILT_IN_MARKER_TYPES,
  CUSTOM_ELEMENT_TAG_RE,
  DEFAULT_NODE_TYPES,
  PX_NUMERIC_STYLE_PROPS,
  SAFE_CLASS_TOKEN_RE,
  UNSAFE_PROP_KEYS,
  isSafeCssValue,
  type GroupSize,
  type LitFlowNode,
  type LitFlowObject,
} from './flow-contract';
import {
  validateFlow,
  type FlowValidationResult,
  type ValidateFlowOptions,
} from './validate';
import {
  getRegisteredFlowValidator,
  type FlowValidator,
} from './validator-registry';
export type {
  GroupSize,
  LitFlowEdge,
  LitFlowNode,
  LitFlowObject,
  ParentPadding,
} from './flow-contract';
import './lit-node';
import type {NodeDataChangeEventDetail} from './lit-custom-node';
import './lit-group-node';
import {
  renderBaseEdge,
  type EdgeLabelDescriptor,
  type EdgeProps,
  type EdgeRenderResult,
  type EdgeTypeEntry,
  type EdgeTypes,
} from './base-edge';
import {getFloatingEdgeParams, type EdgeRoutingMode} from './floating-edges';
import {
  SpatialGrid,
  getNodeBoundingRect,
  getViewportRect,
  rectsIntersect,
} from './spatial-grid';
import type {LitControls} from './lit-controls';
import type {
  LayoutAdapterMap,
  LayoutNodeUpdate,
  LayoutOptions,
  LayoutResult,
} from './layout';
import type dagreType from 'dagre';
import type * as d3ForceType from 'd3-force';
import type * as d3HierarchyType from 'd3-hierarchy';

export {PanOnScrollMode, type CoordinateExtent} from '@xyflow/system';

let cachedDagre: typeof dagreType | null = null;
let dagreLoadPromise: Promise<typeof dagreType> | null = null;

async function loadDagre(): Promise<typeof dagreType> {
  if (cachedDagre) return cachedDagre;
  if (!dagreLoadPromise) {
    dagreLoadPromise = import('dagre').then((mod) => {
      cachedDagre =
        (mod as unknown as {default?: typeof dagreType}).default ??
        (mod as unknown as typeof dagreType);
      return cachedDagre;
    });
  }
  return dagreLoadPromise;
}

let cachedD3Force: typeof d3ForceType | null = null;
let d3ForceLoadPromise: Promise<typeof d3ForceType> | null = null;

async function loadD3Force(): Promise<typeof d3ForceType> {
  if (cachedD3Force) return cachedD3Force;
  if (!d3ForceLoadPromise) {
    d3ForceLoadPromise = import('d3-force')
      .then((mod) => {
        cachedD3Force = mod;
        return cachedD3Force;
      })
      .catch((err) => {
        d3ForceLoadPromise = null;
        throw err;
      });
  }
  return d3ForceLoadPromise;
}

let cachedD3Hierarchy: typeof d3HierarchyType | null = null;
let d3HierarchyLoadPromise: Promise<typeof d3HierarchyType> | null = null;

async function loadD3Hierarchy(): Promise<typeof d3HierarchyType> {
  if (cachedD3Hierarchy) return cachedD3Hierarchy;
  if (!d3HierarchyLoadPromise) {
    d3HierarchyLoadPromise = import('d3-hierarchy')
      .then((mod) => {
        cachedD3Hierarchy = mod;
        return cachedD3Hierarchy;
      })
      .catch((err) => {
        d3HierarchyLoadPromise = null;
        throw err;
      });
  }
  return d3HierarchyLoadPromise;
}

function isTemplateResult(value: unknown): value is TemplateResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    '_$litType$' in (value as Record<string, unknown>)
  );
}

const PARALLEL_EDGE_SPACING = 44;
const SELF_LOOP_BASE_RADIUS = 44;
const SELF_LOOP_RADIUS_STEP = 34;

function hashMarkerColor(color: string): string {
  let hash = 2166136261;
  for (let i = 0; i < color.length; i++) {
    hash ^= color.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

const boolConverter = {
  fromAttribute: (value: string | null) => value !== 'false' && value !== null,
  toAttribute: (value: boolean) => (value ? '' : null),
};

interface LayoutNode extends NodeBase {
  position: {x: number; y: number};
}

export interface FitViewOptions {
  padding?: number;
  duration?: number;
  minZoom?: number;
  maxZoom?: number;
}

export interface FromObjectOptions {
  /**
   * When `true` or a `ValidateFlowOptions` object, validates the snapshot
   * synchronously with `options.validator`, a validator registered via
   * `registerFlowValidator()`, or the built-in `validateFlow()` fallback, and
   * emits structured diagnostics through `FlowDiagnostics`.
   * Defaults to `false` for backward compatibility.
   */
  validate?: boolean | ValidateFlowOptions;
  /**
   * Optional flow validator function (e.g. `validateFlow` from
   * `@ghchinoy/litflow/validate`) used synchronously when `validate` is truthy.
   */
  validator?: FlowValidator;
}

export interface NodePointerEventDetail<NodeType extends NodeBase = NodeBase> {
  node: NodeType;
  event: MouseEvent;
}

export interface EdgePointerEventDetail<EdgeType extends EdgeBase = EdgeBase> {
  edge: EdgeType;
  event: MouseEvent;
}

export interface PanePointerEventDetail {
  event: MouseEvent;
  position: XYPosition;
}

export interface ViewportInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export interface DeleteElementsOptions {
  restoreFocus?: boolean;
}

interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface GroupCollapseEventDetail {
  id: string;
  collapsed: boolean;
}

export const DEFAULT_COLLAPSED_GROUP_SIZE: Readonly<GroupSize> = {
  width: 180,
  height: 80,
};

const DEFAULT_PARENT_PADDING = {
  top: 44,
  right: 20,
  bottom: 20,
  left: 20,
};

export type FocusMode = 'dim' | 'hide';

export type EmphasisState = 'highlighted' | 'dimmed';

export interface FocusSubgraphOptions {
  mode?: FocusMode;
  fitView?: boolean;
}
/**
 * Root interactive node-graph canvas component integrating `@xyflow/system` pan/zoom, dragging, edge routing, auto-layout engines, marquee selection, undo/redo history, and accessibility.
 *
 * @fires {CustomEvent<{nodes: LitFlowNode[], edges: EdgeBase[]}>} change - Dispatched whenever graph nodes or edges mutate.
 * @fires {CustomEvent<{nodes: LitFlowNode[], edges: EdgeBase[]}>} selection-change - Dispatched when the selected set of nodes or edges changes.
 * @fires {CustomEvent<{changes: NodeChange[]}>} nodes-change - Dispatched with incremental node change records (`position`, `select`, `remove`, `dimensions`, etc.).
 * @fires {CustomEvent<{changes: EdgeChange[]}>} edges-change - Dispatched with incremental edge change records (`add`, `select`, `remove`, etc.).
 * @fires {CustomEvent<{nodes: LitFlowNode[]}>} nodes-delete - Dispatched after one or more nodes are deleted from the graph.
 * @fires {CustomEvent<{edges: EdgeBase[]}>} edges-delete - Dispatched after one or more edges are deleted from the graph.
 * @fires {CustomEvent<GroupCollapseEventDetail>} group-collapse - Cancelable event dispatched before toggling a group node's collapsed state.
 * @fires {CustomEvent<{strategy: string, direction: 'LR' | 'TB'}>} layout-complete - Dispatched when an automatic layout pass finishes.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, nodeId: string | null, handleId: string | null, handleType: 'source' | 'target' | null}>} connect-start - Dispatched when starting to drag a new connection from a handle.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, connectionState: FinalConnectionState}>} connect-end - Dispatched when a connection drag ends.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, edge: EdgeBase, handleType: 'source' | 'target'}>} reconnect-start - Dispatched when starting to drag an existing edge endpoint to reconnect it.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, edge: EdgeBase, handleType: 'source' | 'target', connectionState: FinalConnectionState}>} reconnect-end - Dispatched when an edge reconnection drag ends.
 * @fires {CustomEvent<Connection>} connect-invalid - Dispatched when a proposed connection is rejected by `isValidConnection`.
 * @fires {CustomEvent<Connection>} connect - Dispatched when a valid new connection between two handles is completed.
 * @fires {CustomEvent<{edge: EdgeBase, oldEdge: EdgeBase, connection: Connection, newEdge: EdgeBase, handleType: 'source' | 'target'}>} reconnect - Dispatched when an existing edge is reconnected to a new handle.
 * @fires {CustomEvent<{nodeId: string, width: number, height: number}>} node-resize-start - Dispatched when pointer resizing of a node begins.
 * @fires {CustomEvent<{nodeId: string, width: number, height: number}>} node-resize-end - Dispatched when pointer or keyboard resizing of a node finishes.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, node: NodeBase, nodes: NodeBase[]}>} node-drag-start - Dispatched when dragging one or more nodes begins.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, node: NodeBase, nodes: NodeBase[]}>} node-drag-stop - Dispatched when dragging one or more nodes ends.
 * @fires {CustomEvent<{node: NodeBase, event?: DragEvent}>} node-drop - Dispatched when a new node is dropped onto the canvas from a palette or added programmatically.
 * @fires {CustomEvent<NodePointerEventDetail>} node-click - Dispatched when a node is clicked.
 * @fires {CustomEvent<NodePointerEventDetail>} node-dblclick - Dispatched when a node is double-clicked.
 * @fires {CustomEvent<NodePointerEventDetail>} node-mouseenter - Dispatched when the pointer enters a node.
 * @fires {CustomEvent<NodePointerEventDetail>} node-mouseleave - Dispatched when the pointer leaves a node.
 * @fires {CustomEvent<NodePointerEventDetail>} node-contextmenu - Cancelable event dispatched when a node context menu is requested.
 * @fires {CustomEvent<EdgePointerEventDetail>} edge-click - Dispatched when an edge is clicked.
 * @fires {CustomEvent<EdgePointerEventDetail>} edge-dblclick - Dispatched when an edge is double-clicked.
 * @fires {CustomEvent<EdgePointerEventDetail>} edge-mouseenter - Dispatched when the pointer enters an edge.
 * @fires {CustomEvent<EdgePointerEventDetail>} edge-mouseleave - Dispatched when the pointer leaves an edge.
 * @fires {CustomEvent<EdgePointerEventDetail>} edge-contextmenu - Cancelable event dispatched when an edge context menu is requested.
 * @fires {CustomEvent<PanePointerEventDetail>} pane-click - Dispatched when the empty canvas pane is clicked.
 * @fires {CustomEvent<PanePointerEventDetail>} pane-dblclick - Dispatched when the empty canvas pane is double-clicked.
 * @fires {CustomEvent<PanePointerEventDetail>} pane-contextmenu - Cancelable event dispatched when the canvas pane context menu is requested.
 * @slot - Declarative `<lit-node>` children discovered automatically on mount when `nodes` is empty.
 * @slot background - Custom `<lit-background>` element replacing the default grid background layer.
 * @slot panel - Floating `<lit-panel>` overlay elements anchored above the canvas.
 * @csspart edge - Rendered SVG `<path>` element for each graph edge.
 * @csspart edge-label - Positioned HTML container element for each edge label.
 * @cssprop [--lit-flow-bg] - Background color of the flow canvas.
 * @cssprop [--lit-flow-grid-dot-color] - Default color of the background grid pattern.
 * @cssprop [--lit-flow-node-bg] - Surface background color of nodes.
 * @cssprop [--lit-flow-node-border] - Default border color of nodes.
 * @cssprop [--lit-flow-node-selected-border] - Border color of selected nodes.
 * @cssprop [--lit-flow-node-text] - Primary text color inside nodes.
 * @cssprop [--lit-flow-node-input-accent] - Accent border color for `input` nodes.
 * @cssprop [--lit-flow-node-output-accent] - Accent border color for `output` nodes.
 * @cssprop [--lit-flow-node-padding=12px] - Inner padding of default nodes.
 * @cssprop [--lit-flow-node-radius] - Border radius of nodes.
 * @cssprop [--lit-flow-node-shadow] - Elevation box shadow of default nodes.
 * @cssprop [--lit-flow-node-selected-shadow] - Elevation box shadow of selected nodes.
 * @cssprop [--lit-flow-handle-source] - Color of source (output) connection handles.
 * @cssprop [--lit-flow-handle-target] - Color of target (input) connection handles.
 * @cssprop [--lit-flow-handle-outline] - Outline ring color around connection handles.
 * @cssprop [--lit-flow-edge-stroke] - Default stroke color of graph edges.
 * @cssprop [--lit-flow-edge-hover-stroke] - Stroke color of graph edges on pointer hover.
 * @cssprop [--lit-flow-edge-selected-stroke] - Stroke color of selected graph edges.
 * @cssprop [--lit-flow-edge-label-bg] - Background color of edge label pills.
 * @cssprop [--lit-flow-edge-label-text] - Text color of edge label pills.
 * @cssprop [--lit-flow-edge-label-border] - Border color of edge label pills.
 * @cssprop [--lit-flow-connection-valid] - Accent color for valid connection feedback.
 * @cssprop [--lit-flow-status-success-text] - Text color for success status indicators.
 * @cssprop [--lit-flow-dim-opacity=0.25] - Opacity applied to dimmed nodes and edges during focus/highlighting.
 * @cssprop [--lit-flow-highlight-border] - Border color for highlighted nodes.
 * @cssprop [--lit-flow-highlight-edge-stroke] - Stroke color for highlighted edges.
 * @cssprop [--lit-flow-highlight-edge-width=3] - Stroke width for highlighted edges.
 * @cssprop [--lit-flow-controls-bg] - Background color of `<lit-controls>`.
 * @cssprop [--lit-flow-controls-border] - Border color of `<lit-controls>`.
 * @cssprop [--lit-flow-controls-button-text] - Icon/text color of `<lit-controls>` buttons.
 * @cssprop [--lit-flow-controls-button-hover-bg] - Hover background color of `<lit-controls>` buttons.
 * @cssprop [--lit-flow-controls-button-hover-text] - Hover icon/text color of `<lit-controls>` buttons.
 * @cssprop [--lit-flow-minimap-bg] - Background color of `<lit-minimap>`.
 * @cssprop [--lit-flow-minimap-border] - Border color of `<lit-minimap>`.
 * @cssprop [--lit-flow-minimap-node-fill] - Fill color of node rectangles in `<lit-minimap>`.
 * @cssprop [--lit-flow-minimap-node-stroke] - Stroke color of node rectangles in `<lit-minimap>`.
 * @cssprop [--lit-flow-minimap-mask] - Mask fill color outside the viewport in `<lit-minimap>`.
 * @cssprop [--lit-flow-minimap-viewport-stroke] - Viewport outline stroke color in `<lit-minimap>`.
 * @cssprop [--lit-flow-toolbar-bg] - Background color of `<lit-node-toolbar>`.
 * @cssprop [--lit-flow-toolbar-border] - Border color of `<lit-node-toolbar>`.
 * @cssprop [--lit-flow-toolbar-text] - Text color of `<lit-node-toolbar>` buttons.
 * @cssprop [--lit-flow-toolbar-button-hover-bg] - Hover background color of `<lit-node-toolbar>` buttons.
 * @cssprop [--lit-flow-toolbar-shadow] - Box shadow of `<lit-node-toolbar>`.
 * @cssprop [--lit-flow-sidebar-bg] - Background color of `<lit-sidebar>`.
 * @cssprop [--lit-flow-sidebar-border] - Border color of `<lit-sidebar>`.
 * @cssprop [--lit-flow-sidebar-title-text] - Heading text color of `<lit-sidebar>`.
 * @cssprop [--lit-flow-sidebar-item-bg] - Background color of `<lit-sidebar>` palette items.
 * @cssprop [--lit-flow-sidebar-item-text] - Text color of `<lit-sidebar>` palette items.
 * @cssprop [--lit-flow-sidebar-item-hover-bg] - Hover background color of `<lit-sidebar>` palette items.
 * @cssprop [--lit-flow-chiclet-border] - Border color of default `<lit-chiclet>` badges.
 * @cssprop [--lit-flow-chiclet-input-border] - Border color of input `<lit-chiclet>` badges.
 * @cssprop [--lit-flow-chiclet-generative-bg] - Background color of generative `<lit-chiclet>` badges.
 * @cssprop [--lit-flow-chiclet-generative-text] - Text color of generative `<lit-chiclet>` badges.
 * @cssprop [--lit-flow-chiclet-generative-border] - Border color of generative `<lit-chiclet>` badges.
 * @cssprop [--lit-flow-transition-fast=0.1s] - Fast motion transition duration token.
 * @cssprop [--lit-flow-transition-medium=0.2s] - Medium motion transition duration token.
 * @cssprop [--lit-flow-transition-slow=0.4s] - Slow motion transition duration token.
 * @cssprop [--lit-flow-edge-animation-play-state=running] - CSS `animation-play-state` controlling animated edge dashes.
 */
@customElement('lit-flow')
export class LitFlow extends SignalLitElement {
  static styles = [
    m3Tokens,
    css`
      :host {
        display: block;
        width: 100%;
        height: 100%;
        overflow: hidden;
        position: relative;
        background-color: var(--lit-flow-bg, var(--md-sys-color-background));
        color: var(--md-sys-color-on-background);
        font-family: var(--md-sys-typescale-body-medium-font);
      }

      :host([animations-paused]) {
        --lit-flow-edge-animation-play-state: paused;
      }

      .xyflow__reveal-container {
        width: 100%;
        height: 100%;
        transition:
          opacity var(--lit-flow-transition-slow, 0.4s) ease-in-out,
          transform var(--lit-flow-transition-slow, 0.4s) ease-out;
      }

      .xyflow__renderer {
        width: 100%;
        height: 100%;
        position: absolute;
        top: 0;
        left: 0;
        outline: none;
      }

      .xyflow__renderer.mode-pan {
        cursor: grab;
      }

      .xyflow__renderer.mode-pan.dragging {
        cursor: grabbing;
      }

      .xyflow__renderer.mode-select {
        cursor: crosshair;
      }

      .xyflow__renderer.space-panning {
        cursor: grab;
      }

      .xyflow__renderer.space-panning.dragging {
        cursor: grabbing;
      }

      .xyflow__renderer:focus-visible {
        box-shadow: inset 0 0 0 2px var(--md-sys-color-primary);
      }

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
        border: 0;
      }

      .xyflow__background-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 0;
      }

      .xyflow__panels {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 5;
      }

      .xyflow__panels ::slotted(*) {
        pointer-events: auto;
      }

      .xyflow__reveal-container {
        position: relative;
        z-index: 1;
      }

      .xyflow__viewport {
        --lit-flow-zoom: 1;
        transform-origin: 0 0;
        width: 100%;
        height: 100%;
      }

      .xyflow__edges {
        position: absolute;
        width: 100%;
        height: 100%;
        pointer-events: none;
        overflow: visible;
        z-index: 0;
      }

      .xyflow__edgelabel-renderer {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 2;
      }

      .xyflow__edge-label-wrapper {
        position: absolute;
        top: 0;
        left: 0;
        pointer-events: none;
        transition: opacity 0.2s ease-in-out;
      }

      .xyflow__edge-label-wrapper[data-emphasis='dimmed'] {
        opacity: var(--lit-flow-dim-opacity, 0.25);
      }

      .xyflow__edge-label-wrapper button,
      .xyflow__edge-label-wrapper input,
      .xyflow__edge-label-wrapper select,
      .xyflow__edge-label-wrapper textarea,
      .xyflow__edge-label-wrapper a,
      .xyflow__edge-label-wrapper [role='button'] {
        pointer-events: all;
      }

      .xyflow__nodes {
        position: absolute;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }

      .xyflow__node {
        position: absolute;
        z-index: 1;
        pointer-events: all;
        cursor: grab;
        user-select: none;
        display: block;
        background: var(--lit-flow-node-bg);
        border: 1px solid var(--lit-flow-node-border);
        padding: var(--lit-flow-node-padding, 12px);
        border-radius: var(
          --lit-flow-node-radius,
          var(--md-sys-shape-corner-small)
        );
        min-width: 120px;
        text-align: center;
        box-shadow: var(--lit-flow-node-shadow, var(--md-sys-elevation-1));
        box-sizing: border-box;
        color: var(--lit-flow-node-text);
        font-size: var(--md-sys-typescale-body-medium-size);
        transition:
          transform var(--lit-flow-transition-slow, 0.4s) ease-out,
          opacity var(--lit-flow-transition-slow, 0.4s) ease-in,
          box-shadow var(--lit-flow-transition-medium, 0.2s) ease-in-out,
          border-color var(--lit-flow-transition-medium, 0.2s) ease-in-out,
          border-width var(--lit-flow-transition-fast, 0.1s) ease-in-out;
      }

      .xyflow__node:active,
      .xyflow__node.dragging {
        transition: none !important;
      }

      .xyflow__node[type='group'] {
        z-index: 0;
        padding: 0;
        background: none;
        border: none;
        box-shadow: none;
        pointer-events: none;
      }

      .xyflow__node[type='group'] > * {
        pointer-events: all;
      }

      .xyflow__node[type='group'][selected] {
        border: none;
        box-shadow: none;
        margin: 0;
      }

      /* Remove default styling for schema nodes which handle their own layout */
      .xyflow__node[type='schema'],
      .xyflow__node[type='gemini-prompt'],
      .xyflow__node[type='gemini-image'],
      .xyflow__node[type='geminiPrompt'],
      .xyflow__node[type='geminiImage'] {
        padding: 0;
        border: none;
        background: none;
        box-shadow: none;
      }

      .xyflow__node[type='schema'][selected],
      .xyflow__node[type='gemini-prompt'][selected],
      .xyflow__node[type='gemini-image'][selected],
      .xyflow__node[type='geminiPrompt'][selected],
      .xyflow__node[type='geminiImage'][selected] {
        border: none;
        margin: 0;
      }

      .xyflow__node[type='schema'][selected]:not(:focus-visible),
      .xyflow__node[type='gemini-prompt'][selected]:not(:focus-visible),
      .xyflow__node[type='gemini-image'][selected]:not(:focus-visible),
      .xyflow__node[type='geminiPrompt'][selected]:not(:focus-visible),
      .xyflow__node[type='geminiImage'][selected]:not(:focus-visible) {
        box-shadow: none;
      }

      .xyflow__node[data-emphasis='dimmed'] {
        opacity: var(--lit-flow-dim-opacity, 0.25);
      }

      .xyflow__node[data-emphasis='highlighted'] {
        opacity: 1;
        border-color: var(
          --lit-flow-highlight-border,
          var(--md-sys-color-primary, #005ac1)
        );
        box-shadow:
          0 0 0 2px
            var(
              --lit-flow-highlight-border,
              var(--md-sys-color-primary, #005ac1)
            ),
          var(--lit-flow-node-shadow, var(--md-sys-elevation-1));
      }

      .xyflow__node[selected] {
        border-color: var(--lit-flow-node-selected-border);
        border-width: 3px;
        box-shadow: var(
          --lit-flow-node-selected-shadow,
          var(--md-sys-elevation-3)
        );
        margin: -2px; /* Offset the border width increase to prevent layout shift */
      }

      .xyflow__node:focus-visible {
        opacity: 1;
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: 2px;
        box-shadow:
          0 0 0 4px var(--lit-flow-bg, var(--md-sys-color-background)),
          var(--lit-flow-node-selected-shadow, var(--md-sys-elevation-3));
      }

      .node-label-input:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: 2px;
      }

      .xyflow__edge {
        transition: opacity 0.2s ease-in-out;
      }

      .xyflow__edge[data-emphasis='dimmed'] {
        opacity: var(--lit-flow-dim-opacity, 0.25);
      }

      .xyflow__edge[data-emphasis='highlighted'] .xyflow__edge-path {
        stroke: var(
          --lit-flow-highlight-edge-stroke,
          var(--md-sys-color-primary, #005ac1)
        );
        stroke-width: var(--lit-flow-highlight-edge-width, 3);
      }

      .xyflow__edge:hover .xyflow__edge-path {
        stroke: var(
          --lit-flow-edge-hover-stroke,
          var(--md-sys-color-primary, #005ac1)
        );
        stroke-width: 3;
      }

      .xyflow__edge:focus-visible {
        opacity: 1;
        outline: none;
      }

      .xyflow__edge:focus-visible .xyflow__edge-path {
        stroke: var(
          --lit-flow-edge-selected-stroke,
          var(--md-sys-color-primary, #005ac1)
        );
        stroke-width: 4;
      }

      .xyflow__edge.selected .xyflow__edge-path {
        filter: drop-shadow(
          0 0 3px
            var(
              --lit-flow-edge-selected-stroke,
              var(--md-sys-color-primary, #005ac1)
            )
        );
      }

      .xyflow__node[type='input'] {
        border-top: 4px solid
          var(--lit-flow-node-input-accent, var(--md-sys-color-primary));
      }

      .xyflow__node[type='output'] {
        border-bottom: 4px solid
          var(--lit-flow-node-output-accent, var(--md-sys-color-secondary));
      }

      .xyflow__node-toolbars {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 5;
        overflow: visible;
      }

      .xyflow__resize-control:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: -2px;
        border-radius: 4px;
      }

      .xyflow__node:active {
        cursor: grabbing;
      }

      .lit-flow__handle {
        --_handle-size: calc(24.5px / min(1, var(--lit-flow-zoom, 1)));
        display: flex;
        align-items: center;
        justify-content: center;
        position: absolute;
        width: var(--_handle-size);
        height: var(--_handle-size);
        border-radius: 50%;
        z-index: 10;
        pointer-events: all;
        cursor: pointer;
        background: transparent;
        border: none;
        padding: 0;
        box-sizing: border-box;
        transition: scale var(--lit-flow-transition-fast, 0.1s) ease-in-out;
      }

      .lit-flow__handle:hover {
        z-index: 12;
        scale: 1.2;
      }

      .lit-flow__handle-dot {
        transition: transform var(--lit-flow-transition-fast, 0.1s) ease-in-out;
      }

      .lit-flow__handle:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: -2px;
      }

      .lit-flow__handle.pending-connect .lit-flow__handle-dot {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: 2px;
        box-shadow: 0 0 0 4px var(--lit-flow-bg, var(--md-sys-color-background));
      }

      .lit-flow__handle.connect-candidate {
        z-index: 11;
      }

      .lit-flow__handle.connect-candidate .lit-flow__handle-dot {
        outline: 2px solid var(--lit-flow-connection-valid, #146c2e);
        outline-offset: 2px;
        box-shadow: 0 0 0 4px var(--lit-flow-bg, var(--md-sys-color-background));
        animation: lit-flow-candidate-pulse 1.2s ease-in-out infinite;
      }

      .lit-flow__handle.connect-error .lit-flow__handle-dot {
        outline: 2px solid var(--md-sys-color-error, #ba1a1a);
        outline-offset: 2px;
        box-shadow: 0 0 0 4px var(--lit-flow-bg, var(--md-sys-color-background));
        animation: lit-flow-handle-shake 0.35s ease-in-out;
      }

      @keyframes lit-flow-candidate-pulse {
        0%,
        100% {
          transform: scale(1);
        }
        50% {
          transform: scale(1.2);
        }
      }

      @keyframes lit-flow-handle-shake {
        0%,
        100% {
          transform: translateX(0);
        }
        20% {
          transform: translateX(-3px);
        }
        40% {
          transform: translateX(3px);
        }
        60% {
          transform: translateX(-2px);
        }
        80% {
          transform: translateX(2px);
        }
      }

      .lit-flow__handle.source {
        --lit-flow-handle-dot-bg: var(--lit-flow-handle-source);
      }

      .lit-flow__handle.target {
        --lit-flow-handle-dot-bg: var(--lit-flow-handle-target);
      }

      .lit-flow__handle[data-handlepos='top'] {
        top: 0;
        left: 50%;
        transform: translate(-50%, -50%);
      }

      .lit-flow__handle[data-handlepos='bottom'] {
        bottom: 0;
        left: 50%;
        transform: translate(-50%, 50%);
      }

      .lit-flow__handle[data-handlepos='left'] {
        left: 0;
        top: 50%;
        transform: translate(-50%, -50%);
      }

      .lit-flow__handle[data-handlepos='right'] {
        right: 0;
        top: 50%;
        transform: translate(50%, -50%);
      }

      .resize-handle {
        --_resize-size: calc(24.5px / min(1, var(--lit-flow-zoom, 1)));
        position: absolute;
        right: 0;
        bottom: 0;
        width: var(--_resize-size);
        height: var(--_resize-size);
        padding: 0;
        margin: 0;
        border: none;
        background: transparent;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: nwse-resize;
        pointer-events: all;
        z-index: 100;
        box-sizing: border-box;
      }

      .resize-handle:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: -2px;
        border-radius: 4px;
      }

      .resize-handle-grip {
        width: 10px;
        height: 10px;
        border-right: 2px solid var(--md-sys-color-primary, #005ac1);
        border-bottom: 2px solid var(--md-sys-color-primary, #005ac1);
        pointer-events: none;
        box-sizing: border-box;
      }

      .lit-flow__selection-toolbar {
        position: absolute;
        left: 50%;
        bottom: 16px;
        transform: translateX(-50%);
        z-index: 6;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 8px;
        background: var(--lit-flow-controls-bg, var(--md-sys-color-surface));
        border: 1px solid
          var(--lit-flow-controls-border, var(--md-sys-color-outline));
        border-radius: var(--md-sys-shape-corner-small);
        box-shadow: var(--md-sys-elevation-2);
        pointer-events: all;
      }

      .lit-flow__selection-toolbar button {
        min-width: 28px;
        min-height: 28px;
        padding: 4px 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        background: none;
        border: 1px solid transparent;
        border-radius: var(--md-sys-shape-corner-extra-small);
        cursor: pointer;
        font-family: var(--md-sys-typescale-label-medium-font, inherit);
        font-size: 12px;
        font-weight: 500;
        color: var(
          --lit-flow-controls-button-text,
          var(--md-sys-color-on-surface)
        );
        transition:
          background-color var(--lit-flow-transition-fast, 0.15s) ease,
          color var(--lit-flow-transition-fast, 0.15s) ease;
      }

      .lit-flow__selection-toolbar button:hover {
        background: var(
          --lit-flow-controls-button-hover-bg,
          var(--md-sys-color-secondary-container)
        );
        color: var(
          --lit-flow-controls-button-hover-text,
          var(--md-sys-color-on-secondary-container)
        );
      }

      .lit-flow__selection-toolbar button[aria-pressed='true'] {
        background: var(
          --lit-flow-controls-button-active-bg,
          var(--md-sys-color-primary-container)
        );
        color: var(
          --lit-flow-controls-button-active-text,
          var(--md-sys-color-on-primary-container)
        );
        border-color: var(--md-sys-color-primary, #005ac1);
      }

      .lit-flow__selection-toolbar button:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: 2px;
      }

      .lit-flow__selection-toolbar .toolbar-divider {
        width: 1px;
        height: 20px;
        background: var(
          --lit-flow-controls-border,
          var(--md-sys-color-outline)
        );
      }

      .xyflow__connection-path {
        fill: none;
        pointer-events: none;
        stroke: var(--md-sys-color-outline, #74777f);
      }

      .xyflow__connection-path.valid {
        stroke: var(--lit-flow-connection-valid, #146c2e);
      }

      .xyflow__connection-path.invalid {
        stroke: var(--md-sys-color-error, #ba1a1a);
      }

      .xyflow__connection-badge {
        pointer-events: none;
      }

      .xyflow__edge-interaction {
        fill: none;
        stroke: transparent;
        stroke-width: 14;
        pointer-events: stroke;
        cursor: pointer;
      }

      .xyflow__edge.reconnecting {
        opacity: 0.25;
        pointer-events: none;
      }

      .xyflow__edgeupdater {
        cursor: move;
        pointer-events: all;
        fill: transparent;
        stroke: transparent;
        transition:
          fill var(--lit-flow-transition-fast, 0.15s) ease-in-out,
          stroke var(--lit-flow-transition-fast, 0.15s) ease-in-out;
      }

      .xyflow__edgeupdater.reconnecting {
        opacity: 0.25;
      }

      .xyflow__edgeupdater:hover,
      .xyflow__edgeupdater:focus-visible,
      .xyflow__edgeupdater.pending-reconnect {
        fill: var(
          --lit-flow-edge-updater-hover-fill,
          color-mix(
            in srgb,
            var(--md-sys-color-primary, #005ac1) 20%,
            transparent
          )
        );
        stroke: var(
          --lit-flow-edge-selected-stroke,
          var(--md-sys-color-primary, #005ac1)
        );
        stroke-width: 2;
        vector-effect: non-scaling-stroke;
      }

      .xyflow__edgeupdater:focus-visible {
        outline: none;
        fill: var(
          --lit-flow-edge-updater-focus-fill,
          color-mix(
            in srgb,
            var(--md-sys-color-primary, #005ac1) 30%,
            transparent
          )
        );
        stroke: var(
          --lit-flow-focus-ring-color,
          var(--md-sys-color-primary, #005ac1)
        );
        stroke-width: 2.5;
      }

      .xyflow__edgeupdater.pending-reconnect {
        fill: var(
          --lit-flow-edge-updater-active-fill,
          color-mix(
            in srgb,
            var(--md-sys-color-primary, #005ac1) 35%,
            transparent
          )
        );
        stroke-width: 2.5;
      }

      .xyflow__edge-path {
        pointer-events: none;
        transition:
          stroke var(--lit-flow-transition-medium, 0.2s) ease-in-out,
          stroke-width var(--lit-flow-transition-medium, 0.2s) ease-in-out;
      }

      .xyflow__edge-path.animated {
        stroke-dasharray: 5;
        animation: lit-flow-dashdraw 0.5s linear infinite;
        animation-play-state: var(
          --lit-flow-edge-animation-play-state,
          running
        );
      }

      @keyframes lit-flow-dashdraw {
        from {
          stroke-dashoffset: 10;
        }
        to {
          stroke-dashoffset: 0;
        }
      }

      .xyflow__edge-label {
        background: var(--lit-flow-edge-label-bg, var(--md-sys-color-surface));
        color: var(--lit-flow-edge-label-text, var(--md-sys-color-on-surface));
        padding: 2px 6px;
        border-radius: var(--md-sys-shape-corner-extra-small);
        font-size: var(--md-sys-typescale-label-small-size);
        font-family: var(--md-sys-typescale-body-medium-font);
        border: 1px solid
          var(--lit-flow-edge-label-border, var(--md-sys-color-outline));
        white-space: pre-line;
        text-align: center;
        line-height: 1.25;
        pointer-events: all;
        user-select: none;
        box-shadow: var(--md-sys-elevation-1);
      }

      .xyflow__selection {
        position: absolute;
        top: 0;
        left: 0;
        background: var(--md-sys-color-primary-container);
        border: 1px solid var(--md-sys-color-primary);
        opacity: 0.4;
        pointer-events: none;
        z-index: 1000;
      }

      .lit-flow__connection-error-toast {
        position: absolute;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        padding: 6px 14px;
        border-radius: var(--md-sys-shape-corner-small, 8px);
        background: var(--md-sys-color-error, #ba1a1a);
        color: var(--md-sys-color-on-error);
        font-family: var(--md-sys-typescale-label-medium-font, inherit);
        font-size: var(--md-sys-typescale-label-medium-size, 12px);
        font-weight: 500;
        box-shadow: var(--md-sys-elevation-2);
        pointer-events: none;
        animation: lit-flow-toast-in var(--lit-flow-transition-fast, 0.1s)
          ease-out;
      }

      @keyframes lit-flow-toast-in {
        from {
          opacity: 0;
          transform: translate(-50%, -6px);
        }
        to {
          opacity: 1;
          transform: translate(-50%, 0);
        }
      }

      @media (forced-colors: active) {
        .lit-flow__connection-error-toast {
          background: Canvas;
          color: CanvasText;
          border: 1px solid Highlight;
        }

        .xyflow__edgeupdater:focus-visible,
        .xyflow__edgeupdater.pending-reconnect {
          stroke: Highlight;
          fill: color-mix(in srgb, Highlight 25%, transparent);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .lit-flow__handle,
        .xyflow__edgeupdater {
          transition: none;
        }

        .lit-flow__handle.connect-candidate .lit-flow__handle-dot,
        .lit-flow__handle.connect-error .lit-flow__handle-dot,
        .lit-flow__connection-error-toast {
          animation: none;
        }
      }
    `,
  ];

  @query('.xyflow__renderer')
  _renderer?: HTMLElement;

  @query('.xyflow__viewport')
  _viewport?: HTMLElement;

  @query('.xyflow__node-toolbars')
  private _nodeToolbarsContainer?: HTMLElement;

  @query('.xyflow__connection-layer')
  private _connectionLayerEl?: SVGGElement;

  @query('.xyflow__selection-layer')
  private _selectionEl?: HTMLElement;

  private _cachedRendererEl: HTMLElement | null = null;

  private _connectionPathEl: SVGPathElement | null = null;
  private _connectionBadgeEl: SVGGElement | null = null;
  private _connectionBadgeCircleEl: SVGCircleElement | null = null;
  private _connectionBadgeTextEl: SVGTextElement | null = null;
  private _connectionOverlayVisible = false;
  private _connectionWatcher?: Signal.subtle.Watcher;
  private _connectionSyncPending = false;
  private _lastSyncedConnection: ConnectionInProgress | null = null;
  private _lastSyncedTransform: Transform | null = null;
  private _selectionOverlayVisible = false;
  private _selectionPointerId: number | null = null;

  private _nodeToolbars = new Set<LitNodeToolbar>();
  private _nodeToolbarFocusController = new NodeToolbarFocusController({
    getToolbars: () => this._nodeToolbars,
    getNodeElement: (nodeId) => this._getNodeElementById(nodeId),
    getNextFocusableAfterNode: (nodeEl) =>
      this._getNextFocusableAfterNode(nodeEl),
  });
  private _toolbarPortals = new Map<LitNodeToolbar, HTMLElement>();
  private _portalDimensions = new Map<
    HTMLElement,
    {width: number; height: number}
  >();
  private _resizerSnapshot: {nodes: NodeBase[]; edges: EdgeBase[]} | null =
    null;

  private _panZoom?: PanZoomInstance;

  private _drags = new Map<string, XYDragInstance>();
  private _resizeObserver?: ResizeObserver;

  @state()
  private _state: FlowState = createInitialState();

  /** Registry mapping `node.type` keys to custom element tag names. */
  @property({type: Object})
  nodeTypes: Record<string, string> = {...DEFAULT_NODE_TYPES};

  /** Registry mapping `edge.type` keys to custom SVG edge renderer functions. */
  @property({type: Object})
  edgeTypes: EdgeTypes = {};

  /** Whether to render the built-in `<lit-controls>` overlay bar. */
  @property({
    type: Boolean,
    attribute: 'show-controls',
    reflect: true,
    converter: boolConverter,
  })
  showControls = false;

  /** Whether to render the built-in `<lit-minimap>` overview overlay. */
  @property({
    type: Boolean,
    attribute: 'show-minimap',
    reflect: true,
    converter: boolConverter,
  })
  showMinimap = false;

  /** Whether to render the default dot-grid `<lit-background>` when no custom background is slotted. */
  @property({
    type: Boolean,
    attribute: 'show-grid',
    reflect: true,
    converter: boolConverter,
  })
  showGrid = true;

  /** Anchor position for the built-in `<lit-controls>` overlay. */
  @property({type: String, attribute: 'controls-position'})
  controlsPosition: PanelPosition = 'bottom-left';

  /** Anchor position for the built-in `<lit-minimap>` overlay. */
  @property({type: String, attribute: 'minimap-position'})
  minimapPosition: PanelPosition = 'bottom-right';

  /** Whether nodes can be dragged on the canvas. */
  @property({
    type: Boolean,
    attribute: 'nodes-draggable',
    reflect: true,
    converter: boolConverter,
  })
  nodesDraggable = true;

  /** Whether new edges can be created by dragging or clicking between node handles. */
  @property({
    type: Boolean,
    attribute: 'nodes-connectable',
    reflect: true,
    converter: boolConverter,
  })
  nodesConnectable = true;

  /** Whether existing edge endpoints can be dragged to reconnect to another handle. */
  @property({
    type: Boolean,
    attribute: 'edges-reconnectable',
    reflect: true,
    converter: boolConverter,
  })
  edgesReconnectable = true;

  /** Hit-target radius in pixels around edge endpoints for initiating edge reconnection. */
  @property({type: Number, attribute: 'reconnect-radius'})
  reconnectRadius = 12;

  /** Whether dragging on the empty canvas pane pans the viewport. */
  @property({
    type: Boolean,
    attribute: 'pan-on-drag',
    reflect: true,
    converter: boolConverter,
  })
  panOnDrag = true;

  /** Whether mouse-wheel / trackpad scroll gestures pan the viewport instead of zooming. */
  @property({
    type: Boolean,
    attribute: 'pan-on-scroll',
    reflect: true,
    converter: boolConverter,
  })
  panOnScroll = false;

  /** Axis constraint applied when `panOnScroll` is enabled (`free`, `vertical`, or `horizontal`). */
  @property({type: String, attribute: 'pan-on-scroll-mode', reflect: true})
  panOnScrollMode: PanOnScrollMode = PanOnScrollMode.Free;

  /** Multiplier controlling pan velocity during scroll gestures. */
  @property({type: Number, attribute: 'pan-on-scroll-speed'})
  panOnScrollSpeed = 0.5;

  /** Whether wheel events inside the canvas prevent page scrolling. */
  @property({
    type: Boolean,
    attribute: 'prevent-scrolling',
    reflect: true,
    converter: boolConverter,
  })
  preventScrolling = true;

  private _translateExtent: CoordinateExtent = infiniteExtent;

  /** Coordinate bounds `[[minX, minY], [maxX, maxY]]` constraining viewport panning. */
  @property({attribute: false})
  set translateExtent(val: CoordinateExtent) {
    const prev = this._translateExtent;
    const next = val ?? infiniteExtent;
    this._translateExtent = next;
    this._state.translateExtent = next;
    if (prev !== next) {
      this.requestUpdate('translateExtent', prev);
    }
  }

  get translateExtent(): CoordinateExtent {
    return this._translateExtent;
  }

  private _nodeExtent: CoordinateExtent = infiniteExtent;

  /** Coordinate bounds `[[minX, minY], [maxX, maxY]]` constraining node positions. */
  @property({attribute: false})
  set nodeExtent(val: CoordinateExtent) {
    const prev = this._nodeExtent;
    const next = val ?? infiniteExtent;
    this._nodeExtent = next;
    this._state.nodeExtent = next;
    if (prev !== next) {
      this._syncNodesToExtent();
      this.requestUpdate('nodeExtent', prev);
    }
  }

  get nodeExtent(): CoordinateExtent {
    return this._nodeExtent;
  }

  private _syncNodesToExtent() {
    const nodes = this._state.nodes.get();
    if (!nodes || nodes.length === 0) return;
    adoptUserNodes(nodes, this._state.nodeLookup, this._state.parentLookup, {
      nodeOrigin: this._state.nodeOrigin,
      nodeExtent: this._state.nodeExtent,
    });
    updateAbsolutePositions(this._state.nodeLookup, this._state.parentLookup, {
      nodeOrigin: this._state.nodeOrigin,
      nodeExtent: this._state.nodeExtent,
    });
    this._graphVersion++;
    this._spatialGridDirty = true;
  }

  /** Whether mouse-wheel / trackpad scroll gestures zoom the viewport. */
  @property({
    type: Boolean,
    attribute: 'zoom-on-scroll',
    reflect: true,
    converter: boolConverter,
  })
  zoomOnScroll = true;

  /** Whether pinch gestures zoom the viewport on touchscreens and trackpads. */
  @property({
    type: Boolean,
    attribute: 'zoom-on-pinch',
    reflect: true,
    converter: boolConverter,
  })
  zoomOnPinch = true;

  /** Whether double-clicking the canvas pane zooms in. */
  @property({
    type: Boolean,
    attribute: 'zoom-on-double-click',
    reflect: true,
    converter: boolConverter,
  })
  zoomOnDoubleClick = true;

  /** Whether dropping a node from a palette immediately enters inline label editing. */
  @property({
    type: Boolean,
    attribute: 'prompt-on-drop',
    reflect: true,
    converter: boolConverter,
  })
  promptOnDrop = false;

  /** Whether dragged nodes snap to the grid defined by `snapGrid`. */
  @property({
    type: Boolean,
    attribute: 'snap-to-grid',
    reflect: true,
    converter: boolConverter,
  })
  snapToGrid = false;

  /** Grid cell spacing `[x, y]` in pixels used when `snapToGrid` is enabled. */
  @property({type: Array})
  snapGrid: [number, number] = [15, 15];

  /** Optional predicate callback invoked to validate candidate connections before completion. */
  @property({attribute: false})
  isValidConnection?: IsValidConnection;

  /** Primary canvas pointer drag behavior (`pan` or `select` for marquee box selection). */
  @property({type: String, attribute: 'selection-mode'})
  selectionMode: 'pan' | 'select' = 'pan';

  /** Whether clicking nodes toggles membership in the current multi-selection without holding Shift. */
  @property({
    type: Boolean,
    attribute: 'multi-select-mode',
    reflect: true,
    converter: boolConverter,
  })
  multiSelectMode = false;

  @state()
  private _pendingMoveNodeId: string | null = null;

  /** Whether marquee box selection matches nodes that only intersect (`partial`) or are fully enclosed (`full`). */
  @property({type: String, attribute: 'marquee-mode'})
  marqueeMode: 'partial' | 'full' = 'partial';

  /** Maximum number of undo/redo history snapshots retained in memory. */
  @property({type: Number, attribute: 'history-limit'})
  historyLimit = 50;

  /** Disables built-in undo/redo history snapshot recording when `true`. */
  @property({
    type: Boolean,
    attribute: 'disable-history',
    reflect: true,
    converter: boolConverter,
  })
  disableHistory = false;

  /** Color theme mode (`light`, `dark`, or `system`). */
  @property({type: String, attribute: 'color-mode', reflect: true})
  colorMode: 'light' | 'dark' | 'system' = 'light';

  /** Pauses CSS dash animations on all animated edges when `true`. */
  @property({
    type: Boolean,
    attribute: 'animations-paused',
    reflect: true,
    converter: boolConverter,
  })
  animationsPaused = false;

  /** Enables automatic layout calculation after node measurement when `true`. */
  @property({
    type: Boolean,
    attribute: 'layout-enabled',
    reflect: true,
    converter: boolConverter,
  })
  layoutEnabled = false;

  /** Spacing in pixels between laid-out nodes during automatic layout. */
  @property({type: Number, attribute: 'layout-padding'})
  layoutPadding = 40;

  /** Active layout algorithm name (`hierarchical`, `organic`, `tree`, or a custom key in `layoutAdapters`). */
  @property({type: String, attribute: 'layout-strategy'})
  layoutStrategy = 'hierarchical';

  /** Custom layout adapter functions keyed by strategy name. */
  @property({attribute: false})
  layoutAdapters: LayoutAdapterMap = {};

  /** Flow direction used by hierarchical and tree layouts (`LR` or `TB`). */
  @property({type: String, attribute: 'layout-direction'})
  layoutDirection: 'LR' | 'TB' = 'LR';

  /** Automatically calls `fitView()` after initial layout and resize when `true`. */
  @property({
    type: Boolean,
    attribute: 'auto-fit',
    reflect: true,
    converter: boolConverter,
  })
  autoFit = false;

  /** Minimum allowed viewport zoom scale. */
  @property({type: Number, attribute: 'min-zoom'})
  minZoom = 0.2;

  /** Maximum allowed viewport zoom scale. */
  @property({type: Number, attribute: 'max-zoom'})
  maxZoom = 2;

  /** Padding in pixels around graph bounds when calling `fitView()`. */
  @property({type: Number, attribute: 'fit-view-padding'})
  fitViewPadding = 50;

  /** Animation duration in milliseconds for `fitView()` transitions. */
  @property({type: Number, attribute: 'fit-view-duration'})
  fitViewDuration = 400;

  /** Optional lower zoom clamp used exclusively by `fitView()`. */
  @property({type: Number, attribute: 'fit-view-min-zoom'})
  fitViewMinZoom?: number;

  /** Upper zoom clamp used exclusively by `fitView()`. */
  @property({type: Number, attribute: 'fit-view-max-zoom'})
  fitViewMaxZoom = 1;

  /** Node ID whose connected subgraph is isolated or highlighted. */
  @property({type: String, attribute: 'focus-node'})
  focusNode: string | null = null;

  /** Traversal direction for `focusNode` subgraph isolation (`downstream`, `upstream`, or `both`). */
  @property({type: String, attribute: 'focus-direction'})
  focusDirection: 'downstream' | 'upstream' | 'both' = 'downstream';

  /** Optional pixel insets (`top`, `right`, `bottom`, `left`) reserved for floating overlays during `fitView()`. */
  @property({type: Object})
  viewportInsets?: ViewportInsets;

  /** Visual treatment for nodes outside the focused subgraph (`hide` or `dim`). */
  @property({type: String, attribute: 'focus-mode'})
  focusMode: FocusMode = 'hide';

  /** Collection of node IDs to emphasize with highlighted styling while dimming non-highlighted elements. */
  @property({attribute: false})
  highlightedNodeIds: readonly string[] | ReadonlySet<string> = [];

  /** Collection of edge IDs to emphasize with highlighted styling while dimming non-highlighted elements. */
  @property({attribute: false})
  highlightedEdgeIds: readonly string[] | ReadonlySet<string> = [];

  private _isolationHiddenNodeIds = new Set<string>();
  private _isolationHiddenEdgeIds = new Set<string>();

  /** Edge attachment strategy (`handles` for fixed handle ports or `floating` for dynamic perimeter anchors). */
  @property({type: String, attribute: 'edge-routing', reflect: true})
  edgeRouting: EdgeRoutingMode = 'handles';

  /**
   * When `true`, only mounts nodes and edges intersecting the padded viewport
   * (plus pinned interactive elements) using a spatial grid index.
   */
  @property({
    type: Boolean,
    attribute: 'only-render-visible-elements',
    reflect: true,
    converter: boolConverter,
  })
  onlyRenderVisibleElements = false;

  /**
   * Overscan margin in screen pixels added around the viewport when
   * `onlyRenderVisibleElements` is enabled.
   */
  @property({type: Number, attribute: 'viewport-padding'})
  viewportPadding = 200;

  @state()
  private _isMeasuring = false;

  private _selectionRect: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null = null;

  private _liveAnnouncement = '';
  private _liveRegionRef = createRef<HTMLDivElement>();

  @state()
  private _connectionErrorMessage = '';

  private _connectionErrorTimer: ReturnType<typeof setTimeout> | null = null;
  private _connectionErrorReannounceTimer: ReturnType<
    typeof setTimeout
  > | null = null;
  private _connectionErrorShakeTimer: ReturnType<typeof setTimeout> | null =
    null;
  private _connectionErrorHandle: HTMLElement | null = null;

  @state()
  private _reconnectingEdgeId: string | null = null;

  private _lastAnnouncedConnectionValidity: boolean | null = null;

  @state()
  private _editingNodeId: string | null = null;

  @state()
  private _panActivationKeyPressed = false;

  @state()
  private _hasSlottedBackground = false;

  private _undoStack: Array<{nodes: NodeBase[]; edges: EdgeBase[]}> = [];
  private _redoStack: Array<{nodes: NodeBase[]; edges: EdgeBase[]}> = [];
  private _dragSnapshot: {nodes: NodeBase[]; edges: EdgeBase[]} | null = null;

  private _selectionStart: {x: number; y: number} | null = null;
  private _ignoreNextPaneClick = false;
  private _ignoreNextNodeClick = false;
  private _nodeDragOccurred = false;
  private _graphVersion = 0;
  private _hiddenNodeIds = new Set<string>();
  private _pendingFocusTarget:
    {type: 'node'; id: string} | {type: 'renderer'} | null = null;
  private _collapsedNodeIds = new Set<string>();
  private _expandedGroupDimensions = new Map<
    string,
    {
      width?: number;
      height?: number;
      styleWidth?: string | number;
      styleHeight?: string | number;
    }
  >();
  private _pendingConnectHandle: {
    nodeId: string;
    handleId?: string | null;
    type: 'source' | 'target';
    el: HTMLElement;
  } | null = null;
  @state()
  private _pendingReconnect: {
    edgeId: string;
    edge: EdgeBase;
    handleType: HandleType;
    fixedNodeId: string;
    fixedHandleId: string | null;
    fixedHandleType: HandleType;
  } | null = null;
  private _edgeUpdaterDownPos: {x: number; y: number} | null = null;
  private _edgeUpdaterDragged = false;
  private _dragElements = new Map<string, HTMLElement>();
  private _userNodeMap = new Map<string, NodeBase>();
  private _nodeIndexMap = new Map<string, number>();
  private _edgeMap = new Map<string, EdgeBase>();
  private _edgeIndexMap = new Map<string, number>();
  private _selectedNodeIds = new Set<string>();
  private _selectedEdgeIds = new Set<string>();
  private _imperativelyPatchedNodeIds = new Set<string>();
  private _imperativelyPatchedEdgeIds = new Set<string>();
  private _selectionToolbarHostRef = createRef<HTMLDivElement>();
  private _selectionToolbarKey = '';
  private _primarySelectedNodeId: string | null = null;
  private _resizableSelectedNodeId: string | null = null;
  private _edgesByNode = new Map<string, EdgeBase[]>();
  private _edgeElements = new Map<
    string,
    {
      g: SVGGElement;
      interactionPath: SVGPathElement | null;
      edgePath: SVGPathElement | null;
      labelEl: HTMLElement | null;
      sourceUpdater: SVGCircleElement | null;
      targetUpdater: SVGCircleElement | null;
    }
  >();
  private _edgeElementsDirty = false;
  private _edgeBundles = new Map<string, {index: number; count: number}>();
  private _edgeBundlesDirty = true;
  private _endpointVisited = new Set<string>();
  private _minimapEl: LitMinimap | null = null;
  private _resizingNodeId: string | null = null;
  private _activeResizeCleanup: (() => void) | null = null;
  private _diagnostics = new FlowDiagnostics(this);
  private _spatialGrid = new SpatialGrid();
  private _spatialGridDirty = true;
  private _lastCullViewport: Viewport | null = null;
  private _cullRafId: number | null = null;
  private _draggingNodeIds = new Set<string>();

  @state()
  private _cullRevision = 0;

  @state()
  private _width = 0;

  @state()
  private _height = 0;

  /** Array of node objects rendered in the flow graph. */
  @property({type: Array})
  set nodes(nodes: LitFlowNode[]) {
    if (!Array.isArray(nodes)) return;

    if (!this._isApplyingLayoutResult) {
      this._cancelPendingLayout();
    }

    // Filter out any null/undefined/non-object entries and normalize position and data
    const validNodes = nodes.filter(
      (n): n is NodeBase =>
        n !== null &&
        n !== undefined &&
        typeof n === 'object' &&
        !Array.isArray(n),
    );
    const nodesWithPosition = validNodes.map((node) => {
      const normalized: any = {
        ...node,
        data:
          node.data !== null &&
          node.data !== undefined &&
          typeof node.data === 'object'
            ? node.data
            : {},
        position:
          node.position && typeof node.position === 'object'
            ? node.position
            : {x: 0, y: 0},
      };

      const isCollapsed = this._isNodeCollapsed(normalized);
      const collapsedSize = this._getCollapsedSize(normalized);
      if (isCollapsed) {
        if (!this._expandedGroupDimensions.has(normalized.id)) {
          const rawWidth = normalized.width;
          const rawHeight = normalized.height;
          const styleWidth = normalized.style?.width;
          const styleHeight = normalized.style?.height;
          if (
            (typeof rawWidth === 'number' &&
              rawWidth !== collapsedSize.width) ||
            (typeof rawHeight === 'number' &&
              rawHeight !== collapsedSize.height) ||
            styleWidth !== undefined ||
            styleHeight !== undefined
          ) {
            this._expandedGroupDimensions.set(normalized.id, {
              width: typeof rawWidth === 'number' ? rawWidth : undefined,
              height: typeof rawHeight === 'number' ? rawHeight : undefined,
              styleWidth,
              styleHeight,
            });
          }
        }
        normalized.width = collapsedSize.width;
        normalized.height = collapsedSize.height;
        if (normalized.style && typeof normalized.style === 'object') {
          normalized.style = {
            ...normalized.style,
            width: `${collapsedSize.width}px`,
            height: `${collapsedSize.height}px`,
          };
        }
      } else if (this._expandedGroupDimensions.has(normalized.id)) {
        const cached = this._expandedGroupDimensions.get(normalized.id)!;
        if (
          normalized.width === collapsedSize.width &&
          normalized.height === collapsedSize.height
        ) {
          if (cached.width !== undefined) {
            normalized.width = cached.width;
          } else {
            delete normalized.width;
          }
          if (cached.height !== undefined) {
            normalized.height = cached.height;
          } else {
            delete normalized.height;
          }
          if (normalized.style && typeof normalized.style === 'object') {
            const nextStyle = {...normalized.style};
            if (cached.styleWidth !== undefined) {
              nextStyle.width = cached.styleWidth;
            } else {
              delete nextStyle.width;
            }
            if (cached.styleHeight !== undefined) {
              nextStyle.height = cached.styleHeight;
            } else {
              delete nextStyle.height;
            }
            normalized.style = nextStyle;
          }
        }
        this._expandedGroupDimensions.delete(normalized.id);
      }

      return normalized as NodeBase;
    });

    // If layout is enabled and any node is missing measurement, enter measuring mode
    const needsMeasurement =
      this.layoutEnabled &&
      nodesWithPosition.some((node) => !node.measured || !node.measured.width);

    if (needsMeasurement) {
      this._isMeasuring = true;
    }

    const prevUserNodeSize = this._userNodeMap.size;
    let bundleTopologyChanged = nodesWithPosition.length !== prevUserNodeSize;
    if (!bundleTopologyChanged) {
      for (const node of nodesWithPosition) {
        const prev = this._userNodeMap.get(node.id);
        if (!prev || prev.parentId !== node.parentId) {
          bundleTopologyChanged = true;
          break;
        }
      }
    }

    this._graphVersion++;
    this._userNodeMap.clear();
    this._nodeIndexMap.clear();
    this._selectedNodeIds.clear();
    for (let i = 0; i < nodesWithPosition.length; i++) {
      const node = nodesWithPosition[i];
      this._userNodeMap.set(node.id, node);
      this._nodeIndexMap.set(node.id, i);
      if (node.selected) {
        this._selectedNodeIds.add(node.id);
      }
    }
    if (bundleTopologyChanged || this._userNodeMap.size !== prevUserNodeSize) {
      this._edgeBundlesDirty = true;
    }
    this._state.nodes.set(nodesWithPosition);
    adoptUserNodes(
      nodesWithPosition,
      this._state.nodeLookup,
      this._state.parentLookup,
      {
        nodeOrigin: this._state.nodeOrigin,
        nodeExtent: this._state.nodeExtent,
      },
    );
    updateAbsolutePositions(this._state.nodeLookup, this._state.parentLookup, {
      nodeOrigin: this._state.nodeOrigin,
      nodeExtent: this._state.nodeExtent,
    });
    this._recomputeCollapsedHiddenIds(nodesWithPosition);
    this._spatialGridDirty = true;
    this._notifyChange();
  }

  get nodes(): LitFlowNode[] {
    return (this._state.nodes.get() as LitFlowNode[]) || [];
  }

  private _notifyChange() {
    this.dispatchEvent(
      new CustomEvent('change', {
        detail: {
          nodes: this.nodes,
          edges: this.edges,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _discoverNodes() {
    if (this.nodes.length > 0) return;

    const childNodes = Array.from(this.querySelectorAll('lit-node')) as any[];
    if (childNodes.length > 0) {
      const nodes: NodeBase[] = childNodes.map((el) => {
        const headlineSlot = el.querySelector?.('[slot="headline"]');
        const supportingSlot = el.querySelector?.('[slot="supporting-text"]');
        const supportingText =
          supportingSlot?.textContent?.trim() ||
          el.getAttribute('supporting-text') ||
          undefined;
        return {
          id:
            el.id ||
            el.getAttribute('id') ||
            `node-${Math.random().toString(36).slice(2, 11)}`,
          type: el.type || el.getAttribute('type') || 'default',
          position: {
            x: parseFloat(el.getAttribute('position-x') || '0'),
            y: parseFloat(el.getAttribute('position-y') || '0'),
          },
          data: {
            label:
              el.label ||
              el.getAttribute('label') ||
              headlineSlot?.textContent?.trim() ||
              '',
            ...(supportingText ? {supportingText} : {}),
            ...el.data,
          },
        };
      });
      this.nodes = nodes;
      // Force update of internal nodeId for child elements
      childNodes.forEach((el, i) => {
        el.nodeId = nodes[i].id;
      });
    }
  }

  private _layoutGeneration = 0;
  private _layoutAbortController: AbortController | null = null;
  private _isApplyingLayoutResult = false;

  private _cancelPendingLayout() {
    this._layoutGeneration++;
    if (this._layoutAbortController) {
      this._layoutAbortController.abort();
      this._layoutAbortController = null;
    }
  }

  private _startLayoutRun(): {generation: number; signal: AbortSignal} {
    this._cancelPendingLayout();
    const controller = new AbortController();
    this._layoutAbortController = controller;
    return {
      generation: this._layoutGeneration,
      signal: controller.signal,
    };
  }

  private _normalizeLayoutResult(
    nodesToLayout: NodeBase[],
    result: LayoutResult,
  ): LayoutNode[] {
    const entries = Array.isArray(result) ? result : result?.nodes;
    if (!Array.isArray(entries)) {
      return nodesToLayout.map(
        (node) =>
          ({...node, position: node.position || {x: 0, y: 0}}) as LayoutNode,
      );
    }

    const updateById = new Map<string, NodeBase | LayoutNodeUpdate>();
    for (const entry of entries) {
      if (entry && typeof entry.id === 'string') {
        updateById.set(entry.id, entry);
      }
    }

    return nodesToLayout.map((node) => {
      const updated = updateById.get(node.id);
      if (!updated) {
        return {
          ...node,
          position: node.position || {x: 0, y: 0},
        } as LayoutNode;
      }

      const merged: LayoutNode = {
        ...node,
        ...updated,
        position: updated.position ?? node.position ?? {x: 0, y: 0},
      };

      if (typeof updated.width === 'number' && Number.isFinite(updated.width)) {
        merged.width = updated.width;
      }
      if (
        typeof updated.height === 'number' &&
        Number.isFinite(updated.height)
      ) {
        merged.height = updated.height;
      }
      return merged;
    });
  }

  private async _performLayout(
    nodesToLayout: NodeBase[],
    edgesToLayout: any[],
    signal?: AbortSignal,
  ): Promise<LayoutNode[]> {
    if (nodesToLayout.length === 0) return [];

    const activeSignal = signal ?? new AbortController().signal;
    const options: LayoutOptions = {
      direction: this.layoutDirection,
      padding: this.layoutPadding,
      signal: activeSignal,
    };

    // 1. Check custom layoutAdapters registry first
    if (
      this.layoutAdapters &&
      Object.hasOwn(this.layoutAdapters, this.layoutStrategy)
    ) {
      const adapter = this.layoutAdapters[this.layoutStrategy];
      if (typeof adapter === 'function') {
        const result = await adapter(nodesToLayout, edgesToLayout, options);
        if (activeSignal.aborted) {
          return nodesToLayout as LayoutNode[];
        }
        return this._normalizeLayoutResult(nodesToLayout, result);
      }
    }

    if (this.layoutStrategy === 'tree') {
      try {
        const d3h = await loadD3Hierarchy();
        if (activeSignal.aborted) {
          return nodesToLayout as LayoutNode[];
        }

        const parentByTarget = new Map<string, string | undefined>();
        for (const edge of edgesToLayout) {
          if (!parentByTarget.has(edge.target)) {
            parentByTarget.set(edge.target, edge.source);
          }
        }

        const stratifier = d3h
          .stratify()
          .id((d: any) => d.id)
          .parentId((d: any) => parentByTarget.get(d.id));

        const root = stratifier(nodesToLayout);

        const isHorizontal = this.layoutDirection === 'LR';
        const siblingSpacing = isHorizontal
          ? Math.max(this.layoutPadding * 2, 90)
          : 210;
        const depthSpacing = isHorizontal
          ? 250
          : Math.max(this.layoutPadding * 3, 130);

        const treeLayout = d3h.tree().nodeSize([siblingSpacing, depthSpacing]);

        treeLayout(root);

        const nodeMap = new Map();
        root.descendants().forEach((d) => {
          if (isHorizontal) {
            nodeMap.set(d.id, {x: d.y, y: d.x});
          } else {
            nodeMap.set(d.id, {x: d.x, y: d.y});
          }
        });

        return nodesToLayout.map((node) => {
          const pos = nodeMap.get(node.id) || {x: 0, y: 0};
          return {
            ...node,
            position: pos,
          } as LayoutNode;
        });
      } catch (e) {
        console.warn(
          'Tree layout failed (multiple parents or cycles detected). Falling back to hierarchical.',
          e,
        );
        // Fallback to dagre below
      }
    }

    if (this.layoutStrategy === 'organic') {
      // Organic Layout (D3-Force)
      const d3 = await loadD3Force();
      if (activeSignal.aborted) {
        return nodesToLayout as LayoutNode[];
      }
      const simulationNodes = nodesToLayout.map((n) => ({
        id: n.id,
        type: n.type,
        x: n.position?.x ?? 0,
        y: n.position?.y ?? 0,
        width: n.measured?.width || 150,
        height: n.measured?.height || 50,
      }));

      // Only include links where both source and target exist in the current set
      const nodeIds = new Set(nodesToLayout.map((n) => n.id));
      const validLinks = edgesToLayout
        .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
        .map((e) => ({
          source: e.source,
          target: e.target,
        }));

      const simulation = d3
        .forceSimulation(simulationNodes as any)
        .force(
          'link',
          d3
            .forceLink(validLinks)
            .id((d: any) => d.id)
            .distance(this.layoutPadding * 4),
        )
        .force('charge', d3.forceManyBody().strength(-800))
        .force(
          'collide',
          d3
            .forceCollide()
            .radius(
              (d: any) => Math.max(d.width, d.height) / 2 + this.layoutPadding,
            ),
        )
        .force('center', d3.forceCenter(400, 300))
        // Add horizontal bias to prevent tangling:
        // pull inputs to the left, outputs to the right, and others to the center
        .force(
          'x',
          d3
            .forceX()
            .x((d: any) => {
              if (d.type === 'input') return 100;
              if (d.type === 'output') return 700;
              return 400;
            })
            .strength(0.1),
        )
        .stop();

      // Time-slice D3-Force simulation across animation frames with convergence check
      const gen = this._layoutGeneration;
      let tick = 0;
      const maxTicks = 300;
      const minAlpha = simulation.alphaMin();
      while (tick < maxTicks && simulation.alpha() > minAlpha) {
        if (activeSignal.aborted || gen !== this._layoutGeneration) {
          return nodesToLayout as LayoutNode[];
        }
        const sliceStart = performance.now();
        while (
          tick < maxTicks &&
          simulation.alpha() > minAlpha &&
          (tick < 20 || performance.now() - sliceStart < 10)
        ) {
          simulation.tick();
          tick++;
        }
        if (tick < maxTicks && simulation.alpha() > minAlpha) {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
          );
        }
      }

      return nodesToLayout.map((node, i) => {
        const simNode = simulationNodes[i];
        return {
          ...node,
          position: {
            x: simNode.x - simNode.width / 2,
            y: simNode.y - simNode.height / 2,
          },
        } as LayoutNode;
      });
    }

    // Hierarchical Layout (Dagre) - Default
    const dagre = await loadDagre();
    if (activeSignal.aborted) {
      return nodesToLayout as LayoutNode[];
    }

    // Resolve valid, cycle-free parentId links so compound mode is only enabled
    // when parent-child hierarchy exists (keeping flat graphs fast).
    const nodeIdSet = new Set(nodesToLayout.map((n) => String(n.id)));
    const rawParentMap = new Map<string, string>();
    for (const node of nodesToLayout) {
      const id = String(node.id);
      const pid = node.parentId !== undefined ? String(node.parentId) : '';
      if (pid && pid !== id && nodeIdSet.has(pid)) {
        rawParentMap.set(id, pid);
      }
    }

    const validParentLinks = new Map<string, string>();
    for (const [childId, parentId] of rawParentMap.entries()) {
      // Guard against parent cycles (e.g. A -> B -> A)
      const visited = new Set<string>([childId]);
      let curr: string | undefined = parentId;
      let hasCycle = false;
      while (curr !== undefined) {
        if (visited.has(curr)) {
          hasCycle = true;
          break;
        }
        visited.add(curr);
        curr = rawParentMap.get(curr);
      }
      if (!hasCycle) {
        validParentLinks.set(childId, parentId);
      }
    }

    const isCompound = validParentLinks.size > 0;
    const compoundParentIds = new Set<string>(validParentLinks.values());

    const g = new dagre.graphlib.Graph(
      isCompound ? {multigraph: true, compound: true} : {multigraph: true},
    );
    g.setGraph({});
    g.setDefaultEdgeLabel(() => ({}));

    g.graph().rankdir = this.layoutDirection;
    g.graph().nodesep = this.layoutPadding;
    g.graph().edgesep = this.layoutPadding;
    g.graph().ranksep = this.layoutPadding * 2;

    nodesToLayout.forEach((node) => {
      const id = String(node.id);
      if (compoundParentIds.has(id)) {
        g.setNode(id, {label: node.id});
      } else {
        const width =
          node.measured?.width ||
          (typeof node.width === 'number' ? node.width : 150);
        const height =
          node.measured?.height ||
          (typeof node.height === 'number' ? node.height : 50);
        g.setNode(id, {label: node.id, width, height});
      }
    });

    if (isCompound) {
      for (const [childId, parentId] of validParentLinks.entries()) {
        g.setParent(childId, parentId);
      }
    }

    // CRITICAL STABILITY CHECK:
    // Only add edges if all non-compound nodes have dimensions.
    const allNodesHaveDimensions = nodesToLayout.every((n) => {
      const id = String(n.id);
      if (compoundParentIds.has(id)) return true;
      return Boolean(
        (n.measured?.width && n.measured.width > 0) ||
        (typeof n.width === 'number' && n.width > 0),
      );
    });

    if (allNodesHaveDimensions && edgesToLayout.length > 0) {
      edgesToLayout.forEach((edge) => {
        const v = String(edge.source);
        const w = String(edge.target);
        const name = String(edge.id);
        // Dagre throws if an edge connects directly to/from a compound parent node.
        if (
          isCompound &&
          (compoundParentIds.has(v) || compoundParentIds.has(w))
        ) {
          return;
        }
        // Ensure BOTH nodes exist in Dagre graph before adding edge
        if (g.hasNode(v) && g.hasNode(w)) {
          // Providing {} as the value is required for some dagre versions to avoid 'points' error
          g.setEdge(v, w, {}, name);
        }
      });
    }

    try {
      dagre.layout(g);
    } catch (e) {
      console.error('LitFlow: Dagre layout engine failed', e);
      return nodesToLayout as LayoutNode[];
    }

    return nodesToLayout.map((node) => {
      const id = String(node.id);
      const graphNode = g.node(id);
      // Fallback if dagre didn't position the node
      if (
        !graphNode ||
        graphNode.x === undefined ||
        graphNode.y === undefined ||
        graphNode.width === undefined ||
        graphNode.height === undefined
      ) {
        return {...node, position: node.position || {x: 0, y: 0}} as LayoutNode;
      }

      const absX = graphNode.x - graphNode.width / 2;
      const absY = graphNode.y - graphNode.height / 2;

      let x = absX;
      let y = absY;

      const parentId = validParentLinks.get(id);
      if (parentId !== undefined) {
        const parentGraphNode = g.node(parentId);
        if (
          parentGraphNode &&
          parentGraphNode.x !== undefined &&
          parentGraphNode.y !== undefined &&
          parentGraphNode.width !== undefined &&
          parentGraphNode.height !== undefined
        ) {
          const parentAbsX = parentGraphNode.x - parentGraphNode.width / 2;
          const parentAbsY = parentGraphNode.y - parentGraphNode.height / 2;
          x = absX - parentAbsX;
          y = absY - parentAbsY;
        }
      }

      const nextNode: LayoutNode = {
        ...node,
        position: {x, y},
      };

      if (compoundParentIds.has(id)) {
        nextNode.width = graphNode.width;
        nextNode.height = graphNode.height;
      }

      return nextNode;
    });
  }

  /** Array of edge objects connecting nodes in the flow graph. */
  @property({type: Array})
  set edges(edges: any[]) {
    const validEdges = Array.isArray(edges)
      ? edges.filter(
          (edge) =>
            edge !== null &&
            edge !== undefined &&
            typeof edge === 'object' &&
            !Array.isArray(edge),
        )
      : [];
    this._state.edges.set(validEdges);
    this._edgesByNode.clear();
    this._edgeMap.clear();
    this._edgeIndexMap.clear();
    this._selectedEdgeIds.clear();
    for (let i = 0; i < validEdges.length; i++) {
      const edge = validEdges[i];
      if (edge.id !== undefined) {
        this._edgeMap.set(edge.id, edge);
        this._edgeIndexMap.set(edge.id, i);
        if (edge.selected) {
          this._selectedEdgeIds.add(edge.id);
        }
      }
      if (edge.source) {
        let list = this._edgesByNode.get(edge.source);
        if (!list) {
          list = [];
          this._edgesByNode.set(edge.source, list);
        }
        list.push(edge);
      }
      if (edge.target && edge.target !== edge.source) {
        let list = this._edgesByNode.get(edge.target);
        if (!list) {
          list = [];
          this._edgesByNode.set(edge.target, list);
        }
        list.push(edge);
      }
    }
    if (
      this._pendingReconnect &&
      !validEdges.some((edge) => edge.id === this._pendingReconnect?.edgeId)
    ) {
      this._clearPendingReconnect();
    }
    this._edgeElementsDirty = true;
    this._edgeBundlesDirty = true;
    this._notifyChange();
  }

  get edges() {
    const edges = this._state.edges.get();
    return Array.isArray(edges) ? edges : [];
  }

  private _viewportState: Viewport = {x: 0, y: 0, zoom: 1};

  private _applyViewportState(val: Viewport) {
    const prevZoom = this._viewportState.zoom;
    this._viewportState = val;
    this._state.transform.set([val.x, val.y, val.zoom]);
    this._state.zoomPercent.set(Math.round(val.zoom * 100));
    if (this._viewport) {
      this._viewport.style.transform = `translate(${val.x}px, ${val.y}px) scale(${val.zoom})`;
      this._viewport.style.setProperty(
        '--lit-flow-zoom',
        String(val.zoom || 1),
      );
    }
    if (val.zoom !== prevZoom) {
      this._syncEdgeUpdaterRadii(val.zoom);
    }
    this._syncConnectionOverlay();
    this._updateNodeToolbars();
    this._scheduleViewportCullReconcile(val);
  }

  private _getNormalizedViewportPadding(): number {
    return typeof this.viewportPadding === 'number' &&
      Number.isFinite(this.viewportPadding)
      ? Math.max(0, this.viewportPadding)
      : 200;
  }

  private _getViewportDimensions(): {width: number; height: number} {
    let width =
      this._width || this.offsetWidth || this._renderer?.clientWidth || 0;
    let height =
      this._height || this.offsetHeight || this._renderer?.clientHeight || 0;
    if (width <= 0 || height <= 0) {
      const rect = (this._renderer ?? this).getBoundingClientRect();
      if (width <= 0 && rect.width > 0) width = rect.width;
      if (height <= 0 && rect.height > 0) height = rect.height;
    }
    return {width, height};
  }

  private _getVisibleViewportRect(): Rect | null {
    if (!this.onlyRenderVisibleElements || this._isMeasuring) {
      return null;
    }
    const {width, height} = this._getViewportDimensions();
    if (width <= 0 || height <= 0) {
      return null;
    }
    return getViewportRect(
      this._viewportState,
      width,
      height,
      this._getNormalizedViewportPadding(),
    );
  }

  private _ensureSpatialGrid(): void {
    if (!this._spatialGridDirty) return;
    this._spatialGrid.rebuild(this._state.nodeLookup, this._state.nodeOrigin);
    this._spatialGridDirty = false;
  }

  private _syncSpatialGridNodes(ids: Iterable<string>): void {
    if (!this.onlyRenderVisibleElements) {
      this._spatialGridDirty = true;
      return;
    }
    if (this._spatialGridDirty) {
      return;
    }
    for (const id of ids) {
      const node = this._state.nodeLookup.get(id);
      if (node) {
        this._spatialGrid.upsert(
          id,
          getNodeBoundingRect(node, this._state.nodeOrigin),
        );
      } else {
        this._spatialGrid.remove(id);
      }
    }
  }

  private _collectPinnedNodeIds(): Set<string> {
    const pinned = new Set<string>();
    for (const node of this.nodes) {
      if (node.selected) {
        pinned.add(node.id);
      }
    }
    for (const id of this._draggingNodeIds) {
      pinned.add(id);
    }
    if (this._resizingNodeId) {
      pinned.add(this._resizingNodeId);
    }
    if (this._editingNodeId) {
      pinned.add(this._editingNodeId);
    }
    if (this._pendingConnectHandle?.nodeId) {
      pinned.add(this._pendingConnectHandle.nodeId);
    }
    if (this._pendingFocusTarget?.type === 'node') {
      pinned.add(this._pendingFocusTarget.id);
    }
    const conn = this._state.connectionInProgress.get();
    if (conn?.inProgress) {
      if (conn.fromNode?.id) {
        pinned.add(conn.fromNode.id);
      }
      if (conn.toNode?.id) {
        pinned.add(conn.toNode.id);
      }
    }
    if (this._reconnectingEdgeId) {
      const edge = this.edges.find((e) => e.id === this._reconnectingEdgeId);
      if (edge) {
        if (edge.source) pinned.add(edge.source);
        if (edge.target) pinned.add(edge.target);
      }
    }
    if (this._pendingReconnect?.edgeId) {
      const edge = this.edges.find(
        (e) => e.id === this._pendingReconnect?.edgeId,
      );
      if (edge) {
        if (edge.source) pinned.add(edge.source);
        if (edge.target) pinned.add(edge.target);
      }
    }
    return pinned;
  }

  private _scheduleViewportCullReconcile(nextViewport: Viewport): void {
    if (!this.onlyRenderVisibleElements || this._isMeasuring) {
      return;
    }
    const last = this._lastCullViewport;
    if (last) {
      const padding = this._getNormalizedViewportPadding();
      const moveThreshold = padding > 0 ? Math.min(50, padding * 0.25) : 0;
      const dx = Math.abs(nextViewport.x - last.x);
      const dy = Math.abs(nextViewport.y - last.y);
      const baseZoom = last.zoom > 0 ? last.zoom : 1;
      const dZoom = Math.abs(nextViewport.zoom - last.zoom) / baseZoom;
      if (dx < moveThreshold && dy < moveThreshold && dZoom < 0.05) {
        return;
      }
    }
    if (this._cullRafId !== null) {
      return;
    }
    this._cullRafId = requestAnimationFrame(() => {
      this._cullRafId = null;
      if (!this.isConnected || !this.onlyRenderVisibleElements) {
        return;
      }
      this._lastCullViewport = {...this._viewportState};
      this._cullRevision++;
    });
  }

  set viewport(val: Viewport) {
    this._applyViewportState(val);
    if (this._panZoom) {
      void this._panZoom.setViewport(val);
    }
  }

  get viewport(): Viewport {
    return this._viewportState;
  }

  private _boundOnPaletteAddNode = (e: Event) => {
    const customEvent = e as CustomEvent<{type?: string; label?: string}>;
    this.addNodeFromPalette(
      customEvent.detail?.type || 'default',
      customEvent.detail?.label,
    );
  };

  connectedCallback() {
    super.connectedCallback();
    this._setupConnectionWatcher();
    this.addEventListener('palette-add-node', this._boundOnPaletteAddNode);
    window.addEventListener('keydown', this._boundOnWindowKeyDown);
    window.addEventListener('keyup', this._boundOnWindowKeyUp);
    window.addEventListener('blur', this._boundOnWindowBlur);
    this._hasSlottedBackground = !!this.querySelector('[slot="background"]');
    this._discoverNodes();
    this._resizeObserver = new ResizeObserver((entries) => {
      const nodeTargets: Array<{id: string; el: HTMLElement}> = [];
      let portalResized = false;
      for (const entry of entries) {
        if (entry.target === this) {
          this._width = entry.contentRect.width;
          this._height = entry.contentRect.height;
        } else {
          const el = entry.target as HTMLElement;
          if (el.hasAttribute('data-portal')) {
            const borderBox = entry.borderBoxSize?.[0];
            const width = borderBox?.inlineSize ?? entry.contentRect.width;
            const height = borderBox?.blockSize ?? entry.contentRect.height;
            if (width > 0 || height > 0) {
              const prev = this._portalDimensions.get(el);
              if (!prev || prev.width !== width || prev.height !== height) {
                this._portalDimensions.set(el, {width, height});
                portalResized = true;
              }
            }
          } else {
            const id = el.dataset.id;
            if (id) {
              nodeTargets.push({id, el});
            }
          }
        }
      }
      if (nodeTargets.length > 0) {
        this._batchUpdateNodeDimensions(nodeTargets).catch((err) => {
          console.warn('Failed to update node dimensions:', err);
        });
      }
      if (portalResized) {
        this._updateNodeToolbars();
      }
    });
    this._resizeObserver.observe(this);
  }

  private _boundOnPointerDown = (e: PointerEvent) => this._onPointerDown(e);
  private _boundOnWindowKeyDown = (e: KeyboardEvent) =>
    this._onWindowKeyDown(e);
  private _boundOnWindowKeyUp = (e: KeyboardEvent) => this._onWindowKeyUp(e);
  private _boundOnWindowBlur = () => this._resetPanActivationKey();

  disconnectedCallback() {
    super.disconnectedCallback();
    this._activeResizeCleanup?.();
    if (this._cullRafId !== null) {
      cancelAnimationFrame(this._cullRafId);
      this._cullRafId = null;
    }
    this._draggingNodeIds.clear();
    this._teardownConnectionWatcher();
    this._cancelPendingLayout();
    this._clearPendingConnect();
    this._clearPendingReconnect();
    this._clearConnectionErrorFeedback();
    if (this._selectionStart || this._selectionRect) {
      if (this._selectionPointerId !== null && this._renderer) {
        try {
          this._renderer.releasePointerCapture(this._selectionPointerId);
        } catch {
          // Ignore if pointer capture is not active (e.g. synthetic events or jsdom)
        }
      }
      this._selectionPointerId = null;
      this._selectionStart = null;
      this._selectionRect = null;
      this._syncSelectionOverlay();
    }
    this.removeEventListener('palette-add-node', this._boundOnPaletteAddNode);
    window.removeEventListener('keydown', this._boundOnWindowKeyDown);
    window.removeEventListener('keyup', this._boundOnWindowKeyUp);
    window.removeEventListener('blur', this._boundOnWindowBlur);
    this._panActivationKeyPressed = false;
    this._resizeObserver?.disconnect();
    this._renderer?.removeEventListener(
      'pointerdown',
      this._boundOnPointerDown,
      {capture: true},
    );
    this._panZoom?.destroy();
    this._panZoom = undefined;
    for (const drag of this._drags.values()) {
      drag.destroy();
    }
    this._drags.clear();
    this._dragElements.clear();
    this._edgeElements.clear();
    this._imperativelyPatchedNodeIds.clear();
    this._imperativelyPatchedEdgeIds.clear();
    this._selectionToolbarKey = '';
    this._nodeToolbars.clear();
    this._toolbarPortals.clear();
    this._portalDimensions.clear();
    this._minimapEl = null;
    this._diagnostics.clear();
  }

  private _measureNodeHandles(
    node: InternalNodeBase,
    el: HTMLElement,
    zoom: number,
    existingNodeRect?: DOMRect,
  ) {
    const handles = el.querySelectorAll('lit-handle');
    if (!handles || handles.length === 0) return;

    const nodeRect = existingNodeRect ?? el.getBoundingClientRect();
    if (nodeRect.width === 0 && nodeRect.height === 0) return;

    const sourceBounds: any[] = [];
    const targetBounds: any[] = [];

    handles.forEach((h: any) => {
      const dot = h.querySelector?.(
        '.lit-flow__handle-dot',
      ) as HTMLElement | null;
      const dotBounds = dot?.getBoundingClientRect();
      const bounds =
        dotBounds && (dotBounds.width > 0 || dotBounds.height > 0)
          ? dotBounds
          : h.getBoundingClientRect();
      const handleData = {
        id: h.handleId || h.getAttribute('data-handleid') || null,
        nodeId: node.id,
        type: h.type || h.getAttribute('type'),
        position: h.position || h.getAttribute('data-handlepos'),
        x: (bounds.left - nodeRect.left) / zoom,
        y: (bounds.top - nodeRect.top) / zoom,
        width: bounds.width / zoom,
        height: bounds.height / zoom,
      };

      if (h.type === 'source') sourceBounds.push(handleData);
      else targetBounds.push(handleData);
    });

    node.internals.handleBounds = {
      source: sourceBounds,
      target: targetBounds,
    };
  }

  private async _batchUpdateNodeDimensions(
    targets: Array<{id: string; el: HTMLElement}>,
  ) {
    const filteredTargets = this._resizingNodeId
      ? targets.filter((t) => t.id !== this._resizingNodeId)
      : targets;
    if (filteredTargets.length === 0) return;
    await Promise.all(
      filteredTargets.map(async ({el}) => {
        if ((el as any).updateComplete) {
          await (el as any).updateComplete;
        }
      }),
    );
    if (!this.isConnected) return;

    const zoom = this._state.transform.get()[2] || 1;
    let anyUpdated = false;
    const updatedIds: string[] = [];

    for (const {id, el} of filteredTargets) {
      if (id === this._resizingNodeId) continue;
      const node = this._state.nodeLookup.get(id);
      if (!node) continue;

      if (el.shadowRoot !== null) {
        this._diagnostics.warn('litflow-001', id, {
          nodeId: id,
          tagName: el.tagName.toLowerCase(),
        });
      }

      const nodeRect = el.getBoundingClientRect();
      node.measured = {
        width: nodeRect.width / zoom,
        height: nodeRect.height / zoom,
      };

      const userNode = this._userNodeMap.get(id);
      if (userNode) {
        userNode.measured = node.measured;
      }

      this._measureNodeHandles(node, el, zoom, nodeRect);

      updatedIds.push(id);
      anyUpdated = true;
    }

    if (anyUpdated) {
      const expandedParentIds = this._expandParentBounds(updatedIds);
      updateAbsolutePositions(
        this._state.nodeLookup,
        this._state.parentLookup,
        {
          nodeOrigin: this._state.nodeOrigin,
          nodeExtent: this._state.nodeExtent,
        },
      );
      this._syncSpatialGridNodes([...updatedIds, ...expandedParentIds]);
      this._graphVersion++;
      this._state.nodes.set([...this.nodes]);
      this._updateNodeToolbars();
      this._notifyChange();
    }
  }

  private _announce(message: string) {
    this._liveAnnouncement = message;
    const liveEl = this._liveRegionRef.value;
    if (liveEl && liveEl.textContent !== message) {
      liveEl.textContent = message;
    }
  }

  private _updateConnectionInProgress(conn: any) {
    if (conn?.inProgress) {
      this._state.connectionInProgress.set(conn);
      this._syncConnectionOverlay();
      const validity =
        conn.isValid === true ? true : conn.isValid === false ? false : null;
      if (validity !== this._lastAnnouncedConnectionValidity) {
        this._lastAnnouncedConnectionValidity = validity;
        if (validity === true) {
          this._announce('Valid connection target');
        } else if (validity === false) {
          this._announce('Invalid connection target');
        }
      }
    } else {
      this._clearConnectionInProgress();
    }
  }

  private _clearConnectionInProgress() {
    this._state.connectionInProgress.set(null);
    this._syncConnectionOverlay();
    this._lastAnnouncedConnectionValidity = null;
  }

  private _notifySelectionChange() {
    let selectedNodes: LitFlowNode[];
    if (this._selectedNodeIds.size === 0) {
      selectedNodes = [];
    } else if (this._selectedNodeIds.size === 1) {
      const [onlyId] = this._selectedNodeIds;
      const node = this._userNodeMap.get(onlyId) as LitFlowNode | undefined;
      selectedNodes = node ? [node] : [];
    } else {
      selectedNodes = this.nodes.filter((n) => n.selected);
    }

    let selectedEdges: any[];
    if (this._selectedEdgeIds.size === 0) {
      selectedEdges = [];
    } else if (this._selectedEdgeIds.size === 1) {
      const [onlyId] = this._selectedEdgeIds;
      const edge = this._edgeMap.get(onlyId);
      selectedEdges = edge ? [edge] : [];
    } else {
      selectedEdges = this.edges.filter((e) => e.selected);
    }

    if (selectedNodes.length > 0 || selectedEdges.length > 0) {
      this._announce(
        `Selected ${selectedNodes.length} node${selectedNodes.length === 1 ? '' : 's'}, ${selectedEdges.length} edge${selectedEdges.length === 1 ? '' : 's'}`,
      );
    } else {
      this._announce('Selection cleared');
    }
    this.dispatchEvent(
      new CustomEvent('selection-change', {
        detail: {
          nodes: selectedNodes,
          edges: selectedEdges,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /**
   * Selects all visible (non-hidden) nodes and edges, emitting `nodes-change`,
   * `edges-change`, and `selection-change` events and announcing the selection.
   */
  selectAll() {
    const nodeChanges: Array<{id: string; type: 'select'; selected: boolean}> =
      [];
    for (const node of this.nodes) {
      if (!node.hidden && !node.selected) {
        nodeChanges.push({id: node.id, type: 'select', selected: true});
      }
    }

    const edgeChanges: Array<{id: string; type: 'select'; selected: boolean}> =
      [];
    for (const edge of this.edges) {
      if (!edge.hidden && !edge.selected) {
        edgeChanges.push({id: edge.id, type: 'select', selected: true});
      }
    }

    this._applySelectionChanges({
      nodeChanges,
      edgeChanges,
      emitItemChanges: true,
      order: 'nodes-first',
    });
  }

  private _emitChanges(eventName: 'nodes-change', changes: NodeChange[]): void;
  private _emitChanges(eventName: 'edges-change', changes: EdgeChange[]): void;
  private _emitChanges(
    eventName: 'nodes-change' | 'edges-change',
    changes: NodeChange[] | EdgeChange[],
  ) {
    if (changes.length === 0) return;
    this.dispatchEvent(
      new CustomEvent(eventName, {
        detail: {changes},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _emitNodeEvent(
    type:
      | 'node-click'
      | 'node-dblclick'
      | 'node-mouseenter'
      | 'node-mouseleave'
      | 'node-contextmenu',
    nodeId: string,
    event: MouseEvent,
    cancelable = false,
  ) {
    const node = this.getNode(nodeId);
    if (!node) return;
    const customEvent = new CustomEvent<NodePointerEventDetail>(type, {
      detail: {node, event},
      bubbles: true,
      composed: true,
      cancelable,
    });
    const allowed = this.dispatchEvent(customEvent);
    if (cancelable && (!allowed || customEvent.defaultPrevented)) {
      event.preventDefault();
    }
  }

  private _emitEdgeEvent(
    type:
      | 'edge-click'
      | 'edge-dblclick'
      | 'edge-mouseenter'
      | 'edge-mouseleave'
      | 'edge-contextmenu',
    edgeId: string,
    event: MouseEvent,
    cancelable = false,
  ) {
    const edge = this.getEdge(edgeId);
    if (!edge) return;
    const customEvent = new CustomEvent<EdgePointerEventDetail>(type, {
      detail: {edge, event},
      bubbles: true,
      composed: true,
      cancelable,
    });
    const allowed = this.dispatchEvent(customEvent);
    if (cancelable && (!allowed || customEvent.defaultPrevented)) {
      event.preventDefault();
    }
  }

  private _emitPaneEvent(
    type: 'pane-click' | 'pane-dblclick' | 'pane-contextmenu',
    event: MouseEvent,
    cancelable = false,
  ) {
    const position = this.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    const customEvent = new CustomEvent<PanePointerEventDetail>(type, {
      detail: {event, position},
      bubbles: true,
      composed: true,
      cancelable,
    });
    const allowed = this.dispatchEvent(customEvent);
    if (cancelable && (!allowed || customEvent.defaultPrevented)) {
      event.preventDefault();
    }
  }

  private _cloneSnapshot(
    nodes: NodeBase[],
    edges: EdgeBase[],
  ): {nodes: NodeBase[]; edges: EdgeBase[]} {
    try {
      return structuredClone({nodes, edges});
    } catch {
      return {
        nodes: nodes.map((n) => ({
          ...n,
          position: n.position ? {...n.position} : {x: 0, y: 0},
          data: n.data ? {...(n.data as Record<string, unknown>)} : {},
        })),
        edges: edges.map((e) => ({...e})),
      };
    }
  }

  private _captureSnapshot(): {nodes: NodeBase[]; edges: EdgeBase[]} {
    return this._cloneSnapshot(this.nodes, this.edges);
  }

  private _pushHistorySnapshot(snapshot?: {
    nodes: NodeBase[];
    edges: EdgeBase[];
  }) {
    if (this.disableHistory || this.historyLimit <= 0) return;
    this._undoStack.push(snapshot ?? this._captureSnapshot());
    while (this._undoStack.length > this.historyLimit) {
      this._undoStack.shift();
    }
    this._redoStack = [];
  }

  get canUndo(): boolean {
    return !this.disableHistory && this._undoStack.length > 0;
  }

  get canRedo(): boolean {
    return !this.disableHistory && this._redoStack.length > 0;
  }

  undo(): boolean {
    if (!this.canUndo) return false;
    const previous = this._undoStack.pop()!;
    this._redoStack.push(this._captureSnapshot());
    while (this._redoStack.length > this.historyLimit) {
      this._redoStack.shift();
    }
    this._editingNodeId = null;
    const restored = this._cloneSnapshot(previous.nodes, previous.edges);
    this.nodes = restored.nodes;
    this.edges = restored.edges;
    this._announce('Undid last change');
    return true;
  }

  redo(): boolean {
    if (!this.canRedo) return false;
    const next = this._redoStack.pop()!;
    this._undoStack.push(this._captureSnapshot());
    while (this._undoStack.length > this.historyLimit) {
      this._undoStack.shift();
    }
    this._editingNodeId = null;
    const restored = this._cloneSnapshot(next.nodes, next.edges);
    this.nodes = restored.nodes;
    this.edges = restored.edges;
    this._announce('Redid change');
    return true;
  }

  private _patchEdgeSelectionDom(edge: any, selected: boolean): boolean {
    const entry = this._edgeElements.get(edge.id);
    if (!entry) return false;

    const {styleInfo, strokeColor} = this._sanitizeEdgeStyle(edge, selected);
    const customMarkersNeeded = new Map<
      string,
      {id: string; type: string; color: string}
    >();
    const markerEndId = this._resolveMarkerId(
      edge.markerEnd,
      selected,
      strokeColor,
      customMarkersNeeded,
    );
    const markerStartId = this._resolveMarkerId(
      edge.markerStart,
      selected,
      strokeColor,
      customMarkersNeeded,
    );

    if (customMarkersNeeded.size > 0) {
      for (const markerId of customMarkersNeeded.keys()) {
        if (!this.shadowRoot?.getElementById(markerId)) {
          return false;
        }
      }
    }

    entry.g.classList.toggle('selected', selected);
    entry.g.setAttribute('aria-pressed', selected ? 'true' : 'false');

    if (entry.edgePath) {
      const resolvedStroke = selected
        ? 'var(--lit-flow-edge-selected-stroke, var(--md-sys-color-primary, #005ac1))'
        : 'var(--lit-flow-edge-stroke, var(--md-sys-color-outline, #74777f))';
      entry.edgePath.setAttribute('stroke', resolvedStroke);
      entry.edgePath.setAttribute('stroke-width', selected ? '3' : '2');

      if (styleInfo.stroke !== undefined) {
        entry.edgePath.style.setProperty('stroke', String(styleInfo.stroke));
      } else {
        entry.edgePath.style.removeProperty('stroke');
      }

      if (styleInfo['stroke-width'] !== undefined) {
        entry.edgePath.style.setProperty(
          'stroke-width',
          String(styleInfo['stroke-width']),
        );
      } else {
        entry.edgePath.style.removeProperty('stroke-width');
      }

      entry.edgePath.setAttribute(
        'marker-end',
        markerEndId ? `url(#${markerEndId})` : '',
      );
      entry.edgePath.setAttribute(
        'marker-start',
        markerStartId ? `url(#${markerStartId})` : '',
      );
    }

    return true;
  }

  private _syncSelectionToolbar() {
    const host = this._selectionToolbarHostRef.value;
    if (!host) return;

    let primarySelectedNode: LitFlowNode | undefined;
    let resizableSelectedNode: LitFlowNode | undefined;

    for (const id of this._selectedNodeIds) {
      if (this._hiddenNodeIds.has(id)) continue;
      const node = this._userNodeMap.get(id) as LitFlowNode | undefined;
      if (!node || !node.selected) continue;
      if (!primarySelectedNode) {
        primarySelectedNode = node;
      }
      if (!resizableSelectedNode && (node as any).resizable) {
        resizableSelectedNode = node;
      }
      if (primarySelectedNode && resizableSelectedNode) {
        break;
      }
    }

    this._primarySelectedNodeId = primarySelectedNode?.id ?? null;
    this._resizableSelectedNodeId = resizableSelectedNode?.id ?? null;

    const showSelectionToolbar =
      !!primarySelectedNode && (this.nodesDraggable || !!resizableSelectedNode);

    const moveStepX = this.snapToGrid ? this.snapGrid[0] : 20;
    const moveStepY = this.snapToGrid ? this.snapGrid[1] : 20;
    const nextKey = showSelectionToolbar
      ? `${this.nodesDraggable ? 1 : 0}:${resizableSelectedNode ? 1 : 0}:${this._pendingMoveNodeId ? 1 : 0}:${moveStepX}:${moveStepY}`
      : 'hidden';
    if (nextKey === this._selectionToolbarKey) {
      return;
    }
    this._selectionToolbarKey = nextKey;

    if (!showSelectionToolbar) {
      litRender(nothing, host);
      return;
    }

    litRender(
      html`<div
        class="lit-flow__selection-toolbar nopan"
        role="toolbar"
        aria-label="Selected node actions"
        @click="${(e: Event) => e.stopPropagation()}"
        @pointerdown="${(e: Event) => e.stopPropagation()}"
      >
        ${
          this.nodesDraggable && primarySelectedNode
            ? html`
                <button
                  type="button"
                  class="move-mode-toggle"
                  aria-pressed="${this._pendingMoveNodeId ? 'true' : 'false'}"
                  aria-label="Move node"
                  title="Click to activate Move mode, then click destination on canvas"
                  @click="${() => {
                    if (this._pendingMoveNodeId) {
                      this._pendingMoveNodeId = null;
                      this._announce('Move mode cancelled');
                    } else if (this._primarySelectedNodeId) {
                      this._pendingMoveNodeId = this._primarySelectedNodeId;
                      this._announce(
                        'Move mode active. Click on the canvas to place the selected node, or press Escape to cancel.',
                      );
                    }
                  }}"
                >
                  Move
                </button>
                <button
                  type="button"
                  class="move-left"
                  aria-label="Move Left"
                  title="Move Left"
                  @click="${() => this._moveSelectedNodesBy(-moveStepX, 0)}"
                >
                  ←
                </button>
                <button
                  type="button"
                  class="move-up"
                  aria-label="Move Up"
                  title="Move Up"
                  @click="${() => this._moveSelectedNodesBy(0, -moveStepY)}"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="move-down"
                  aria-label="Move Down"
                  title="Move Down"
                  @click="${() => this._moveSelectedNodesBy(0, moveStepY)}"
                >
                  ↓
                </button>
                <button
                  type="button"
                  class="move-right"
                  aria-label="Move Right"
                  title="Move Right"
                  @click="${() => this._moveSelectedNodesBy(moveStepX, 0)}"
                >
                  →
                </button>
              `
            : ''
        }
        ${
          this.nodesDraggable && resizableSelectedNode
            ? html`<div class="toolbar-divider" role="separator"></div>`
            : ''
        }
        ${
          resizableSelectedNode
            ? html`
                <button
                  type="button"
                  class="resize-w-minus"
                  aria-label="W-, decrease width"
                  title="Decrease Width"
                  @click="${() => {
                    if (this._resizableSelectedNodeId) {
                      this._resizeNodeBy(this._resizableSelectedNodeId, -20, 0);
                    }
                  }}"
                >
                  W-
                </button>
                <button
                  type="button"
                  class="resize-w-plus"
                  aria-label="W+, increase width"
                  title="Increase Width"
                  @click="${() => {
                    if (this._resizableSelectedNodeId) {
                      this._resizeNodeBy(this._resizableSelectedNodeId, 20, 0);
                    }
                  }}"
                >
                  W+
                </button>
                <button
                  type="button"
                  class="resize-h-minus"
                  aria-label="H-, decrease height"
                  title="Decrease Height"
                  @click="${() => {
                    if (this._resizableSelectedNodeId) {
                      this._resizeNodeBy(this._resizableSelectedNodeId, 0, -20);
                    }
                  }}"
                >
                  H-
                </button>
                <button
                  type="button"
                  class="resize-h-plus"
                  aria-label="H+, increase height"
                  title="Increase Height"
                  @click="${() => {
                    if (this._resizableSelectedNodeId) {
                      this._resizeNodeBy(this._resizableSelectedNodeId, 0, 20);
                    }
                  }}"
                >
                  H+
                </button>
              `
            : ''
        }
      </div>`,
      host,
    );
  }

  private _applySelectionChanges(options: {
    nodeChanges?: Array<{id: string; type: 'select'; selected: boolean}>;
    edgeChanges?: Array<{id: string; type: 'select'; selected: boolean}>;
    emitItemChanges?: boolean;
    notifySelection?: boolean;
    order?: 'nodes-first' | 'edges-first';
  }): boolean {
    const nodeChanges = options.nodeChanges ?? [];
    const edgeChanges = options.edgeChanges ?? [];
    if (nodeChanges.length === 0 && edgeChanges.length === 0) {
      return false;
    }

    if (nodeChanges.length > 1) {
      nodeChanges.sort(
        (a, b) =>
          (this._nodeIndexMap.get(a.id) ?? 0) -
          (this._nodeIndexMap.get(b.id) ?? 0),
      );
    }
    if (edgeChanges.length > 1) {
      edgeChanges.sort(
        (a, b) =>
          (this._edgeIndexMap.get(a.id) ?? 0) -
          (this._edgeIndexMap.get(b.id) ?? 0),
      );
    }

    let needsFullRender = false;

    for (const change of nodeChanges) {
      const userNode = this._userNodeMap.get(change.id);
      if (userNode) {
        userNode.selected = change.selected;
      }
      const internalNode = this._state.nodeLookup.get(change.id);
      if (internalNode) {
        internalNode.selected = change.selected;
      }
      if (change.selected) {
        this._selectedNodeIds.add(change.id);
      } else {
        this._selectedNodeIds.delete(change.id);
      }

      const nodeEl = this._dragElements.get(change.id);
      if (nodeEl) {
        nodeEl.toggleAttribute('selected', change.selected);
        nodeEl.setAttribute(
          'aria-describedby',
          change.selected
            ? 'lit-flow-state-selected'
            : 'lit-flow-state-unselected',
        );
        this._imperativelyPatchedNodeIds.add(change.id);
      } else if (
        this.hasUpdated &&
        userNode &&
        !userNode.hidden &&
        !this._hiddenNodeIds.has(change.id)
      ) {
        needsFullRender = true;
      }
    }

    for (const change of edgeChanges) {
      let edge = this._edgeMap.get(change.id);
      if (edge) {
        if (Object.isFrozen(edge)) {
          const cloned = {...edge, selected: change.selected};
          const edgesArr = this._state.edges.get();
          const idx = edgesArr.indexOf(edge);
          if (idx !== -1) {
            edgesArr[idx] = cloned;
          }
          this._edgeMap.set(change.id, cloned);
          const sourceList = this._edgesByNode.get(edge.source);
          if (sourceList) {
            const sIdx = sourceList.indexOf(edge);
            if (sIdx !== -1) sourceList[sIdx] = cloned;
          }
          if (edge.target && edge.target !== edge.source) {
            const targetList = this._edgesByNode.get(edge.target);
            if (targetList) {
              const tIdx = targetList.indexOf(edge);
              if (tIdx !== -1) targetList[tIdx] = cloned;
            }
          }
          edge = cloned;
        } else {
          edge.selected = change.selected;
        }
      }

      if (change.selected) {
        this._selectedEdgeIds.add(change.id);
      } else {
        this._selectedEdgeIds.delete(change.id);
      }

      if (edge) {
        const customEntry = this._resolveEdgeEntry(edge.type);
        if (customEntry !== null) {
          needsFullRender = true;
        } else if (this._patchEdgeSelectionDom(edge, change.selected)) {
          this._imperativelyPatchedEdgeIds.add(change.id);
        } else if (this.hasUpdated && !edge.hidden) {
          needsFullRender = true;
        }
      }
    }

    this._syncSelectionToolbar();
    this._updateNodeToolbars();

    if (needsFullRender) {
      this.requestUpdate();
    }

    if (options.emitItemChanges) {
      const emitNode = () => {
        if (nodeChanges.length > 0) {
          this._notifyChange();
          this._emitChanges('nodes-change', nodeChanges);
        }
      };
      const emitEdge = () => {
        if (edgeChanges.length > 0) {
          this._notifyChange();
          this._emitChanges('edges-change', edgeChanges);
        }
      };
      if (options.order === 'edges-first') {
        emitEdge();
        emitNode();
      } else {
        emitNode();
        emitEdge();
      }
    } else {
      this._notifyChange();
    }

    if (options.notifySelection !== false) {
      this._notifySelectionChange();
    }
    return true;
  }

  private _clearSelection(): boolean {
    if (this._selectedNodeIds.size === 0 && this._selectedEdgeIds.size === 0) {
      return false;
    }

    const nodeChanges: Array<{id: string; type: 'select'; selected: boolean}> =
      [];
    for (const id of this._selectedNodeIds) {
      nodeChanges.push({id, type: 'select', selected: false});
    }

    const edgeChanges: Array<{id: string; type: 'select'; selected: boolean}> =
      [];
    for (const id of this._selectedEdgeIds) {
      edgeChanges.push({id, type: 'select', selected: false});
    }

    return this._applySelectionChanges({
      nodeChanges,
      edgeChanges,
      emitItemChanges: false,
    });
  }

  private _selectItem(kind: 'node' | 'edge', id: string, multi: boolean) {
    type SelectChange = {id: string; type: 'select'; selected: boolean};
    const primaryChanges: SelectChange[] = [];

    if (kind === 'node') {
      const target = this._userNodeMap.get(id);
      if (multi) {
        if (target) {
          primaryChanges.push({id, type: 'select', selected: !target.selected});
        }
      } else {
        for (const selectedId of this._selectedNodeIds) {
          if (selectedId !== id) {
            primaryChanges.push({
              id: selectedId,
              type: 'select',
              selected: false,
            });
          }
        }
        if (target && !target.selected) {
          primaryChanges.push({id, type: 'select', selected: true});
        }
      }
    } else {
      const target = this._edgeMap.get(id);
      if (multi) {
        if (target) {
          primaryChanges.push({id, type: 'select', selected: !target.selected});
        }
      } else {
        for (const selectedId of this._selectedEdgeIds) {
          if (selectedId !== id) {
            primaryChanges.push({
              id: selectedId,
              type: 'select',
              selected: false,
            });
          }
        }
        if (target && !target.selected) {
          primaryChanges.push({id, type: 'select', selected: true});
        }
      }
    }

    const primaryChanged =
      primaryChanges.length > 0 &&
      this._applySelectionChanges({
        nodeChanges: kind === 'node' ? primaryChanges : undefined,
        edgeChanges: kind === 'edge' ? primaryChanges : undefined,
        emitItemChanges: true,
        notifySelection: false,
      });

    // Read secondary collection after emitting the primary change event so
    // synchronous listeners that mutate the opposite collection are observed.
    let secondaryChanged = false;
    if (!multi) {
      const secondaryChanges: SelectChange[] = [];
      const secondarySelected =
        kind === 'node' ? this._selectedEdgeIds : this._selectedNodeIds;
      for (const selectedId of secondarySelected) {
        secondaryChanges.push({
          id: selectedId,
          type: 'select',
          selected: false,
        });
      }
      if (secondaryChanges.length > 0) {
        secondaryChanged = this._applySelectionChanges({
          nodeChanges: kind === 'edge' ? secondaryChanges : undefined,
          edgeChanges: kind === 'node' ? secondaryChanges : undefined,
          emitItemChanges: true,
          notifySelection: false,
        });
      }
    }

    if (primaryChanged || secondaryChanged) {
      this._notifySelectionChange();
    }
  }

  /**
   * Returns all current nodes in the flow.
   */
  getNodes(): NodeBase[] {
    return this.nodes;
  }

  /**
   * Returns a single node by ID, or `undefined` if not found.
   */
  getNode(id: string): NodeBase | undefined {
    return this._userNodeMap.get(id);
  }

  /**
   * Returns all current edges in the flow.
   */
  getEdges(): EdgeBase[] {
    return this.edges;
  }

  /**
   * Returns a single edge by ID, or `undefined` if not found.
   */
  getEdge(id: string): EdgeBase | undefined {
    return this.edges.find((edge) => edge.id === id);
  }

  /**
   * Computes the bounding rectangle enclosing the given nodes (or node IDs).
   */
  getNodesBounds(nodes: (NodeBase | InternalNodeBase | string)[]): Rect {
    return getSystemNodesBounds(nodes, {
      nodeOrigin: this._state.nodeOrigin,
      nodeLookup: this._state.nodeLookup,
    });
  }

  /**
   * Returns all nodes that intersect with the given node or rectangle.
   * When `partially` is `true` (default), any positive overlap counts; when `false`,
   * the target node/rect must be fully overlapped.
   */
  getIntersectingNodes(
    node: NodeBase | {id: string} | Rect,
    partially = true,
    nodes?: NodeBase[],
  ): NodeBase[] {
    const isRect = isRectObject(node);
    let nodeRect: Rect;

    if (isRect) {
      nodeRect = node;
    } else {
      const internalNode = this._state.nodeLookup.get(node.id);
      if (internalNode) {
        nodeRect = nodeToRect(internalNode, this._state.nodeOrigin);
      } else if ('position' in node && node.position) {
        nodeRect = nodeToRect(node as NodeBase, this._state.nodeOrigin);
      } else {
        return [];
      }
    }

    const candidates = nodes ?? this.nodes;
    const intersecting: NodeBase[] = [];

    for (const candidate of candidates) {
      if (!isRect && candidate.id === (node as {id: string}).id) {
        continue;
      }
      const internalCandidate = this._state.nodeLookup.get(candidate.id);
      const candidateRect = nodeToRect(
        internalCandidate ?? candidate,
        this._state.nodeOrigin,
      );
      const overlappingArea = getOverlappingArea(candidateRect, nodeRect);
      if (
        (partially && overlappingArea > 0) ||
        (!partially && isRectFullyOverlapped(overlappingArea, nodeRect))
      ) {
        intersecting.push(candidate);
      }
    }

    return intersecting;
  }

  /**
   * Returns all connections (edges) attached to a node, optionally filtered by
   * handle `type` (`'source'` or `'target'`) and `handleId`.
   */
  getNodeConnections(params?: {
    nodeId?: string;
    type?: HandleType;
    handleId?: string | null;
  }): NodeConnection[] {
    const {nodeId, type, handleId} = params ?? {};
    const connections: NodeConnection[] = [];

    for (const edge of this.edges) {
      const edgeSourceHandle = edge.sourceHandle ?? null;
      const edgeTargetHandle = edge.targetHandle ?? null;

      let matches = false;
      if (type === 'source') {
        const nodeMatches = nodeId === undefined || edge.source === nodeId;
        const handleMatches =
          handleId === undefined || edgeSourceHandle === (handleId ?? null);
        matches = nodeMatches && handleMatches;
      } else if (type === 'target') {
        const nodeMatches = nodeId === undefined || edge.target === nodeId;
        const handleMatches =
          handleId === undefined || edgeTargetHandle === (handleId ?? null);
        matches = nodeMatches && handleMatches;
      } else {
        const sourceMatches =
          (nodeId === undefined || edge.source === nodeId) &&
          (handleId === undefined || edgeSourceHandle === (handleId ?? null));
        const targetMatches =
          (nodeId === undefined || edge.target === nodeId) &&
          (handleId === undefined || edgeTargetHandle === (handleId ?? null));
        matches = sourceMatches || targetMatches;
      }

      if (matches) {
        connections.push({
          edgeId: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: edgeSourceHandle,
          targetHandle: edgeTargetHandle,
        });
      }
    }

    return connections;
  }

  /**
   * Replaces the nodes array directly or via a functional updater.
   */
  setNodes(payload: NodeBase[] | ((nodes: NodeBase[]) => NodeBase[])) {
    const nextNodes =
      typeof payload === 'function' ? payload(this.nodes) : payload;
    this.nodes = nextNodes;
  }

  /**
   * Replaces the edges array directly or via a functional updater.
   */
  setEdges(payload: EdgeBase[] | ((edges: EdgeBase[]) => EdgeBase[])) {
    const nextEdges =
      typeof payload === 'function' ? payload(this.edges) : payload;
    this.edges = nextEdges;
  }

  /**
   * Appends one or more nodes to the flow and emits `nodes-change` and `change`.
   */
  addNodes(payload: NodeBase | NodeBase[]) {
    const items = Array.isArray(payload) ? payload : [payload];
    if (items.length === 0) return;
    const changes: NodeChange[] = items.map((item) => ({type: 'add', item}));
    this.nodes = applyNodeChanges(changes, this.nodes);
    this._emitChanges('nodes-change', changes);
  }

  /**
   * Appends one or more edges to the flow and emits `edges-change` and `change`.
   */
  addEdges(payload: EdgeBase | EdgeBase[]) {
    const items = Array.isArray(payload) ? payload : [payload];
    if (items.length === 0) return;
    const changes: EdgeChange[] = items.map((item) => ({type: 'add', item}));
    this.edges = applyEdgeChanges(changes, this.edges);
    this._emitChanges('edges-change', changes);
  }

  /**
   * Updates a node by ID with a partial object or updater function.
   * Pass `{ replace: true }` to replace the node rather than merging top-level fields.
   */
  updateNode(
    id: string,
    nodeUpdate: Partial<NodeBase> | ((node: NodeBase) => Partial<NodeBase>),
    options?: {replace?: boolean},
  ) {
    const existing = this.getNode(id);
    if (!existing) return;
    const patch =
      typeof nodeUpdate === 'function' ? nodeUpdate(existing) : nodeUpdate;
    const nextNode: NodeBase = options?.replace
      ? ({...patch, id} as NodeBase)
      : ({...existing, ...patch, id} as NodeBase);
    const changes: NodeChange[] = [{id, type: 'replace', item: nextNode}];
    this.nodes = applyNodeChanges(changes, this.nodes);
    this._emitChanges('nodes-change', changes);
  }

  /**
   * Updates a node's `data` object by ID, merging keys by default (or replacing when `{ replace: true }`).
   */
  updateNodeData(
    id: string,
    dataUpdate:
      Record<string, unknown> | ((node: NodeBase) => Record<string, unknown>),
    options?: {replace?: boolean},
  ) {
    const existing = this.getNode(id);
    if (!existing) return;
    const patch =
      typeof dataUpdate === 'function' ? dataUpdate(existing) : dataUpdate;
    const nextData = options?.replace ? patch : {...existing.data, ...patch};
    this.updateNode(id, {data: nextData});
  }

  /**
   * Updates an edge by ID with a partial object or updater function.
   * Pass `{ replace: true }` to replace the edge rather than merging top-level fields.
   */
  updateEdge(
    id: string,
    edgeUpdate: Partial<EdgeBase> | ((edge: EdgeBase) => Partial<EdgeBase>),
    options?: {replace?: boolean},
  ) {
    const existing = this.getEdge(id);
    if (!existing) return;
    const patch =
      typeof edgeUpdate === 'function' ? edgeUpdate(existing) : edgeUpdate;
    const nextEdge: EdgeBase = options?.replace
      ? ({...patch, id} as EdgeBase)
      : ({...existing, ...patch, id} as EdgeBase);
    const changes: EdgeChange[] = [{id, type: 'replace', item: nextEdge}];
    this.edges = applyEdgeChanges(changes, this.edges);
    this._emitChanges('edges-change', changes);
  }

  /**
   * Updates an edge's `data` object by ID, merging keys by default (or replacing when `{ replace: true }`).
   */
  updateEdgeData(
    id: string,
    dataUpdate:
      Record<string, unknown> | ((edge: EdgeBase) => Record<string, unknown>),
    options?: {replace?: boolean},
  ) {
    const existing = this.getEdge(id);
    if (!existing) return;
    const patch =
      typeof dataUpdate === 'function' ? dataUpdate(existing) : dataUpdate;
    const nextData = options?.replace ? patch : {...existing.data, ...patch};
    this.updateEdge(id, {data: nextData});
  }

  private _deleteElements(
    {
      nodes = [],
      edges = [],
    }: {
      nodes?: (Partial<NodeBase> & {id: string})[];
      edges?: (Partial<EdgeBase> & {id: string})[];
    },
    options?: DeleteElementsOptions,
  ): {deletedNodes: NodeBase[]; deletedEdges: EdgeBase[]} {
    const requestedNodeIds = new Set(nodes.map((n) => n.id));
    const requestedEdgeIds = new Set(edges.map((e) => e.id));

    const deletedNodes = this.nodes.filter((n) => requestedNodeIds.has(n.id));
    const nodeIdsToRemove = new Set(deletedNodes.map((n) => n.id));

    const deletedEdges = this.edges.filter(
      (edge) =>
        requestedEdgeIds.has(edge.id) ||
        nodeIdsToRemove.has(edge.source) ||
        nodeIdsToRemove.has(edge.target),
    );

    if (deletedNodes.length === 0 && deletedEdges.length === 0) {
      return {deletedNodes: [], deletedEdges: []};
    }

    const activeEl = this.shadowRoot?.activeElement;
    const focusedNodeEl =
      activeEl instanceof Element
        ? activeEl.closest<HTMLElement>('.xyflow__node')
        : null;
    const focusedNodeId = focusedNodeEl?.dataset.id ?? null;
    const focusedEdgeEl =
      activeEl instanceof Element
        ? activeEl.closest<SVGElement>('.xyflow__edge')
        : null;
    const focusedEdgeId = focusedEdgeEl?.dataset.id ?? null;
    const edgeIdsToRemove = new Set(deletedEdges.map((e) => e.id));

    const focusWasOnDeletedNode =
      focusedNodeId !== null && nodeIdsToRemove.has(focusedNodeId);
    const focusWasOnDeletedEdge =
      focusedEdgeId !== null && edgeIdsToRemove.has(focusedEdgeId);

    if (
      deletedNodes.length > 0 &&
      (focusWasOnDeletedNode || options?.restoreFocus)
    ) {
      const visibleNodes = this.nodes.filter((n) => !n.hidden);
      const anchorIndex = focusWasOnDeletedNode
        ? visibleNodes.findIndex((n) => n.id === focusedNodeId)
        : visibleNodes.findIndex((n) => nodeIdsToRemove.has(n.id));

      let nextTargetId: string | null = null;
      if (anchorIndex >= 0) {
        for (let i = anchorIndex + 1; i < visibleNodes.length; i++) {
          if (!nodeIdsToRemove.has(visibleNodes[i].id)) {
            nextTargetId = visibleNodes[i].id;
            break;
          }
        }
        if (nextTargetId === null) {
          for (let i = anchorIndex - 1; i >= 0; i--) {
            if (!nodeIdsToRemove.has(visibleNodes[i].id)) {
              nextTargetId = visibleNodes[i].id;
              break;
            }
          }
        }
      } else {
        const firstSurviving = visibleNodes.find(
          (n) => !nodeIdsToRemove.has(n.id),
        );
        nextTargetId = firstSurviving?.id ?? null;
      }

      this._pendingFocusTarget = nextTargetId
        ? {type: 'node', id: nextTargetId}
        : {type: 'renderer'};
    } else if (
      deletedEdges.length > 0 &&
      (focusWasOnDeletedEdge || options?.restoreFocus)
    ) {
      this._pendingFocusTarget = {type: 'renderer'};
    }

    const nodeRemoveChanges: NodeChange[] = deletedNodes.map((n) => ({
      id: n.id,
      type: 'remove',
    }));
    const edgeRemoveChanges: EdgeChange[] = deletedEdges.map((edge) => ({
      id: edge.id,
      type: 'remove',
    }));

    if (nodeRemoveChanges.length > 0) {
      this.nodes = applyNodeChanges(nodeRemoveChanges, this.nodes);
    }
    if (edgeRemoveChanges.length > 0) {
      this.edges = applyEdgeChanges(edgeRemoveChanges, this.edges);
    }

    this._emitChanges('nodes-change', nodeRemoveChanges);
    this._emitChanges('edges-change', edgeRemoveChanges);
    this._notifySelectionChange();

    const announcementParts: string[] = [];
    if (deletedNodes.length > 0) {
      announcementParts.push(
        `${deletedNodes.length} node${deletedNodes.length === 1 ? '' : 's'}`,
      );
    }
    if (deletedEdges.length > 0) {
      announcementParts.push(
        `${deletedEdges.length} edge${deletedEdges.length === 1 ? '' : 's'}`,
      );
    }
    if (announcementParts.length > 0) {
      this._announce(`Deleted ${announcementParts.join(' and ')}`);
    }

    if (deletedNodes.length > 0) {
      this.dispatchEvent(
        new CustomEvent('nodes-delete', {
          detail: {nodes: deletedNodes},
          bubbles: true,
          composed: true,
        }),
      );
    }
    if (deletedEdges.length > 0) {
      this.dispatchEvent(
        new CustomEvent('edges-delete', {
          detail: {edges: deletedEdges},
          bubbles: true,
          composed: true,
        }),
      );
    }

    return {deletedNodes, deletedEdges};
  }

  /**
   * Deletes the specified nodes and edges, cascading removal to any edges connected
   * to deleted nodes, and dispatches `nodes-change`, `edges-change`, `selection-change`,
   * `nodes-delete`, `edges-delete`, and `change`.
   */
  async deleteElements(
    params: {
      nodes?: (Partial<NodeBase> & {id: string})[];
      edges?: (Partial<EdgeBase> & {id: string})[];
    },
    options?: DeleteElementsOptions,
  ): Promise<{deletedNodes: NodeBase[]; deletedEdges: EdgeBase[]}> {
    return this._deleteElements(params, options);
  }

  /**
   * Serializes the current flow state (`nodes`, `edges`, and `viewport`) into a plain object snapshot.
   */
  toObject(): LitFlowObject {
    const viewport = this.getViewport();
    return {
      nodes: this.nodes.map((node) => ({
        ...node,
        position: {...node.position},
        data: node.data ? {...node.data} : {},
      })),
      edges: this.edges.map((edge) => ({
        ...edge,
        ...(edge.data ? {data: {...edge.data}} : {}),
      })),
      viewport: {x: viewport.x, y: viewport.y, zoom: viewport.zoom},
    };
  }

  /**
   * Restores `nodes`, `edges`, and `viewport` from a snapshot produced by `toObject()`.
   * Pass `{ validate: true }` (or `ValidateFlowOptions`) to emit structured
   * validation diagnostics through `FlowDiagnostics` (`flow-error` events).
   * Optionally pass a custom `validator` or register one with
   * `registerFlowValidator()`.
   */
  fromObject(
    snapshot: Partial<LitFlowObject>,
    options?: FromObjectOptions,
  ): FlowValidationResult | undefined {
    let validationResult: FlowValidationResult | undefined;
    if (options?.validate) {
      const validator =
        options.validator ?? getRegisteredFlowValidator() ?? validateFlow;
      const validateOptions: ValidateFlowOptions = {
        nodeTypes: this.nodeTypes,
        edgeTypes: this.edgeTypes,
        partial: true,
        ...(typeof options.validate === 'object' ? options.validate : {}),
      };
      validationResult = validator(snapshot, validateOptions);
      for (const diagnostic of [
        ...validationResult.errors,
        ...validationResult.warnings,
      ]) {
        this._diagnostics.reportValidation(diagnostic);
      }
    }
    if (!snapshot || typeof snapshot !== 'object') {
      return validationResult;
    }
    if (Array.isArray(snapshot.nodes)) {
      this.nodes = snapshot.nodes;
    }
    if (Array.isArray(snapshot.edges)) {
      this.edges = snapshot.edges;
    }
    if (snapshot.viewport) {
      this.viewport = {
        x: snapshot.viewport.x,
        y: snapshot.viewport.y,
        zoom: snapshot.viewport.zoom,
      };
    }
    return validationResult;
  }

  /**
   * Lazily imports `@ghchinoy/litflow/validate` and restores `nodes`, `edges`,
   * and `viewport` from a snapshot with validation enabled.
   */
  async fromObjectValidated(
    snapshot: Partial<LitFlowObject>,
    options?: ValidateFlowOptions | FromObjectOptions,
  ): Promise<FlowValidationResult> {
    let validator: FlowValidator | undefined;
    let validateOption: boolean | ValidateFlowOptions = true;

    if (options && typeof options === 'object') {
      if ('validate' in options || 'validator' in options) {
        const fromOpts = options as FromObjectOptions;
        validator = fromOpts.validator;
        if (fromOpts.validate !== undefined && fromOpts.validate !== false) {
          validateOption = fromOpts.validate;
        }
      } else {
        validateOption = options as ValidateFlowOptions;
      }
    }

    if (!validator) {
      const mod = await import('./validate');
      validator = mod.validateFlow;
    }

    return this.fromObject(snapshot, {
      validate: validateOption,
      validator,
    })!;
  }

  /**
   * Returns the current viewport `{ x, y, zoom }`.
   */
  getViewport(): Viewport {
    if (this._panZoom) {
      return this._panZoom.getViewport();
    }
    return {...this._viewportState};
  }

  /**
   * Sets the viewport to `{ x, y, zoom }` with optional animation options,
   * keeping `XYPanZoom`, internal transform signals, and the DOM in sync.
   */
  async setViewport(
    viewport: Viewport,
    options?: ViewportHelperFunctionOptions,
  ): Promise<boolean> {
    if (!this._panZoom) {
      this._applyViewportState(viewport);
      return false;
    }
    return this._panZoom.setViewport(viewport, options);
  }

  /**
   * Returns the current viewport zoom level.
   */
  getZoom(): number {
    return this.getViewport().zoom;
  }

  /**
   * Zooms the viewport in by a factor of `1.2`.
   */
  async zoomIn(options?: ViewportHelperFunctionOptions): Promise<boolean> {
    if (!this._panZoom) {
      const nextZoom = Math.min(this.maxZoom, this._viewportState.zoom * 1.2);
      this._applyViewportState({...this._viewportState, zoom: nextZoom});
      return false;
    }
    return this._panZoom.scaleBy(1.2, options);
  }

  /**
   * Zooms the viewport out by a factor of `1 / 1.2`.
   */
  async zoomOut(options?: ViewportHelperFunctionOptions): Promise<boolean> {
    if (!this._panZoom) {
      const nextZoom = Math.max(this.minZoom, this._viewportState.zoom / 1.2);
      this._applyViewportState({...this._viewportState, zoom: nextZoom});
      return false;
    }
    return this._panZoom.scaleBy(1 / 1.2, options);
  }

  /**
   * Zooms the viewport to an exact zoom level (clamped to `[minZoom, maxZoom]`).
   */
  async zoomTo(
    zoomLevel: number,
    options?: ViewportHelperFunctionOptions,
  ): Promise<boolean> {
    if (!this._panZoom) {
      const clampedZoom = Math.max(
        this.minZoom,
        Math.min(this.maxZoom, zoomLevel),
      );
      this._applyViewportState({...this._viewportState, zoom: clampedZoom});
      return false;
    }
    return this._panZoom.scaleTo(zoomLevel, options);
  }

  /**
   * Centers the viewport on flow coordinates `(x, y)` with optional zoom and animation.
   */
  async setCenter(
    x: number,
    y: number,
    options?: SetCenterOptions,
  ): Promise<boolean> {
    const nextZoom =
      options?.zoom !== undefined
        ? Math.max(this.minZoom, Math.min(this.maxZoom, options.zoom))
        : this.getZoom();
    const width =
      this._width || this.offsetWidth || this._renderer?.clientWidth || 0;
    const height =
      this._height || this.offsetHeight || this._renderer?.clientHeight || 0;
    const centerX = width / 2 - x * nextZoom;
    const centerY = height / 2 - y * nextZoom;

    return this.setViewport({x: centerX, y: centerY, zoom: nextZoom}, options);
  }

  /**
   * Fits the viewport to enclose the specified flow-space rectangle `bounds`.
   */
  async fitBounds(bounds: Rect, options?: FitBoundsOptions): Promise<boolean> {
    const width =
      this._width || this.offsetWidth || this._renderer?.clientWidth || 0;
    const height =
      this._height || this.offsetHeight || this._renderer?.clientHeight || 0;
    if (width === 0 || height === 0) return false;

    const viewport = getViewportForBounds(
      bounds,
      width,
      height,
      this.minZoom,
      this.maxZoom,
      options?.padding ?? 0.1,
    );
    return this.setViewport(viewport, options);
  }

  /**
   * Converts viewport/client screen coordinates (e.g. `event.clientX`, `event.clientY`)
   * into flow canvas coordinates by subtracting the renderer bounding rect.
   */
  screenToFlowPosition(
    clientPosition: XYPosition,
    options?: {snapToGrid?: boolean},
  ): XYPosition {
    const rect = (
      this._cachedRendererEl ??
      this._renderer ??
      this
    ).getBoundingClientRect();
    return pointToRendererPoint(
      {
        x: clientPosition.x - rect.left,
        y: clientPosition.y - rect.top,
      },
      this._state.transform.get(),
      options?.snapToGrid ?? false,
      this.snapGrid,
    );
  }

  /**
   * Converts flow canvas coordinates into viewport/client screen coordinates.
   */
  flowToScreenPosition(flowPosition: XYPosition): XYPosition {
    const rect = (this._renderer ?? this).getBoundingClientRect();
    const point = rendererPointToPoint(
      flowPosition,
      this._state.transform.get(),
    );
    return {
      x: point.x + rect.left,
      y: point.y + rect.top,
    };
  }

  /**
   * Projects a screen position (relative to the flow container) to canvas coordinates.
   * Useful for Drag & Drop and context menus.
   */
  project(position: {x: number; y: number}): {x: number; y: number} {
    const [tx, ty, zoom] = this._state.transform.get();
    return {
      x: (position.x - tx) / zoom,
      y: (position.y - ty) / zoom,
    };
  }

  /**
   * Fits the view to the current visible nodes.
   * Supports both positional `(padding, duration)` and an options object
   * `{ padding, duration, minZoom, maxZoom }`. Omitted values fall back to the
   * element's `fit-view-*`, `min-zoom`, and `max-zoom` properties.
   */
  async fitView(
    optionsOrPadding?: number | FitViewOptions,
    durationArg?: number,
  ) {
    if (!this._panZoom || this.nodes.length === 0) return;

    const opts: FitViewOptions =
      typeof optionsOrPadding === 'object' && optionsOrPadding !== null
        ? optionsOrPadding
        : {
            padding: optionsOrPadding,
            duration: durationArg,
          };

    const padding = opts.padding ?? this.fitViewPadding;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReducedMotion
      ? 0
      : (opts.duration ?? this.fitViewDuration);
    const effectiveMinZoom = Math.max(
      this.minZoom,
      opts.minZoom ?? this.fitViewMinZoom ?? this.minZoom,
    );
    const effectiveMaxZoom = Math.min(
      this.maxZoom,
      opts.maxZoom ?? this.fitViewMaxZoom,
    );

    const visibleNodes = Array.from(this._state.nodeLookup.values()).filter(
      (n) => !this._hiddenNodeIds.has(n.id),
    );
    if (visibleNodes.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    visibleNodes.forEach((node) => {
      const {x, y} = node.internals.positionAbsolute;
      const width = node.measured.width || 150;
      const height = node.measured.height || 50;

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + width);
      maxY = Math.max(maxY, y + height);
    });

    const graphWidth = maxX - minX;
    const graphHeight = maxY - minY;
    const containerWidth = this.offsetWidth;
    const containerHeight = this.offsetHeight;

    if (containerWidth === 0 || containerHeight === 0) {
      this._diagnostics.warn('004', 'container', {
        width: containerWidth,
        height: containerHeight,
      });
      return;
    }

    const zoomX =
      graphWidth > 0 ? (containerWidth - padding * 2) / graphWidth : 1;
    const zoomY =
      graphHeight > 0 ? (containerHeight - padding * 2) / graphHeight : 1;

    const zoom = Math.max(
      effectiveMinZoom,
      Math.min(zoomX, zoomY, effectiveMaxZoom),
    );

    const x = (containerWidth - graphWidth * zoom) / 2 - minX * zoom;
    const y = (containerHeight - graphHeight * zoom) / 2 - minY * zoom;

    await this._panZoom.setViewport({x, y, zoom}, {duration});
  }

  private _collectReachable(
    startId: string,
    allEdges: any[],
    dir: 'downstream' | 'upstream',
  ): Set<string> {
    const adj = new Map<string, string[]>();
    for (const edge of allEdges) {
      const key = dir === 'downstream' ? edge.source : edge.target;
      const val = dir === 'downstream' ? edge.target : edge.source;
      const list = adj.get(key);
      if (list) list.push(val);
      else adj.set(key, [val]);
    }
    const visited = new Set<string>([startId]);
    const queue: string[] = [startId];
    for (let head = 0; head < queue.length; head++) {
      const neighbors = adj.get(queue[head]) || [];
      for (const nextId of neighbors) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
    return visited;
  }

  private _toEmphasisIdSet(
    ids: readonly string[] | ReadonlySet<string> | null | undefined,
  ): Set<string> {
    const result = new Set<string>();
    if (!ids) return result;
    for (const id of ids) {
      result.add(String(id));
    }
    return result;
  }

  private _collectSubgraphIds(
    nodeId: string,
    direction: 'downstream' | 'upstream' | 'both' = 'downstream',
  ): {nodeIds: Set<string>; edgeIds: Set<string>} {
    const allEdges = this._state.edges.get();
    let nodeIds: Set<string>;

    if (direction === 'both') {
      const downstream = this._collectReachable(nodeId, allEdges, 'downstream');
      const upstream = this._collectReachable(nodeId, allEdges, 'upstream');
      nodeIds = new Set<string>([...downstream, ...upstream]);
    } else {
      nodeIds = this._collectReachable(nodeId, allEdges, direction);
    }

    const edgeIds = new Set<string>();
    for (const edge of allEdges) {
      if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
        edgeIds.add(edge.id);
      }
    }

    return {nodeIds, edgeIds};
  }

  private _restoreIsolationHidden(shouldFitView: boolean) {
    const hadHiddenNodes = this._isolationHiddenNodeIds.size > 0;
    const hadHiddenEdges = this._isolationHiddenEdgeIds.size > 0;

    if (hadHiddenNodes) {
      const toRestore = this._isolationHiddenNodeIds;
      this.nodes = this.nodes.map((node) =>
        toRestore.has(node.id) ? {...node, hidden: false} : node,
      );
      this._isolationHiddenNodeIds = new Set<string>();
    }

    if (hadHiddenEdges) {
      const toRestore = this._isolationHiddenEdgeIds;
      this.edges = this.edges.map((edge) =>
        toRestore.has(edge.id) ? {...edge, hidden: false} : edge,
      );
      this._isolationHiddenEdgeIds = new Set<string>();
    }

    if (shouldFitView) {
      setTimeout(() => this.fitView(), 100);
    }
  }

  private _applyHideIsolation(
    nodeId: string,
    direction: 'downstream' | 'upstream' | 'both',
    shouldFitView: boolean,
  ) {
    const allNodes = this._state.nodes.get();
    const allEdges = this._state.edges.get();
    const {nodeIds: nodesToKeep, edgeIds: edgesToKeep} =
      this._collectSubgraphIds(nodeId, direction);

    const prevHiddenNodes = this._isolationHiddenNodeIds;
    const nextHiddenNodes = new Set<string>();
    const nextNodes = allNodes.map((node) => {
      const wasIsolated = prevHiddenNodes.has(node.id);
      const wasPreExistingHidden = Boolean(node.hidden) && !wasIsolated;

      if (nodesToKeep.has(node.id)) {
        return wasIsolated ? {...node, hidden: false} : node;
      }

      if (wasPreExistingHidden) {
        return node;
      }

      nextHiddenNodes.add(node.id);
      return node.hidden ? node : {...node, hidden: true};
    });

    const prevHiddenEdges = this._isolationHiddenEdgeIds;
    const nextHiddenEdges = new Set<string>();
    const nextEdges = allEdges.map((edge) => {
      const wasIsolated = prevHiddenEdges.has(edge.id);
      const wasPreExistingHidden = Boolean(edge.hidden) && !wasIsolated;

      if (edgesToKeep.has(edge.id)) {
        return wasIsolated ? {...edge, hidden: false} : edge;
      }

      if (wasPreExistingHidden) {
        return edge;
      }

      nextHiddenEdges.add(edge.id);
      return edge.hidden ? edge : {...edge, hidden: true};
    });

    this._isolationHiddenNodeIds = nextHiddenNodes;
    this._isolationHiddenEdgeIds = nextHiddenEdges;
    this.nodes = nextNodes;
    this.edges = nextEdges;

    if (shouldFitView) {
      // Fit view to the isolated subgraph after a short delay to allow for rendering
      setTimeout(() => this.fitView(), 100);
    }
  }

  /**
   * Focuses on a subgraph starting from `nodeId` using either non-destructive dimming (`'dim'`)
   * or hide isolation (`'hide'`).
   * In `'dim'` mode, `fitView` defaults to `false` to preserve the current viewport transform.
   */
  focusSubgraph(
    nodeId: string,
    direction: 'downstream' | 'upstream' | 'both' = 'downstream',
    options?: FocusSubgraphOptions,
  ) {
    const mode: FocusMode = options?.mode ?? 'dim';
    const shouldFitView = options?.fitView ?? mode === 'hide';

    if (mode === 'hide') {
      this.clearEmphasis();
      this._applyHideIsolation(nodeId, direction, shouldFitView);
      return;
    }

    if (
      this._isolationHiddenNodeIds.size > 0 ||
      this._isolationHiddenEdgeIds.size > 0
    ) {
      this._restoreIsolationHidden(false);
    }

    const {nodeIds, edgeIds} = this._collectSubgraphIds(nodeId, direction);
    this.highlightedNodeIds = Array.from(nodeIds);
    this.highlightedEdgeIds = Array.from(edgeIds);

    if (shouldFitView) {
      setTimeout(() => this.fitView(), 100);
    }
  }

  /**
   * Clears declarative highlight/dim emphasis without mutating `nodes`, `edges`,
   * or the current viewport transform.
   */
  clearEmphasis() {
    this.highlightedNodeIds = [];
    this.highlightedEdgeIds = [];
  }

  /**
   * Isolates a subgraph by hiding all nodes and edges not connected to the specified node.
   * For `'both'`, unions downstream descendants and upstream ancestors independently so
   * unrelated sibling branches are excluded.
   * @param nodeId The ID of the node to focus on.
   * @param direction The direction of the traversal ('downstream', 'upstream', or 'both').
   */
  isolateSubgraph(
    nodeId: string,
    direction: 'downstream' | 'upstream' | 'both' = 'downstream',
  ) {
    this.clearEmphasis();
    this._applyHideIsolation(nodeId, direction, true);
  }

  /**
   * Clears any subgraph isolation, restoring only nodes and edges that were hidden
   * by isolation while preserving pre-existing `hidden` flags.
   */
  clearIsolation() {
    this._restoreIsolationHidden(true);
  }

  private _isNodeCollapsed(node: NodeBase | undefined): boolean {
    if (!node) return false;
    const raw = (node as LitFlowNode).collapsed;
    if (typeof raw === 'boolean') return raw;
    return Boolean(
      (node.data as Record<string, unknown> | undefined)?.collapsed,
    );
  }

  private _getCollapsedSize(node: NodeBase | undefined): GroupSize {
    const candidate =
      (node as LitFlowNode | undefined)?.collapsedSize ??
      ((node?.data as Record<string, unknown> | undefined)?.collapsedSize as
        GroupSize | undefined);
    if (
      candidate &&
      typeof candidate.width === 'number' &&
      Number.isFinite(candidate.width) &&
      candidate.width > 0 &&
      typeof candidate.height === 'number' &&
      Number.isFinite(candidate.height) &&
      candidate.height > 0
    ) {
      return candidate;
    }
    return DEFAULT_COLLAPSED_GROUP_SIZE;
  }

  private _resolveParentPadding(
    parentNode: NodeBase,
    childNode: NodeBase,
  ): {top: number; right: number; bottom: number; left: number} {
    const raw =
      (parentNode as LitFlowNode).parentPadding ??
      (childNode as LitFlowNode).parentPadding;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const p = Math.max(0, raw);
      return {top: p, right: p, bottom: p, left: p};
    }
    if (raw && typeof raw === 'object') {
      return {
        top:
          typeof raw.top === 'number' && Number.isFinite(raw.top)
            ? Math.max(0, raw.top)
            : DEFAULT_PARENT_PADDING.top,
        right:
          typeof raw.right === 'number' && Number.isFinite(raw.right)
            ? Math.max(0, raw.right)
            : DEFAULT_PARENT_PADDING.right,
        bottom:
          typeof raw.bottom === 'number' && Number.isFinite(raw.bottom)
            ? Math.max(0, raw.bottom)
            : DEFAULT_PARENT_PADDING.bottom,
        left:
          typeof raw.left === 'number' && Number.isFinite(raw.left)
            ? Math.max(0, raw.left)
            : DEFAULT_PARENT_PADDING.left,
      };
    }
    return DEFAULT_PARENT_PADDING;
  }

  private _setsEqual(a: Set<string>, b: Set<string>): boolean {
    if (a.size !== b.size) return false;
    for (const value of a) {
      if (!b.has(value)) return false;
    }
    return true;
  }

  private _recomputeCollapsedHiddenIds(nodesList: NodeBase[] = this.nodes) {
    const collapsedIds = new Set<string>();
    const userHiddenIds = new Set<string>();

    for (const node of nodesList) {
      if (this._isNodeCollapsed(node)) {
        collapsedIds.add(node.id);
      }
      if (node.hidden) {
        userHiddenIds.add(node.id);
      }
    }

    const derivedHidden = new Set<string>();
    const queue = Array.from(collapsedIds);
    const visited = new Set<string>(collapsedIds);

    for (let i = 0; i < queue.length; i++) {
      const parentId = queue[i];
      const children = this._state.parentLookup.get(parentId);
      if (!children || children.size === 0) continue;
      for (const childId of children.keys()) {
        derivedHidden.add(childId);
        if (!visited.has(childId)) {
          visited.add(childId);
          queue.push(childId);
        }
      }
    }

    const nextHiddenIds = new Set<string>([...userHiddenIds, ...derivedHidden]);
    if (
      !this._setsEqual(this._collapsedNodeIds, collapsedIds) ||
      !this._setsEqual(this._hiddenNodeIds, nextHiddenIds)
    ) {
      this._edgeBundlesDirty = true;
    }
    this._collapsedNodeIds = collapsedIds;
    this._hiddenNodeIds = nextHiddenIds;
  }

  private _resolveEdgeEndpoint(nodeId: string): {
    nodeId: string;
    proxied: boolean;
  } | null {
    const node = this._state.nodeLookup.get(nodeId);
    if (!node) return null;

    if (this._collapsedNodeIds.size === 0 || !node.parentId) {
      if (this._hiddenNodeIds.has(nodeId)) return null;
      return {nodeId, proxied: false};
    }

    let highestCollapsedAncestor: string | null = null;
    const visited = this._endpointVisited;
    visited.clear();
    visited.add(nodeId);
    let parentId: string | undefined = node.parentId;

    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      if (this._collapsedNodeIds.has(parentId)) {
        highestCollapsedAncestor = parentId;
      }
      parentId = this._state.nodeLookup.get(parentId)?.parentId;
    }
    visited.clear();

    if (highestCollapsedAncestor !== null) {
      const ancestorUserNode = this._userNodeMap.get(highestCollapsedAncestor);
      if (ancestorUserNode?.hidden) return null;
      return {nodeId: highestCollapsedAncestor, proxied: true};
    }

    if (this._hiddenNodeIds.has(nodeId)) return null;
    return {nodeId, proxied: false};
  }

  private _expandParentBounds(
    childIds: Iterable<string>,
    options?: {syncDom?: boolean},
  ): Set<string> {
    const queue = Array.from(childIds);
    const modifiedParentIds = new Set<string>();
    const syncDom = Boolean(options?.syncDom);

    for (let i = 0; i < queue.length; i++) {
      const childId = queue[i];
      const childInternal = this._state.nodeLookup.get(childId);
      const childUser = this._userNodeMap.get(childId) as
        LitFlowNode | undefined;
      if (!childInternal || !childUser || !childInternal.parentId) continue;

      const parentId = childInternal.parentId;
      if (this._collapsedNodeIds.has(parentId)) continue;

      const parentInternal = this._state.nodeLookup.get(parentId);
      const parentUser = this._userNodeMap.get(parentId) as
        LitFlowNode | undefined;
      if (!parentInternal || !parentUser) continue;

      const shouldExpand = Boolean(
        childUser.expandParent || parentUser.expandParent,
      );
      if (!shouldExpand) continue;

      const pad = this._resolveParentPadding(parentUser, childUser);

      const childX = childInternal.position.x;
      const childY = childInternal.position.y;
      const childW =
        childInternal.measured?.width ||
        (typeof childUser.width === 'number' ? childUser.width : 150);
      const childH =
        childInternal.measured?.height ||
        (typeof childUser.height === 'number' ? childUser.height : 50);

      const parentW =
        parentInternal.measured?.width ||
        (typeof parentUser.width === 'number' ? parentUser.width : 200);
      const parentH =
        parentInternal.measured?.height ||
        (typeof parentUser.height === 'number' ? parentUser.height : 120);

      const shiftX = childX < pad.left ? pad.left - childX : 0;
      const shiftY = childY < pad.top ? pad.top - childY : 0;

      const requiredW = childX + shiftX + childW + pad.right;
      const requiredH = childY + shiftY + childH + pad.bottom;

      const nextParentW = Math.max(parentW + shiftX, requiredW);
      const nextParentH = Math.max(parentH + shiftY, requiredH);

      if (
        shiftX > 0 ||
        shiftY > 0 ||
        nextParentW > parentW ||
        nextParentH > parentH
      ) {
        if (shiftX > 0 || shiftY > 0) {
          parentInternal.position = {
            x: parentInternal.position.x - shiftX,
            y: parentInternal.position.y - shiftY,
          };
          parentInternal.internals.positionAbsolute = {
            x: parentInternal.internals.positionAbsolute.x - shiftX,
            y: parentInternal.internals.positionAbsolute.y - shiftY,
          };
          parentUser.position = {...parentInternal.position};

          const siblings = this._state.parentLookup.get(parentId);
          if (siblings) {
            for (const [siblingId, siblingInternal] of siblings.entries()) {
              siblingInternal.position = {
                x: siblingInternal.position.x + shiftX,
                y: siblingInternal.position.y + shiftY,
              };
              const siblingUser = this._userNodeMap.get(siblingId);
              if (siblingUser) {
                siblingUser.position = {...siblingInternal.position};
              }
            }
          }
        }

        parentInternal.measured = {width: nextParentW, height: nextParentH};
        parentUser.width = nextParentW;
        parentUser.height = nextParentH;
        parentUser.measured = {...parentInternal.measured};
        if (parentUser.style && typeof parentUser.style === 'object') {
          if (parentUser.style.width !== undefined) {
            parentUser.style = {
              ...parentUser.style,
              width: `${nextParentW}px`,
            };
          }
          if (parentUser.style.height !== undefined) {
            parentUser.style = {
              ...parentUser.style,
              height: `${nextParentH}px`,
            };
          }
        }

        if (syncDom) {
          const parentEl = this._dragElements.get(parentId);
          if (parentEl) {
            parentEl.style.width = `${nextParentW}px`;
            parentEl.style.height = `${nextParentH}px`;
            const abs = parentInternal.internals.positionAbsolute;
            parentEl.style.transform = `translate(${abs.x}px, ${abs.y}px)`;
          }
        }

        modifiedParentIds.add(parentId);
        queue.push(parentId);
      }
    }

    return modifiedParentIds;
  }

  private _onNodeDataChange(e: Event) {
    const detail = (e as CustomEvent<NodeDataChangeEventDetail>).detail;
    if (
      !detail ||
      typeof detail !== 'object' ||
      typeof detail.id !== 'string' ||
      detail.id.length === 0 ||
      !detail.data ||
      typeof detail.data !== 'object' ||
      Array.isArray(detail.data)
    ) {
      return;
    }
    this.updateNodeData(detail.id, detail.data);
  }

  private _onGroupCollapseEvent(e: Event) {
    const customEvent = e as CustomEvent<GroupCollapseEventDetail>;
    const detail = customEvent.detail;
    if (!detail || !detail.id) return;
    e.stopPropagation();
    this.toggleGroup(detail.id, detail.collapsed);
  }

  /**
   * Collapses or expands a group node by ID, dispatching a cancelable
   * `group-collapse` event. Preserves expanded dimensions and restores them on expand.
   */
  toggleGroup(id: string, collapsed?: boolean): boolean {
    const existing = this.getNode(id) as LitFlowNode | undefined;
    if (!existing) return false;

    const currentCollapsed = this._isNodeCollapsed(existing);
    const nextCollapsed =
      collapsed !== undefined ? Boolean(collapsed) : !currentCollapsed;
    if (nextCollapsed === currentCollapsed) return true;

    const event = new CustomEvent<GroupCollapseEventDetail>('group-collapse', {
      bubbles: true,
      composed: true,
      cancelable: true,
      detail: {id, collapsed: nextCollapsed},
    });
    const allowed = this.dispatchEvent(event);
    if (!allowed || event.defaultPrevented) {
      return false;
    }

    const internal = this._state.nodeLookup.get(id);
    const collapsedSize = this._getCollapsedSize(existing);

    const nextNodes = this.nodes.map((node) => {
      if (node.id !== id) return node;
      const litNode = node as LitFlowNode;
      const nextData = {
        ...(litNode.data || {}),
        collapsed: nextCollapsed,
      };

      if (nextCollapsed) {
        const currentWidth =
          typeof litNode.width === 'number'
            ? litNode.width
            : internal?.measured?.width;
        const currentHeight =
          typeof litNode.height === 'number'
            ? litNode.height
            : internal?.measured?.height;
        this._expandedGroupDimensions.set(id, {
          width: currentWidth,
          height: currentHeight,
          styleWidth: litNode.style?.width,
          styleHeight: litNode.style?.height,
        });

        const nextStyle =
          litNode.style && typeof litNode.style === 'object'
            ? {
                ...litNode.style,
                width: `${collapsedSize.width}px`,
                height: `${collapsedSize.height}px`,
              }
            : litNode.style;

        return {
          ...litNode,
          collapsed: true,
          data: nextData,
          width: collapsedSize.width,
          height: collapsedSize.height,
          ...(nextStyle ? {style: nextStyle} : {}),
        };
      } else {
        const cached = this._expandedGroupDimensions.get(id);
        this._expandedGroupDimensions.delete(id);

        const nextNode: LitFlowNode = {
          ...litNode,
          collapsed: false,
          data: nextData,
        };

        if (cached) {
          if (cached.width !== undefined) {
            nextNode.width = cached.width;
          } else {
            delete nextNode.width;
          }
          if (cached.height !== undefined) {
            nextNode.height = cached.height;
          } else {
            delete nextNode.height;
          }
          if (nextNode.style && typeof nextNode.style === 'object') {
            const nextStyle = {...nextNode.style};
            if (cached.styleWidth !== undefined) {
              nextStyle.width = cached.styleWidth;
            } else {
              delete nextStyle.width;
            }
            if (cached.styleHeight !== undefined) {
              nextStyle.height = cached.styleHeight;
            } else {
              delete nextStyle.height;
            }
            nextNode.style = nextStyle;
          }
        } else {
          delete nextNode.width;
          delete nextNode.height;
        }

        return nextNode;
      }
    });

    this.nodes = nextNodes;

    // Re-measure handles after DOM updates so newly rendered handles on
    // collapsed groups (or restored children) anchor proxied edges accurately.
    void this.updateComplete.then(() => {
      if (!this.isConnected) return;
      const el = this._dragElements.get(id);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          void this._batchUpdateNodeDimensions([{id, el}]);
        }
      }
    });

    return true;
  }

  /**
   * Expands all collapsed group nodes in the flow.
   */
  expandAllGroups() {
    const groupIds = this.nodes
      .filter(
        (n) =>
          (n.type === 'group' || this._state.parentLookup.has(n.id)) &&
          this._isNodeCollapsed(n),
      )
      .map((n) => n.id);
    for (const id of groupIds) {
      this.toggleGroup(id, false);
    }
  }

  /**
   * Collapses all expanded group nodes in the flow.
   */
  collapseAllGroups() {
    const groupIds = this.nodes
      .filter(
        (n) =>
          (n.type === 'group' || this._state.parentLookup.has(n.id)) &&
          !this._isNodeCollapsed(n),
      )
      .map((n) => n.id);
    for (const id of groupIds) {
      this.toggleGroup(id, true);
    }
  }

  private _updatePanZoom(userSelectionActive = Boolean(this._selectionStart)) {
    if (!this._panZoom) return;

    const panOnScrollSpeed =
      typeof this.panOnScrollSpeed === 'number' &&
      Number.isFinite(this.panOnScrollSpeed) &&
      this.panOnScrollSpeed > 0
        ? this.panOnScrollSpeed
        : 0.5;

    this._panZoom.update({
      noWheelClassName: 'nowheel',
      noPanClassName: 'nopan',
      preventScrolling: this.preventScrolling,
      panOnScroll: this.panOnScroll,
      panOnDrag: this.panOnDrag,
      panOnScrollMode: this.panOnScrollMode,
      panOnScrollSpeed,
      userSelectionActive,
      zoomOnPinch: this.zoomOnPinch,
      zoomOnScroll: this.zoomOnScroll,
      zoomOnDoubleClick: this.zoomOnDoubleClick,
      panActivationKeyPressed: this._panActivationKeyPressed,
      zoomActivationKeyPressed: false,
      lib: 'lit',
      onTransformChange: () => {},
      connectionInProgress: !!this._state.connectionInProgress.get(),
      paneDragThreshold: 0,
    });
  }

  firstUpdated() {
    if (this._renderer) {
      this._state.domNode = this._renderer;

      // Add capture listener for selection to intercept before D3
      this._renderer.addEventListener('pointerdown', this._boundOnPointerDown, {
        capture: true,
      });

      this._panZoom = XYPanZoom({
        domNode: this._renderer,
        minZoom: this.minZoom,
        maxZoom: this.maxZoom,
        translateExtent: this.translateExtent,
        viewport: this._viewportState,
        onDraggingChange: (dragging: boolean) => {
          this._renderer?.classList.toggle('dragging', dragging);
        },
        onPanZoom: (_, {x, y, zoom}) => {
          this._applyViewportState({x, y, zoom});
        },
      });

      if (this._viewport) {
        const {x, y, zoom} = this._viewportState;
        this._viewport.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
        this._viewport.style.setProperty('--lit-flow-zoom', String(zoom || 1));
      }

      this._updatePanZoom();
      this._state.panZoom = this._panZoom;

      const controls =
        this.shadowRoot?.querySelector<LitControls>('lit-controls');
      if (controls) {
        controls.panZoom = this._panZoom;
      }

      const minimap = this.shadowRoot?.querySelector<LitMinimap>('lit-minimap');
      if (minimap) {
        minimap.panZoom = this._panZoom;
      }

      this._syncSlottedBackgrounds();
    }

    if (this._connectionLayerEl) {
      this._connectionPathEl =
        this._connectionLayerEl.querySelector<SVGPathElement>('path');
      this._connectionBadgeEl =
        this._connectionLayerEl.querySelector<SVGGElement>('g');
      this._connectionBadgeCircleEl =
        this._connectionBadgeEl?.querySelector<SVGCircleElement>('circle') ??
        null;
      this._connectionBadgeTextEl =
        this._connectionBadgeEl?.querySelector<SVGTextElement>('text') ?? null;
    }
    this._syncConnectionOverlay();
    this._syncSelectionOverlay();
  }

  private _syncSlottedBackgrounds() {
    const slot = this.shadowRoot?.querySelector<HTMLSlotElement>(
      'slot[name="background"]',
    );
    if (!slot) return;
    const assigned = slot.assignedElements({flatten: true});
    this._hasSlottedBackground = assigned.length > 0;
    for (const el of assigned) {
      if (el.tagName.toLowerCase() === 'lit-background') {
        (el as LitBackground).transformSignal = this._state.transform;
      }
    }
  }

  private _onBackgroundSlotChange(e: Event) {
    const slot = e.target as HTMLSlotElement;
    const assigned = slot.assignedElements({flatten: true});
    this._hasSlottedBackground = assigned.length > 0;
    for (const el of assigned) {
      if (el.tagName.toLowerCase() === 'lit-background') {
        (el as LitBackground).transformSignal = this._state.transform;
      }
    }
  }

  override willUpdate(changedProperties: Map<string, any>) {
    super.willUpdate(changedProperties);
    // Reactive Subgraph Focus / Isolation
    if (
      changedProperties.has('focusNode') ||
      changedProperties.has('focusDirection') ||
      changedProperties.has('focusMode')
    ) {
      if (this.focusNode) {
        const mode: FocusMode = this.focusMode === 'dim' ? 'dim' : 'hide';
        this.focusSubgraph(this.focusNode, this.focusDirection, {mode});
      } else if (changedProperties.get('focusNode')) {
        // Only clear if focusNode was previously set
        if (
          this._isolationHiddenNodeIds.size > 0 ||
          this._isolationHiddenEdgeIds.size > 0
        ) {
          this.clearIsolation();
        }
        this.clearEmphasis();
      }
    }
  }

  updated(changedProperties: Map<string, any>) {
    const cullingLayoutChanged =
      changedProperties.has('onlyRenderVisibleElements') ||
      changedProperties.has('viewportPadding') ||
      changedProperties.has('_cullRevision') ||
      changedProperties.has('_isMeasuring') ||
      (this.onlyRenderVisibleElements &&
        (changedProperties.has('_width') || changedProperties.has('_height')));

    if (
      changedProperties.has('nodes') ||
      changedProperties.has('nodesDraggable') ||
      cullingLayoutChanged
    ) {
      this._setupDrags();
    }

    if (
      this._edgeElementsDirty ||
      changedProperties.has('edges') ||
      changedProperties.has('edgeTypes') ||
      changedProperties.has('nodes') ||
      cullingLayoutChanged
    ) {
      this._syncEdgeElementCache();
    }

    if (this.showMinimap) {
      if (!this._minimapEl || !this._minimapEl.isConnected) {
        this._minimapEl =
          (this.shadowRoot?.querySelector('lit-minimap') as LitMinimap) ?? null;
      }
    } else {
      this._minimapEl = null;
    }

    if (
      this._panZoom &&
      (changedProperties.has('minZoom') || changedProperties.has('maxZoom'))
    ) {
      this._panZoom.setScaleExtent([this.minZoom, this.maxZoom]);
    }

    if (this._panZoom && changedProperties.has('translateExtent')) {
      this._panZoom.setTranslateExtent(this.translateExtent);
    }

    if (
      this._panZoom &&
      (changedProperties.has('panOnDrag') ||
        changedProperties.has('panOnScroll') ||
        changedProperties.has('panOnScrollMode') ||
        changedProperties.has('panOnScrollSpeed') ||
        changedProperties.has('preventScrolling') ||
        changedProperties.has('zoomOnScroll') ||
        changedProperties.has('zoomOnPinch') ||
        changedProperties.has('zoomOnDoubleClick'))
    ) {
      this._updatePanZoom();
    }

    if (this._pendingFocusTarget) {
      const target = this._pendingFocusTarget;
      this._pendingFocusTarget = null;
      if (target.type === 'node') {
        const nodeElements =
          this.shadowRoot?.querySelectorAll<HTMLElement>('.xyflow__node');
        const targetNodeEl = nodeElements
          ? Array.from(nodeElements).find((el) => el.dataset.id === target.id)
          : undefined;
        if (targetNodeEl) {
          targetNodeEl.focus({preventScroll: true});
        } else {
          this._renderer?.focus({preventScroll: true});
        }
      } else {
        this._renderer?.focus({preventScroll: true});
      }
    }

    // Handle Render-Measure-Reflow completion
    if (this._isMeasuring) {
      // Use double rAF to ensure browser has painted and ResizeObserver has updated
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!this._isMeasuring) return;
          const allMeasured = this.nodes.every(
            (n) => n.measured?.width && n.measured.width > 0,
          );
          if (allMeasured) {
            const {generation, signal} = this._startLayoutRun();
            const strategy = this.layoutStrategy;
            const direction = this.layoutDirection;
            void this._performLayout(this.nodes, this.edges, signal).then(
              (newNodes) => {
                if (generation !== this._layoutGeneration || signal.aborted) {
                  return;
                }
                this._isMeasuring = false;
                this._isApplyingLayoutResult = true;
                try {
                  this.nodes = newNodes;
                } finally {
                  this._isApplyingLayoutResult = false;
                }

                if (this.autoFit) {
                  setTimeout(() => this.fitView(), 50);
                }

                this.dispatchEvent(
                  new CustomEvent('layout-complete', {
                    detail: {strategy, direction},
                    bubbles: true,
                    composed: true,
                  }),
                );
              },
              (err) => {
                if (generation !== this._layoutGeneration || signal.aborted) {
                  return;
                }
                this._isMeasuring = false;
                console.error('LitFlow: Layout adapter failed', err);
              },
            );
          }
        });
      });
      return;
    }

    // Trigger layout if layout properties change (and we aren't already measuring)
    if (
      !this._isMeasuring &&
      this.layoutEnabled &&
      (changedProperties.has('layoutEnabled') ||
        changedProperties.has('layoutPadding') ||
        changedProperties.has('layoutStrategy') ||
        changedProperties.has('layoutDirection') ||
        changedProperties.has('layoutAdapters'))
    ) {
      const {generation, signal} = this._startLayoutRun();
      const strategy = this.layoutStrategy;
      const direction = this.layoutDirection;
      void this._performLayout(this.nodes, this.edges, signal).then(
        (newNodes) => {
          if (generation !== this._layoutGeneration || signal.aborted) {
            return;
          }
          this._isApplyingLayoutResult = true;
          try {
            this.nodes = newNodes;
          } finally {
            this._isApplyingLayoutResult = false;
          }

          if (this.autoFit) {
            setTimeout(() => this.fitView(), 50);
          }

          this.dispatchEvent(
            new CustomEvent('layout-complete', {
              detail: {
                strategy,
                direction,
              },
              bubbles: true,
              composed: true,
            }),
          );
        },
        (err) => {
          if (generation !== this._layoutGeneration || signal.aborted) {
            return;
          }
          console.error('LitFlow: Layout adapter failed', err);
        },
      );
    }

    // Re-measure handles whenever layoutStrategy or layoutDirection changes,
    // even when layoutEnabled is false (e.g. interactive toggle in Designer).
    if (
      !this._isMeasuring &&
      (changedProperties.has('layoutStrategy') ||
        changedProperties.has('layoutDirection'))
    ) {
      const nodes = this.shadowRoot?.querySelectorAll('.xyflow__node');
      if (nodes && nodes.length > 0) {
        const targets = Array.from(nodes)
          .map((el) => {
            const hEl = el as HTMLElement;
            return hEl.dataset.id ? {id: hEl.dataset.id, el: hEl} : null;
          })
          .filter((t): t is {id: string; el: HTMLElement} => t !== null);
        this._batchUpdateNodeDimensions(targets)
          .then(() => {
            if (this.isConnected) {
              this.requestUpdate();
            }
          })
          .catch((err) => {
            console.warn('Failed to update node dimensions:', err);
          });
      }
    }

    // Handle Auto-Fit on graph changes
    if (
      this.autoFit &&
      !this._isMeasuring &&
      (changedProperties.has('nodes') || changedProperties.has('edges'))
    ) {
      // Use a small delay to ensure rendering is stable
      setTimeout(() => this.fitView(), 100);
    }

    // Reconcile any elements previously patched by the imperative selection fast path
    // so Lit's cached attribute/class part values never leave stale DOM state after a full render.
    if (this._imperativelyPatchedNodeIds.size > 0) {
      for (const id of this._imperativelyPatchedNodeIds) {
        const nodeEl = this._dragElements.get(id);
        const userNode = this._userNodeMap.get(id);
        if (nodeEl && userNode) {
          const selected = !!userNode.selected;
          nodeEl.toggleAttribute('selected', selected);
          nodeEl.setAttribute(
            'aria-describedby',
            selected ? 'lit-flow-state-selected' : 'lit-flow-state-unselected',
          );
        }
      }
      this._imperativelyPatchedNodeIds.clear();
    }

    if (this._imperativelyPatchedEdgeIds.size > 0) {
      for (const id of this._imperativelyPatchedEdgeIds) {
        const edge = this._edgeMap.get(id);
        if (edge && this._resolveEdgeEntry(edge.type) === null) {
          this._patchEdgeSelectionDom(edge, !!edge.selected);
        }
      }
      this._imperativelyPatchedEdgeIds.clear();
    }

    this._syncSelectionToolbar();
    this._updateNodeToolbars();
    if (!this._cachedRendererEl) {
      this._cachedRendererEl = this._renderer ?? null;
    }
    const liveEl = this._liveRegionRef.value;
    if (liveEl && liveEl.textContent !== this._liveAnnouncement) {
      liveEl.textContent = this._liveAnnouncement;
    }
  }

  private _setupDrags() {
    const nodeElements = this.shadowRoot?.querySelectorAll('.xyflow__node');
    const currentIds = new Set<string>();

    nodeElements?.forEach((el) => {
      const nodeEl = el as HTMLElement;
      const id = nodeEl.dataset.id;
      if (!id) return;

      currentIds.add(id);
      const prevEl = this._dragElements.get(id);
      if (prevEl !== nodeEl) {
        if (prevEl) {
          this._resizeObserver?.unobserve(prevEl);
        }
        this._resizeObserver?.observe(nodeEl);
        this._dragElements.set(id, nodeEl);
      }

      // Update cursor based on draggability
      nodeEl.style.cursor = this.nodesDraggable ? 'grab' : 'default';

      if (!this.nodesDraggable) {
        const existing = this._drags.get(id);
        if (existing) {
          existing.destroy();
          this._drags.delete(id);
        }
        return;
      }

      let dragInstance = this._drags.get(id);
      if (!dragInstance) {
        dragInstance = XYDrag({
          getStoreItems: () => ({
            ...this._state,
            snapToGrid: this.snapToGrid,
            snapGrid: this.snapGrid,
            nodes: this._state.nodes.get(),
            edges: this._state.edges.get(),
            transform: this._state.transform.get(),
            panBy: async (delta) => {
              const {panZoom, translateExtent} = this._state;
              const transform = this._state.transform.get();
              if (!panZoom) return false;
              const nextViewport = await panZoom.setViewportConstrained(
                {
                  x: transform[0] + delta.x,
                  y: transform[1] + delta.y,
                  zoom: transform[2],
                },
                [
                  [0, 0],
                  [this.offsetWidth, this.offsetHeight],
                ],
                translateExtent,
              );
              return !!nextViewport;
            },
            updateNodePositions: (dragItems, dragging = false) => {
              const isDragging = dragging !== false;
              if (isDragging) {
                this._nodeDragOccurred = true;
              }
              if (
                isDragging &&
                !this._dragSnapshot &&
                !this.disableHistory &&
                this.historyLimit > 0
              ) {
                this._dragSnapshot = this._captureSnapshot();
              }
              const posChanges: NodeChange[] = [];
              const draggedIds: string[] = [];

              dragItems.forEach((item, dragId) => {
                const node = this._state.nodeLookup.get(dragId);
                if (node) {
                  node.position = item.position;
                  node.internals.positionAbsolute =
                    item.internals.positionAbsolute;
                  const userNode = this._userNodeMap.get(dragId);
                  if (userNode) userNode.position = item.position;
                  posChanges.push({
                    id: dragId,
                    type: 'position',
                    position: item.position,
                    dragging: isDragging,
                  });
                  draggedIds.push(dragId);

                  // Performance: Directly update DOM transform to eliminate lag vs edges
                  const domEl = this._dragElements.get(dragId);
                  if (domEl) {
                    const posAbs = item.internals.positionAbsolute;
                    domEl.style.transform = `translate(${posAbs.x}px, ${posAbs.y}px)`;
                    domEl.classList.toggle('dragging', isDragging);
                  }
                }
              });

              const expandedParentIds = this._expandParentBounds(draggedIds, {
                syncDom: true,
              });
              const affectedIds = this._updateDescendantPositions(
                [...draggedIds, ...expandedParentIds],
                isDragging,
              );
              if (isDragging) {
                for (const id of affectedIds) {
                  this._draggingNodeIds.add(id);
                }
              } else {
                this._draggingNodeIds.clear();
              }
              this._syncSpatialGridNodes(affectedIds);
              this._updateIncidentEdges(affectedIds);
              this._updateNodeToolbars();

              if (isDragging) {
                this._updateMinimapNodes(affectedIds);
              } else {
                if (this._nodeDragOccurred) {
                  this._nodeDragOccurred = false;
                  this._ignoreNextNodeClick = true;
                  this._ignoreNextPaneClick = true;
                  setTimeout(() => {
                    this._ignoreNextNodeClick = false;
                    this._ignoreNextPaneClick = false;
                  }, 0);
                }
                if (this._dragSnapshot) {
                  const snapshot = this._dragSnapshot;
                  this._dragSnapshot = null;
                  const moved = draggedIds.some((dragId) => {
                    const prev = snapshot.nodes.find((n) => n.id === dragId);
                    const curr = this._userNodeMap.get(dragId);
                    return (
                      prev &&
                      curr &&
                      (prev.position.x !== curr.position.x ||
                        prev.position.y !== curr.position.y)
                    );
                  });
                  if (moved) {
                    this._pushHistorySnapshot(snapshot);
                  }
                }
                this._graphVersion++;
                this._state.nodes.set([...this.nodes]);
              }

              this._emitChanges('nodes-change', posChanges);
              this._notifyChange();
            },
            unselectNodesAndEdges: () => {},
          }),
          onDragStart: (event, _dragItems, node, nodes) => {
            if (node?.id) {
              this._draggingNodeIds.add(node.id);
            }
            if (Array.isArray(nodes)) {
              for (const n of nodes) {
                if (n?.id) this._draggingNodeIds.add(n.id);
              }
            }
            this.dispatchEvent(
              new CustomEvent('node-drag-start', {
                detail: {event, node, nodes},
                bubbles: true,
                composed: true,
              }),
            );
          },
          onDragStop: (event, _dragItems, node, nodes) => {
            this._draggingNodeIds.clear();
            this.dispatchEvent(
              new CustomEvent('node-drag-stop', {
                detail: {event, node, nodes},
                bubbles: true,
                composed: true,
              }),
            );
          },
        });
        this._drags.set(id, dragInstance);
        dragInstance.update({
          domNode: nodeEl,
          nodeId: id,
          noDragClassName: 'nodrag',
        });
      } else if (prevEl !== nodeEl) {
        dragInstance.update({
          domNode: nodeEl,
          nodeId: id,
          noDragClassName: 'nodrag',
        });
      }
    });

    // Clean up stale drag instances and observers
    for (const [id, drag] of this._drags.entries()) {
      if (!currentIds.has(id)) {
        drag.destroy();
        this._drags.delete(id);
      }
    }
    for (const [id, prevEl] of this._dragElements.entries()) {
      if (!currentIds.has(id)) {
        this._resizeObserver?.unobserve(prevEl);
        this._dragElements.delete(id);
      }
    }
  }

  private _getEdgeUpdaterRadius(zoom?: number): number {
    const currentZoom =
      zoom ?? (this._viewportState.zoom || this._state.transform.get()[2] || 1);
    const safeZoom = currentZoom > 0 ? currentZoom : 1;
    return Math.max(this.reconnectRadius, 12 / safeZoom);
  }

  private _syncEdgeUpdaterRadii(zoom: number) {
    const radius = String(this._getEdgeUpdaterRadius(zoom));
    if (this._edgeElementsDirty || this._edgeElements.size === 0) {
      this.shadowRoot
        ?.querySelectorAll<SVGCircleElement>('.xyflow__edgeupdater')
        .forEach((el) => el.setAttribute('r', radius));
      return;
    }
    for (const entry of this._edgeElements.values()) {
      entry.sourceUpdater?.setAttribute('r', radius);
      entry.targetUpdater?.setAttribute('r', radius);
    }
  }

  private _getReconnectAnchorLabel(
    edge: EdgeBase,
    handleType: HandleType,
  ): string {
    const rawLabel = (edge as EdgeBase & {label?: unknown}).label;
    const label =
      typeof rawLabel === 'string' && rawLabel.trim().length > 0
        ? `${rawLabel.trim()} (${edge.id})`
        : `${edge.source} to ${edge.target} (${edge.id})`;
    return `Reconnect ${handleType} of edge ${label}`;
  }

  private _syncEdgeElementCache() {
    this._edgeElements.clear();
    const labelMap = new Map<string, HTMLElement>();
    const labelEls = this.shadowRoot?.querySelectorAll<HTMLElement>(
      '.xyflow__edgelabel-renderer .xyflow__edge-label-wrapper[data-edge-id]',
    );
    labelEls?.forEach((el) => {
      const id = el.getAttribute('data-edge-id');
      if (id) labelMap.set(id, el);
    });

    const sourceUpdaterMap = new Map<string, SVGCircleElement>();
    this.shadowRoot
      ?.querySelectorAll<SVGCircleElement>(
        '.xyflow__edgeupdater-source[data-edge-id]',
      )
      .forEach((el) => {
        const id = el.getAttribute('data-edge-id');
        if (id) sourceUpdaterMap.set(id, el);
      });

    const targetUpdaterMap = new Map<string, SVGCircleElement>();
    this.shadowRoot
      ?.querySelectorAll<SVGCircleElement>(
        '.xyflow__edgeupdater-target[data-edge-id]',
      )
      .forEach((el) => {
        const id = el.getAttribute('data-edge-id');
        if (id) targetUpdaterMap.set(id, el);
      });

    const groups = this.shadowRoot?.querySelectorAll<SVGGElement>(
      'g.xyflow__edge[data-edge-id]',
    );
    groups?.forEach((g) => {
      const id = g.getAttribute('data-edge-id');
      if (id) {
        this._edgeElements.set(id, {
          g,
          interactionPath: g.querySelector<SVGPathElement>(
            '.xyflow__edge-interaction',
          ),
          edgePath: g.querySelector<SVGPathElement>('.xyflow__edge-path'),
          labelEl: labelMap.get(id) ?? null,
          sourceUpdater: sourceUpdaterMap.get(id) ?? null,
          targetUpdater: targetUpdaterMap.get(id) ?? null,
        });
      }
    });
    this._edgeElementsDirty = false;
  }

  private _updateDescendantPositions(
    rootIds: Iterable<string>,
    isDragging?: boolean,
  ): Set<string> {
    const affectedIds = new Set<string>(rootIds);
    const queue = Array.from(affectedIds);

    for (let i = 0; i < queue.length; i++) {
      const parentId = queue[i];
      const children = this._state.parentLookup.get(parentId);
      if (!children || children.size === 0) continue;

      const parentNode = this._state.nodeLookup.get(parentId);
      if (!parentNode) continue;

      const {x: parentX, y: parentY} = parentNode.internals.positionAbsolute;

      for (const [childId, childRef] of children.entries()) {
        const childNode = this._state.nodeLookup.get(childId) ?? childRef;
        const childDimensions = getNodeDimensions(childNode);
        const positionWithOrigin = getNodePositionWithOrigin(
          childNode,
          this._state.nodeOrigin,
        );
        const clampedPosition = isCoordinateExtent(childNode.extent)
          ? clampPosition(positionWithOrigin, childNode.extent, childDimensions)
          : positionWithOrigin;
        let absolutePosition = clampPosition(
          {
            x: parentX + clampedPosition.x,
            y: parentY + clampedPosition.y,
          },
          this._state.nodeExtent,
          childDimensions,
        );
        if (childNode.extent === 'parent') {
          absolutePosition = clampPositionToParent(
            absolutePosition,
            childDimensions,
            parentNode,
          );
        }
        childNode.internals.positionAbsolute = absolutePosition;

        const childEl = this._dragElements.get(childId);
        if (childEl) {
          childEl.style.transform = `translate(${absolutePosition.x}px, ${absolutePosition.y}px)`;
          if (isDragging !== undefined) {
            childEl.classList.toggle('dragging', isDragging);
          }
        }

        if (!affectedIds.has(childId)) {
          affectedIds.add(childId);
          queue.push(childId);
        }
      }
    }

    return affectedIds;
  }

  private _updateIncidentEdges(nodeIds: Iterable<string>) {
    if (this._edgeElementsDirty) {
      this._syncEdgeElementCache();
    }

    const visitedEdges = new Set<string>();
    const edgeBundles = this._computeEdgeBundles();

    for (const nodeId of nodeIds) {
      const incident = this._edgesByNode.get(nodeId);
      if (!incident) continue;

      for (const edge of incident) {
        if (visitedEdges.has(edge.id)) continue;
        visitedEdges.add(edge.id);

        const geom = this._computeEdgeGeometry(edge, edgeBundles.get(edge.id));
        if (!geom) continue;

        let entry = this._edgeElements.get(edge.id);
        if (!entry || !entry.g.isConnected) {
          this._syncEdgeElementCache();
          entry = this._edgeElements.get(edge.id);
        }
        if (!entry) continue;

        entry.interactionPath?.setAttribute('d', geom.path);
        entry.edgePath?.setAttribute('d', geom.path);
        if (entry.labelEl) {
          entry.labelEl.style.transform = `translate(-50%, -50%) translate(${geom.labelX}px, ${geom.labelY}px)`;
        }
        if (entry.sourceUpdater) {
          entry.sourceUpdater.setAttribute('cx', String(geom.sourceX));
          entry.sourceUpdater.setAttribute('cy', String(geom.sourceY));
        }
        if (entry.targetUpdater) {
          entry.targetUpdater.setAttribute('cx', String(geom.targetX));
          entry.targetUpdater.setAttribute('cy', String(geom.targetY));
        }
      }
    }
  }

  private _updateMinimapNodes(nodeIds: Iterable<string>) {
    if (!this.showMinimap) return;
    if (!this._minimapEl || !this._minimapEl.isConnected) {
      this._minimapEl =
        (this.shadowRoot?.querySelector('lit-minimap') as LitMinimap) ?? null;
    }
    if (!this._minimapEl) return;

    const updates: Array<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }> = [];
    for (const id of nodeIds) {
      const node = this._state.nodeLookup.get(id);
      if (!node) continue;
      updates.push({
        id,
        x: node.internals.positionAbsolute.x,
        y: node.internals.positionAbsolute.y,
        width: node.measured.width || 0,
        height: node.measured.height || 0,
      });
    }
    if (updates.length > 0) {
      this._minimapEl.updateNodeBounds(updates);
    }
  }

  private _computeEdgeBundles(
    edgesList: readonly any[] = this.edges,
  ): Map<string, {index: number; count: number}> {
    const isFullGraph = edgesList === this.edges;
    if (!this._edgeBundlesDirty) {
      return this._edgeBundles;
    }

    const groups = new Map<string, any[]>();
    for (const edge of edgesList) {
      if (!edge || edge.hidden) continue;
      const resolvedSource = this._resolveEdgeEndpoint(edge.source);
      const resolvedTarget = this._resolveEdgeEndpoint(edge.target);
      if (!resolvedSource || !resolvedTarget) continue;
      if (
        resolvedSource.nodeId === resolvedTarget.nodeId &&
        (resolvedSource.proxied || resolvedTarget.proxied)
      ) {
        continue;
      }
      const sId = resolvedSource.nodeId;
      const tId = resolvedTarget.nodeId;
      const key = sId <= tId ? `${sId}\0${tId}` : `${tId}\0${sId}`;
      let list = groups.get(key);
      if (!list) {
        list = [];
        groups.set(key, list);
      }
      list.push(edge);
    }

    const bundles = new Map<string, {index: number; count: number}>();
    for (const list of groups.values()) {
      const count = list.length;
      for (let i = 0; i < count; i++) {
        bundles.set(list[i].id, {index: i, count});
      }
    }
    if (isFullGraph) {
      this._edgeBundles = bundles;
      this._edgeBundlesDirty = false;
    }
    return bundles;
  }

  private _computeSelfLoopPath(
    sourceNode: InternalNodeBase,
    sPos: XYPosition,
    tPos: XYPosition,
    sourcePosition: Position,
    targetPosition: Position,
    loopIndex: number,
  ): [string, number, number] {
    const nodeX = sourceNode.internals.positionAbsolute.x;
    const nodeY = sourceNode.internals.positionAbsolute.y;
    const nodeW = sourceNode.measured.width || (sourceNode as any).width || 150;
    const nodeH =
      sourceNode.measured.height || (sourceNode as any).height || 50;
    const loopRadius =
      SELF_LOOP_BASE_RADIUS + loopIndex * SELF_LOOP_RADIUS_STEP;

    const sX = sPos.x;
    const sY = sPos.y;
    const tX = tPos.x;
    const tY = tPos.y;

    let c1x: number;
    let c1y: number;
    let c2x: number;
    let c2y: number;

    const samePoint = Math.hypot(tX - sX, tY - sY) < 1;
    if (samePoint) {
      if (sourcePosition === Position.Left) {
        c1x = nodeX - loopRadius * 1.4;
        c1y = sY - loopRadius * 0.9;
        c2x = nodeX - loopRadius * 1.4;
        c2y = sY + loopRadius * 0.9;
      } else if (sourcePosition === Position.Top) {
        c1x = sX - loopRadius * 0.9;
        c1y = nodeY - loopRadius * 1.4;
        c2x = sX + loopRadius * 0.9;
        c2y = nodeY - loopRadius * 1.4;
      } else if (sourcePosition === Position.Bottom) {
        c1x = sX - loopRadius * 0.9;
        c1y = nodeY + nodeH + loopRadius * 1.4;
        c2x = sX + loopRadius * 0.9;
        c2y = nodeY + nodeH + loopRadius * 1.4;
      } else {
        c1x = nodeX + nodeW + loopRadius * 1.4;
        c1y = sY - loopRadius * 0.9;
        c2x = nodeX + nodeW + loopRadius * 1.4;
        c2y = sY + loopRadius * 0.9;
      }
    } else if (
      (sourcePosition === Position.Bottom && targetPosition === Position.Top) ||
      (sourcePosition === Position.Top && targetPosition === Position.Bottom)
    ) {
      const desiredApexX = nodeX + nodeW + loopRadius;
      const cx = (desiredApexX - 0.125 * (sX + tX)) / 0.75;
      const dir = sourcePosition === Position.Bottom ? 1 : -1;
      c1x = cx;
      c1y = sY + dir * loopRadius * 0.65;
      c2x = cx;
      c2y = tY - dir * loopRadius * 0.65;
    } else {
      const desiredApexY = nodeY - loopRadius;
      const cy = (desiredApexY - 0.125 * (sY + tY)) / 0.75;
      const dir = sX >= tX ? 1 : -1;
      c1x = sX + dir * loopRadius * 0.65;
      c1y = cy;
      c2x = tX - dir * loopRadius * 0.65;
      c2y = cy;
    }

    const path = `M ${sX} ${sY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tX} ${tY}`;
    const labelX = 0.125 * sX + 0.375 * c1x + 0.375 * c2x + 0.125 * tX;
    const labelY = 0.125 * sY + 0.375 * c1y + 0.375 * c2y + 0.125 * tY;
    return [path, labelX, labelY];
  }

  private _computeParallelEdgePath(
    sourceId: string,
    targetId: string,
    sPos: XYPosition,
    tPos: XYPosition,
    bundle: {index: number; count: number},
  ): [string, number, number] {
    const sX = sPos.x;
    const sY = sPos.y;
    const tX = tPos.x;
    const tY = tPos.y;
    const dx = tX - sX;
    const dy = tY - sY;
    const len = Math.hypot(dx, dy);

    // Orient normal consistently for the canonical undirected pair so
    // bidirectional edges (A -> B and B -> A) bow to opposite sides.
    const canonicalSign = sourceId <= targetId ? 1 : -1;
    const nx = len > 1e-6 ? (-dy / len) * canonicalSign : 0;
    const ny = len > 1e-6 ? (dx / len) * canonicalSign : -1;

    const centeredIndex = bundle.index - (bundle.count - 1) / 2;
    const peakOffset = centeredIndex * PARALLEL_EDGE_SPACING;
    const controlOffset = peakOffset * (4 / 3);

    const c1x = sX + dx * 0.25 + nx * controlOffset;
    const c1y = sY + dy * 0.25 + ny * controlOffset;
    const c2x = sX + dx * 0.75 + nx * controlOffset;
    const c2y = sY + dy * 0.75 + ny * controlOffset;

    const path = `M ${sX} ${sY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tX} ${tY}`;
    const labelX = (sX + tX) / 2 + nx * peakOffset;
    const labelY = (sY + tY) / 2 + ny * peakOffset;
    return [path, labelX, labelY];
  }

  private _shouldUseFloatingRouting(edge: any): boolean {
    if (edge?.sourceHandle && edge?.targetHandle) {
      return false;
    }
    if (typeof edge?.floating === 'boolean') {
      return edge.floating;
    }
    return this.edgeRouting === 'floating';
  }

  private _computeEdgeGeometry(
    edge: any,
    bundle?: {index: number; count: number},
  ): {
    sourceX: number;
    sourceY: number;
    targetX: number;
    targetY: number;
    sourcePosition: Position;
    targetPosition: Position;
    path: string;
    labelX: number;
    labelY: number;
  } | null {
    if (!edge || edge.hidden) return null;
    const resolvedSource = this._resolveEdgeEndpoint(edge.source);
    const resolvedTarget = this._resolveEdgeEndpoint(edge.target);
    if (!resolvedSource || !resolvedTarget) {
      const edgeId = edge.id ?? `${edge.source ?? ''}-${edge.target ?? ''}`;
      this._diagnostics.warn('006', edgeId, {
        edgeId,
        source: edge.source,
        target: edge.target,
        missingSource: !resolvedSource,
        missingTarget: !resolvedTarget,
      });
      return null;
    }

    if (
      resolvedSource.nodeId === resolvedTarget.nodeId &&
      (resolvedSource.proxied || resolvedTarget.proxied)
    ) {
      return null;
    }

    const sourceNode = this._state.nodeLookup.get(resolvedSource.nodeId);
    const targetNode = this._state.nodeLookup.get(resolvedTarget.nodeId);
    if (!sourceNode || !targetNode) return null;

    let sPos: XYPosition;
    let tPos: XYPosition;
    let sourcePosition: Position;
    let targetPosition: Position;

    if (this._shouldUseFloatingRouting(edge)) {
      const floatingParams = getFloatingEdgeParams(sourceNode, targetNode);
      sPos = {x: floatingParams.sx, y: floatingParams.sy};
      tPos = {x: floatingParams.tx, y: floatingParams.ty};
      sourcePosition = floatingParams.sourcePos;
      targetPosition = floatingParams.targetPos;
    } else {
      const isHorizontal = this.layoutDirection === 'LR';
      const sourceW =
        sourceNode.measured.width ||
        (typeof (sourceNode as any).width === 'number'
          ? (sourceNode as any).width
          : 0);
      const sourceH =
        sourceNode.measured.height ||
        (typeof (sourceNode as any).height === 'number'
          ? (sourceNode as any).height
          : 0);
      const targetW =
        targetNode.measured.width ||
        (typeof (targetNode as any).width === 'number'
          ? (targetNode as any).width
          : 0);
      const targetH =
        targetNode.measured.height ||
        (typeof (targetNode as any).height === 'number'
          ? (targetNode as any).height
          : 0);

      const desiredSourceHandleId = resolvedSource.proxied
        ? null
        : edge.sourceHandle || null;
      const desiredTargetHandleId = resolvedTarget.proxied
        ? null
        : edge.targetHandle || null;

      const sourceBounds = sourceNode.internals.handleBounds?.source;
      const matchedSourceHandle = (sourceBounds || []).find(
        (h: any) => h.id === desiredSourceHandleId,
      );
      if (
        !resolvedSource.proxied &&
        edge.sourceHandle &&
        sourceNode.internals.handleBounds &&
        !matchedSourceHandle
      ) {
        this._diagnostics.warn(
          '008',
          `${edge.id ?? ''}:source:${edge.sourceHandle}`,
          {
            edgeId: edge.id,
            nodeId: edge.source,
            handleType: 'source',
            handleId: edge.sourceHandle,
          },
        );
      }
      const sourceHandle = matchedSourceHandle ||
        sourceBounds?.[0] || {
          id: null,
          type: 'source',
          nodeId: resolvedSource.nodeId,
          position: isHorizontal ? Position.Right : Position.Bottom,
          x: isHorizontal ? sourceW : sourceW / 2,
          y: isHorizontal ? sourceH / 2 : sourceH,
          width: 1,
          height: 1,
        };

      const targetBounds = targetNode.internals.handleBounds?.target;
      const matchedTargetHandle = (targetBounds || []).find(
        (h: any) => h.id === desiredTargetHandleId,
      );
      if (
        !resolvedTarget.proxied &&
        edge.targetHandle &&
        targetNode.internals.handleBounds &&
        !matchedTargetHandle
      ) {
        this._diagnostics.warn(
          '008',
          `${edge.id ?? ''}:target:${edge.targetHandle}`,
          {
            edgeId: edge.id,
            nodeId: edge.target,
            handleType: 'target',
            handleId: edge.targetHandle,
          },
        );
      }
      const targetHandle = matchedTargetHandle ||
        targetBounds?.[0] || {
          id: null,
          type: 'target',
          nodeId: resolvedTarget.nodeId,
          position: isHorizontal ? Position.Left : Position.Top,
          x: isHorizontal ? 0 : targetW / 2,
          y: isHorizontal ? targetH / 2 : 0,
          width: 1,
          height: 1,
        };

      sPos = getHandlePosition(
        sourceNode,
        sourceHandle,
        sourceHandle.position,
        true,
      );
      tPos = getHandlePosition(
        targetNode,
        targetHandle,
        targetHandle.position,
        true,
      );
      sourcePosition = sourceHandle.position;
      targetPosition = targetHandle.position;
    }

    let path = '';
    let labelX = 0;
    let labelY = 0;

    if (resolvedSource.nodeId === resolvedTarget.nodeId) {
      [path, labelX, labelY] = this._computeSelfLoopPath(
        sourceNode,
        sPos,
        tPos,
        sourcePosition,
        targetPosition,
        bundle?.index ?? 0,
      );
    } else if (bundle && bundle.count >= 2) {
      [path, labelX, labelY] = this._computeParallelEdgePath(
        resolvedSource.nodeId,
        resolvedTarget.nodeId,
        sPos,
        tPos,
        bundle,
      );
    } else {
      const pathParams = {
        sourceX: sPos.x,
        sourceY: sPos.y,
        sourcePosition,
        targetX: tPos.x,
        targetY: tPos.y,
        targetPosition,
      };

      switch (edge.type) {
        case 'straight':
          [path, labelX, labelY] = getStraightPath(pathParams);
          break;
        case 'smoothstep':
          [path, labelX, labelY] = getSmoothStepPath(pathParams);
          break;
        case 'step':
          [path, labelX, labelY] = getSmoothStepPath({
            ...pathParams,
            borderRadius: 0,
          });
          break;
        case 'bezier':
        default:
          [path, labelX, labelY] = getBezierPath(pathParams);
          break;
      }
    }

    return {
      sourceX: sPos.x,
      sourceY: sPos.y,
      targetX: tPos.x,
      targetY: tPos.y,
      sourcePosition,
      targetPosition,
      path,
      labelX,
      labelY,
    };
  }

  private _isEndpointReconnectable(
    edge: any,
    endpoint: 'source' | 'target',
  ): boolean {
    const override = edge?.reconnectable as
      boolean | 'source' | 'target' | undefined;
    if (override === false) return false;
    if (override === 'source') return endpoint === 'source';
    if (override === 'target') return endpoint === 'target';
    if (override === true) return true;
    return this.edgesReconnectable;
  }

  private _resolveEdgeEntry(type?: string): EdgeTypeEntry<any> | null {
    const typeKey = type || 'default';
    if (this.edgeTypes && Object.hasOwn(this.edgeTypes, typeKey)) {
      return this.edgeTypes[typeKey];
    }
    if (BUILT_IN_EDGE_TYPES.has(typeKey)) {
      return null;
    }
    if (this.edgeTypes && Object.hasOwn(this.edgeTypes, 'default')) {
      return this.edgeTypes.default;
    }
    return null;
  }

  private _sanitizeEdgeClassName(raw?: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw
      .trim()
      .split(/\s+/)
      .filter((token) => SAFE_CLASS_TOKEN_RE.test(token))
      .join(' ');
  }

  private _sanitizeEdgeStyle(
    edge: any,
    selected: boolean,
  ): {styleInfo: StyleInfo; strokeColor?: string} {
    const styleInfo: StyleInfo = {};
    let strokeColor: string | undefined;
    const rawStyle = edge?.style;
    if (!rawStyle || typeof rawStyle !== 'object') {
      return {styleInfo};
    }

    for (const [k, v] of Object.entries(rawStyle as Record<string, unknown>)) {
      if (!ALLOWED_EDGE_STYLE_PROPS.has(k) || v === null || v === undefined) {
        continue;
      }
      const cssKey = k.replace(/([A-Z])/g, '-$1').toLowerCase();
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (k === 'strokeWidth' && selected) {
          styleInfo[cssKey] = String(Math.max(3, v));
        } else {
          styleInfo[cssKey] = String(v);
        }
      } else if (typeof v === 'string' && isSafeCssValue(v)) {
        const trimmed = v.trim();
        if (!trimmed) continue;
        if (k === 'stroke') {
          strokeColor = trimmed;
          if (!selected) {
            styleInfo[cssKey] = trimmed;
          }
        } else if (k === 'strokeWidth' && selected) {
          const parsed = Number.parseFloat(trimmed);
          styleInfo[cssKey] = Number.isFinite(parsed)
            ? String(Math.max(3, parsed))
            : '3';
        } else {
          styleInfo[cssKey] = trimmed;
        }
      }
    }

    return {styleInfo, strokeColor};
  }

  private _resolveMarkerId(
    marker: any,
    selected: boolean,
    customStrokeColor?: string,
    customMarkers?: Map<string, {id: string; type: string; color: string}>,
  ): string | null {
    if (!marker) return null;
    const type = typeof marker === 'string' ? marker : marker.type;
    if (!type) return null;
    if (selected) {
      return `lit-flow__${type}-selected`;
    }
    const rawMarkerColor =
      typeof marker === 'object' &&
      typeof marker.color === 'string' &&
      isSafeCssValue(marker.color)
        ? marker.color.trim()
        : undefined;
    const effectiveColor = rawMarkerColor || customStrokeColor;
    if (effectiveColor && customMarkers && BUILT_IN_MARKER_TYPES.has(type)) {
      const id = `lit-flow__${type}-c-${hashMarkerColor(effectiveColor)}`;
      if (!customMarkers.has(id)) {
        customMarkers.set(id, {id, type, color: effectiveColor});
      }
      return id;
    }
    return `lit-flow__${type}`;
  }

  private _renderEdgeLabelTag(
    tagName: string,
    edgeProps: EdgeProps<any>,
    extraProps?: Record<string, unknown>,
  ): TemplateResult | null {
    if (!CUSTOM_ELEMENT_TAG_RE.test(tagName)) {
      return null;
    }
    const tag = unsafeStatic(tagName);
    const applyProps = (el?: Element) => {
      if (!el || !extraProps) return;
      for (const [k, v] of Object.entries(extraProps)) {
        if (!UNSAFE_PROP_KEYS.has(k)) {
          (el as unknown as Record<string, unknown>)[k] = v;
        }
      }
    };
    return html`
      <${tag}
        .edge="${edgeProps.edge}"
        .data="${edgeProps.data}"
        .label="${edgeProps.label}"
        .selected="${edgeProps.selected}"
        .animated="${edgeProps.animated}"
        .edgeProps="${edgeProps}"
        ${ref(applyProps)}
      ></${tag}>
    `;
  }

  private _renderDefaultEdgeLabel(label: unknown): TemplateResult | null {
    if (label === undefined || label === null || label === '') {
      return null;
    }
    // prettier-ignore
    return html`<div class="xyflow__edge-label" part="edge-label">${label}</div>`;
  }

  private _resolveCustomEdgeLabel(
    rawLabel: EdgeRenderResult['label'],
    edgeProps: EdgeProps<any>,
    defaultX: number,
    defaultY: number,
  ): {
    x: number;
    y: number;
    content: TemplateResult | string | number;
    className?: string;
  } | null {
    if (rawLabel === null) {
      return null;
    }
    if (rawLabel === undefined) {
      const defaultContent = this._renderDefaultEdgeLabel(edgeProps.label);
      return defaultContent
        ? {x: defaultX, y: defaultY, content: defaultContent}
        : null;
    }
    if (isTemplateResult(rawLabel)) {
      return {x: defaultX, y: defaultY, content: rawLabel};
    }
    if (typeof rawLabel === 'string' || typeof rawLabel === 'number') {
      const defaultContent = this._renderDefaultEdgeLabel(rawLabel);
      return defaultContent
        ? {x: defaultX, y: defaultY, content: defaultContent}
        : null;
    }
    if (typeof rawLabel === 'object') {
      const desc = rawLabel as EdgeLabelDescriptor;
      const x = desc.x ?? defaultX;
      const y = desc.y ?? defaultY;
      if (typeof desc.tag === 'string') {
        const tagTpl = this._renderEdgeLabelTag(
          desc.tag,
          edgeProps,
          desc.props,
        );
        return tagTpl
          ? {x, y, content: tagTpl, className: desc.className}
          : null;
      }
      if (desc.content !== undefined && desc.content !== null) {
        return {x, y, content: desc.content, className: desc.className};
      }
    }
    return null;
  }

  private _isEdgeVisibleInViewport(
    edge: any,
    viewportRect: Rect,
    visibleNodeIds: ReadonlySet<string>,
  ): boolean {
    if (!edge || edge.hidden) return false;
    if (
      edge.selected ||
      this._reconnectingEdgeId === edge.id ||
      this._pendingReconnect?.edgeId === edge.id
    ) {
      return true;
    }

    const resolvedSource = this._resolveEdgeEndpoint(edge.source);
    const resolvedTarget = this._resolveEdgeEndpoint(edge.target);
    if (!resolvedSource || !resolvedTarget) {
      // Preserve missing-endpoint diagnostic reporting in _computeEdgeGeometry().
      return true;
    }

    const sourceId = resolvedSource.nodeId;
    const targetId = resolvedTarget.nodeId;
    if (visibleNodeIds.has(sourceId) || visibleNodeIds.has(targetId)) {
      return true;
    }

    const sourceNode = this._state.nodeLookup.get(sourceId);
    const targetNode = this._state.nodeLookup.get(targetId);
    if (!sourceNode || !targetNode) return false;

    const sourceRect =
      this._spatialGrid.getRect(sourceId) ??
      getNodeBoundingRect(sourceNode, this._state.nodeOrigin);
    const targetRect =
      this._spatialGrid.getRect(targetId) ??
      getNodeBoundingRect(targetNode, this._state.nodeOrigin);

    const minX = Math.min(sourceRect.x, targetRect.x);
    const minY = Math.min(sourceRect.y, targetRect.y);
    const maxX = Math.max(
      sourceRect.x + sourceRect.width,
      targetRect.x + targetRect.width,
    );
    const maxY = Math.max(
      sourceRect.y + sourceRect.height,
      targetRect.y + targetRect.height,
    );

    return rectsIntersect(
      {x: minX, y: minY, width: maxX - minX, height: maxY - minY},
      viewportRect,
    );
  }

  private _prepareEdges(
    hasEmphasis = false,
    highlightedEdgeSet: ReadonlySet<string> = new Set(),
    viewportRect: Rect | null = null,
    visibleNodeIds: ReadonlySet<string> | null = null,
  ): {
    edges: Array<{
      edge: any;
      svgGroup: SVGTemplateResult;
      emphasis?: EmphasisState;
      label: {
        x: number;
        y: number;
        content: TemplateResult | string | number;
        className?: string;
      } | null;
    }>;
    customMarkers: Array<{id: string; type: string; color: string}>;
  } {
    const prepared: Array<{
      edge: any;
      svgGroup: SVGTemplateResult;
      emphasis?: EmphasisState;
      label: {
        x: number;
        y: number;
        content: TemplateResult | string | number;
        className?: string;
      } | null;
    }> = [];
    const customMarkersMap = new Map<
      string,
      {id: string; type: string; color: string}
    >();
    const candidateEdges =
      viewportRect && visibleNodeIds
        ? (this.edges as any[]).filter((edge) =>
            this._isEdgeVisibleInViewport(edge, viewportRect, visibleNodeIds),
          )
        : (this.edges as any[]);
    const edgeBundles = this._computeEdgeBundles(candidateEdges);

    for (const edge of candidateEdges) {
      const geom = this._computeEdgeGeometry(edge, edgeBundles.get(edge.id));
      if (!geom) continue;

      const selected = !!edge.selected;
      const animated = !!edge.animated;
      const {styleInfo, strokeColor} = this._sanitizeEdgeStyle(edge, selected);
      const hasCustomStyle = Object.keys(styleInfo).length > 0;
      const sanitizedClassName = this._sanitizeEdgeClassName(edge.className);
      const markerEndId = this._resolveMarkerId(
        edge.markerEnd,
        selected,
        strokeColor,
        customMarkersMap,
      );
      const markerStartId = this._resolveMarkerId(
        edge.markerStart,
        selected,
        strokeColor,
        customMarkersMap,
      );
      const markerEnd = markerEndId ? `url(#${markerEndId})` : undefined;
      const markerStart = markerStartId ? `url(#${markerStartId})` : undefined;

      const edgeProps: EdgeProps<any> = {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceX: geom.sourceX,
        sourceY: geom.sourceY,
        targetX: geom.targetX,
        targetY: geom.targetY,
        sourcePosition: geom.sourcePosition,
        targetPosition: geom.targetPosition,
        edge,
        data: edge.data,
        label: edge.label,
        selected,
        animated,
        markerStartId,
        markerEndId,
        markerStart,
        markerEnd,
        path: geom.path,
        labelX: geom.labelX,
        labelY: geom.labelY,
      };

      const customEntry = this._resolveEdgeEntry(edge.type);
      let svgContent: SVGTemplateResult | TemplateResult;
      let labelEntry: {
        x: number;
        y: number;
        content: TemplateResult | string | number;
        className?: string;
      } | null = null;

      if (typeof customEntry === 'function') {
        const result = customEntry(edgeProps);
        if (isTemplateResult(result)) {
          svgContent = result;
          const defaultContent = this._renderDefaultEdgeLabel(edge.label);
          if (defaultContent) {
            labelEntry = {
              x: geom.labelX,
              y: geom.labelY,
              content: defaultContent,
            };
          }
        } else if (result && typeof result === 'object' && 'svg' in result) {
          svgContent = result.svg;
          const lx = result.labelX ?? geom.labelX;
          const ly = result.labelY ?? geom.labelY;
          labelEntry = this._resolveCustomEdgeLabel(
            result.label,
            edgeProps,
            lx,
            ly,
          );
        } else {
          svgContent = renderBaseEdge({
            path: geom.path,
            selected,
            animated,
            markerStart,
            markerEnd,
            style: hasCustomStyle ? styleInfo : undefined,
          });
        }
      } else if (typeof customEntry === 'string') {
        svgContent = renderBaseEdge({
          path: geom.path,
          selected,
          animated,
          markerStart,
          markerEnd,
          style: hasCustomStyle ? styleInfo : undefined,
        });
        const tagTpl = this._renderEdgeLabelTag(customEntry, edgeProps);
        if (tagTpl) {
          labelEntry = {x: geom.labelX, y: geom.labelY, content: tagTpl};
        } else {
          const defaultContent = this._renderDefaultEdgeLabel(edge.label);
          if (defaultContent) {
            labelEntry = {
              x: geom.labelX,
              y: geom.labelY,
              content: defaultContent,
            };
          }
        }
      } else {
        svgContent = renderBaseEdge({
          path: geom.path,
          selected,
          animated,
          markerStart,
          markerEnd,
          style: hasCustomStyle ? styleInfo : undefined,
        });
        const defaultContent = this._renderDefaultEdgeLabel(edge.label);
        if (defaultContent) {
          labelEntry = {
            x: geom.labelX,
            y: geom.labelY,
            content: defaultContent,
          };
        }
      }

      const isReconnecting = this._reconnectingEdgeId === edge.id;
      const canReconnectSource = this._isEndpointReconnectable(edge, 'source');
      const canReconnectTarget = this._isEndpointReconnectable(edge, 'target');
      const updaterRadius = this._getEdgeUpdaterRadius();
      const isPendingSource =
        this._pendingReconnect?.edgeId === edge.id &&
        this._pendingReconnect?.handleType === 'source';
      const isPendingTarget =
        this._pendingReconnect?.edgeId === edge.id &&
        this._pendingReconnect?.handleType === 'target';
      const groupClasses = [
        'xyflow__edge',
        selected ? 'selected' : '',
        isReconnecting ? 'reconnecting' : '',
        sanitizedClassName,
      ]
        .filter(Boolean)
        .join(' ');

      const edgeEmphasis: EmphasisState | undefined = hasEmphasis
        ? highlightedEdgeSet.has(String(edge.id))
          ? 'highlighted'
          : 'dimmed'
        : undefined;

      const svgGroup = svg`
        <g
          part="edge"
          class="${groupClasses}"
          data-edge-id="${edge.id}"
          data-emphasis="${edgeEmphasis ?? nothing}"
          tabindex="0"
          role="button"
          aria-label="${
            edge.label
              ? `Edge ${edge.label}`
              : `Edge from ${edge.source} to ${edge.target}`
          }"
          aria-pressed="${selected ? 'true' : 'false'}"
          @click="${(e: MouseEvent) => {
            e.stopPropagation();
            this._selectItem(
              'edge',
              edge.id,
              e.shiftKey || e.metaKey || e.ctrlKey || this.multiSelectMode,
            );
            this._emitEdgeEvent('edge-click', edge.id, e);
          }}"
          @dblclick="${(e: MouseEvent) => {
            e.stopPropagation();
            this._emitEdgeEvent('edge-dblclick', edge.id, e);
          }}"
          @mouseenter="${(e: MouseEvent) => {
            this._emitEdgeEvent('edge-mouseenter', edge.id, e);
          }}"
          @mouseleave="${(e: MouseEvent) => {
            this._emitEdgeEvent('edge-mouseleave', edge.id, e);
          }}"
          @contextmenu="${(e: MouseEvent) => {
            e.stopPropagation();
            this._emitEdgeEvent('edge-contextmenu', edge.id, e, true);
          }}"
          @keydown="${(e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              this._selectItem(
                'edge',
                edge.id,
                e.shiftKey || e.metaKey || e.ctrlKey || this.multiSelectMode,
              );
            }
          }}"
        >
          ${svgContent}
        </g>
        ${
          canReconnectSource
            ? svg`
            <circle
              class="xyflow__edgeupdater xyflow__edgeupdater-source${isPendingSource ? ' pending-reconnect' : ''}${isReconnecting ? ' reconnecting' : ''}"
              data-edge-id="${edge.id}"
              cx="${geom.sourceX}"
              cy="${geom.sourceY}"
              r="${updaterRadius}"
              role="button"
              tabindex="0"
              aria-pressed="${isPendingSource ? 'true' : 'false'}"
              aria-label="${this._getReconnectAnchorLabel(edge, 'source')}"
              @mousedown="${(e: MouseEvent) => {
                this._edgeUpdaterDownPos = {x: e.clientX, y: e.clientY};
                this._onEdgeReconnectPointerDown(e, edge, 'source');
              }}"
              @touchstart="${(e: TouchEvent) =>
                this._onEdgeReconnectPointerDown(e, edge, 'source')}"
              @click="${(e: MouseEvent) =>
                this._onEdgeReconnectClick(e, edge, 'source')}"
              @keydown="${(e: KeyboardEvent) =>
                this._onEdgeReconnectKeyDown(e, edge, 'source')}"
            />
          `
            : ''
        }
        ${
          canReconnectTarget
            ? svg`
            <circle
              class="xyflow__edgeupdater xyflow__edgeupdater-target${isPendingTarget ? ' pending-reconnect' : ''}${isReconnecting ? ' reconnecting' : ''}"
              data-edge-id="${edge.id}"
              cx="${geom.targetX}"
              cy="${geom.targetY}"
              r="${updaterRadius}"
              role="button"
              tabindex="0"
              aria-pressed="${isPendingTarget ? 'true' : 'false'}"
              aria-label="${this._getReconnectAnchorLabel(edge, 'target')}"
              @mousedown="${(e: MouseEvent) => {
                this._edgeUpdaterDownPos = {x: e.clientX, y: e.clientY};
                this._onEdgeReconnectPointerDown(e, edge, 'target');
              }}"
              @touchstart="${(e: TouchEvent) =>
                this._onEdgeReconnectPointerDown(e, edge, 'target')}"
              @click="${(e: MouseEvent) =>
                this._onEdgeReconnectClick(e, edge, 'target')}"
              @keydown="${(e: KeyboardEvent) =>
                this._onEdgeReconnectKeyDown(e, edge, 'target')}"
            />
          `
            : ''
        }
      `;

      prepared.push({
        edge,
        svgGroup,
        emphasis: edgeEmphasis,
        label: labelEntry,
      });
    }

    return {
      edges: prepared,
      customMarkers: Array.from(customMarkersMap.values()),
    };
  }

  private _isNestedInteractiveEvent(
    e: Event,
    nodeEl: EventTarget | null,
  ): boolean {
    const targetEl =
      (e.composedPath?.()[0] as HTMLElement | undefined) ||
      (e.target as HTMLElement | null);
    if (!targetEl || targetEl === nodeEl) return false;
    if (
      targetEl instanceof HTMLInputElement ||
      targetEl instanceof HTMLTextAreaElement ||
      targetEl instanceof HTMLSelectElement ||
      targetEl instanceof HTMLButtonElement ||
      targetEl.isContentEditable
    ) {
      return true;
    }
    if (targetEl instanceof Element) {
      const interactiveAncestor = targetEl.closest(
        'input, textarea, select, button, [contenteditable="true"]',
      );
      if (interactiveAncestor && interactiveAncestor !== nodeEl) {
        return true;
      }
    }
    return false;
  }

  private _isPaneClick(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement || target instanceof SVGElement))
      return false;

    if (
      target.closest('.xyflow__edge-label-wrapper') ||
      target.closest('.xyflow__edge-label') ||
      target.closest('.nopan') ||
      target.closest('.nowheel') ||
      target.closest('.xyflow__panels') ||
      target.closest('lit-panel') ||
      target.closest('lit-controls') ||
      target.closest('lit-minimap')
    ) {
      return false;
    }

    // If it's the renderer itself, it's a pane click
    if (target === (this._cachedRendererEl ?? this._renderer)) return true;

    // If it's the viewport, reveal container, or the edges/nodes/edgelabel layers, it's a pane click
    if (
      target.classList.contains('xyflow__reveal-container') ||
      target.classList.contains('xyflow__viewport') ||
      target.classList.contains('xyflow__edges') ||
      target.classList.contains('xyflow__nodes') ||
      target.classList.contains('xyflow__edgelabel-renderer')
    )
      return true;

    return false;
  }

  private _onPointerDown(e: PointerEvent) {
    const isPaneClick = this._isPaneClick(e.target);
    const isPrimaryButton = e.button === 0;
    const isSelectionAction = e.shiftKey || this.selectionMode === 'select';

    if (
      isPaneClick &&
      isPrimaryButton &&
      isSelectionAction &&
      !this._panActivationKeyPressed
    ) {
      const rect = this._renderer!.getBoundingClientRect();
      const startX = e.clientX - rect.left;
      const startY = e.clientY - rect.top;
      this._selectionStart = {x: startX, y: startY};
      this._selectionRect = {
        x: startX,
        y: startY,
        width: 0,
        height: 0,
      };
      this._selectionPointerId = e.pointerId;
      this._syncSelectionOverlay();

      // Disable panning while selecting
      this._updatePanZoom(true);

      if (typeof this._renderer!.setPointerCapture === 'function') {
        try {
          this._renderer!.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture cannot be acquired (e.g. synthetic events)
        }
      }

      // Prevent D3 from starting a pan
      e.stopImmediatePropagation();
    }
  }

  private _onPointerMove(e: PointerEvent) {
    if (this._selectionStart && this._renderer) {
      const rect = this._renderer.getBoundingClientRect();
      const currentX = e.clientX - rect.left;
      const currentY = e.clientY - rect.top;

      const x = Math.min(this._selectionStart.x, currentX);
      const y = Math.min(this._selectionStart.y, currentY);
      const width = Math.abs(this._selectionStart.x - currentX);
      const height = Math.abs(this._selectionStart.y - currentY);

      if (this._selectionRect) {
        this._selectionRect.x = x;
        this._selectionRect.y = y;
        this._selectionRect.width = width;
        this._selectionRect.height = height;
      } else {
        this._selectionRect = {x, y, width, height};
      }
      this._syncSelectionOverlay();

      // Live selection
      this._performSelection(e.shiftKey || e.metaKey || e.ctrlKey);
    }
  }

  private _onPointerUp(e: PointerEvent) {
    if (this._selectionStart) {
      // Final selection (already updated live, but good to ensure final state)
      this._performSelection(e.shiftKey || e.metaKey || e.ctrlKey);

      if (
        this._selectionRect &&
        (this._selectionRect.width > 2 || this._selectionRect.height > 2)
      ) {
        this._ignoreNextPaneClick = true;
        this._ignoreNextNodeClick = true;
        setTimeout(() => {
          this._ignoreNextPaneClick = false;
          this._ignoreNextNodeClick = false;
        }, 0);
      }

      this._selectionStart = null;
      this._selectionRect = null;
      this._selectionPointerId = null;
      this._syncSelectionOverlay();

      // Re-enable panning
      this._updatePanZoom(false);

      if (
        this._renderer &&
        typeof this._renderer.releasePointerCapture === 'function'
      ) {
        try {
          this._renderer.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture is not active
        }
      }
    }
  }

  private _commitMarqueeSelection(
    nodeChanges: Array<{id: string; type: 'select'; selected: boolean}>,
    edgeChanges: Array<{id: string; type: 'select'; selected: boolean}>,
  ) {
    this._applySelectionChanges({
      nodeChanges,
      edgeChanges,
      emitItemChanges: false,
    });
  }

  private _performSelection(multi: boolean) {
    const rect = this._selectionRect;
    if (!rect) return;

    const [tx, ty, zoom] = this._state.transform.get();
    const startX = (rect.x - tx) / zoom;
    const startY = (rect.y - ty) / zoom;
    const endX = (rect.x + rect.width - tx) / zoom;
    const endY = (rect.y + rect.height - ty) / zoom;

    const boxMinX = startX < endX ? startX : endX;
    const boxMinY = startY < endY ? startY : endY;
    const boxMaxX = startX > endX ? startX : endX;
    const boxMaxY = startY > endY ? startY : endY;
    const isFull = this.marqueeMode === 'full';

    const nodes = this._state.nodes.get();
    const nodeChanges: Array<{id: string; type: 'select'; selected: boolean}> =
      [];
    const nextNodeSelectedMap = new Map<string, boolean>();
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const internalNode = this._state.nodeLookup.get(node.id);
      if (!internalNode) continue;

      const pos = internalNode.internals.positionAbsolute;
      const width = internalNode.measured.width || 0;
      const height = internalNode.measured.height || 0;

      const isInside = isFull
        ? pos.x >= boxMinX &&
          pos.y >= boxMinY &&
          pos.x + width <= boxMaxX &&
          pos.y + height <= boxMaxY
        : pos.x <= boxMaxX &&
          pos.x + width >= boxMinX &&
          pos.y <= boxMaxY &&
          pos.y + height >= boxMinY;

      const nextSelected = isInside || (multi && !!node.selected);
      nextNodeSelectedMap.set(node.id, nextSelected);

      if (nextSelected !== !!node.selected) {
        nodeChanges.push({id: node.id, type: 'select', selected: nextSelected});
      }
    }

    const edges = this._state.edges.get();
    const edgeChanges: Array<{id: string; type: 'select'; selected: boolean}> =
      [];
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const sourceSelected =
        nextNodeSelectedMap.get(edge.source) ??
        !!this._userNodeMap.get(edge.source)?.selected;
      const targetSelected =
        nextNodeSelectedMap.get(edge.target) ??
        !!this._userNodeMap.get(edge.target)?.selected;

      const isInside = sourceSelected && targetSelected;
      const nextSelected = isInside || (multi && !!edge.selected);

      if (nextSelected !== !!edge.selected) {
        edgeChanges.push({id: edge.id, type: 'select', selected: nextSelected});
      }
    }

    if (nodeChanges.length > 0 || edgeChanges.length > 0) {
      this._commitMarqueeSelection(nodeChanges, edgeChanges);
    }
  }

  private _onHandlePointerDown(e: CustomEvent) {
    const {event, handleId, nodeId, type, handleDomNode} = e.detail;
    const isTarget = type === 'target';

    // Prevent starting a new connection if one is already in progress or if connectable is false
    if (this._state.connectionInProgress.get() || !this.nodesConnectable) {
      return;
    }

    const dot = handleDomNode.querySelector?.(
      '.lit-flow__handle-dot',
    ) as HTMLElement | null;
    const dotBounds = dot?.getBoundingClientRect();
    const bounds =
      dotBounds && (dotBounds.width > 0 || dotBounds.height > 0)
        ? dotBounds
        : handleDomNode.getBoundingClientRect();
    const nodeEl =
      handleDomNode.closest('.xyflow__node') || handleDomNode.parentElement;
    const nodeRect = nodeEl?.getBoundingClientRect();
    const zoom = this._state.transform.get()[2];

    const fromHandle = {
      id: handleId,
      nodeId,
      type,
      position: handleDomNode.position,
      x: (bounds.left - (nodeRect?.left ?? 0)) / zoom,
      y: (bounds.top - (nodeRect?.top ?? 0)) / zoom,
      width: bounds.width / zoom,
      height: bounds.height / zoom,
    };

    XYHandle.onPointerDown(event, {
      handleId,
      nodeId,
      isTarget,
      domNode: this._renderer as HTMLDivElement,
      handleDomNode,
      nodeLookup: this._state.nodeLookup,
      connectionMode: ConnectionMode.Strict,
      lib: 'lit',
      autoPanOnConnect: true,
      flowId: 'lit-flow',
      dragThreshold: 0,
      panBy: async (delta) => {
        const viewport = this._panZoom?.getViewport();
        if (!viewport) return false;
        await this._panZoom?.setViewport({
          x: viewport.x + delta.x,
          y: viewport.y + delta.y,
          zoom: viewport.zoom,
        });
        return true;
      },
      getTransform: () => this._state.transform.get(),
      getFromHandle: () => fromHandle,
      updateConnection: (conn) => {
        this._updateConnectionInProgress(conn);
      },
      cancelConnection: () => {
        this._clearConnectionInProgress();
      },
      isValidConnection: this.isValidConnection,
      onConnectStart: (evt, params) => {
        this.dispatchEvent(
          new CustomEvent('connect-start', {
            detail: {event: evt, ...params},
            bubbles: true,
            composed: true,
          }),
        );
      },
      onConnect: (connection) => this._completeConnection(connection),
      onConnectEnd: (evt, connectionState: FinalConnectionState) => {
        this._emitInvalidFromConnectionState(connectionState);
        this.dispatchEvent(
          new CustomEvent('connect-end', {
            detail: {event: evt, connectionState},
            bubbles: true,
            composed: true,
          }),
        );
      },
      connectionRadius: 20,
    });
  }

  private _ensureHandleBound(
    node: InternalNodeBase,
    handleType: HandleType,
    handleId: string | null,
  ) {
    const existing = node.internals.handleBounds?.[handleType] || [];
    const found = handleId
      ? existing.find((h) => h.id === handleId)
      : existing[0];
    if (found) return found;

    const fallback = {
      id: handleId,
      type: handleType,
      nodeId: node.id,
      position: handleType === 'source' ? Position.Bottom : Position.Top,
      x: (node.measured.width || 0) / 2,
      y: handleType === 'source' ? node.measured.height || 0 : 0,
      width: 1,
      height: 1,
    };

    node.internals.handleBounds = {
      source: node.internals.handleBounds?.source || [],
      target: node.internals.handleBounds?.target || [],
      [handleType]: [...existing, fallback],
    };

    return fallback;
  }

  private _onEdgeReconnectPointerDown(
    event: MouseEvent | TouchEvent,
    edge: EdgeBase,
    handleType: HandleType,
  ) {
    event.stopPropagation();

    if (
      this._state.connectionInProgress.get() ||
      !this._isEndpointReconnectable(edge, handleType)
    ) {
      return;
    }

    // When dragging the target anchor, the source end remains anchored (edgeUpdaterType='source').
    // When dragging the source anchor, the target end remains anchored (edgeUpdaterType='target').
    const isSourceAnchor = handleType === 'source';
    const fixedNodeId = isSourceAnchor ? edge.target : edge.source;
    const fixedHandleId = isSourceAnchor
      ? (edge.targetHandle ?? null)
      : (edge.sourceHandle ?? null);
    const edgeUpdaterType: HandleType = isSourceAnchor ? 'target' : 'source';
    const isTarget = isSourceAnchor;

    const fixedNode = this._state.nodeLookup.get(fixedNodeId);
    if (!fixedNode || !this._renderer) return;

    const fromHandle = this._ensureHandleBound(
      fixedNode,
      edgeUpdaterType,
      fixedHandleId,
    );
    const handleDomNode =
      (event.currentTarget as Element | null) || this._renderer;

    let reconnected = false;
    this._edgeUpdaterDragged = false;

    XYHandle.onPointerDown(event, {
      handleId: fixedHandleId,
      nodeId: fixedNodeId,
      edgeUpdaterType,
      isTarget,
      domNode: this._renderer as HTMLDivElement,
      handleDomNode,
      nodeLookup: this._state.nodeLookup,
      connectionMode: ConnectionMode.Strict,
      lib: 'lit',
      autoPanOnConnect: true,
      flowId: 'lit-flow',
      dragThreshold: 0,
      panBy: async (delta) => {
        const viewport = this._panZoom?.getViewport();
        if (!viewport) return false;
        await this._panZoom?.setViewport({
          x: viewport.x + delta.x,
          y: viewport.y + delta.y,
          zoom: viewport.zoom,
        });
        return true;
      },
      getTransform: () => this._state.transform.get(),
      getFromHandle: () => fromHandle,
      updateConnection: (conn) => {
        this._updateConnectionInProgress(conn);
      },
      cancelConnection: () => {
        this._clearConnectionInProgress();
        this._reconnectingEdgeId = null;
      },
      isValidConnection: this.isValidConnection,
      onConnectStart: (evt, params) => {
        this._reconnectingEdgeId = edge.id;
        this.dispatchEvent(
          new CustomEvent('connect-start', {
            detail: {event: evt, ...params},
            bubbles: true,
            composed: true,
          }),
        );
        this.dispatchEvent(
          new CustomEvent('reconnect-start', {
            detail: {event: evt, edge, handleType},
            bubbles: true,
            composed: true,
          }),
        );
      },
      onConnect: (connection) => {
        reconnected = this._completeReconnection(edge, connection, handleType);
        if (reconnected) {
          this._edgeUpdaterDragged = true;
          this._clearPendingReconnect();
        }
      },
      onConnectEnd: (evt, connectionState) => {
        this.dispatchEvent(
          new CustomEvent('connect-end', {
            detail: {event: evt, connectionState},
            bubbles: true,
            composed: true,
          }),
        );
      },
      onReconnectEnd: (evt, connectionState) => {
        this._reconnectingEdgeId = null;
        if (
          this._edgeUpdaterDownPos &&
          evt instanceof MouseEvent &&
          Math.hypot(
            evt.clientX - this._edgeUpdaterDownPos.x,
            evt.clientY - this._edgeUpdaterDownPos.y,
          ) > 5
        ) {
          this._edgeUpdaterDragged = true;
          this._clearPendingReconnect();
        }
        if (!reconnected) {
          if (connectionState.isValid === false && connectionState.toNode) {
            this._emitInvalidFromConnectionState(connectionState);
          } else {
            this._announce('Reconnection cancelled');
          }
        }
        this.dispatchEvent(
          new CustomEvent('reconnect-end', {
            detail: {event: evt, edge, handleType, connectionState},
            bubbles: true,
            composed: true,
          }),
        );
      },
      connectionRadius: 20,
    });
  }

  private _emitInvalidFromConnectionState(
    connectionState: FinalConnectionState,
  ) {
    if (
      connectionState.isValid !== false ||
      !connectionState.fromNode ||
      !connectionState.fromHandle ||
      !connectionState.toNode ||
      !connectionState.toHandle
    ) {
      return;
    }
    const fromNodeId = connectionState.fromNode.id;
    const fromHandleId = connectionState.fromHandle.id || null;
    const toNodeId = connectionState.toNode.id;
    const toHandleId = connectionState.toHandle.id || null;

    if (
      toNodeId === fromNodeId &&
      toHandleId === fromHandleId &&
      connectionState.toHandle.type === connectionState.fromHandle.type
    ) {
      return;
    }

    const fromIsTarget = connectionState.fromHandle.type === 'target';
    const connection: Connection = {
      source: fromIsTarget ? toNodeId : fromNodeId,
      sourceHandle: fromIsTarget ? toHandleId : fromHandleId,
      target: fromIsTarget ? fromNodeId : toNodeId,
      targetHandle: fromIsTarget ? fromHandleId : toHandleId,
    };
    this._emitConnectInvalid(connection);
  }

  private _hasDuplicateEdge(
    connection: {
      source: string;
      sourceHandle?: string | null;
      target: string;
      targetHandle?: string | null;
    },
    candidateId: string,
    excludeEdgeId?: string,
  ): boolean {
    const srcHandle = connection.sourceHandle || null;
    const tgtHandle = connection.targetHandle || null;
    return this.edges.some((e) => {
      if (excludeEdgeId && e.id === excludeEdgeId) return false;
      if (e.id === candidateId) return true;
      return (
        e.source === connection.source &&
        e.target === connection.target &&
        (e.sourceHandle || null) === srcHandle &&
        (e.targetHandle || null) === tgtHandle
      );
    });
  }

  private _clearConnectCandidates() {
    this.shadowRoot
      ?.querySelectorAll('.lit-flow__handle.connect-candidate')
      .forEach((el) => el.classList.remove('connect-candidate'));
  }

  private _markConnectCandidates(origin: {
    nodeId: string;
    handleId?: string | null;
    type: 'source' | 'target';
  }) {
    this._clearConnectCandidates();
    const oppositeType = origin.type === 'source' ? 'target' : 'source';
    const handles = this.shadowRoot?.querySelectorAll<HTMLElement>(
      `.lit-flow__handle.${oppositeType}`,
    );
    if (!handles) return;

    handles.forEach((el) => {
      const candidateNodeId =
        el.getAttribute('data-nodeid') || (el as any).nodeId || null;
      if (!candidateNodeId) return;
      const candidateHandleId =
        el.getAttribute('data-handleid') || (el as any).handleId || null;
      const candidateConnection =
        origin.type === 'source'
          ? {
              source: origin.nodeId,
              sourceHandle: origin.handleId || null,
              target: candidateNodeId,
              targetHandle: candidateHandleId,
            }
          : {
              source: candidateNodeId,
              sourceHandle: candidateHandleId,
              target: origin.nodeId,
              targetHandle: origin.handleId || null,
            };
      if (
        this.isValidConnection &&
        !this.isValidConnection(candidateConnection as any)
      ) {
        return;
      }
      el.classList.add('connect-candidate');
    });
  }

  private _findHandleElement(
    nodeId: string,
    handleId: string | null | undefined,
    type: 'source' | 'target',
  ): HTMLElement | null {
    const handles = this.shadowRoot?.querySelectorAll<HTMLElement>(
      `.lit-flow__handle.${type}`,
    );
    if (!handles) return null;
    const normalizedHandleId = handleId || null;
    for (const el of handles) {
      const elNodeId = el.getAttribute('data-nodeid') || (el as any).nodeId;
      const elHandleId =
        el.getAttribute('data-handleid') || (el as any).handleId || null;
      if (elNodeId === nodeId && elHandleId === normalizedHandleId) {
        return el;
      }
    }
    return null;
  }

  private _clearConnectionErrorFeedback() {
    if (this._connectionErrorTimer !== null) {
      clearTimeout(this._connectionErrorTimer);
      this._connectionErrorTimer = null;
    }
    if (this._connectionErrorReannounceTimer !== null) {
      clearTimeout(this._connectionErrorReannounceTimer);
      this._connectionErrorReannounceTimer = null;
    }
    if (this._connectionErrorShakeTimer !== null) {
      clearTimeout(this._connectionErrorShakeTimer);
      this._connectionErrorShakeTimer = null;
    }
    if (this._connectionErrorHandle) {
      this._connectionErrorHandle.classList.remove('connect-error');
      this._connectionErrorHandle = null;
    }
    this._connectionErrorMessage = '';
  }

  private _showConnectionError(
    message: string,
    rejectedHandleEl?: HTMLElement | null,
  ) {
    if (this._connectionErrorTimer !== null) {
      clearTimeout(this._connectionErrorTimer);
      this._connectionErrorTimer = null;
    }
    if (this._connectionErrorReannounceTimer !== null) {
      clearTimeout(this._connectionErrorReannounceTimer);
      this._connectionErrorReannounceTimer = null;
    }
    if (this._connectionErrorMessage === message && message !== '') {
      this._connectionErrorMessage = '';
      this._connectionErrorReannounceTimer = setTimeout(() => {
        this._connectionErrorReannounceTimer = null;
        this._connectionErrorMessage = message;
      }, 0);
    } else {
      this._connectionErrorMessage = message;
    }
    this._connectionErrorTimer = setTimeout(() => {
      this._connectionErrorTimer = null;
      this._connectionErrorMessage = '';
    }, 2500);

    if (this._connectionErrorShakeTimer !== null) {
      clearTimeout(this._connectionErrorShakeTimer);
      this._connectionErrorShakeTimer = null;
    }
    if (this._connectionErrorHandle) {
      this._connectionErrorHandle.classList.remove('connect-error');
      this._connectionErrorHandle = null;
    }
    if (rejectedHandleEl) {
      rejectedHandleEl.classList.add('connect-error');
      this._connectionErrorHandle = rejectedHandleEl;
      this._connectionErrorShakeTimer = setTimeout(() => {
        this._connectionErrorShakeTimer = null;
        if (this._connectionErrorHandle) {
          this._connectionErrorHandle.classList.remove('connect-error');
          this._connectionErrorHandle = null;
        }
      }, 400);
    }
  }

  private _clearPendingConnect() {
    if (this._pendingConnectHandle) {
      this._pendingConnectHandle.el.classList.remove('pending-connect');
      this._pendingConnectHandle = null;
    }
    this._clearConnectCandidates();
  }

  private _clearPendingReconnect() {
    if (this._pendingReconnect) {
      this._pendingReconnect = null;
    }
    this._clearConnectCandidates();
  }

  private _cancelPendingReconnect(event?: Event) {
    const pending = this._pendingReconnect;
    if (!pending) return;
    this._clearPendingReconnect();
    this._announce('Reconnection cancelled');
    this.dispatchEvent(
      new CustomEvent('reconnect-end', {
        detail: {
          event: event ?? null,
          edge: pending.edge,
          handleType: pending.handleType,
          connectionState: {
            inProgress: false,
            isValid: null,
            from: null,
            fromHandle: null,
            fromPosition: null,
            fromNode: this._state.nodeLookup.get(pending.fixedNodeId) ?? null,
            to: null,
            toHandle: null,
            toPosition: null,
            toNode: null,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onEdgeReconnectClick(
    event: MouseEvent,
    edge: EdgeBase,
    handleType: HandleType,
  ) {
    event.stopPropagation();
    const moved =
      this._edgeUpdaterDragged ||
      (this._edgeUpdaterDownPos !== null &&
        Math.hypot(
          event.clientX - this._edgeUpdaterDownPos.x,
          event.clientY - this._edgeUpdaterDownPos.y,
        ) > 5);
    this._edgeUpdaterDownPos = null;
    this._edgeUpdaterDragged = false;
    if (moved) {
      return;
    }
    this._onEdgeReconnectActivate(edge, handleType, event);
  }

  private _onEdgeReconnectKeyDown(
    event: KeyboardEvent,
    edge: EdgeBase,
    handleType: HandleType,
  ) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this._onEdgeReconnectActivate(edge, handleType, event);
    }
  }

  private _onEdgeReconnectActivate(
    edge: EdgeBase,
    handleType: HandleType,
    event: Event,
  ) {
    if (!this._isEndpointReconnectable(edge, handleType)) {
      return;
    }

    if (
      this._pendingReconnect &&
      this._pendingReconnect.edgeId === edge.id &&
      this._pendingReconnect.handleType === handleType
    ) {
      this._cancelPendingReconnect(event);
      return;
    }

    if (this._pendingReconnect) {
      this._cancelPendingReconnect(event);
    }
    if (this._pendingConnectHandle) {
      this._clearPendingConnect();
    }

    const isSourceAnchor = handleType === 'source';
    const fixedNodeId = isSourceAnchor ? edge.target : edge.source;
    const fixedHandleId = isSourceAnchor
      ? (edge.targetHandle ?? null)
      : (edge.sourceHandle ?? null);
    const fixedHandleType: HandleType = isSourceAnchor ? 'target' : 'source';

    this._pendingReconnect = {
      edgeId: edge.id,
      edge,
      handleType,
      fixedNodeId,
      fixedHandleId,
      fixedHandleType,
    };

    this._markConnectCandidates({
      nodeId: fixedNodeId,
      handleId: fixedHandleId,
      type: fixedHandleType,
    });

    this.dispatchEvent(
      new CustomEvent('reconnect-start', {
        detail: {event, edge, handleType},
        bubbles: true,
        composed: true,
      }),
    );

    this._announce(
      `Reconnecting ${handleType} of edge ${edge.id}. Activate a ${handleType} handle to reconnect, or press Escape to cancel.`,
    );
  }

  private _emitConnectInvalid(
    connection: {
      source: string;
      sourceHandle?: string | null;
      target: string;
      targetHandle?: string | null;
    },
    rejectedHandleEl?: HTMLElement | null,
  ) {
    this.dispatchEvent(
      new CustomEvent('connect-invalid', {
        detail: connection,
        bubbles: true,
        composed: true,
      }),
    );
    this._announce('Invalid connection');
    const handleEl =
      rejectedHandleEl ??
      this._findHandleElement(
        connection.target,
        connection.targetHandle,
        'target',
      );
    this._showConnectionError('Invalid connection', handleEl);
  }

  private _completeConnection(
    connection: {
      source: string;
      sourceHandle?: string | null;
      target: string;
      targetHandle?: string | null;
    },
    rejectedHandleEl?: HTMLElement | null,
  ) {
    if (this.isValidConnection && !this.isValidConnection(connection as any)) {
      this._emitConnectInvalid(connection, rejectedHandleEl);
      return;
    }
    const baseId = `e-${connection.source}${connection.sourceHandle || ''}-${connection.target}${connection.targetHandle || ''}`;
    const existingIds = new Set(this.edges.map((e) => e.id));
    let id = baseId;
    let suffix = 2;
    while (existingIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix++;
    }
    this.dispatchEvent(
      new CustomEvent('connect', {
        detail: connection,
        bubbles: true,
        composed: true,
      }),
    );
    const newEdge: EdgeBase = {...(connection as any), id};
    this._pushHistorySnapshot();
    this.edges = applyEdgeChanges([{type: 'add', item: newEdge}], this.edges);
    this._emitChanges('edges-change', [{type: 'add', item: newEdge}]);
    this._announce(
      `Connected node ${connection.source} to ${connection.target}`,
    );
  }

  private _completeReconnection(
    oldEdge: EdgeBase,
    newConnection: Connection,
    handleType: HandleType,
    rejectedHandleEl?: HTMLElement | null,
  ): boolean {
    if (
      this.isValidConnection &&
      !this.isValidConnection(newConnection as any)
    ) {
      this._emitConnectInvalid(newConnection, rejectedHandleEl);
      return false;
    }

    if (!this.edges.some((e) => e.id === oldEdge.id)) {
      return false;
    }

    const isSameConnection =
      oldEdge.source === newConnection.source &&
      oldEdge.target === newConnection.target &&
      (oldEdge.sourceHandle || null) === (newConnection.sourceHandle || null) &&
      (oldEdge.targetHandle || null) === (newConnection.targetHandle || null);

    if (isSameConnection) {
      return false;
    }

    const updatedEdge: EdgeBase = {
      ...oldEdge,
      source: newConnection.source,
      target: newConnection.target,
      sourceHandle: newConnection.sourceHandle ?? null,
      targetHandle: newConnection.targetHandle ?? null,
    };

    if (this._hasDuplicateEdge(newConnection, updatedEdge.id, oldEdge.id)) {
      return false;
    }

    const replaceChange: EdgeChange = {
      id: oldEdge.id,
      type: 'replace',
      item: updatedEdge,
    };
    this._pushHistorySnapshot();
    this.edges = applyEdgeChanges([replaceChange], this.edges);
    this._emitChanges('edges-change', [replaceChange]);
    this.dispatchEvent(
      new CustomEvent('reconnect', {
        detail: {
          edge: oldEdge,
          oldEdge,
          connection: newConnection,
          newEdge: updatedEdge,
          handleType,
        },
        bubbles: true,
        composed: true,
      }),
    );
    this._announce(
      `Reconnected edge ${oldEdge.id} from ${updatedEdge.source} to ${updatedEdge.target}`,
    );
    return true;
  }

  private _onHandleActivate(e: CustomEvent) {
    const {handleId, nodeId, type, handleDomNode} = e.detail;
    if (!nodeId || !(handleDomNode instanceof HTMLElement)) return;

    if (this._pendingReconnect) {
      const pending = this._pendingReconnect;
      if (type !== pending.handleType) {
        this._announce('Invalid connection');
        this._showConnectionError('Invalid connection', handleDomNode);
        return;
      }

      const newConnection: Connection =
        pending.handleType === 'target'
          ? {
              source: pending.fixedNodeId,
              sourceHandle: pending.fixedHandleId,
              target: nodeId,
              targetHandle: handleId || null,
            }
          : {
              source: nodeId,
              sourceHandle: handleId || null,
              target: pending.fixedNodeId,
              targetHandle: pending.fixedHandleId,
            };

      const edge =
        this.edges.find((item) => item.id === pending.edgeId) ?? pending.edge;
      const isInvalid =
        !!this.isValidConnection &&
        !this.isValidConnection(newConnection as any);

      this._clearPendingReconnect();
      const reconnected = this._completeReconnection(
        edge,
        newConnection,
        pending.handleType,
        handleDomNode,
      );
      if (!reconnected && !isInvalid) {
        this._announce('Reconnection cancelled');
      }
      this.dispatchEvent(
        new CustomEvent('reconnect-end', {
          detail: {
            event: e,
            edge,
            handleType: pending.handleType,
            connectionState: {
              inProgress: false,
              isValid: reconnected ? true : isInvalid ? false : null,
              from: null,
              fromHandle: null,
              fromPosition: null,
              fromNode: this._state.nodeLookup.get(pending.fixedNodeId) ?? null,
              to: null,
              toHandle: null,
              toPosition: null,
              toNode: this._state.nodeLookup.get(nodeId) ?? null,
            },
          },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }

    if (!this.nodesConnectable) return;

    const current = this._pendingConnectHandle;
    if (!current) {
      handleDomNode.classList.add('pending-connect');
      this._pendingConnectHandle = {nodeId, handleId, type, el: handleDomNode};
      this._markConnectCandidates(this._pendingConnectHandle);
      this._announce(
        `Selected ${type} handle on node ${nodeId}. Activate an opposite handle to connect, or press Escape to cancel.`,
      );
      return;
    }

    if (current.el === handleDomNode) {
      this._clearPendingConnect();
      this._announce('Connection cancelled');
      return;
    }

    if (current.type === type) {
      current.el.classList.remove('pending-connect');
      handleDomNode.classList.add('pending-connect');
      this._pendingConnectHandle = {nodeId, handleId, type, el: handleDomNode};
      this._markConnectCandidates(this._pendingConnectHandle);
      return;
    }

    const source = current.type === 'source' ? current.nodeId : nodeId;
    const sourceHandle =
      current.type === 'source' ? current.handleId : handleId;
    const target = current.type === 'target' ? current.nodeId : nodeId;
    const targetHandle =
      current.type === 'target' ? current.handleId : handleId;

    this._clearPendingConnect();
    this._completeConnection(
      {
        source,
        sourceHandle: sourceHandle || null,
        target,
        targetHandle: targetHandle || null,
      },
      handleDomNode,
    );
  }

  private _updateHandleBoundsForResize(
    node: InternalNodeBase,
    prevWidth: number,
    prevHeight: number,
    newWidth: number,
    newHeight: number,
    domEl?: HTMLElement,
    zoom = 1,
  ) {
    const hb = node.internals.handleBounds;
    if (!hb) {
      if (domEl) {
        this._measureNodeHandles(node, domEl, zoom);
      }
      return;
    }

    if (prevWidth === newWidth && prevHeight === newHeight) {
      return;
    }

    const dw = newWidth - prevWidth;
    const dh = newHeight - prevHeight;
    const scaleX = prevWidth > 0 ? newWidth / prevWidth : 1;
    const scaleY = prevHeight > 0 ? newHeight / prevHeight : 1;

    type HandleBound = NonNullable<
      NonNullable<InternalNodeBase['internals']['handleBounds']>['source']
    >[number];
    const projectHandle = (h: HandleBound): HandleBound => {
      let x = h.x;
      let y = h.y;
      switch (h.position) {
        case Position.Top:
          x = (h.x + h.width / 2) * scaleX - h.width / 2;
          break;
        case Position.Bottom:
          x = (h.x + h.width / 2) * scaleX - h.width / 2;
          y = h.y + dh;
          break;
        case Position.Left:
          y = (h.y + h.height / 2) * scaleY - h.height / 2;
          break;
        case Position.Right:
          x = h.x + dw;
          y = (h.y + h.height / 2) * scaleY - h.height / 2;
          break;
        default:
          x = (h.x + h.width / 2) * scaleX - h.width / 2;
          y = (h.y + h.height / 2) * scaleY - h.height / 2;
          break;
      }
      return {...h, x, y};
    };

    node.internals.handleBounds = {
      source: hb.source ? hb.source.map(projectHandle) : [],
      target: hb.target ? hb.target.map(projectHandle) : [],
    };
  }

  private _applyNodeResizeDimensions(
    nodeId: string,
    rawWidth: number,
    rawHeight: number,
    skipToolbarUpdate = false,
  ): {width: number; height: number} | null {
    const node = this._state.nodeLookup.get(nodeId);
    if (!node) return null;

    const userNode = this._userNodeMap.get(nodeId) as any;
    const domEl = this._dragElements.get(nodeId);
    const newWidth = Math.max(120, rawWidth);
    const newHeight = Math.max(30, rawHeight);
    const prevWidth =
      node.measured.width ??
      (typeof userNode?.width === 'number' ? userNode.width : newWidth);
    const prevHeight =
      node.measured.height ??
      (typeof userNode?.height === 'number' ? userNode.height : newHeight);
    const zoom = this._state.transform.get()[2] || 1;

    node.measured = {width: newWidth, height: newHeight};

    if (userNode) {
      userNode.width = newWidth;
      userNode.height = newHeight;
      userNode.measured = node.measured;
      if (!userNode.style) userNode.style = {};
      userNode.style.width = `${newWidth}px`;
      userNode.style.height = `${newHeight}px`;
    }

    if (domEl) {
      domEl.style.width = `${newWidth}px`;
      domEl.style.height = `${newHeight}px`;
      this._updateHandleBoundsForResize(
        node,
        prevWidth,
        prevHeight,
        newWidth,
        newHeight,
        domEl,
        zoom,
      );
    }

    const affectedIds = this._updateDescendantPositions([nodeId]);
    this._updateIncidentEdges(affectedIds);
    this._updateMinimapNodes(affectedIds);
    if (!skipToolbarUpdate) {
      this._updateNodeToolbars();
    }
    this._notifyChange();

    return {width: newWidth, height: newHeight};
  }

  /** @internal */
  _getNodeToolbarsContainer(): HTMLElement | null {
    return this._nodeToolbarsContainer ?? null;
  }

  private _observeToolbarPortal(toolbar: LitNodeToolbar, portal: HTMLElement) {
    const prevPortal = this._toolbarPortals.get(toolbar);
    if (prevPortal === portal) return;
    if (prevPortal) {
      this._resizeObserver?.unobserve(prevPortal);
      this._portalDimensions.delete(prevPortal);
    }
    this._toolbarPortals.set(toolbar, portal);
    this._resizeObserver?.observe(portal);
  }

  private _cleanupToolbarPortal(
    toolbar: LitNodeToolbar,
    portal?: HTMLElement | null,
  ) {
    const trackedPortal =
      this._toolbarPortals.get(toolbar) ??
      portal ??
      toolbar._getPortalElement();
    if (trackedPortal) {
      this._resizeObserver?.unobserve(trackedPortal);
      this._portalDimensions.delete(trackedPortal);
    }
    this._toolbarPortals.delete(toolbar);
  }

  /** @internal */
  _registerNodeToolbar(toolbar: LitNodeToolbar) {
    this._nodeToolbars.add(toolbar);
  }

  /** @internal */
  _unregisterNodeToolbar(toolbar: LitNodeToolbar) {
    this._nodeToolbars.delete(toolbar);
    this._cleanupToolbarPortal(toolbar);
  }

  /** @internal */
  _handleNodeToolbarKeyDown(portal: LitNodeToolbar, e: KeyboardEvent): boolean {
    return this._nodeToolbarFocusController.handleToolbarKeyDown(portal, e);
  }

  private _getNodeElementById(nodeId: string): HTMLElement | null {
    if (!this.shadowRoot) return null;
    const nodes =
      this.shadowRoot.querySelectorAll<HTMLElement>('.xyflow__node');
    for (const el of nodes) {
      if (el.dataset.id === nodeId) return el;
    }
    return null;
  }

  private _getNextFocusableAfterNode(
    nodeEl: HTMLElement,
  ): FocusableElement | null {
    const root = this._renderer ?? this.shadowRoot;
    if (!root) return null;
    const selector = [
      'button:not([disabled])',
      'a[href]',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');
    const candidates = Array.from(
      root.querySelectorAll<FocusableElement>(selector),
    ).filter((el) => {
      if (el.closest('.xyflow__node-toolbars')) return false;
      if (el.hasAttribute('hidden')) return false;
      if (el.getAttribute('aria-hidden') === 'true') return false;
      if (el.closest('[hidden]')) return false;
      if (el.style.display === 'none' || el.style.visibility === 'hidden') {
        return false;
      }
      return typeof el.focus === 'function';
    });

    const nodeIndex = candidates.indexOf(nodeEl);
    if (nodeIndex === -1) return null;

    for (let i = nodeIndex + 1; i < candidates.length; i++) {
      const candidate = candidates[i];
      if (!nodeEl.contains(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  /** @internal */
  _updateNodeToolbars() {
    if (this._nodeToolbars.size === 0) return;

    // Phase 1: Read geometry & compute layout without mutating portal styles.
    const [tx, ty, zoom] = this._state.transform.get();
    const viewport: Viewport = {x: tx, y: ty, zoom: zoom || 1};
    let selectedCount = 0;
    for (const id of this._selectedNodeIds) {
      const node = this._userNodeMap.get(id);
      if (node && !node.hidden && node.selected) {
        selectedCount++;
      }
    }
    const containerWidth =
      this._width || this.offsetWidth || this._renderer?.clientWidth || 0;
    const containerHeight =
      this._height || this.offsetHeight || this._renderer?.clientHeight || 0;

    const disconnected: Array<{
      toolbar: LitNodeToolbar;
      portal: HTMLElement | null;
    }> = [];
    const toHide: HTMLElement[] = [];
    const toShow: Array<{
      portal: HTMLElement;
      position: Position;
      align: Align;
      transform: string;
    }> = [];

    for (const toolbar of Array.from(this._nodeToolbars)) {
      if (!toolbar.isConnected) {
        disconnected.push({toolbar, portal: toolbar._getPortalElement()});
        continue;
      }

      const portal = toolbar._ensurePortalMounted();
      if (!portal) continue;
      this._observeToolbarPortal(toolbar, portal);

      const targetIds = toolbar._getResolvedNodeIds();
      const targetNodes = targetIds
        .map((id) => this._state.nodeLookup.get(id))
        .filter((n): n is InternalNodeBase => !!n && !n.hidden);

      if (targetNodes.length === 0) {
        toHide.push(portal);
        continue;
      }

      const isActive =
        typeof toolbar.isVisible === 'boolean'
          ? toolbar.isVisible
          : targetNodes.length === 1 &&
            Boolean(targetNodes[0].selected) &&
            selectedCount === 1;

      if (!isActive) {
        toHide.push(portal);
        continue;
      }

      const nodeRect = getSystemNodesBounds(targetNodes, {
        nodeLookup: this._state.nodeLookup,
        nodeOrigin: this._state.nodeOrigin,
      });

      const requestedPosition = toolbar.position || Position.Top;
      const resolvedAlign: Align = toolbar.align || 'center';
      const baseOffset =
        typeof toolbar.offset === 'number' ? toolbar.offset : 10;

      const hasHandleOnEdge = (pos: Position): boolean =>
        targetNodes.some((n) => {
          const hb = n.internals.handleBounds;
          if (hb) {
            return Boolean(
              hb.source?.some((h) => h.position === pos) ||
              hb.target?.some((h) => h.position === pos),
            );
          }
          const domEl = this._dragElements.get(n.id);
          return !!domEl?.querySelector(`lit-handle[data-handlepos="${pos}"]`);
        });

      const getEffectiveOffset = (pos: Position): number => {
        const handleClearance = hasHandleOnEdge(pos)
          ? Math.ceil(5 * viewport.zoom + 3)
          : 0;
        return Math.max(baseOffset, handleClearance);
      };

      let resolvedPosition = requestedPosition;
      if (containerWidth > 0 && containerHeight > 0) {
        const cachedDims = this._portalDimensions.get(portal);
        const toolbarWidth = cachedDims?.width || 120;
        const toolbarHeight = cachedDims?.height || 36;
        const screenLeft = nodeRect.x * viewport.zoom + viewport.x;
        const screenTop = nodeRect.y * viewport.zoom + viewport.y;
        const screenRight =
          (nodeRect.x + nodeRect.width) * viewport.zoom + viewport.x;
        const screenBottom =
          (nodeRect.y + nodeRect.height) * viewport.zoom + viewport.y;

        if (requestedPosition === Position.Top) {
          const neededTop = toolbarHeight + getEffectiveOffset(Position.Top);
          const neededBottom =
            toolbarHeight + getEffectiveOffset(Position.Bottom);
          const fitsTop = screenTop - neededTop >= 0;
          const fitsBottom = screenBottom + neededBottom <= containerHeight;
          if (
            !fitsTop &&
            (fitsBottom || containerHeight - screenBottom > screenTop)
          ) {
            resolvedPosition = Position.Bottom;
          }
        } else if (requestedPosition === Position.Bottom) {
          const neededBottom =
            toolbarHeight + getEffectiveOffset(Position.Bottom);
          const neededTop = toolbarHeight + getEffectiveOffset(Position.Top);
          const fitsBottom = screenBottom + neededBottom <= containerHeight;
          const fitsTop = screenTop - neededTop >= 0;
          if (
            !fitsBottom &&
            (fitsTop || screenTop > containerHeight - screenBottom)
          ) {
            resolvedPosition = Position.Top;
          }
        } else if (requestedPosition === Position.Left) {
          const neededLeft = toolbarWidth + getEffectiveOffset(Position.Left);
          const neededRight = toolbarWidth + getEffectiveOffset(Position.Right);
          const fitsLeft = screenLeft - neededLeft >= 0;
          const fitsRight = screenRight + neededRight <= containerWidth;
          if (
            !fitsLeft &&
            (fitsRight || containerWidth - screenRight > screenLeft)
          ) {
            resolvedPosition = Position.Right;
          }
        } else if (requestedPosition === Position.Right) {
          const neededRight = toolbarWidth + getEffectiveOffset(Position.Right);
          const neededLeft = toolbarWidth + getEffectiveOffset(Position.Left);
          const fitsRight = screenRight + neededRight <= containerWidth;
          const fitsLeft = screenLeft - neededLeft >= 0;
          if (
            !fitsRight &&
            (fitsLeft || screenLeft > containerWidth - screenRight)
          ) {
            resolvedPosition = Position.Left;
          }
        }
      }

      const effectiveOffset = getEffectiveOffset(resolvedPosition);
      const transform = getNodeToolbarTransform(
        nodeRect,
        viewport,
        resolvedPosition,
        effectiveOffset,
        resolvedAlign,
      );

      toShow.push({
        portal,
        position: resolvedPosition,
        align: resolvedAlign,
        transform,
      });
    }

    // Phase 2: Apply all DOM mutations in a single write batch.
    for (const {toolbar, portal} of disconnected) {
      portal?.remove();
      this._nodeToolbars.delete(toolbar);
      this._cleanupToolbarPortal(toolbar, portal);
    }

    for (const portal of toHide) {
      if (portal.style.display !== 'none') {
        portal.style.display = 'none';
      }
      if (!portal.hidden) {
        portal.hidden = true;
      }
    }

    for (const {portal, position, align, transform} of toShow) {
      if (portal.hidden) {
        portal.hidden = false;
      }
      if (portal.style.display !== 'flex') {
        portal.style.display = 'flex';
      }
      portal.dataset.position = position;
      portal.dataset.align = align;
      portal.style.transform = transform;
    }
  }

  /** @internal */
  _getResizerStoreItems(nodeId: string) {
    const node = this._state.nodeLookup.get(nodeId);
    let nodeLookup = this._state.nodeLookup;

    if (node) {
      const domEl = this._dragElements.get(nodeId);
      const userNode = this._userNodeMap.get(nodeId) as any;
      const fallbackWidth =
        node.measured.width ??
        (typeof userNode?.width === 'number' ? userNode.width : undefined) ??
        domEl?.offsetWidth ??
        150;
      const fallbackHeight =
        node.measured.height ??
        (typeof userNode?.height === 'number' ? userNode.height : undefined) ??
        domEl?.offsetHeight ??
        50;

      if (!node.measured.width || !node.measured.height) {
        node.measured = {
          width: fallbackWidth || 150,
          height: fallbackHeight || 50,
        };
      }

      if (
        !node.extent &&
        this._state.nodeExtent &&
        this._state.nodeExtent !== infiniteExtent
      ) {
        nodeLookup = new Map(this._state.nodeLookup);
        nodeLookup.set(nodeId, {
          ...node,
          extent: this._state.nodeExtent,
        });
      }
    }

    return {
      nodeLookup,
      transform: this._state.transform.get(),
      snapGrid: this.snapGrid,
      snapToGrid: this.snapToGrid,
      nodeOrigin: this._state.nodeOrigin,
      paneDomNode: (this._renderer as HTMLDivElement | null) ?? null,
    };
  }

  /** @internal */
  _applyResizerChange(
    nodeId: string,
    change: XYResizerChange,
    childChanges: XYResizerChildChange[],
  ) {
    const node = this._state.nodeLookup.get(nodeId);
    if (!node) return;

    if (
      !this._resizerSnapshot &&
      !this.disableHistory &&
      this.historyLimit > 0
    ) {
      this._resizerSnapshot = this._captureSnapshot();
    }

    const userNode = this._userNodeMap.get(nodeId) as any;
    const isResizeStart = this._resizingNodeId !== nodeId;
    this._resizingNodeId = nodeId;
    if (isResizeStart) {
      const startWidth =
        node.measured.width ??
        (typeof userNode?.width === 'number' ? userNode.width : 150);
      const startHeight =
        node.measured.height ??
        (typeof userNode?.height === 'number' ? userNode.height : 50);
      this.dispatchEvent(
        new CustomEvent('node-resize-start', {
          detail: {
            nodeId,
            width: startWidth,
            height: startHeight,
          },
        }),
      );
    }

    const domEl = this._dragElements.get(nodeId);
    const zoom = this._state.transform.get()[2] || 1;
    const nodeChanges: NodeChange[] = [];

    const prevWidth =
      node.measured.width ??
      (typeof userNode?.width === 'number' ? userNode.width : 150);
    const prevHeight =
      node.measured.height ??
      (typeof userNode?.height === 'number' ? userNode.height : 50);
    const nextWidth = change.width ?? prevWidth;
    const nextHeight = change.height ?? prevHeight;

    if (change.x !== undefined || change.y !== undefined) {
      const nextPos = {
        x: change.x ?? node.position.x,
        y: change.y ?? node.position.y,
      };
      node.position = nextPos;
      if (userNode) {
        userNode.position = nextPos;
      }

      const parentPos = node.parentId
        ? this._state.nodeLookup.get(node.parentId)?.internals.positionAbsolute
        : undefined;
      node.internals.positionAbsolute = {
        x: nextPos.x + (parentPos?.x ?? 0),
        y: nextPos.y + (parentPos?.y ?? 0),
      };

      if (domEl) {
        domEl.style.transform = `translate(${node.internals.positionAbsolute.x}px, ${node.internals.positionAbsolute.y}px)`;
      }

      nodeChanges.push({
        id: nodeId,
        type: 'position',
        position: nextPos,
      });
    }

    if (change.width !== undefined || change.height !== undefined) {
      node.measured = {width: nextWidth, height: nextHeight};
      if (userNode) {
        userNode.width = nextWidth;
        userNode.height = nextHeight;
        userNode.measured = node.measured;
        if (!userNode.style) userNode.style = {};
        userNode.style.width = `${nextWidth}px`;
        userNode.style.height = `${nextHeight}px`;
      }

      if (domEl) {
        domEl.style.width = `${nextWidth}px`;
        domEl.style.height = `${nextHeight}px`;
      }

      nodeChanges.push({
        id: nodeId,
        type: 'dimensions',
        dimensions: {width: nextWidth, height: nextHeight},
        resizing: true,
      });
    }

    for (const childChange of childChanges) {
      const childInternal = this._state.nodeLookup.get(childChange.id);
      const childUser = this._userNodeMap.get(childChange.id);
      if (childInternal) {
        childInternal.position = childChange.position;
        if (childUser) {
          childUser.position = childChange.position;
        }
        nodeChanges.push({
          id: childChange.id,
          type: 'position',
          position: childChange.position,
        });
      }
    }

    if (domEl) {
      this._updateHandleBoundsForResize(
        node,
        prevWidth,
        prevHeight,
        nextWidth,
        nextHeight,
        domEl,
        zoom,
      );
    }

    const affectedIds = this._updateDescendantPositions([nodeId]);
    this._syncSpatialGridNodes(affectedIds);
    this._updateIncidentEdges(affectedIds);
    this._updateMinimapNodes(affectedIds);
    this._updateNodeToolbars();
    this._emitChanges('nodes-change', nodeChanges);
    this._notifyChange();
  }

  /** @internal */
  _finishResizerChange(nodeId: string, finalChange: Required<XYResizerChange>) {
    const node = this._state.nodeLookup.get(nodeId);
    const domEl = this._dragElements.get(nodeId);
    const zoom = this._state.transform.get()[2] || 1;

    this._resizingNodeId = null;

    if (this._resizerSnapshot) {
      const snapshot = this._resizerSnapshot;
      this._resizerSnapshot = null;
      this._pushHistorySnapshot(snapshot);
    }

    if (node && domEl) {
      this._measureNodeHandles(node, domEl, zoom);
    }

    const width = finalChange.width ?? node?.measured.width ?? 0;
    const height = finalChange.height ?? node?.measured.height ?? 0;

    this._graphVersion++;
    this._state.nodes.set([...this.nodes]);
    this._updateNodeToolbars();

    this._emitChanges('nodes-change', [
      {
        id: nodeId,
        type: 'dimensions',
        dimensions: {width, height},
        resizing: false,
      },
    ]);

    this.dispatchEvent(
      new CustomEvent('node-resize-end', {
        detail: {
          nodeId,
          width,
          height,
        },
      }),
    );
  }

  private _onNodeResizeStart(e: CustomEvent) {
    e.stopPropagation();
    const {nodeId, event} = e.detail;
    const startX = event.clientX;
    const startY = event.clientY;

    const node = this._state.nodeLookup.get(nodeId);
    if (!node) return;

    const userNode = this._userNodeMap.get(nodeId) as any;
    const domEl = this._dragElements.get(nodeId);
    const startWidth = node.measured.width || 150;
    const startHeight = node.measured.height || 50;
    const zoom = this._state.transform.get()[2] || 1;

    this._activeResizeCleanup?.();
    this._resizingNodeId = nodeId;

    this.dispatchEvent(
      new CustomEvent('node-resize-start', {
        detail: {
          nodeId,
          width: startWidth,
          height: startHeight,
        },
      }),
    );

    let ended = false;
    const removeListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      this._activeResizeCleanup = null;
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = (moveEvent.clientX - startX) / zoom;
      const deltaY = (moveEvent.clientY - startY) / zoom;
      const applied = this._applyNodeResizeDimensions(
        nodeId,
        startWidth + deltaX,
        startHeight + deltaY,
        true,
      );
      const expandedParentIds = this._expandParentBounds([nodeId], {
        syncDom: true,
      });
      if (expandedParentIds.size > 0) {
        const affectedIds = this._updateDescendantPositions(expandedParentIds);
        this._updateIncidentEdges(affectedIds);
        this._updateMinimapNodes(affectedIds);
      }
      this._updateNodeToolbars();
      if (applied) {
        this._emitChanges('nodes-change', [
          {
            id: nodeId,
            type: 'dimensions',
            dimensions: {width: applied.width, height: applied.height},
            resizing: true,
          },
        ]);
      }
    };

    const onPointerEnd = () => {
      if (ended) return;
      ended = true;
      removeListeners();
      this._resizingNodeId = null;

      if (domEl) {
        this._measureNodeHandles(node, domEl, zoom);
      }

      const finalWidth = node.measured.width ?? startWidth;
      const finalHeight = node.measured.height ?? startHeight;
      this._expandParentBounds([nodeId]);
      updateAbsolutePositions(
        this._state.nodeLookup,
        this._state.parentLookup,
        {
          nodeOrigin: this._state.nodeOrigin,
          nodeExtent: this._state.nodeExtent,
        },
      );
      this._spatialGridDirty = true;

      this._graphVersion++;
      this._state.nodes.set([...this.nodes]);
      this._updateNodeToolbars();

      this._emitChanges('nodes-change', [
        {
          id: nodeId,
          type: 'dimensions',
          dimensions: {width: finalWidth, height: finalHeight},
          resizing: false,
        },
      ]);

      this.dispatchEvent(
        new CustomEvent('node-resize-end', {
          detail: {
            nodeId,
            width: finalWidth,
            height: finalHeight,
          },
        }),
      );

      const label = userNode?.data?.label || nodeId;
      this._announce(
        `Resized ${label} to ${Math.round(finalWidth)} by ${Math.round(finalHeight)}`,
      );
    };

    this._activeResizeCleanup = () => {
      if (ended) return;
      ended = true;
      removeListeners();
      this._resizingNodeId = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
  }

  private _moveSelectedNodesBy(dx: number, dy: number, targetNodeId?: string) {
    let nodesToMove = this.nodes.filter((n) => n.selected);
    if (targetNodeId && !nodesToMove.some((n) => n.id === targetNodeId)) {
      const target = this.nodes.find((n) => n.id === targetNodeId);
      nodesToMove = target ? [target] : [];
    }
    if (nodesToMove.length === 0) return;

    this._pushHistorySnapshot();
    const positionChanges: NodeChange[] = nodesToMove.map((node) => {
      const nextPos = {
        x: node.position.x + dx,
        y: node.position.y + dy,
      };
      return {
        id: node.id,
        type: 'position',
        position: this.snapToGrid
          ? snapPosition(nextPos, this.snapGrid)
          : nextPos,
      };
    });
    this.nodes = applyNodeChanges(positionChanges, this.nodes);
    const expandedParentIds = this._expandParentBounds(
      nodesToMove.map((n) => n.id),
    );
    if (expandedParentIds.size > 0) {
      updateAbsolutePositions(
        this._state.nodeLookup,
        this._state.parentLookup,
        {
          nodeOrigin: this._state.nodeOrigin,
          nodeExtent: this._state.nodeExtent,
        },
      );
      this._spatialGridDirty = true;
      this._graphVersion++;
      this._state.nodes.set([...this.nodes]);
      this._notifyChange();
    }
    this._emitChanges('nodes-change', positionChanges);
    const label =
      nodesToMove.length === 1
        ? (nodesToMove[0].data as any)?.label || nodesToMove[0].id
        : `${nodesToMove.length} nodes`;
    this._announce(`Moved ${label}`);
  }

  private _moveNodeTo(nodeId: string, destination: {x: number; y: number}) {
    const anchor = this.nodes.find((n) => n.id === nodeId);
    if (!anchor) return;
    const snappedDest = this.snapToGrid
      ? snapPosition(destination, this.snapGrid)
      : destination;
    const dx = snappedDest.x - anchor.position.x;
    const dy = snappedDest.y - anchor.position.y;
    this._moveSelectedNodesBy(dx, dy, nodeId);
  }

  private _resizeNodeBy(nodeId: string, dw: number, dh: number) {
    const node = this._state.nodeLookup.get(nodeId);
    if (!node) return;

    const userNode = this._userNodeMap.get(nodeId) as any;
    const currentWidth =
      node.measured.width ||
      (typeof userNode?.width === 'number' ? userNode.width : 150);
    const currentHeight =
      node.measured.height ||
      (typeof userNode?.height === 'number' ? userNode.height : 50);

    this._pushHistorySnapshot();
    const applied = this._applyNodeResizeDimensions(
      nodeId,
      currentWidth + dw,
      currentHeight + dh,
      true,
    );
    if (!applied) return;

    const expandedParentIds = this._expandParentBounds([nodeId], {
      syncDom: true,
    });
    if (expandedParentIds.size > 0) {
      const affectedIds = this._updateDescendantPositions(expandedParentIds);
      this._updateIncidentEdges(affectedIds);
      this._updateMinimapNodes(affectedIds);
    }
    this._graphVersion++;
    this._state.nodes.set([...this.nodes]);
    this._updateNodeToolbars();
    this._emitChanges('nodes-change', [
      {
        id: nodeId,
        type: 'dimensions',
        dimensions: {width: applied.width, height: applied.height},
        resizing: false,
      },
    ]);
    this._notifyChange();

    this.dispatchEvent(
      new CustomEvent('node-resize-end', {
        detail: {
          nodeId,
          width: applied.width,
          height: applied.height,
        },
      }),
    );

    const label = userNode?.data?.label || nodeId;
    this._announce(
      `Resized ${label} to ${Math.round(applied.width)} by ${Math.round(applied.height)}`,
    );
  }

  private _onNodeResizeStep(e: CustomEvent) {
    const detail = e.detail || {};
    const nodeId = detail.nodeId;
    const dw = detail.deltaWidth ?? detail.dw ?? 0;
    const dh = detail.deltaHeight ?? detail.dh ?? 0;
    if (nodeId && (dw || dh)) {
      this._resizeNodeBy(nodeId, dw, dh);
    }
  }

  /**
   * Adds a new node of the given type to the visible canvas center (staggered to avoid
   * stacking) and announces the addition via the live region. Used as a single-pointer
   * alternative to dragging from `<lit-sidebar>`.
   */
  addNodeFromPalette(type = 'default', label?: string): NodeBase {
    const containerWidth =
      this._width || this.offsetWidth || this._renderer?.clientWidth || 600;
    const containerHeight =
      this._height || this.offsetHeight || this._renderer?.clientHeight || 400;
    const offset = (this.nodes.length % 6) * 28;
    const rawPosition = this.project({
      x: containerWidth / 2 - 60 + offset,
      y: containerHeight / 2 - 24 + offset,
    });
    while (
      this.nodes.some(
        (n) =>
          Math.abs((n.position?.x ?? 0) - rawPosition.x) < 40 &&
          Math.abs((n.position?.y ?? 0) - rawPosition.y) < 40,
      )
    ) {
      rawPosition.x += 40;
      rawPosition.y += 72;
    }
    const position = this.snapToGrid
      ? snapPosition(rawPosition, this.snapGrid)
      : rawPosition;

    const resolvedLabel = label || `${type} node`;
    const newNode: NodeBase = {
      id: `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      position,
      data: {label: resolvedLabel},
    };

    this._pushHistorySnapshot();
    this.nodes = [...this.nodes, newNode];
    this._announce(`Added ${resolvedLabel} to canvas`);

    if (this.promptOnDrop) {
      this._editingNodeId = newNode.id;
    }

    this.dispatchEvent(
      new CustomEvent('node-drop', {
        detail: {node: newNode},
      }),
    );

    return newNode;
  }

  private _onDragOver(e: DragEvent) {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
  }

  private _onDrop(e: DragEvent) {
    e.preventDefault();

    const type = e.dataTransfer?.getData('application/litflow');

    // check if the dropped element is valid
    if (typeof type === 'undefined' || !type) {
      return;
    }

    // Get the position of the drop relative to the flow container
    const rect = this.getBoundingClientRect();
    const rawPosition = this.project({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    const position = this.snapToGrid
      ? snapPosition(rawPosition, this.snapGrid)
      : rawPosition;

    const label = `${type} node`;
    const newNode = {
      id: `node_${Date.now()}`,
      type,
      position,
      data: {label},
    };

    this._pushHistorySnapshot();
    this.nodes = [...this.nodes, newNode];

    if (this.promptOnDrop) {
      this._editingNodeId = newNode.id;
    }

    this.dispatchEvent(
      new CustomEvent('node-drop', {
        detail: {node: newNode, event: e},
      }),
    );
  }

  private _onNodeEditStart(e: CustomEvent) {
    const {nodeId} = e.detail || {};
    if (nodeId) {
      this._editingNodeId = nodeId;
    }
  }

  private _onNodeLabelCommit(e: CustomEvent) {
    const {nodeId, label, restoreFocus} = e.detail || {};
    const hadEditingNode = this._editingNodeId === nodeId;
    if (hadEditingNode) {
      this._editingNodeId = null;
    }
    if (restoreFocus && nodeId) {
      this._pendingFocusTarget = {type: 'node', id: nodeId};
    }
    if (!nodeId || typeof label !== 'string') {
      if (restoreFocus && nodeId && !hadEditingNode) {
        this.requestUpdate();
      }
      return;
    }

    const existing = this.nodes.find((n) => n.id === nodeId);
    if (!existing) {
      if (restoreFocus && !hadEditingNode) {
        this.requestUpdate();
      }
      return;
    }
    const prevLabel = (existing.data as Record<string, unknown> | undefined)
      ?.label;
    if (prevLabel === label) {
      if (restoreFocus && !hadEditingNode) {
        this.requestUpdate();
      }
      return;
    }

    this._pushHistorySnapshot();
    const updatedNode: NodeBase = {
      ...existing,
      data: {
        ...((existing.data as Record<string, unknown>) || {}),
        label,
      },
    };
    const changes: NodeChange[] = [
      {id: nodeId, type: 'replace', item: updatedNode},
    ];
    this.nodes = applyNodeChanges(changes, this.nodes);
    this._emitChanges('nodes-change', changes);
  }

  private _onNodeLabelCancel(e: CustomEvent) {
    const {nodeId, restoreFocus} = e.detail || {};
    const hadEditingNode = this._editingNodeId === nodeId;
    if (hadEditingNode) {
      this._editingNodeId = null;
    }
    if (restoreFocus && nodeId) {
      this._pendingFocusTarget = {type: 'node', id: nodeId};
      if (!hadEditingNode) {
        this.requestUpdate();
      }
    }
  }

  private _setupConnectionWatcher() {
    if (this._connectionWatcher) return;
    const watcher = new Signal.subtle.Watcher(() => {
      if (this._connectionSyncPending) return;
      this._connectionSyncPending = true;
      queueMicrotask(() => {
        this._connectionSyncPending = false;
        if (this._connectionWatcher !== watcher) return;
        this._syncConnectionOverlay();
        watcher.watch();
      });
    });
    watcher.watch(this._state.connectionInProgress, this._state.transform);
    this._connectionWatcher = watcher;
  }

  private _teardownConnectionWatcher() {
    if (this._connectionWatcher) {
      this._connectionWatcher.unwatch(
        this._state.connectionInProgress,
        this._state.transform,
      );
      this._connectionWatcher = undefined;
    }
    this._connectionSyncPending = false;
    this._lastSyncedConnection = null;
    this._lastSyncedTransform = null;
  }

  private _syncConnectionOverlay() {
    const layer = this._connectionLayerEl;
    const pathEl = this._connectionPathEl;
    if (!layer || !pathEl) return;

    const [conn, transform] = Signal.subtle.untrack(() => [
      this._state.connectionInProgress.get() as any,
      this._state.transform.get(),
    ]);

    if (!conn) {
      this._lastSyncedConnection = null;
      this._lastSyncedTransform = transform;
      if (this._connectionOverlayVisible) {
        layer.classList.remove('xyflow__connection');
        layer.removeAttribute('data-connection-state');
        layer.style.display = 'none';
        pathEl.classList.remove('xyflow__connection-path', 'valid', 'invalid');
        pathEl.removeAttribute('d');
        if (this._connectionBadgeEl) {
          this._connectionBadgeEl.classList.remove('xyflow__connection-badge');
          this._connectionBadgeEl.style.display = 'none';
        }
        this._connectionOverlayVisible = false;
      }
      return;
    }

    if (
      this._connectionOverlayVisible &&
      conn === this._lastSyncedConnection &&
      transform === this._lastSyncedTransform
    ) {
      return;
    }
    this._lastSyncedConnection = conn;
    this._lastSyncedTransform = transform;

    // XYHandle reports `conn.from` in flow coordinates and `conn.to` in container
    // pixel coordinates; convert `conn.to` into flow space to match `.xyflow__viewport`.
    const to = pointToRendererPoint(conn.to, transform);

    const [path] = getBezierPath({
      sourceX: conn.from.x,
      sourceY: conn.from.y,
      sourcePosition: conn.fromPosition,
      targetX: to.x,
      targetY: to.y,
      targetPosition: conn.toPosition,
    });

    const isValid = conn.isValid === true;
    const isInvalid = conn.isValid === false;
    const connectionState = isValid
      ? 'valid'
      : isInvalid
        ? 'invalid'
        : 'neutral';
    const strokeColor = isValid
      ? 'var(--lit-flow-connection-valid, #146c2e)'
      : isInvalid
        ? 'var(--md-sys-color-error, #ba1a1a)'
        : 'var(--md-sys-color-outline, #74777f)';
    const strokeWidth = isValid ? '3' : isInvalid ? '2.5' : '2';
    const strokeDasharray = isValid ? 'none' : isInvalid ? '3,4' : '6,5';
    const badgeGlyph = isValid ? '✓' : isInvalid ? '✕' : null;
    const badgeTextFill = isValid
      ? 'var(--md-sys-color-on-primary, #ffffff)'
      : 'var(--md-sys-color-on-error, #ffffff)';
    const badgeOffset = 18;
    const badgeX =
      conn.toPosition === Position.Left
        ? to.x - badgeOffset
        : conn.toPosition === Position.Right
          ? to.x + badgeOffset
          : to.x;
    const badgeY =
      conn.toPosition === Position.Top
        ? to.y - badgeOffset
        : conn.toPosition === Position.Bottom
          ? to.y + badgeOffset
          : to.y;

    if (!this._connectionOverlayVisible) {
      layer.classList.add('xyflow__connection');
      layer.style.display = '';
      pathEl.classList.add('xyflow__connection-path');
      this._connectionOverlayVisible = true;
    }

    layer.setAttribute('data-connection-state', connectionState);
    pathEl.classList.toggle('valid', isValid);
    pathEl.classList.toggle('invalid', isInvalid);
    pathEl.setAttribute('d', path);
    pathEl.setAttribute('stroke', strokeColor);
    pathEl.setAttribute('stroke-width', strokeWidth);
    pathEl.setAttribute('stroke-dasharray', strokeDasharray);

    const badgeEl = this._connectionBadgeEl;
    if (badgeEl) {
      if (badgeGlyph) {
        badgeEl.classList.add('xyflow__connection-badge');
        badgeEl.style.display = '';
        badgeEl.setAttribute('transform', `translate(${badgeX}, ${badgeY})`);
        this._connectionBadgeCircleEl?.setAttribute('fill', strokeColor);
        if (this._connectionBadgeTextEl) {
          this._connectionBadgeTextEl.setAttribute('fill', badgeTextFill);
          this._connectionBadgeTextEl.textContent = badgeGlyph;
        }
      } else {
        badgeEl.classList.remove('xyflow__connection-badge');
        badgeEl.style.display = 'none';
      }
    }
  }

  private _syncSelectionOverlay() {
    const el = this._selectionEl;
    if (!el) return;
    const rect = this._selectionRect;
    if (!rect) {
      if (this._selectionOverlayVisible) {
        el.classList.remove('xyflow__selection');
        el.style.display = 'none';
        this._selectionOverlayVisible = false;
      }
      return;
    }
    if (!this._selectionOverlayVisible) {
      el.classList.add('xyflow__selection');
      el.style.display = '';
      this._selectionOverlayVisible = true;
    }
    el.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
    el.style.width = `${rect.width}px`;
    el.style.height = `${rect.height}px`;
  }

  private _parseCssInset(value: string): number {
    const parsed = Number.parseFloat(value.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  private _resolveSafeInsets(): {
    top: number;
    right: number;
    bottom: number;
    left: number;
  } {
    const computed =
      typeof window !== 'undefined' &&
      typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(this)
        : null;

    const resolveSide = (
      propValue: number | undefined,
      cssVarName: string,
    ): number => {
      if (typeof propValue === 'number' && Number.isFinite(propValue)) {
        return Math.max(0, propValue);
      }
      if (!computed) return 0;
      return this._parseCssInset(computed.getPropertyValue(cssVarName));
    };

    return {
      top: resolveSide(this.viewportInsets?.top, '--lit-flow-safe-inset-top'),
      right: resolveSide(
        this.viewportInsets?.right,
        '--lit-flow-safe-inset-right',
      ),
      bottom: resolveSide(
        this.viewportInsets?.bottom,
        '--lit-flow-safe-inset-bottom',
      ),
      left: resolveSide(
        this.viewportInsets?.left,
        '--lit-flow-safe-inset-left',
      ),
    };
  }

  private _getOverlayBoxes(): ScreenBox[] {
    const root = this.shadowRoot;
    if (!root) return [];

    const overlaySelectors = [
      'lit-controls',
      'lit-minimap',
      '.lit-flow__selection-toolbar',
    ];
    const boxes: ScreenBox[] = [];

    for (const selector of overlaySelectors) {
      const el = root.querySelector<HTMLElement>(selector);
      if (!el || !el.isConnected) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        boxes.push({
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
        });
      }
    }

    const panelSlot = root.querySelector<HTMLSlotElement>('slot[name="panel"]');
    if (panelSlot) {
      for (const el of panelSlot.assignedElements({flatten: true})) {
        if (!el.isConnected) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          boxes.push({
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
          });
        }
      }
    }

    return boxes;
  }

  private _boxesOverlap(a: ScreenBox, b: ScreenBox): boolean {
    return (
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top
    );
  }

  private _boxOverlapArea(a: ScreenBox, b: ScreenBox): number {
    const xOverlap = Math.max(
      0,
      Math.min(a.right, b.right) - Math.max(a.left, b.left),
    );
    const yOverlap = Math.max(
      0,
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
    );
    return xOverlap * yOverlap;
  }

  private _translateBox(box: ScreenBox, dx: number, dy: number): ScreenBox {
    return {
      left: box.left + dx,
      top: box.top + dy,
      right: box.right + dx,
      bottom: box.bottom + dy,
    };
  }

  private _computeAutoPanDelta(
    target: ScreenBox,
    renderer: ScreenBox,
    overlays: ScreenBox[],
  ): {dx: number; dy: number} {
    const insets = this._resolveSafeInsets();
    const rawSafeLeft = Math.min(renderer.left + insets.left, renderer.right);
    const rawSafeRight = Math.max(rawSafeLeft, renderer.right - insets.right);
    const rawSafeTop = Math.min(renderer.top + insets.top, renderer.bottom);
    const rawSafeBottom = Math.max(rawSafeTop, renderer.bottom - insets.bottom);

    const rawSafeWidth = rawSafeRight - rawSafeLeft;
    const rawSafeHeight = rawSafeBottom - rawSafeTop;
    const marginX = rawSafeWidth > 32 ? 8 : 0;
    const marginY = rawSafeHeight > 32 ? 8 : 0;

    const safe: ScreenBox = {
      left: rawSafeLeft + marginX,
      right: rawSafeRight - marginX,
      top: rawSafeTop + marginY,
      bottom: rawSafeBottom - marginY,
    };

    const safeWidth = Math.max(0, safe.right - safe.left);
    const safeHeight = Math.max(0, safe.bottom - safe.top);
    const targetWidth = target.right - target.left;
    const targetHeight = target.bottom - target.top;
    const oversizedX = targetWidth > safeWidth;
    const oversizedY = targetHeight > safeHeight;

    let baseDx = 0;
    if (oversizedX) {
      baseDx = safe.left - target.left;
    } else if (target.left < safe.left) {
      baseDx = safe.left - target.left;
    } else if (target.right > safe.right) {
      baseDx = safe.right - target.right;
    }

    let baseDy = 0;
    if (oversizedY) {
      baseDy = safe.top - target.top;
    } else if (target.top < safe.top) {
      baseDy = safe.top - target.top;
    } else if (target.bottom > safe.bottom) {
      baseDy = safe.bottom - target.bottom;
    }

    if (oversizedX || oversizedY) {
      return {dx: baseDx, dy: baseDy};
    }

    const baseShifted = this._translateBox(target, baseDx, baseDy);

    const fitsSafe = (box: ScreenBox): boolean => {
      const okX = oversizedX
        ? box.left >= safe.left - 0.5
        : box.left >= safe.left - 0.5 && box.right <= safe.right + 0.5;
      const okY = oversizedY
        ? box.top >= safe.top - 0.5
        : box.top >= safe.top - 0.5 && box.bottom <= safe.bottom + 0.5;
      return okX && okY;
    };

    const resolveAgainstOverlays = (
      obstacleMargin: number,
    ): {dx: number; dy: number; overlapArea: number} => {
      const expanded = overlays.map((o) => ({
        left: o.left - obstacleMargin,
        top: o.top - obstacleMargin,
        right: o.right + obstacleMargin,
        bottom: o.bottom + obstacleMargin,
      }));

      const totalOverlap = (box: ScreenBox): number =>
        expanded.reduce((acc, o) => acc + this._boxOverlapArea(box, o), 0);

      if (!expanded.some((o) => this._boxesOverlap(baseShifted, o))) {
        return {dx: baseDx, dy: baseDy, overlapArea: 0};
      }

      const xOffsets = new Set<number>([0]);
      const yOffsets = new Set<number>([0]);

      for (const o of expanded) {
        if (!this._boxesOverlap(baseShifted, o)) continue;
        xOffsets.add(o.left - baseShifted.right);
        xOffsets.add(o.right - baseShifted.left);
        yOffsets.add(o.top - baseShifted.bottom);
        yOffsets.add(o.bottom - baseShifted.top);
      }

      let bestZeroOverlap: {dx: number; dy: number; dist: number} | null = null;
      let bestMinOverlap: {
        dx: number;
        dy: number;
        area: number;
        dist: number;
      } | null = null;

      for (const cx of xOffsets) {
        for (const cy of yOffsets) {
          const candBox = this._translateBox(baseShifted, cx, cy);
          if (!fitsSafe(candBox)) continue;
          const dx = baseDx + cx;
          const dy = baseDy + cy;
          const dist = Math.hypot(dx, dy);
          const area = totalOverlap(candBox);

          if (area <= 0.5) {
            if (!bestZeroOverlap || dist < bestZeroOverlap.dist) {
              bestZeroOverlap = {dx, dy, dist};
            }
          } else if (
            !bestMinOverlap ||
            area < bestMinOverlap.area - 0.5 ||
            (Math.abs(area - bestMinOverlap.area) <= 0.5 &&
              dist < bestMinOverlap.dist)
          ) {
            bestMinOverlap = {dx, dy, area, dist};
          }
        }
      }

      if (bestZeroOverlap) {
        return {dx: bestZeroOverlap.dx, dy: bestZeroOverlap.dy, overlapArea: 0};
      }
      if (bestMinOverlap) {
        return {
          dx: bestMinOverlap.dx,
          dy: bestMinOverlap.dy,
          overlapArea: bestMinOverlap.area,
        };
      }
      return {
        dx: baseDx,
        dy: baseDy,
        overlapArea: totalOverlap(baseShifted),
      };
    };

    const withMargin = resolveAgainstOverlays(8);
    if (withMargin.overlapArea <= 0.5) {
      return {dx: withMargin.dx, dy: withMargin.dy};
    }

    const withoutMargin = resolveAgainstOverlays(0);
    return {dx: withoutMargin.dx, dy: withoutMargin.dy};
  }

  private _onRendererFocusIn(e: FocusEvent) {
    if (!this._panZoom || !this._renderer || !this._viewport) return;

    const path =
      typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    let nodeEl = path.find(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && el.classList.contains('xyflow__node'),
    );
    let portalToolbarEl: HTMLElement | null = null;
    let focusedToolbar: LitNodeToolbar | null = null;

    if (!path.includes(this._viewport)) {
      for (const toolbar of this._nodeToolbars) {
        const portal = toolbar._getPortalElement();
        if (portal && path.includes(portal)) {
          portalToolbarEl = portal;
          focusedToolbar = toolbar;
          const targetId = toolbar._getResolvedNodeIds()[0];
          if (targetId && this.shadowRoot) {
            nodeEl = Array.from(
              this.shadowRoot.querySelectorAll<HTMLElement>('.xyflow__node'),
            ).find((el) => el.dataset.id === targetId);
          }
          break;
        }
      }
      if (!nodeEl) return;
    }
    if (!nodeEl) return;

    const rendererRect = this._renderer.getBoundingClientRect();
    if (rendererRect.width <= 0 || rendererRect.height <= 0) return;

    const nodeRect = nodeEl.getBoundingClientRect();
    if (nodeRect.width <= 0 || nodeRect.height <= 0) return;

    let left = nodeRect.left;
    let top = nodeRect.top;
    let right = nodeRect.right;
    let bottom = nodeRect.bottom;

    const includeRect = (rect: DOMRect) => {
      if (rect.width <= 0 || rect.height <= 0) return;
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    };

    const focusedEl =
      path[0] instanceof Element
        ? path[0]
        : e.target instanceof Element
          ? e.target
          : null;
    if (focusedEl && focusedEl !== nodeEl) {
      includeRect(focusedEl.getBoundingClientRect());
    }

    if (portalToolbarEl) {
      includeRect(portalToolbarEl.getBoundingClientRect());
      if (
        focusedToolbar &&
        (focusedToolbar.position || Position.Top) === Position.Top &&
        portalToolbarEl.dataset.position === Position.Bottom
      ) {
        const toolbarHeight = portalToolbarEl.offsetHeight || 36;
        const toolbarOffset =
          typeof focusedToolbar.offset === 'number'
            ? focusedToolbar.offset
            : 10;
        top = Math.min(top, nodeRect.top - (toolbarHeight + toolbarOffset));
      }
    } else {
      const toolbarEl = nodeEl.querySelector<HTMLElement>(
        "lit-node-toolbar[slot='toolbar']",
      );
      if (toolbarEl) {
        includeRect(toolbarEl.getBoundingClientRect());
      }
      const nodeId = nodeEl.dataset.id;
      if (nodeId) {
        for (const toolbar of this._nodeToolbars) {
          const portal = toolbar._getPortalElement();
          if (
            portal &&
            portal.style.display !== 'none' &&
            toolbar._getResolvedNodeIds().includes(nodeId)
          ) {
            includeRect(portal.getBoundingClientRect());
          }
        }
      }
    }

    const overlays = this._getOverlayBoxes();
    const {dx, dy} = this._computeAutoPanDelta(
      {left, top, right, bottom},
      {
        left: rendererRect.left,
        top: rendererRect.top,
        right: rendererRect.right,
        bottom: rendererRect.bottom,
      },
      overlays,
    );

    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

    const vp = this.getViewport();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReducedMotion ? 0 : 150;

    void this._panZoom.setViewport(
      {x: vp.x + dx, y: vp.y + dy, zoom: vp.zoom},
      {duration},
    );
  }

  private _isEditableEventTarget(e: Event): boolean {
    // Use composedPath so inputs inside nested Shadow DOM custom nodes are detected.
    const activeEl =
      (e.composedPath?.()[0] as HTMLElement | undefined) ||
      (e.target as HTMLElement | null);
    return (
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement ||
      activeEl instanceof HTMLSelectElement ||
      !!activeEl?.isContentEditable ||
      activeEl?.getAttribute?.('contenteditable') === 'true' ||
      activeEl?.getAttribute?.('contenteditable') === ''
    );
  }

  private _isSpaceKey(e: KeyboardEvent): boolean {
    return e.code === 'Space' || e.key === ' ';
  }

  private _onWindowKeyDown(e: KeyboardEvent) {
    if (!this._isSpaceKey(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this._isEditableEventTarget(e)) return;

    const activeEl =
      (e.composedPath?.()[0] as HTMLElement | undefined) ||
      (e.target as HTMLElement | null);
    if (
      activeEl instanceof HTMLButtonElement ||
      activeEl instanceof HTMLAnchorElement ||
      activeEl?.closest?.('button, a, [role="button"]')
    ) {
      return;
    }

    e.preventDefault();
    if (!this._panActivationKeyPressed) {
      this._panActivationKeyPressed = true;
      this._updatePanZoom();
    }
  }

  private _onWindowKeyUp(e: KeyboardEvent) {
    if (!this._isSpaceKey(e)) return;
    this._resetPanActivationKey();
  }

  private _resetPanActivationKey() {
    if (this._panActivationKeyPressed) {
      this._panActivationKeyPressed = false;
      this._updatePanZoom();
    }
  }

  private _onKeyDown(e: KeyboardEvent) {
    if (this._isEditableEventTarget(e)) {
      return;
    }

    const hasMod = e.metaKey || e.ctrlKey;
    const lowerKey = e.key.toLowerCase();
    if (hasMod && !e.altKey) {
      if (lowerKey === 'a' && !e.shiftKey) {
        e.preventDefault();
        this.selectAll();
        return;
      }
      if (lowerKey === 'z' && !e.shiftKey) {
        if (!this.disableHistory) {
          e.preventDefault();
          this.undo();
        }
        return;
      }
      if ((lowerKey === 'z' && e.shiftKey) || (e.ctrlKey && lowerKey === 'y')) {
        if (!this.disableHistory) {
          e.preventDefault();
          this.redo();
        }
        return;
      }
    }

    if (e.key === 'Escape') {
      if (this._pendingMoveNodeId) {
        this._pendingMoveNodeId = null;
        this._announce('Move cancelled');
      }
      if (this._pendingConnectHandle) {
        this._clearPendingConnect();
        this._announce('Connection cancelled');
      }
      if (this._pendingReconnect) {
        this._cancelPendingReconnect(e);
      }
      this._clearSelection();
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      const selectedNodes = this.nodes.filter((n) => n.selected);
      const selectedEdges = this.edges.filter((edge) => edge.selected);

      if (selectedNodes.length > 0 || selectedEdges.length > 0) {
        e.preventDefault();
        this._pendingMoveNodeId = null;
        this._pushHistorySnapshot();
        this._deleteElements(
          {nodes: selectedNodes, edges: selectedEdges},
          {restoreFocus: true},
        );
      }
    }

    if (
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
    ) {
      const selectedNodes = this.nodes.filter((n) => n.selected);
      if (selectedNodes.length > 0) {
        e.preventDefault();
        const stepX = this.snapToGrid ? this.snapGrid[0] : e.shiftKey ? 10 : 1;
        const stepY = this.snapToGrid ? this.snapGrid[1] : e.shiftKey ? 10 : 1;
        const delta = {
          x:
            e.key === 'ArrowLeft' ? -stepX : e.key === 'ArrowRight' ? stepX : 0,
          y: e.key === 'ArrowUp' ? -stepY : e.key === 'ArrowDown' ? stepY : 0,
        };
        this._moveSelectedNodesBy(delta.x, delta.y);
      } else if (this._panZoom) {
        e.preventDefault();
        const step = e.shiftKey ? 120 : 40;
        const dx =
          e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0;
        const dy =
          e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
        const transform = this._state.transform.get();
        const nextViewport = {
          x: transform[0] + dx,
          y: transform[1] + dy,
          zoom: transform[2],
        };
        if (typeof this._panZoom.setViewportConstrained === 'function') {
          void this._panZoom.setViewportConstrained(
            nextViewport,
            [
              [0, 0],
              [
                this._width || this.offsetWidth || 0,
                this._height || this.offsetHeight || 0,
              ],
            ],
            this._state.nodeExtent,
          );
        } else {
          void this._panZoom.setViewport(nextViewport);
        }
      }
    }
  }

  private _resolveNodeTag(type?: string): string {
    const key = type || 'default';
    const hasKey = Object.hasOwn(this.nodeTypes, key);
    const rawTag = hasKey
      ? this.nodeTypes[key]
      : Object.hasOwn(this.nodeTypes, 'default')
        ? this.nodeTypes.default
        : 'lit-node';
    if (!hasKey) {
      this._diagnostics.warn('003', key, {nodeType: key});
    }
    if (typeof rawTag === 'string' && CUSTOM_ELEMENT_TAG_RE.test(rawTag)) {
      return rawTag;
    }
    if (hasKey) {
      this._diagnostics.warn('003', key, {
        nodeType: key,
        tagName: String(rawTag),
      });
    }
    return 'lit-node';
  }

  private _sanitizeNodeStyle(
    node: NodeBase,
    pos: {x: number; y: number},
  ): StyleInfo {
    const info: StyleInfo = {
      transform: `translate(${pos.x}px, ${pos.y}px)`,
    };
    const rawStyle = ((node as any).style || {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(rawStyle)) {
      if (!ALLOWED_NODE_STYLE_PROPS.has(k) || v === null || v === undefined) {
        continue;
      }
      const cssKey = k.replace(/([A-Z])/g, '-$1').toLowerCase();
      if (typeof v === 'number' && Number.isFinite(v)) {
        info[cssKey] = PX_NUMERIC_STYLE_PROPS.has(k) ? `${v}px` : String(v);
      } else if (typeof v === 'string' && isSafeCssValue(v)) {
        info[cssKey] = v;
      }
    }

    const width = (node as any).width ?? rawStyle.width;
    if (typeof width === 'number' && Number.isFinite(width)) {
      info.width = `${width}px`;
    } else if (typeof width === 'string' && isSafeCssValue(width)) {
      info.width = width;
    }

    const height = (node as any).height ?? rawStyle.height;
    if (typeof height === 'number' && Number.isFinite(height)) {
      info.height = `${height}px`;
    } else if (typeof height === 'string' && isSafeCssValue(height)) {
      info.height = height;
    }

    const zIndex = (node as any).zIndex;
    if (typeof zIndex === 'number' && Number.isFinite(zIndex)) {
      info['z-index'] = String(zIndex);
    }

    return info;
  }

  render() {
    const viewportRect = this._getVisibleViewportRect();
    let visibleNodeIds: Set<string> | null = null;
    let visibleNodes: LitFlowNode[];

    if (viewportRect) {
      this._ensureSpatialGrid();
      visibleNodeIds = this._spatialGrid.query(viewportRect);
      const pinnedIds = this._collectPinnedNodeIds();
      for (const id of pinnedIds) {
        visibleNodeIds.add(id);
      }
      this._lastCullViewport = {...this._viewportState};
      visibleNodes = this.nodes.filter(
        (n) => !this._hiddenNodeIds.has(n.id) && visibleNodeIds!.has(n.id),
      );
    } else {
      visibleNodes = this.nodes.filter((n) => !this._hiddenNodeIds.has(n.id));
    }

    const highlightedNodeSet = this._toEmphasisIdSet(this.highlightedNodeIds);
    const highlightedEdgeSet = this._toEmphasisIdSet(this.highlightedEdgeIds);
    const hasEmphasis =
      highlightedNodeSet.size > 0 || highlightedEdgeSet.size > 0;
    const {edges: preparedEdges, customMarkers} = this._prepareEdges(
      hasEmphasis,
      highlightedEdgeSet,
      viewportRect,
      visibleNodeIds,
    );
    const labeledEdges = preparedEdges.filter((item) => item.label !== null);
    const hasAnimatedEdges = this.edges.some(
      (edge) => !edge.hidden && !!edge.animated,
    );

    return html`
      <slot style="display: none;"></slot>
      <div
        class="xyflow__renderer ${this.showGrid ? 'has-grid' : ''} mode-${
          this.selectionMode
        } ${this._panActivationKeyPressed ? 'space-panning' : ''}"
        role="region"
        aria-label="Flow graph canvas"
        tabindex="0"
        @focusin="${this._onRendererFocusIn}"
        @keydown="${this._onKeyDown}"
        @dragover="${this._onDragOver}"
        @drop="${this._onDrop}"
        @pointermove="${this._onPointerMove}"
        @pointerup="${this._onPointerUp}"
        @click="${(e: MouseEvent) => {
          if (this._ignoreNextPaneClick) {
            this._ignoreNextPaneClick = false;
            return;
          }
          if (this._pendingMoveNodeId && this._isPaneClick(e.target)) {
            const rect = (this._renderer ?? this).getBoundingClientRect();
            const destination = this.project({
              x: e.clientX - rect.left,
              y: e.clientY - rect.top,
            });
            const moveId = this._pendingMoveNodeId;
            this._pendingMoveNodeId = null;
            this._moveNodeTo(moveId, destination);
            return;
          }
          if (this._isPaneClick(e.target)) {
            this._pendingMoveNodeId = null;
            this._clearSelection();
            this._emitPaneEvent('pane-click', e);
          }
        }}"
        @dblclick="${(e: MouseEvent) => {
          if (this._isPaneClick(e.target)) {
            this._emitPaneEvent('pane-dblclick', e);
          }
        }}"
        @contextmenu="${(e: MouseEvent) => {
          if (this._isPaneClick(e.target)) {
            this._emitPaneEvent('pane-contextmenu', e, true);
          }
        }}"
      >
        <div class="xyflow__background-layer">
          <slot
            name="background"
            @slotchange="${this._onBackgroundSlotChange}"
          ></slot>
          ${
            !this._hasSlottedBackground && this.showGrid
              ? html`<lit-background
                  class="xyflow__default-background"
                  .transformSignal="${this._state.transform}"
                  .gap="${this.snapToGrid ? this.snapGrid : 20}"
                ></lit-background>`
              : ''
          }
        </div>
        <div
          class="xyflow__reveal-container"
          style="opacity: ${
            this._isMeasuring ? '0' : '1'
          }; transform: ${this._isMeasuring ? 'scale(0.98)' : 'scale(1)'};"
        >
          <div class="xyflow__viewport">
            <div
              class="xyflow__nodes"
              @handle-pointer-down="${this._onHandlePointerDown}"
              @handle-activate="${this._onHandleActivate}"
              @node-resize-start="${this._onNodeResizeStart}"
              @node-resize-step="${this._onNodeResizeStep}"
              @node-edit-start="${this._onNodeEditStart}"
              @node-label-commit="${this._onNodeLabelCommit}"
              @node-label-cancel="${this._onNodeLabelCancel}"
              @node-data-change="${this._onNodeDataChange}"
              @group-collapse="${this._onGroupCollapseEvent}"
            >
              ${repeat(
                visibleNodes,
                (node) => node.id,
                (node) => {
                  const internalNode = this._state.nodeLookup.get(node.id);
                  const pos = internalNode?.internals.positionAbsolute ||
                    node.position || {x: 0, y: 0};
                  const tagName = this._resolveNodeTag(node.type);
                  const tag = unsafeStatic(tagName);
                  const nodeStyle = this._sanitizeNodeStyle(node, pos);

                  const autoOrientation =
                    this.layoutDirection === 'LR' ? 'horizontal' : 'vertical';
                  const orientation =
                    (node as any).orientation || autoOrientation;
                  const nodeEmphasis: EmphasisState | undefined = hasEmphasis
                    ? highlightedNodeSet.has(String(node.id))
                      ? 'highlighted'
                      : 'dimmed'
                    : undefined;

                  return html`
                <${tag}
                  class="xyflow__node"
                  data-id="${node.id}"
                  data-emphasis="${nodeEmphasis ?? nothing}"
                  type="${node.type || 'default'}"
                  tabindex="0"
                  role="group"
                  aria-label="${
                    (node.data as any)?.label
                      ? `Node ${(node.data as any).label}`
                      : `Node ${node.id}`
                  }"
                  aria-describedby="${
                    node.selected
                      ? 'lit-flow-state-selected'
                      : 'lit-flow-state-unselected'
                  }"
                  .nodeId="${node.id}"
                  style="${styleMap(nodeStyle)}"
                  .data="${node.data}"
                  .label="${(node.data as any)?.label}"
                  .type="${node.type || 'default'}"
                  ?selected="${node.selected}"
                  ?resizable="${(node as any).resizable}"
                  ?collapsed="${this._isNodeCollapsed(node)}"
                  ?editing="${this._editingNodeId === node.id}"
                  .orientation="${orientation}"
                  @click="${(e: MouseEvent) => {
                    if (this._isNestedInteractiveEvent(e, e.currentTarget)) {
                      return;
                    }
                    e.stopPropagation();
                    if (this._ignoreNextNodeClick) {
                      this._ignoreNextNodeClick = false;
                      return;
                    }
                    if (this._pendingMoveNodeId) {
                      this._pendingMoveNodeId = null;
                    }
                    this._selectItem(
                      'node',
                      node.id,
                      e.shiftKey ||
                        e.metaKey ||
                        e.ctrlKey ||
                        this.multiSelectMode,
                    );
                    this._emitNodeEvent('node-click', node.id, e);
                  }}"
                  @dblclick="${(e: MouseEvent) => {
                    if (this._isNestedInteractiveEvent(e, e.currentTarget)) {
                      return;
                    }
                    e.stopPropagation();
                    this._emitNodeEvent('node-dblclick', node.id, e);
                  }}"
                  @mouseenter="${(e: MouseEvent) => {
                    this._emitNodeEvent('node-mouseenter', node.id, e);
                  }}"
                  @mouseleave="${(e: MouseEvent) => {
                    this._emitNodeEvent('node-mouseleave', node.id, e);
                  }}"
                  @contextmenu="${(e: MouseEvent) => {
                    if (this._isNestedInteractiveEvent(e, e.currentTarget)) {
                      return;
                    }
                    e.stopPropagation();
                    this._emitNodeEvent('node-contextmenu', node.id, e, true);
                  }}"
                  @keydown="${(e: KeyboardEvent) => {
                    if (
                      e.key === 'Tab' &&
                      this._nodeToolbarFocusController.handleNodeKeyDown(
                        e.currentTarget as HTMLElement,
                        node.id,
                        e,
                      )
                    ) {
                      return;
                    }
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    if (this._isNestedInteractiveEvent(e, e.currentTarget)) {
                      return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    this._selectItem(
                      'node',
                      node.id,
                      e.shiftKey ||
                        e.metaKey ||
                        e.ctrlKey ||
                        this.multiSelectMode,
                    );
                  }}"
                >
                </${tag}>
              `;
                },
              )}
            </div>
            <svg class="xyflow__edges">
              <defs>
                <marker
                  id="lit-flow__arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 1.5 1.5 L 8.5 5 L 1.5 8.5"
                    fill="none"
                    stroke="var(--lit-flow-edge-stroke, var(--md-sys-color-outline))"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </marker>
                <marker
                  id="lit-flow__arrowclosed"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 0 0 L 10 5 L 0 10 z"
                    fill="var(--lit-flow-edge-stroke, var(--md-sys-color-outline))"
                  />
                </marker>
                <marker
                  id="lit-flow__arrow-selected"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 1.5 1.5 L 8.5 5 L 1.5 8.5"
                    fill="none"
                    stroke="var(--lit-flow-edge-selected-stroke, var(--md-sys-color-primary))"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </marker>
                <marker
                  id="lit-flow__arrowclosed-selected"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 0 0 L 10 5 L 0 10 z"
                    fill="var(--lit-flow-edge-selected-stroke, var(--md-sys-color-primary))"
                  />
                </marker>
                ${customMarkers.map((marker) =>
                  marker.type === 'arrow'
                    ? svg`
                      <marker
                        id="${marker.id}"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path
                          d="M 1.5 1.5 L 8.5 5 L 1.5 8.5"
                          fill="none"
                          stroke="${marker.color}"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </marker>
                    `
                    : svg`
                      <marker
                        id="${marker.id}"
                        viewBox="0 0 10 10"
                        refX="9"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path
                          d="M 0 0 L 10 5 L 0 10 z"
                          fill="${marker.color}"
                        />
                      </marker>
                    `,
                )}
              </defs>
              ${repeat(
                preparedEdges,
                (item) => item.edge.id,
                (item) => item.svgGroup,
              )}
              <g class="xyflow__connection-layer" style="display: none;">
                <path fill="none" />
                <g
                  aria-hidden="true"
                  pointer-events="none"
                  style="display: none;"
                >
                  <circle
                    r="9"
                    stroke="var(--md-sys-color-surface, #fefbff)"
                    stroke-width="1.5"
                  />
                  <text
                    text-anchor="middle"
                    dominant-baseline="central"
                    font-size="11"
                    font-weight="700"
                  ></text>
                </g>
              </g>
            </svg>
            <div class="xyflow__edgelabel-renderer">
              ${repeat(
                labeledEdges,
                (item) => item.edge.id,
                (item) => {
                  const lbl = item.label!;
                  const wrapperClass = [
                    'xyflow__edge-label-wrapper',
                    'nopan',
                    lbl.className ?? '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return html`
                    <div
                      class="${wrapperClass}"
                      data-edge-id="${item.edge.id}"
                      data-emphasis="${item.emphasis ?? nothing}"
                      style="transform: translate(-50%, -50%) translate(${lbl.x}px, ${lbl.y}px);"
                    >
                      ${lbl.content}
                    </div>
                  `;
                },
              )}
            </div>
          </div>
          <div class="xyflow__node-toolbars"></div>
          <div
            class="xyflow__selection-layer"
            style="display: none; pointer-events: none;"
          ></div>
        </div>
        <div
          class="lit-flow__selection-toolbar-host"
          style="display: contents;"
          ${ref(this._selectionToolbarHostRef)}
        ></div>
        <div class="xyflow__panels">
          <slot name="panel"></slot>
        </div>
        ${
          this.showControls
            ? html`<lit-controls
                class="nopan nowheel"
                .position="${this.controlsPosition}"
                .panZoom="${this._panZoom}"
                .zoomPercentSignal="${this._state.zoomPercent}"
                .selectionMode="${this.selectionMode}"
                .multiSelectMode="${this.multiSelectMode}"
                .locked="${!this.nodesDraggable && !this.nodesConnectable}"
                .animationsPaused="${this.animationsPaused}"
                .hasAnimatedEdges="${hasAnimatedEdges}"
                @fit-view="${() => this.fitView()}"
                @pan-viewport="${(e: CustomEvent) => {
                  const dir = e.detail?.direction;
                  if (dir) {
                    this._announce(`Panned canvas ${dir}`);
                  }
                }}"
                @multi-select-change="${(e: CustomEvent) => {
                  const next = !!e.detail?.multiSelectMode;
                  this.multiSelectMode = next;
                  this._announce(
                    next
                      ? 'Multi-select mode enabled. Click nodes to toggle selection.'
                      : 'Multi-select mode disabled',
                  );
                }}"
                @selection-mode-change="${(e: CustomEvent) => {
                  const nextMode = e.detail?.selectionMode;
                  if (nextMode === 'pan' || nextMode === 'select') {
                    this.selectionMode = nextMode;
                  }
                }}"
                @toggle-lock="${(e: CustomEvent) => {
                  const interactive = !e.detail?.locked;
                  this.nodesDraggable = interactive;
                  this.nodesConnectable = interactive;
                }}"
                @toggle-animations="${(e: CustomEvent) => {
                  const nextPaused =
                    typeof e.detail?.paused === 'boolean'
                      ? e.detail.paused
                      : !this.animationsPaused;
                  this.animationsPaused = nextPaused;
                  this._announce(
                    nextPaused
                      ? 'Edge animations paused'
                      : 'Edge animations resumed',
                  );
                }}"
              ></lit-controls>`
            : ''
        }
        ${
          this.showMinimap
            ? html`
                <lit-minimap
                  class="nopan nowheel"
                  .position="${this.minimapPosition}"
                  .panZoom="${this._panZoom}"
                  .nodeLookup="${this._state.nodeLookup}"
                  .nodesVersion="${this._graphVersion}"
                  .transformSignal="${this._state.transform}"
                  .translateExtent="${this.translateExtent}"
                  .width="${this._width}"
                  .height="${this._height}"
                ></lit-minimap>
              `
            : ''
        }
        <div
          class="lit-flow__connection-error-region"
          role="alert"
          aria-atomic="true"
        >
          ${
            this._connectionErrorMessage
              ? html`<div class="lit-flow__connection-error-toast">
                  ${this._connectionErrorMessage}
                </div>`
              : ''
          }
        </div>
        <span id="lit-flow-state-selected" class="sr-only">Selected</span>
        <span id="lit-flow-state-unselected" class="sr-only">Not selected</span>
        <div
          class="sr-only"
          aria-live="polite"
          aria-atomic="true"
          ${ref(this._liveRegionRef)}
        ></div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-flow': LitFlow;
  }

  interface HTMLElementEventMap {
    'node-click': CustomEvent<NodePointerEventDetail>;
    'node-dblclick': CustomEvent<NodePointerEventDetail>;
    'node-mouseenter': CustomEvent<NodePointerEventDetail>;
    'node-mouseleave': CustomEvent<NodePointerEventDetail>;
    'node-contextmenu': CustomEvent<NodePointerEventDetail>;
    'edge-click': CustomEvent<EdgePointerEventDetail>;
    'edge-dblclick': CustomEvent<EdgePointerEventDetail>;
    'edge-mouseenter': CustomEvent<EdgePointerEventDetail>;
    'edge-mouseleave': CustomEvent<EdgePointerEventDetail>;
    'edge-contextmenu': CustomEvent<EdgePointerEventDetail>;
    'pane-click': CustomEvent<PanePointerEventDetail>;
    'pane-dblclick': CustomEvent<PanePointerEventDetail>;
    'pane-contextmenu': CustomEvent<PanePointerEventDetail>;
  }
}
