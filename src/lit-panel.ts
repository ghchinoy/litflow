import {LitElement, html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';

export type PanelPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

/**
 * Shared positioning styles for floating canvas overlay components
 * (`lit-panel`, `lit-controls`, `lit-minimap`).
 */
export const panelPositionStyles = css`
  :host([position='top-left']) {
    top: var(--lit-flow-panel-offset, 16px);
    left: var(--lit-flow-panel-offset, 16px);
    right: auto;
    bottom: auto;
    transform: none;
  }

  :host([position='top-center']) {
    top: var(--lit-flow-panel-offset, 16px);
    left: 50%;
    right: auto;
    bottom: auto;
    transform: translateX(-50%);
  }

  :host([position='top-right']) {
    top: var(--lit-flow-panel-offset, 16px);
    right: var(--lit-flow-panel-offset, 16px);
    left: auto;
    bottom: auto;
    transform: none;
  }

  :host([position='bottom-left']) {
    bottom: var(--lit-flow-panel-offset, 16px);
    left: var(--lit-flow-panel-offset, 16px);
    top: auto;
    right: auto;
    transform: none;
  }

  :host([position='bottom-center']) {
    bottom: var(--lit-flow-panel-offset, 16px);
    left: 50%;
    top: auto;
    right: auto;
    transform: translateX(-50%);
  }

  :host([position='bottom-right']) {
    bottom: var(--lit-flow-panel-offset, 16px);
    right: var(--lit-flow-panel-offset, 16px);
    top: auto;
    left: auto;
    transform: none;
  }
`;

/**
 * Floating overlay container anchored to a corner or edge of the `<lit-flow>` canvas.
 *
 * @slot - Content rendered inside the floating panel overlay.
 * @cssprop [--lit-flow-panel-offset=16px] - Inset offset from the canvas edges.
 */
@customElement('lit-panel')
export class LitPanel extends LitElement {
  static styles = [
    css`
      :host {
        position: absolute;
        z-index: 5;
        display: block;
        pointer-events: auto;
        color: inherit;
        font-family: inherit;
      }
    `,
    panelPositionStyles,
  ];

  /** Anchor position of the panel within the flow canvas viewport. */
  @property({type: String, reflect: true})
  position: PanelPosition = 'top-left';

  connectedCallback() {
    super.connectedCallback();
    this.classList.add('nopan', 'nowheel');
  }

  render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-panel': LitPanel;
  }
}
