import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {Position} from '@xyflow/system';
import './lit-handle';

@customElement('lit-gemini-prompt-node')
export class LitGeminiPromptNode extends LitElement {
  createRenderRoot() {
    return this;
  }

  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  @property({type: Object})
  set data(val: any) {
    const oldVal = this._data;
    if (val === null || val === undefined || typeof val !== 'object') {
      this._data = {};
      this.prompt = '';
      this.loading = false;
      this.requestUpdate('data', oldVal);
      return;
    }
    this._data = val;
    if ('prompt' in val) {
      this.prompt = typeof val.prompt === 'string' ? val.prompt : '';
    }
    if ('loading' in val) {
      this.loading = Boolean(val.loading);
    } else if ('status' in val) {
      this.loading = val.status === 'loading';
    }
    this.requestUpdate('data', oldVal);
  }
  get data() {
    return this._data;
  }
  private _data: any = {};

  @property({type: String})
  prompt = '';

  @property({type: Boolean})
  loading = false;

  private _onInput(e: Event) {
    const target = e.target as HTMLTextAreaElement;
    this.prompt = target.value;
    this.dispatchEvent(
      new CustomEvent('node-data-change', {
        bubbles: true,
        composed: true,
        detail: {id: this.nodeId, data: {prompt: this.prompt}},
      }),
    );
  }

  private _onGenerate() {
    if (this.loading || this.prompt.trim().length === 0) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent('gemini-generate', {
        bubbles: true,
        composed: true,
        detail: {id: this.nodeId, prompt: this.prompt},
      }),
    );
  }

  render() {
    const isDisabled = this.loading || this.prompt.trim().length === 0;

    return html`
      <div
        class="gemini-node prompt-node"
        style="
        padding: 12px;
        background: var(--md-sys-color-surface-container-high);
        border-radius: 12px;
        width: 200px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 8px;
        border: 1px solid var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f));
        text-align: left;
      "
      >
        <div
          style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;"
        >
          <span aria-hidden="true" style="font-size: 18px;">✨</span>
          <span
            style="font-size: 12px; font-weight: bold; color: var(--md-sys-color-primary);"
            >GEMINI PROMPT</span
          >
        </div>
        <textarea
          aria-label="Gemini prompt"
          style="
            width: 100%;
            height: 80px;
            border-radius: 8px;
            border: 1px solid var(--md-sys-color-outline);
            padding: 8px;
            font-family: inherit;
            font-size: 12px;
            resize: none;
            box-sizing: border-box;
            background: var(--md-sys-color-surface);
            color: var(--md-sys-color-on-surface);
          "
          placeholder="Enter prompt..."
          .value="${this.prompt}"
          @input="${this._onInput}"
        ></textarea>
        <button
          type="button"
          ?disabled="${isDisabled}"
          aria-busy="${this.loading ? 'true' : 'false'}"
          style="
            width: 100%;
            padding: 8px;
            border-radius: 8px;
            border: none;
            background: var(--md-sys-color-primary);
            color: var(--md-sys-color-on-primary);
            font-size: 12px;
            font-weight: bold;
            cursor: ${isDisabled ? 'not-allowed' : 'pointer'};
            opacity: ${isDisabled ? '0.6' : '1'};
          "
          @click="${this._onGenerate}"
        >
          ${this.loading ? 'Generating...' : 'Generate'}
        </button>
        <lit-handle
          type="source"
          data-handlepos="${Position.Bottom}"
          data-nodeid="${this.nodeId}"
        ></lit-handle>
      </div>
    `;
  }
}
