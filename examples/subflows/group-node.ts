import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('group-node')
export class GroupNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  @property({type: String, reflect: true})
  type = 'group';

  @property({type: String, reflect: true})
  orientation: 'vertical' | 'horizontal' = 'horizontal';

  @property({type: Boolean})
  collapsed = false;

  @property({type: String})
  collapsedLabel = '(Collapsed)';

  @property({type: Object})
  set data(val: any) {
    this._data = val;
    this.collapsed = !!val.collapsed;
    if (val.collapsedLabel) this.collapsedLabel = val.collapsedLabel;
  }

  get data() {
    return this._data;
  }

  private _data: any = {};

  private _toggleCollapse(e: Event) {
    e.stopPropagation();
    // We don't toggle locally anymore; we let the parent flow update the data
    this.dispatchEvent(
      new CustomEvent('group-collapse', {
        bubbles: true,
        composed: true,
        detail: {
          id: this.nodeId,
          collapsed: !this.collapsed,
        },
      }),
    );
  }

  render() {
    return html`
      <style>
        group-node .group-node-container {
          transition: background var(--lit-flow-transition-medium, 0.2s) ease;
        }
        @media (prefers-reduced-motion: reduce) {
          group-node .group-node-container {
            transition-duration: 0s;
          }
        }
      </style>
      <div
        class="group-node-container"
        style="
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.03);
        border: 2px dashed var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f));
        border-radius: var(--md-sys-shape-corner-small);
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        padding: ${this.collapsed ? '8px' : '12px'};
        min-width: inherit;
        min-height: inherit;
      "
      >
        <div
          style="display: flex; width: 100%; justify-content: space-between; align-items: center; margin-bottom: ${
            this.collapsed ? '4px' : '10px'
          };"
        >
          <div
            style="font-size: 11px; color: var(--md-sys-color-on-surface-variant); text-transform: uppercase; font-weight: bold; pointer-events: none;"
          >
            ${this.data.label}
          </div>
          <button
            type="button"
            aria-expanded="${this.collapsed ? 'false' : 'true'}"
            @click="${this._toggleCollapse}"
            style="min-width: 24px; min-height: 24px; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; font-size: 11px; line-height: 1; cursor: pointer; padding: 4px 10px; border-radius: 4px; border: 1px solid var(--lit-flow-controls-border, var(--md-sys-color-outline, #74777f)); background: white;"
          >
            ${this.collapsed ? 'Expand' : 'Collapse'}
          </button>
        </div>

        ${
          this.collapsed
            ? html`
                <div
                  style="flex-grow: 1; display: flex; align-items: center; justify-content: center; color: #666; font-size: 11px; text-align: center; line-height: 1.2;"
                >
                  ${this.collapsedLabel}
                </div>
                <lit-handle
                  type="target"
                  data-handlepos="${
                    this.orientation === 'horizontal' ? 'left' : 'top'
                  }"
                  data-nodeid="${this.nodeId}"
                ></lit-handle>
                <lit-handle
                  type="source"
                  data-handlepos="${
                    this.orientation === 'horizontal' ? 'right' : 'bottom'
                  }"
                  data-nodeid="${this.nodeId}"
                ></lit-handle>
              `
            : ''
        }
      </div>
    `;
  }
}
