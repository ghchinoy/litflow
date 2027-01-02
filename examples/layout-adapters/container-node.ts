/**
 * Light DOM container node for nested compound subflows.
 *
 * Used in the LitFlow Layout Adapters showcase, which features diagrams
 * inspired by Ink & Switch's Keyhive project
 * (https://github.com/inkandswitch/keyhive).
 */
import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('compound-group-node')
export class CompoundGroupNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  @property({type: String, reflect: true})
  type = 'group';

  @property({type: Object})
  data: {label?: string; badge?: string; tint?: string; border?: string} = {};

  render() {
    const tint = this.data?.tint || 'rgba(103, 80, 164, 0.05)';
    const border = this.data?.border || 'rgba(103, 80, 164, 0.45)';
    return html`
      <div
        class="compound-group-shell"
        style="
          width: 100%;
          height: 100%;
          box-sizing: border-box;
          background: ${tint};
          border: 1.5px dashed ${border};
          border-radius: 10px;
          padding: 6px 10px;
          display: flex;
          flex-direction: column;
          pointer-events: none;
        "
      >
        <div
          style="
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          "
        >
          <span
            style="
              font-size: 11px;
              font-weight: 700;
              letter-spacing: 0.04em;
              text-transform: uppercase;
              color: var(--md-sys-color-on-surface-variant, #49454f);
            "
          >
            ${this.data?.label || this.nodeId}
          </span>
          ${
            this.data?.badge
              ? html`<span
                  style="
                  font-size: 10px;
                  font-weight: 600;
                  padding: 1px 6px;
                  border-radius: 999px;
                  background: rgba(255, 255, 255, 0.78);
                  border: 1px solid ${border};
                  color: var(--md-sys-color-on-surface, #1d1b20);
                "
                  >${this.data.badge}</span
                >`
              : ''
          }
        </div>
      </div>
    `;
  }
}
