import {LitElement, html, type PropertyValues} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {Position} from '@xyflow/system';
import './lit-handle';

@customElement('lit-gemini-image-node')
export class LitGeminiImageNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  @property({type: Boolean, reflect: true})
  selected = false;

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

  @property({type: String})
  imageUrl = '';

  @property({type: String})
  status: 'idle' | 'loading' | 'success' | 'error' = 'idle';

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
      <style>
        lit-gemini-image-node {
          display: block;
        }

        lit-gemini-image-node .gemini-node {
          padding: 12px;
          background: var(--md-sys-color-surface-container-high);
          border-radius: var(
            --lit-flow-node-radius,
            var(--md-sys-shape-corner-small)
          );
          width: 220px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 8px;
          border: 1px solid
            var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f));
          box-shadow: var(--lit-flow-node-shadow, var(--md-sys-elevation-1));
          text-align: left;
          transition:
            border-color var(--lit-flow-transition-medium, 0.2s),
            box-shadow var(--lit-flow-transition-medium, 0.2s);
        }

        @media (prefers-reduced-motion: reduce) {
          lit-gemini-image-node .gemini-node {
            transition-duration: 0s;
          }
        }

        lit-gemini-image-node .gemini-node.error {
          border-color: var(--md-sys-color-error, #ba1a1a);
        }

        lit-gemini-image-node[selected] .gemini-node {
          border: 3px solid
            var(
              --lit-flow-node-selected-border,
              var(--md-sys-color-primary, #005ac1)
            );
          box-shadow: var(
            --lit-flow-node-selected-shadow,
            var(--md-sys-elevation-3)
          );
          margin: -2px;
        }
      </style>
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
