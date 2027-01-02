import {LitElement, css, svg} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {getBezierPath, Position} from '@xyflow/system';

export * from './base-edge';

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
