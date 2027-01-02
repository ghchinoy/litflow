import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import '../../src/lit-node-toolbar';

@customElement('custom-toolbar-node')
export class CustomToolbarNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  @property({type: Object}) data: any = {};
  @property({type: String}) nodeId = '';
  @property({type: Boolean}) selected = false;
  @property({type: Boolean}) resizable = false;
  @property({type: String, reflect: true})
  orientation: 'vertical' | 'horizontal' = 'horizontal';

  render() {
    const label = this.data ? this.data.label : '';
    return html`
      <lit-node
        .data="${this.data}"
        .nodeId="${this.nodeId}"
        ?selected="${this.selected}"
        ?resizable="${this.resizable}"
        .orientation="${this.orientation}"
        label="${label}"
      >
        ${
          this.selected
            ? html` <lit-node-toolbar>
                <button
                  type="button"
                  @click="${(e: MouseEvent) => this._duplicate(e)}"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  @click="${(e: MouseEvent) => this._delete(e)}"
                  style="color: var(--md-sys-color-error)"
                >
                  Delete
                </button>
              </lit-node-toolbar>`
            : ''
        }
        <div style="padding: 10px; font-size: 12px; color: #666;">
          Custom content area.
        </div>
      </lit-node>
    `;
  }

  _duplicate(e: MouseEvent) {
    e.stopPropagation();
    const flow = document.getElementById('flow') as any;
    const node = flow.nodes.find((n: any) => n.id === this.nodeId);
    if (!node) return;

    const newNode = JSON.parse(JSON.stringify(node));
    newNode.id = 'node_' + Date.now();
    newNode.position.x += 50;
    newNode.position.y += 50;
    newNode.selected = false;

    flow.nodes = [...flow.nodes, newNode];
  }

  _delete(e: MouseEvent) {
    e.stopPropagation();
    const root = this.getRootNode();
    const flow =
      (root instanceof ShadowRoot ? (root.host as any) : null) ||
      (this.closest('lit-flow') as any) ||
      (document.getElementById('flow') as any);
    if (!flow) return;
    if (typeof flow.deleteElements === 'function') {
      void flow.deleteElements(
        {nodes: [{id: this.nodeId}]},
        {restoreFocus: true},
      );
    } else {
      flow.nodes = flow.nodes.filter((n: any) => n.id !== this.nodeId);
      if (Array.isArray(flow.edges)) {
        flow.edges = flow.edges.filter(
          (edge: any) =>
            edge.source !== this.nodeId && edge.target !== this.nodeId,
        );
      }
    }
  }
}
