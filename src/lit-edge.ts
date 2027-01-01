import {LitElement, css, svg} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {SignalWatcher} from '@lit-labs/signals';
import {getBezierPath, Position} from '@xyflow/system';

type Constructor<T> = new (...args: any[]) => T;

@customElement('lit-edge')
export class LitEdge extends (
  SignalWatcher as <T extends Constructor<LitElement>>(base: T) => T
)(LitElement) {
  static styles = css`
    :host {
      display: contents;
    }

    path {
      fill: none;
      stroke: #b1b1b7;
      stroke-width: 2;
    }

    :host([selected]) path {
      stroke: #555;
    }
  `;

  @property({type: Number}) sourceX = 0;
  @property({type: Number}) sourceY = 0;
  @property({type: Number}) targetX = 0;
  @property({type: Number}) targetY = 0;
  @property({type: String}) sourcePosition = Position.Right;
  @property({type: String}) targetPosition = Position.Left;
  @property({type: Boolean, reflect: true}) selected = false;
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
