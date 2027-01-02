import {
  LitElement,
  css,
  nothing,
  svg,
  type SVGTemplateResult,
  type TemplateResult,
} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {styleMap, type StyleInfo} from 'lit/directives/style-map.js';
import {getBezierPath, Position, type EdgeBase} from '@xyflow/system';

export interface BaseEdgeOptions {
  /** Optional DOM id for the visible SVG path element */
  id?: string;
  /** SVG path `d` attribute string */
  path: string;
  /** Whether the edge is currently selected */
  selected?: boolean;
  /** Whether the edge should render with the dashed flow animation */
  animated?: boolean;
  /** Marker start URL (`url(#...)`) or raw marker ID */
  markerStart?: string | null;
  /** Marker end URL (`url(#...)`) or raw marker ID */
  markerEnd?: string | null;
  /**
   * Width of the invisible `.xyflow__edge-interaction` hit target.
   * Defaults to 14px via CSS. Set to `0` to omit the hit-target path.
   */
  interactionWidth?: number;
  /** Additional CSS class(es) for `.xyflow__edge-path` */
  className?: string;
  /** Additional inline CSS styles for `.xyflow__edge-path` */
  style?: string | StyleInfo;
  /** Optional stroke color override */
  stroke?: string;
  /** Optional stroke width override */
  strokeWidth?: string | number;
  /** Optional click handler on `.xyflow__edge-interaction` */
  onClick?: (e: MouseEvent) => void;
}

export interface EdgeProps<T extends EdgeBase = EdgeBase> {
  id: string;
  source: string;
  target: string;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
  edge: T;
  data?: T['data'];
  label?: unknown;
  selected: boolean;
  animated: boolean;
  /** Resolved marker ID (e.g. `lit-flow__arrow` or `lit-flow__arrow-selected`) */
  markerStartId: string | null;
  /** Resolved marker ID (e.g. `lit-flow__arrowclosed` or `lit-flow__arrowclosed-selected`) */
  markerEndId: string | null;
  /** Resolved SVG marker URL (`url(#...)`) ready for `marker-start` */
  markerStart?: string;
  /** Resolved SVG marker URL (`url(#...)`) ready for `marker-end` */
  markerEnd?: string;
  /** Precomputed default SVG path string */
  path: string;
  /** Precomputed default label X coordinate in flow space */
  labelX: number;
  /** Precomputed default label Y coordinate in flow space */
  labelY: number;
}

export interface EdgeLabelDescriptor {
  /** X coordinate in flow space (defaults to edge's computed `labelX`) */
  x?: number;
  /** Y coordinate in flow space (defaults to edge's computed `labelY`) */
  y?: number;
  /** Lit HTML template or primitive text content rendered inside `.xyflow__edgelabel-renderer` */
  content?: TemplateResult | string | number | null;
  /** Validated custom element tag name (must contain a hyphen) to mount in `.xyflow__edgelabel-renderer` */
  tag?: string;
  /** Optional properties to assign to the mounted custom element when `tag` is used */
  props?: Record<string, unknown>;
  /** Optional extra CSS class(es) on the label wrapper */
  className?: string;
}

export interface EdgeRenderResult {
  /** SVG template rendered inside `<g class="xyflow__edge">` */
  svg: SVGTemplateResult | TemplateResult;
  /**
   * Optional HTML label rendered in `.xyflow__edgelabel-renderer`.
   * Pass `null` to explicitly suppress default `edge.label` rendering.
   */
  label?: TemplateResult | EdgeLabelDescriptor | string | number | null;
  /** Optional override for label X coordinate in flow space */
  labelX?: number;
  /** Optional override for label Y coordinate in flow space */
  labelY?: number;
}

export type EdgeRenderer<T extends EdgeBase = EdgeBase> = (
  props: EdgeProps<T>,
) => EdgeRenderResult | SVGTemplateResult | TemplateResult;

export type EdgeTypeEntry<T extends EdgeBase = EdgeBase> =
  EdgeRenderer<T> | string;

export type EdgeTypes = Record<string, EdgeTypeEntry<any>>;

function resolveMarkerUrl(marker?: string | null): string {
  if (!marker) return '';
  return marker.startsWith('url(') ? marker : `url(#${marker})`;
}

/**
 * Reusable SVG primitive for built-in and custom edges.
 * Renders the 14px `.xyflow__edge-interaction` hit target and visible `.xyflow__edge-path`
 * with selection styling, animation class, and SVG marker attributes.
 */
export function renderBaseEdge(options: BaseEdgeOptions): SVGTemplateResult {
  const {
    id,
    path,
    selected = false,
    animated = false,
    markerStart,
    markerEnd,
    interactionWidth,
    className,
    style,
    stroke,
    strokeWidth,
    onClick,
  } = options;

  const resolvedStroke =
    stroke ??
    (selected
      ? 'var(--lit-flow-edge-selected-stroke, var(--md-sys-color-primary, #005ac1))'
      : 'var(--lit-flow-edge-stroke, var(--md-sys-color-outline, #74777f))');
  const resolvedStrokeWidth =
    strokeWidth !== undefined ? String(strokeWidth) : selected ? '3' : '2';
  const resolvedMarkerStart = resolveMarkerUrl(markerStart);
  const resolvedMarkerEnd = resolveMarkerUrl(markerEnd);

  const pathClasses = [
    'xyflow__edge-path',
    animated ? 'animated' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const basePathStyle = 'pointer-events: none;';

  const resolvedStyle =
    typeof style === 'string'
      ? `${basePathStyle} ${style}`
      : style && typeof style === 'object'
        ? styleMap({
            'pointer-events': 'none',
            ...style,
          })
        : basePathStyle;

  const interactionStyle =
    interactionWidth !== undefined
      ? `stroke-width: ${interactionWidth}`
      : nothing;

  return svg`
    ${
      interactionWidth !== 0
        ? svg`
          <path
            class="xyflow__edge-interaction"
            d="${path}"
            style="${interactionStyle}"
            @click="${onClick ?? nothing}"
          />
        `
        : nothing
    }
    <path
      id="${id ?? nothing}"
      part="edge-path"
      class="${pathClasses}"
      d="${path}"
      fill="none"
      stroke="${resolvedStroke}"
      stroke-width="${resolvedStrokeWidth}"
      marker-end="${resolvedMarkerEnd}"
      marker-start="${resolvedMarkerStart}"
      style="${resolvedStyle}"
    />
  `;
}

/** Alias for {@link renderBaseEdge} matching React Flow's `BaseEdge` naming. */
export const BaseEdge = renderBaseEdge;

/**
 * Standalone Bezier edge helper element for rendering a single SVG connection path.
 *
 * @deprecated Use `renderBaseEdge` / `BaseEdge` with `LitFlow.edgeTypes` instead.
 * HTML custom elements cannot be upgraded directly inside an `<svg>` namespace.
 * @csspart edge-path - The rendered SVG `<path>` element (exposed by `renderBaseEdge`).
 * @cssprop [--lit-flow-edge-stroke] - Default stroke color of the edge path.
 * @cssprop [--lit-flow-edge-selected-stroke] - Stroke color when the edge is selected.
 */
@customElement('lit-edge')
export class LitEdge extends LitElement {
  static styles = css`
    :host {
      display: contents;
    }

    path {
      fill: none;
      stroke: var(--lit-flow-edge-stroke, var(--md-sys-color-outline, #74777f));
      stroke-width: 2;
    }

    :host([selected]) path {
      stroke: var(
        --lit-flow-edge-selected-stroke,
        var(--md-sys-color-primary, #005ac1)
      );
    }
  `;

  /** Horizontal coordinate of the edge start point. */
  @property({type: Number}) sourceX = 0;

  /** Vertical coordinate of the edge start point. */
  @property({type: Number}) sourceY = 0;

  /** Horizontal coordinate of the edge end point. */
  @property({type: Number}) targetX = 0;

  /** Vertical coordinate of the edge end point. */
  @property({type: Number}) targetY = 0;

  /** Handle side on the source node where the edge exits. */
  @property({type: String}) sourcePosition = Position.Right;

  /** Handle side on the target node where the edge enters. */
  @property({type: String}) targetPosition = Position.Left;

  /** Whether the edge is currently selected. */
  @property({type: Boolean, reflect: true}) selected = false;

  /** Optional accessible label describing the edge. */
  @property({type: String}) label = '';

  render() {
    const [path] = getBezierPath({
      sourceX: this.sourceX,
      sourceY: this.sourceY,
      sourcePosition: this.sourcePosition as Position,
      targetX: this.targetX,
      targetY: this.targetY,
      targetPosition: this.targetPosition as Position,
    });

    const accessibleLabel = this.label
      ? `Edge ${this.label}${this.selected ? ' (selected)' : ''}`
      : `Connection edge${this.selected ? ' (selected)' : ''}`;

    return svg`
      <g role="img" aria-label="${accessibleLabel}">
        <title>${accessibleLabel}</title>
        <path d="${path}" />
      </g>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-edge': LitEdge;
  }
}
