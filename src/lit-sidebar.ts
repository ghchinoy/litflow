import {LitElement, html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {m3Tokens} from './theme';

@customElement('lit-sidebar')
export class LitSidebar extends LitElement {
  static styles = [
    m3Tokens,
    css`
      :host {
        display: block;
        width: var(--lit-sidebar-width, 200px);
        background: var(--lit-flow-sidebar-bg, var(--md-sys-color-surface));
        border-right: var(
          --lit-sidebar-border-right,
          1px solid
            var(--lit-flow-sidebar-border, var(--md-sys-color-outline, #74777f))
        );
        padding: 16px;
        box-sizing: border-box;
        height: 100%;
      }

      .sidebar-title {
        font-family: var(--md-sys-typescale-body-medium-font);
        font-size: var(--md-sys-typescale-label-medium-size);
        color: var(
          --lit-flow-sidebar-title-text,
          var(--md-sys-color-on-surface-variant)
        );
        text-transform: uppercase;
        font-weight: bold;
        margin: 0 0 16px 0;
      }

      .node-palette {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .palette-item {
        width: 100%;
        text-align: left;
        padding: 12px;
        background: var(
          --lit-flow-sidebar-item-bg,
          var(--md-sys-color-surface-container-low)
        );
        border: 1px solid
          var(--lit-flow-sidebar-border, var(--md-sys-color-outline, #74777f));
        border-radius: var(--md-sys-shape-corner-small);
        cursor: grab;
        font-family: var(--md-sys-typescale-body-medium-font);
        font-size: var(--md-sys-typescale-body-medium-size);
        color: var(
          --lit-flow-sidebar-item-text,
          var(--md-sys-color-on-surface)
        );
        user-select: none;
        transition: background-color var(--lit-flow-transition-medium, 0.2s)
          ease;
      }

      @media (prefers-reduced-motion: reduce) {
        .palette-item {
          transition-duration: 0s;
        }
      }

      .palette-item:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: 2px;
      }

      .palette-item:hover {
        background: var(
          --lit-flow-sidebar-item-hover-bg,
          var(--md-sys-color-surface-container-high)
        );
      }

      .palette-item:active {
        cursor: grabbing;
      }
    `,
  ];

  @property({type: String, attribute: 'color-mode', reflect: true})
  colorMode: 'light' | 'dark' | 'system' = 'light';

  @property({type: Array})
  nodeTypes = [
    {type: 'default', label: 'Default Node'},
    {type: 'input', label: 'Input Node'},
    {type: 'output', label: 'Output Node'},
  ];

  private _onDragStart(e: DragEvent, nodeType: string) {
    if (e.dataTransfer) {
      e.dataTransfer.setData('application/litflow', nodeType);
      e.dataTransfer.effectAllowed = 'move';
    }
  }

  private _emitAddNode(nodeType: string) {
    this.dispatchEvent(
      new CustomEvent('palette-add-node', {
        detail: {type: nodeType},
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    return html`
      <aside aria-labelledby="sidebar-title">
        <h2 id="sidebar-title" class="sidebar-title">Node Palette</h2>
        <div class="node-palette">
          ${this.nodeTypes.map(
            (node) => html`
              <button
                type="button"
                class="palette-item"
                draggable="true"
                aria-label="Add ${node.label}"
                @click="${() => this._emitAddNode(node.type)}"
                @dragstart="${(e: DragEvent) =>
                  this._onDragStart(e, node.type)}"
              >
                ${node.label}
              </button>
            `,
          )}
        </div>
      </aside>
    `;
  }
}
