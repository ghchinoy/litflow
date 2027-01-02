import {LitElement, html, type PropertyValues} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {Position} from '@xyflow/system';
import './lit-handle';
import {ensureGeminiNodeStyles} from './lit-gemini-styles';

/**
 * Built-in AI image output node that displays a generated image, loading indicator, or error state.
 */
@customElement('lit-gemini-image-node')
export class LitGeminiImageNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    ensureGeminiNodeStyles(this.getRootNode());
  }

  /** Unique identifier of the node in the graph. */
  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  /** Whether the node is currently selected on the canvas. */
  @property({type: Boolean, reflect: true})
  selected = false;

  /** Node data payload containing optional `imageUrl`, `status`, and `errorMessage` fields. */
  @property({type: Object})
  set data(val: any) {
    const oldVal = this._data;
    if (val === null || val === undefined || typeof val !== 'object') {
      this._data = {};
      this.imageUrl = '';
      this.status = 'idle';
      this.errorMessage = '';
      this._imageLoadFailed = false;
      this.requestUpdate('data', oldVal);
      return;
    }
    this._data = val;
    if ('imageUrl' in val) {
      this.imageUrl = typeof val.imageUrl === 'string' ? val.imageUrl : '';
      this._imageLoadFailed = false;
    }
    if ('status' in val) {
      this.status = val.status || 'idle';
      if (this.status !== 'error') {
        this._imageLoadFailed = false;
      }
    }
    if ('errorMessage' in val) {
      this.errorMessage =
        typeof val.errorMessage === 'string' ? val.errorMessage : '';
    }
    this.requestUpdate('data', oldVal);
  }
  get data() {
    return this._data;
  }
  private _data: any = {};

  /** URL or data URI of the generated image to display. */
  @property({type: String})
  imageUrl = '';

  /** Current generation status (`idle`, `loading`, `success`, or `error`). */
  @property({type: String})
  status: 'idle' | 'loading' | 'success' | 'error' = 'idle';

  /** Error message displayed when generation or image loading fails. */
  @property({type: String})
  errorMessage = '';

  @state()
  private _imageLoadFailed = false;

  protected willUpdate(changedProperties: PropertyValues) {
    if (changedProperties.has('imageUrl')) {
      if (this._imageLoadFailed) {
        this._imageLoadFailed = false;
        if (
          this.status === 'error' &&
          this.errorMessage === 'Failed to load image'
        ) {
          this.status = 'idle';
          this.errorMessage = '';
        }
      }
    }
    if (changedProperties.has('status') && this.status !== 'error') {
      this._imageLoadFailed = false;
    }
  }

  private _onImageError() {
    this._imageLoadFailed = true;
    this.status = 'error';
    if (!this.errorMessage) {
      this.errorMessage = 'Failed to load image';
    }
  }

  render() {
    const isError = this.status === 'error' || this._imageLoadFailed;
    const errorText = this.errorMessage || 'Image generation failed';

    return html`
      <div class="gemini-node image-node ${isError ? 'error' : ''}">
        <div
          style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;"
        >
          <span style="font-size: 18px;" aria-hidden="true">🖼️</span>
          <span
            style="font-size: 12px; font-weight: bold; color: var(--md-sys-color-secondary);"
            >GEMINI IMAGE</span
          >
        </div>

        <div
          role="${isError ? 'alert' : 'status'}"
          aria-live="${isError ? 'assertive' : 'polite'}"
          aria-atomic="true"
          style="
          width: 100%;
          height: 150px;
          background: var(--md-sys-color-surface-container-lowest);
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          border: ${
            isError
              ? '1px solid var(--md-sys-color-error, #ba1a1a)'
              : '1px dashed var(--md-sys-color-outline)'
          };
        "
        >
          ${
            this.status === 'loading'
              ? html`<div
                  style="font-size: 12px; color: var(--md-sys-color-on-surface-variant);"
                >
                  Generating...
                </div>`
              : isError
                ? html`<div
                    class="image-error"
                    style="
                      padding: 12px;
                      text-align: center;
                      display: flex;
                      flex-direction: column;
                      align-items: center;
                      gap: 4px;
                    "
                  >
                    <span
                      aria-hidden="true"
                      style="font-size: 18px; color: var(--md-sys-color-error, #ba1a1a);"
                      >⚠</span
                    >
                    <div
                      style="font-size: 12px; font-weight: 600; color: var(--md-sys-color-error, #ba1a1a); word-break: break-word;"
                    >
                      ${errorText}
                    </div>
                  </div>`
                : this.imageUrl
                  ? html`<img
                      src="${this.imageUrl}"
                      alt="Generated image"
                      style="width: 100%; height: 100%; object-fit: cover;"
                      @error="${this._onImageError}"
                    />`
                  : html`<div
                      style="font-size: 12px; color: var(--md-sys-color-on-surface-variant);"
                    >
                      No image generated
                    </div>`
          }
        </div>

        <lit-handle
          type="target"
          data-handlepos="${Position.Top}"
          data-nodeid="${this.nodeId}"
        ></lit-handle>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-gemini-image-node': LitGeminiImageNode;
  }
}
