import {LitElement, html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('lit-node-toolbar')
export class LitNodeToolbar extends LitElement {
  static styles = css`
    :host {
      display: flex;
      gap: 8px;
      padding: 4px;
      background-color: var(--md-sys-color-surface-container-high);
      border: 1px solid
        var(--lit-flow-toolbar-border, var(--md-sys-color-outline, #74777f));
      border-radius: var(--md-sys-shape-corner-small);
      box-shadow: var(--md-sys-elevation-2);
      pointer-events: all;
    }

    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    ::slotted(button) {
      background: none;
      border: none;
      min-width: 24px;
      min-height: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      padding: 4px 8px;
      cursor: pointer;
      color: var(--md-sys-color-on-surface);
      font-family: var(--md-sys-typescale-label-medium-font);
      font-size: var(--md-sys-typescale-label-medium-size);
      border-radius: var(--md-sys-shape-corner-extra-small);
      transition: background-color var(--lit-flow-transition-medium, 0.2s);
    }

    @media (prefers-reduced-motion: reduce) {
      ::slotted(button) {
        transition-duration: 0s;
      }
    }

    ::slotted(button:hover) {
      background-color: var(--md-sys-color-surface-container-highest);
    }

    ::slotted(button:focus-visible) {
      outline: 2px solid var(--md-sys-color-primary, #005ac1);
      outline-offset: 2px;
    }
  `;

  @property({type: String})
  label = 'Node actions';

  render() {
    return html`
      <div
        class="toolbar"
        role="toolbar"
        aria-label="${this.label || 'Node actions'}"
      >
        <slot></slot>
      </div>
    `;
  }
}
