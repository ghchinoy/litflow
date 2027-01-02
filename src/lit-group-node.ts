import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

/**
 * Collapsible container node for grouping child nodes into subflows with optional resizing and proxy handles.
 *
 * @fires {CustomEvent<{id: string, collapsed: boolean}>} group-collapse - Cancelable event dispatched when the user clicks the Expand/Collapse toggle button.
 * @fires {CustomEvent<{nodeId: string, event: PointerEvent}>} node-resize-start - Dispatched when pointer resizing begins on the group's resize handle.
 * @fires {CustomEvent<{nodeId: string, dw: number, dh: number}>} node-resize-step - Dispatched when resizing the group via arrow keys on the resize handle.
 * @csspart container - Outer group box wrapper element.
 * @csspart header - Header row containing the group label and collapse toggle button.
 * @csspart label - Group title label element.
 * @csspart toggle - Expand/Collapse button element.
 * @csspart collapsed-label - Summary text displayed inside the group body when collapsed.
 * @cssprop [--lit-flow-group-bg] - Background fill of the group container.
 * @cssprop [--lit-flow-group-border] - Dashed border color of the group container when unselected.
 * @cssprop [--lit-flow-group-radius] - Border radius of the group container.
 * @cssprop [--lit-flow-group-label-color] - Text color of the group header label.
 * @cssprop [--lit-flow-node-selected-border] - Border color of the group container when selected.
 * @cssprop [--lit-flow-node-text] - Base text color inside the group container.
 * @cssprop [--lit-flow-controls-bg] - Background color of the collapse toggle button.
 * @cssprop [--lit-flow-controls-border] - Border color of the collapse toggle button.
 * @cssprop [--lit-flow-controls-button-text] - Text color of the collapse toggle button.
 */
@customElement('lit-group-node')
export class LitGroupNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  /** Unique identifier of the group node reflected to `data-id`. */
  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  /** Node type identifier (defaults to `'group'`). */
  @property({type: String, reflect: true})
  type = 'group';

  /** Display label rendered in the group header. */
  @property({type: String})
  label = '';

  /** Arbitrary custom data payload associated with the group node. */
  @property({type: Object})
  data: Record<string, any> = {};

  /** Whether the group node is currently selected. */
  @property({type: Boolean, reflect: true})
  selected = false;

  /** Whether the group displays a resize handle when selected and expanded. */
  @property({type: Boolean, reflect: true})
  resizable = false;

  /** Handle layout orientation (`vertical` or `horizontal`) used when handles are shown. */
  @property({type: String, reflect: true})
  orientation: 'vertical' | 'horizontal' = 'vertical';

  /** Whether the group is currently collapsed. */
  @property({type: Boolean, reflect: true})
  collapsed = false;

  /** Optional summary text displayed inside the group body when collapsed. */
  @property({type: String, attribute: 'collapsed-label'})
  collapsedLabel = '';

  /** Whether the Expand/Collapse toggle button is shown in the group header. */
  @property({type: Boolean})
  collapsible = true;

  private _isCollapsed(): boolean {
    if (this.collapsed) return true;
    return Boolean(this.data?.collapsed);
  }

  private _onToggleClick(e: MouseEvent) {
    e.stopPropagation();
    const isCollapsed = this._isCollapsed();
    this.dispatchEvent(
      new CustomEvent('group-collapse', {
        bubbles: true,
        composed: true,
        cancelable: true,
        detail: {
          id: this.nodeId,
          collapsed: !isCollapsed,
        },
      }),
    );
  }

  private _stopDragPropagation(e: Event) {
    e.stopPropagation();
  }

  private _onResizeStart(e: PointerEvent) {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent('node-resize-start', {
        detail: {nodeId: this.nodeId, event: e},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onResizeKeyDown(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 20;
    let dw = 0;
    let dh = 0;
    if (e.key === 'ArrowRight') dw = step;
    else if (e.key === 'ArrowLeft') dw = -step;
    else if (e.key === 'ArrowDown') dh = step;
    else if (e.key === 'ArrowUp') dh = -step;
    else return;

    e.preventDefault();
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent('node-resize-step', {
        detail: {nodeId: this.nodeId, dw, dh},
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    const isCollapsed = this._isCollapsed();
    const isCollapsible = this.collapsible && this.data?.collapsible !== false;
    const displayLabel = this.label || this.data?.label || this.nodeId;
    const collapsedText =
      this.collapsedLabel || this.data?.collapsedLabel || '';
    const targetPos = this.orientation === 'horizontal' ? 'left' : 'top';
    const sourcePos = this.orientation === 'horizontal' ? 'right' : 'bottom';

    return html`
      <div
        class="lit-group-node__container ${isCollapsed ? 'collapsed' : 'expanded'}"
        part="container"
        style="
          width: 100%;
          height: 100%;
          background: var(--lit-flow-group-bg, color-mix(in srgb, var(--md-sys-color-surface-variant, #e1e2ec) 28%, transparent));
          border: ${this.selected ? '2px solid var(--lit-flow-node-selected-border, var(--md-sys-color-primary, #005ac1))' : '1.5px dashed var(--lit-flow-group-border, var(--md-sys-color-outline, #74777f))'};
          border-radius: var(--lit-flow-group-radius, var(--md-sys-shape-corner-small, 8px));
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          padding: ${isCollapsed ? '8px 10px' : '10px 12px'};
          min-width: inherit;
          min-height: inherit;
          color: var(--lit-flow-node-text, var(--md-sys-color-on-surface, #1a1c1e));
          transition: background-color 0.15s ease, border-color 0.15s ease;
        "
      >
        <div
          class="lit-group-node__header"
          part="header"
          style="display: flex; width: 100%; justify-content: space-between; align-items: center; gap: 8px; min-height: 24px;"
        >
          <div
            class="lit-group-node__label"
            part="label"
            style="font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--lit-flow-group-label-color, var(--md-sys-color-on-surface-variant, #44474e)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none;"
          >
            ${displayLabel}
          </div>
          ${
            isCollapsible
              ? html`<button
                  type="button"
                  class="lit-group-node__toggle nopan nodrag"
                  part="toggle"
                  aria-expanded="${isCollapsed ? 'false' : 'true'}"
                  aria-label="${isCollapsed ? 'Expand' : 'Collapse'} ${displayLabel}"
                  @pointerdown="${this._stopDragPropagation}"
                  @mousedown="${this._stopDragPropagation}"
                  @click="${this._onToggleClick}"
                  style="min-width: 24px; min-height: 24px; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; font-size: 11px; font-weight: 600; line-height: 1; cursor: pointer; padding: 4px 8px; border-radius: 4px; border: 1px solid var(--lit-flow-controls-border, var(--md-sys-color-outline-variant, #c4c6d0)); background: var(--lit-flow-controls-bg, var(--md-sys-color-surface, #ffffff)); color: var(--lit-flow-controls-button-text, var(--md-sys-color-on-surface, #1a1c1e)); flex-shrink: 0;"
                >
                  ${isCollapsed ? 'Expand' : 'Collapse'}
                </button>`
              : ''
          }
        </div>
        ${
          isCollapsed && collapsedText
            ? html`<div
                class="lit-group-node__collapsed-label"
                part="collapsed-label"
                style="flex-grow: 1; display: flex; align-items: center; justify-content: center; color: var(--md-sys-color-on-surface-variant, #44474e); font-size: 11px; text-align: center; line-height: 1.3; margin-top: 4px; pointer-events: none;"
              >
                ${collapsedText}
              </div>`
            : ''
        }
      </div>
      ${
        this.resizable && this.selected && !isCollapsed
          ? html`<button
              type="button"
              class="resize-handle"
              aria-label="Resize group ${displayLabel}"
              title="Drag to resize group, or use arrow keys"
              @pointerdown="${this._onResizeStart}"
              @click="${this._stopDragPropagation}"
              @keydown="${this._onResizeKeyDown}"
            >
              <span class="resize-handle-grip" aria-hidden="true"></span>
            </button>`
          : ''
      }
      ${
        isCollapsed || this.data?.showHandles
          ? html`
              <lit-handle
                type="target"
                .position="${targetPos}"
                data-handlepos="${targetPos}"
                data-nodeid="${this.nodeId}"
              ></lit-handle>
              <lit-handle
                type="source"
                .position="${sourcePos}"
                data-handlepos="${sourcePos}"
                data-nodeid="${this.nodeId}"
              ></lit-handle>
            `
          : ''
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-group-node': LitGroupNode;
  }
}
