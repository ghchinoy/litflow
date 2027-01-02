import {html} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {SignalLitElement} from './signal-lit-element';
import './lit-node-resizer';

/**
 * Base reactive Light DOM node component supporting inline label editing, optional resizing, and directional connection handles.
 *
 * @fires {CustomEvent<{nodeId: string}>} node-edit-start - Dispatched when inline label editing begins via double-click, F2, or `startEditing()`.
 * @fires {CustomEvent<{nodeId: string, label: string, previousLabel: string, restoreFocus?: boolean}>} node-label-commit - Dispatched when an edited node label is committed on Enter or blur.
 * @fires {CustomEvent<{nodeId: string, restoreFocus?: boolean}>} node-label-cancel - Dispatched when inline label editing is canceled via Escape.
 * @cssprop [--lit-flow-node-text] - Text color of the node headline label.
 */
@customElement('lit-node')
export class LitNode extends SignalLitElement {
  createRenderRoot() {
    return this;
  }

  /** Primary display label rendered in the node header. */
  @property({type: String})
  label = '';

  /** Optional secondary description rendered below the primary label. */
  @property({type: String, attribute: 'supporting-text'})
  supportingText = '';

  /** Node role controlling which default handles are rendered (`default`, `input`, or `output`). */
  @property({type: String, reflect: true})
  type = 'default';

  /** Arbitrary custom data payload associated with the node. */
  @property({type: Object})
  data: any = {};

  /** Whether the node is currently selected on the canvas. */
  @property({type: Boolean, reflect: true})
  selected = false;

  /** Whether the node displays interactive resize controls when selected. */
  @property({type: Boolean, reflect: true})
  resizable = false;

  /** Whether the node label is currently in inline edit mode. */
  @property({type: Boolean, reflect: true})
  editing = false;

  /** Whether inline label editing via double-click or F2 is enabled. */
  @property({type: Boolean})
  editable = true;

  /** Handle layout orientation (`vertical` for top/bottom or `horizontal` for left/right). */
  @property({type: String, reflect: true})
  orientation: 'vertical' | 'horizontal' = 'vertical';

  /** Unique identifier of the node reflected to `data-id`. */
  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  /** Current horizontal position of the node in flow coordinates. */
  @property({type: Number, attribute: 'position-x'})
  positionX = 0;

  /** Current vertical position of the node in flow coordinates. */
  @property({type: Number, attribute: 'position-y'})
  positionY = 0;

  @state()
  private _draftLabel = '';

  private _editHandled = false;
  private _pendingFocusRestore = false;

  private _boundOnDblClick = (e: MouseEvent) => this._onHostDblClick(e);
  private _boundOnKeyDown = (e: KeyboardEvent) => this._onHostKeyDown(e);

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('dblclick', this._boundOnDblClick);
    this.addEventListener('keydown', this._boundOnKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('dblclick', this._boundOnDblClick);
    this.removeEventListener('keydown', this._boundOnKeyDown);
  }

  willUpdate(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('editing') && this.editing) {
      this._draftLabel = this.label;
      this._editHandled = false;
    }
  }

  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('editing')) {
      if (this.editing) {
        const input = this.querySelector<HTMLInputElement>('.node-label-input');
        if (input) {
          input.focus();
          input.select();
        }
      } else if (this._pendingFocusRestore) {
        this._pendingFocusRestore = false;
        this._restoreNodeFocus();
      }
    }
  }

  private _restoreNodeFocus() {
    if (!this.isConnected) return;
    const focusTarget =
      this.classList.contains('xyflow__node') || this.tabIndex >= 0
        ? this
        : this.closest<HTMLElement>('.xyflow__node') || this;
    focusTarget.focus({preventScroll: true});
  }

  startEditing() {
    if (!this.editable || this.editing) return;
    this._draftLabel = this.label;
    this._editHandled = false;
    this.editing = true;
    this.dispatchEvent(
      new CustomEvent('node-edit-start', {
        detail: {nodeId: this.nodeId},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onHostDblClick(e: MouseEvent) {
    if (!this.editable || this.editing) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('lit-handle') ||
      target?.closest('.resize-handle') ||
      target?.closest('lit-node-resizer') ||
      target?.closest('lit-node-toolbar')
    ) {
      return;
    }
    e.stopPropagation();
    this.startEditing();
  }

  private _onHostKeyDown(e: KeyboardEvent) {
    if (e.key !== 'F2' || !this.editable || this.editing) return;
    const activeEl =
      (e.composedPath?.()[0] as HTMLElement | undefined) ||
      (e.target as HTMLElement | null);
    if (
      activeEl instanceof HTMLInputElement ||
      activeEl instanceof HTMLTextAreaElement ||
      activeEl instanceof HTMLSelectElement ||
      activeEl?.isContentEditable ||
      activeEl?.getAttribute?.('contenteditable') === 'true'
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.startEditing();
  }

  private _onInputKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      this._commitEdit(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this._cancelEdit(true);
    } else {
      e.stopPropagation();
    }
  }

  private _onInputBlur() {
    if (this._editHandled || !this.editing) return;
    this._commitEdit(false);
  }

  private _commitEdit(restoreFocus = false) {
    if (this._editHandled) return;
    this._editHandled = true;
    this._pendingFocusRestore = restoreFocus;
    const previousLabel = this.label;
    const trimmed = this._draftLabel.trim();
    const nextLabel = trimmed || previousLabel;
    this.label = nextLabel;
    this.editing = false;
    this.dispatchEvent(
      new CustomEvent('node-label-commit', {
        detail: {
          nodeId: this.nodeId,
          label: nextLabel,
          previousLabel,
          restoreFocus,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _cancelEdit(restoreFocus = true) {
    if (this._editHandled) return;
    this._editHandled = true;
    this._pendingFocusRestore = restoreFocus;
    this._draftLabel = this.label;
    this.editing = false;
    this.dispatchEvent(
      new CustomEvent('node-label-cancel', {
        detail: {nodeId: this.nodeId, restoreFocus},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _preLine(text: string) {
    return html`<span style="white-space: pre-line;">${text}</span>`;
  }

  render() {
    const supporting = this.supportingText || this.data?.supportingText || '';

    return html`
      <div
        class="content-wrapper"
        style="padding: 2px 4px; display: flex; flex-direction: column; gap: 4px; pointer-events: none;"
      >
        <div
          class="headline"
          style="font-size: var(--md-sys-typescale-title-small-size); font-weight: var(--md-sys-typescale-title-small-weight); color: var(--lit-flow-node-text, var(--md-sys-color-on-surface)); font-family: var(--md-sys-typescale-title-small-font); line-height: 1.35;"
        >
          ${
            this.editing
              ? html`<input
                  type="text"
                  size="10"
                  class="node-label-input"
                  aria-label="Edit node label"
                  .value="${this._draftLabel}"
                  style="pointer-events: all; width: 100%; min-width: 80px; box-sizing: border-box; font: inherit; color: inherit; background: var(--md-sys-color-surface, #ffffff); border: 1px solid var(--md-sys-color-primary, #005ac1); border-radius: 4px; padding: 2px 4px; text-align: center;"
                  @input="${(e: Event) => {
                    this._draftLabel = (e.target as HTMLInputElement).value;
                  }}"
                  @keydown="${this._onInputKeyDown}"
                  @blur="${this._onInputBlur}"
                  @pointerdown="${(e: Event) => e.stopPropagation()}"
                  @mousedown="${(e: Event) => e.stopPropagation()}"
                  @click="${(e: Event) => e.stopPropagation()}"
                  @dblclick="${(e: Event) => e.stopPropagation()}"
                />`
              : this._preLine(this.label)
          }
        </div>
        ${
          supporting
            ? html`<div
                class="supporting-text"
                style="font-size: var(--md-sys-typescale-body-medium-size); color: var(--md-sys-color-on-surface-variant); font-family: var(--md-sys-typescale-body-medium-font); line-height: 1.35;"
              >
                ${this._preLine(supporting)}
              </div>`
            : ''
        }
      </div>
      ${
        this.resizable && this.selected
          ? html`<lit-node-resizer
              .nodeId="${this.nodeId}"
              .nodeLabel="${this.label || this.nodeId}"
              .isVisible="${true}"
              .minWidth="${120}"
              .minHeight="${30}"
            ></lit-node-resizer>`
          : ''
      }
      ${
        this.type === 'input' || this.type === 'default'
          ? html`<lit-handle
              type="source"
              .position="${
                this.orientation === 'horizontal' ? 'right' : 'bottom'
              }"
              data-handlepos="${
                this.orientation === 'horizontal' ? 'right' : 'bottom'
              }"
              data-nodeid="${this.nodeId}"
            ></lit-handle>`
          : ''
      }
      ${
        this.type === 'output' || this.type === 'default'
          ? html`<lit-handle
              type="target"
              .position="${this.orientation === 'horizontal' ? 'left' : 'top'}"
              data-handlepos="${
                this.orientation === 'horizontal' ? 'left' : 'top'
              }"
              data-nodeid="${this.nodeId}"
            ></lit-handle>`
          : ''
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-node': LitNode;
  }
}
