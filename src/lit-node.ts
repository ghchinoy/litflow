import {LitElement, html} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {SignalWatcher} from '@lit-labs/signals';

type Constructor<T> = new (...args: any[]) => T;

@customElement('lit-node')
export class LitNode extends (
  SignalWatcher as <T extends Constructor<LitElement>>(base: T) => T
)(LitElement) {
  createRenderRoot() {
    return this;
  }

  @property({type: String})
  label = '';

  @property({type: String, attribute: 'supporting-text'})
  supportingText = '';

  @property({type: String, reflect: true})
  type = 'default';

  @property({type: Object})
  data: any = {};

  @property({type: Boolean, reflect: true})
  selected = false;

  @property({type: Boolean, reflect: true})
  resizable = false;

  @property({type: Boolean, reflect: true})
  editing = false;

  @property({type: Boolean})
  editable = true;

  @property({type: String, reflect: true})
  orientation: 'vertical' | 'horizontal' = 'vertical';

  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  @property({type: Number, attribute: 'position-x'})
  positionX = 0;

  @property({type: Number, attribute: 'position-y'})
  positionY = 0;

  @state()
  private _draftLabel = '';

  private _editHandled = false;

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
    if (changedProperties.has('editing') && this.editing) {
      const input = this.querySelector<HTMLInputElement>('.node-label-input');
      if (input) {
        input.focus();
        input.select();
      }
    }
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
      this._commitEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this._cancelEdit();
    } else {
      e.stopPropagation();
    }
  }

  private _onInputBlur() {
    if (this._editHandled || !this.editing) return;
    this._commitEdit();
  }

  private _commitEdit() {
    if (this._editHandled) return;
    this._editHandled = true;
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
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _cancelEdit() {
    if (this._editHandled) return;
    this._editHandled = true;
    this._draftLabel = this.label;
    this.editing = false;
    this.dispatchEvent(
      new CustomEvent('node-label-cancel', {
        detail: {nodeId: this.nodeId},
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
                  style="pointer-events: all; width: 100%; min-width: 80px; box-sizing: border-box; font: inherit; color: inherit; background: var(--md-sys-color-surface, #ffffff); border: 1px solid var(--md-sys-color-primary, #005ac1); border-radius: 4px; padding: 2px 4px; text-align: center; outline: none;"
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
          ? html`<button
              type="button"
              class="resize-handle"
              aria-label="Resize node ${this.label || this.nodeId}"
              aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
              title="Drag to resize node, or use arrow keys"
              @pointerdown="${this._onResizeStart}"
              @click="${(e: Event) => e.stopPropagation()}"
              @keydown="${this._onResizeKeyDown}"
            >
              <span class="resize-handle-grip" aria-hidden="true"></span>
            </button>`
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
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = e.shiftKey ? 40 : 20;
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
        detail: {
          nodeId: this.nodeId,
          dw,
          dh,
          deltaWidth: dw,
          deltaHeight: dh,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }
}
