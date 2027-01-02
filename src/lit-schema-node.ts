import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {map} from 'lit/directives/map.js';
import './lit-handle';
import './lit-chiclet';

/**
 * Lightweight JSON Schema contract for `<lit-schema-node>` ports.
 */
export interface Schema {
  title?: string;
  description?: string;
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  default?: string;
  behavior?: string[];
  [key: string]: unknown;
}

const LIT_SCHEMA_NODE_STYLE_ATTR = 'data-lit-schema-node-styles';
const LIT_SCHEMA_NODE_SHEET_MARKER = Symbol.for('lit-schema-node.styles');

type MarkedCSSStyleSheet = CSSStyleSheet & {
  [LIT_SCHEMA_NODE_SHEET_MARKER]?: boolean;
};

const LIT_SCHEMA_NODE_STYLES = `
lit-schema-node {
  display: block;
}

lit-schema-node .node-container {
  display: flex;
  flex-direction: column;
  min-width: 200px;
  background: var(
    --lit-flow-node-bg,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  color: var(
    --lit-flow-node-text,
    var(--md-sys-color-on-surface, #1b1b1f)
  );
  border: 1px solid
    var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f));
  border-radius: var(--lit-flow-node-radius, var(--md-sys-shape-corner-small));
  box-shadow: var(
    --lit-flow-node-shadow,
    var(--md-sys-elevation-1, 0px 1px 3px 1px rgba(0, 0, 0, 0.15))
  );
  box-sizing: border-box;
  position: relative;
  transition:
    border-color var(--lit-flow-transition-medium, 0.2s),
    box-shadow var(--lit-flow-transition-medium, 0.2s);
}

@media (prefers-reduced-motion: reduce) {
  lit-schema-node .node-container {
    transition-duration: 0s;
  }
}

lit-schema-node .node-container.working {
  border-color: var(--md-sys-color-primary, #005ac1);
  box-shadow: 0 0 10px
    color-mix(
      in srgb,
      var(--md-sys-color-primary, #005ac1) 45%,
      transparent
    );
}

lit-schema-node .node-container.error {
  border-color: var(--md-sys-color-error, #ba1a1a);
}

lit-schema-node[selected] .node-container {
  border: 3px solid
    var(
      --lit-flow-node-selected-border,
      var(--md-sys-color-primary, #005ac1)
    );
  box-shadow: var(--lit-flow-node-selected-shadow, var(--md-sys-elevation-3));
  margin: -2px;
}

lit-schema-node .header {
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  padding: 12px 16px;
  font-weight: 500;
  border-bottom: 1px solid
    var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f));
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: var(--lit-flow-node-radius, var(--md-sys-shape-corner-small))
    var(--lit-flow-node-radius, var(--md-sys-shape-corner-small)) 0 0;
  margin: 0;
}

lit-schema-node .content {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

lit-schema-node .port {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 24px;
  width: 100%;
}

lit-schema-node .port.input {
  justify-content: flex-start;
}

lit-schema-node .port.output {
  justify-content: flex-end;
}

/* Handle Positioning */
lit-schema-node lit-handle {
  position: absolute;
  z-index: 10;
}

lit-schema-node .port.input lit-handle {
  left: -17px !important;
  top: 50%;
  transform: translate(-50%, -50%);
}

lit-schema-node .port.output lit-handle {
  left: auto !important;
  right: -17px !important;
  top: 50%;
  transform: translate(50%, -50%);
}

lit-schema-node .port-label {
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant, #44474f);
  pointer-events: none;
}

lit-schema-node .status-region {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
}

lit-schema-node .status-pill {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid currentColor;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

lit-schema-node .status-pill.working {
  color: var(--md-sys-color-primary, #005ac1);
}

lit-schema-node .status-pill.success {
  color: var(
    --lit-flow-status-success-text,
    var(--lit-flow-connection-valid, #146c2e)
  );
}

lit-schema-node .status-pill.error {
  color: var(--md-sys-color-error, #ba1a1a);
}

lit-schema-node .error-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--md-sys-color-error, #ba1a1a);
  background: color-mix(
    in srgb,
    var(--md-sys-color-error, #ba1a1a) 10%,
    transparent
  );
  font-size: 12px;
}

lit-schema-node .error-message {
  color: var(--md-sys-color-error, #ba1a1a);
  word-break: break-word;
}

lit-schema-node .retry-btn {
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--md-sys-color-error, #ba1a1a);
  background: transparent;
  color: var(--md-sys-color-error, #ba1a1a);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

lit-schema-node .retry-btn:hover {
  background: color-mix(
    in srgb,
    var(--md-sys-color-error, #ba1a1a) 14%,
    transparent
  );
}

lit-schema-node .empty-state {
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant, #44474f);
  text-align: center;
  padding: 4px 0;
}
`;

const adoptedRoots = new WeakSet<Document | ShadowRoot>();
let sharedStyleSheet: MarkedCSSStyleSheet | null | undefined;

function getSharedStyleSheet(): MarkedCSSStyleSheet | null {
  if (sharedStyleSheet !== undefined) {
    return sharedStyleSheet;
  }
  try {
    if (
      typeof CSSStyleSheet !== 'undefined' &&
      typeof CSSStyleSheet.prototype.replaceSync === 'function'
    ) {
      const sheet = new CSSStyleSheet() as MarkedCSSStyleSheet;
      sheet.replaceSync(LIT_SCHEMA_NODE_STYLES);
      sheet[LIT_SCHEMA_NODE_SHEET_MARKER] = true;
      sharedStyleSheet = sheet;
      return sheet;
    }
  } catch {
    // Fall back to <style> injection when constructable stylesheets are unavailable.
  }
  sharedStyleSheet = null;
  return null;
}

function isStyleRoot(root: Node): root is Document | ShadowRoot {
  return (
    (typeof Document !== 'undefined' && root instanceof Document) ||
    (typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot)
  );
}

function ensureSchemaNodeStyles(root: Node): void {
  if (!isStyleRoot(root) || adoptedRoots.has(root)) {
    return;
  }

  const sheet = getSharedStyleSheet();
  if (
    sheet &&
    'adoptedStyleSheets' in root &&
    Array.isArray(root.adoptedStyleSheets)
  ) {
    try {
      const alreadyAdopted = root.adoptedStyleSheets.some(
        (existing) =>
          existing === sheet ||
          (existing as MarkedCSSStyleSheet)[LIT_SCHEMA_NODE_SHEET_MARKER] ===
            true,
      );
      if (!alreadyAdopted) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      }
      adoptedRoots.add(root);
      return;
    } catch {
      // Fall back to <style> injection if adopting the sheet fails (e.g. cross-document).
    }
  }

  const container =
    root instanceof Document ? (root.head ?? root.documentElement) : root;
  if (!container) {
    return;
  }

  if (!root.querySelector(`style[${LIT_SCHEMA_NODE_STYLE_ATTR}]`)) {
    const doc =
      root instanceof Document ? root : (root.ownerDocument ?? document);
    const styleEl = doc.createElement('style');
    styleEl.setAttribute(LIT_SCHEMA_NODE_STYLE_ATTR, '');
    styleEl.textContent = LIT_SCHEMA_NODE_STYLES;
    container.appendChild(styleEl);
  }
  adoptedRoots.add(root);
}

/**
 * JSON-schema-driven Light DOM node that automatically renders typed input/output ports, chiclets, execution status, and error retry controls.
 *
 * @fires {CustomEvent<{id: string, data: any}>} schema-node-retry - Dispatched when the user clicks the Retry button in the error panel.
 * @cssprop [--lit-flow-node-bg] - Background color of the schema node card.
 * @cssprop [--lit-flow-node-text] - Text color inside the schema node card.
 * @cssprop [--lit-flow-node-border] - Border color of the schema node card.
 * @cssprop [--lit-flow-node-radius] - Border radius of the schema node card.
 * @cssprop [--lit-flow-node-shadow] - Elevation shadow of the schema node card.
 * @cssprop [--lit-flow-node-selected-border] - Border color when the schema node is selected.
 * @cssprop [--lit-flow-node-selected-shadow] - Elevation shadow when the schema node is selected.
 * @cssprop [--lit-flow-status-success-text] - Text color of the `success` status badge.
 * @cssprop [--lit-flow-connection-valid] - Fallback success accent color.
 * @cssprop [--lit-flow-transition-medium=0.2s] - Transition duration for border and shadow state changes.
 */
@customElement('lit-schema-node')
export class LitSchemaNode extends LitElement {
  /** Unique identifier of the node reflected to `data-id`. */
  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  /** Whether the schema node is currently selected on the canvas. */
  @property({type: Boolean, reflect: true})
  selected = false;

  /** Display title rendered in the schema node header. */
  @property({type: String})
  label = 'Node';

  /** JSON Schema object defining the node's input port properties. */
  @property({type: Object})
  inputSchema: Schema = {properties: {}};

  /** JSON Schema object defining the node's output port properties. */
  @property({type: Object})
  outputSchema: Schema = {properties: {}};

  /** Runtime data payload supplying port values, fallback schemas, and optional error text. */
  @property({type: Object})
  data: any = {};

  /** Current execution status (`idle`, `working`, `success`, or `error`). */
  @property({type: String})
  status: 'idle' | 'working' | 'success' | 'error' = 'idle';

  /** Error message displayed inside the alert panel when `status` is `'error'`. */
  @property({type: String})
  errorMessage = '';

  createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    ensureSchemaNodeStyles(this.getRootNode());
  }

  private _onRetry(e: Event) {
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent('schema-node-retry', {
        bubbles: true,
        composed: true,
        detail: {id: this.nodeId, data: this.data},
      }),
    );
  }

  render() {
    // Fallback to reading from 'data' if top-level properties are empty
    const inputSchema =
      this.inputSchema?.properties &&
      Object.keys(this.inputSchema.properties).length > 0
        ? this.inputSchema
        : this.data?.inputSchema || {properties: {}};

    const outputSchema =
      this.outputSchema?.properties &&
      Object.keys(this.outputSchema.properties).length > 0
        ? this.outputSchema
        : this.data?.outputSchema || {properties: {}};

    const inputs = Object.entries(inputSchema.properties || {});
    const outputs = Object.entries(outputSchema.properties || {});
    const errorMessage =
      this.errorMessage ||
      this.data?.errorMessage ||
      this.data?.error ||
      'Execution failed.';

    return html`
      <div class="node-container ${this.status}">
        <div class="header">
          <span class="icon" aria-hidden="true">🧩</span>
          <span>${this.data?.label || this.label}</span>
          <span
            class="status-region"
            role="${this.status === 'error' ? 'alert' : 'status'}"
            aria-live="${this.status === 'error' ? 'assertive' : 'polite'}"
            aria-atomic="true"
          >
            ${
              this.status !== 'idle'
                ? html`<span class="status-pill ${this.status}"
                    >${
                      this.status === 'working'
                        ? html`<span aria-hidden="true">⏳</span> Running`
                        : this.status === 'success'
                          ? html`<span aria-hidden="true">✓</span> Done`
                          : html`<span aria-hidden="true">⚠</span> Error`
                    }</span
                  >`
                : ''
            }
          </span>
        </div>
        <div class="content">
          ${
            this.status === 'error'
              ? html`
                  <div class="error-panel" role="alert">
                    <div class="error-message">${errorMessage}</div>
                    <button
                      type="button"
                      class="retry-btn"
                      @click="${this._onRetry}"
                    >
                      Retry
                    </button>
                  </div>
                `
              : ''
          }
          ${
            inputs.length === 0 && outputs.length === 0
              ? html`
                  <div class="empty-state">
                    No input or output ports defined
                  </div>
                `
              : ''
          }
          ${
            inputs.length > 0
              ? html`
                  <div class="inputs">
                    ${map(
                      inputs,
                      ([name, schema]: [string, any]) => html`
                        <div class="port input">
                          <lit-handle
                            type="target"
                            data-handlepos="left"
                            data-handleid="${name}"
                            data-nodeid="${this.nodeId}"
                            id="${name}"
                          ></lit-handle>
                          ${
                            this.data?.[name]
                              ? html`<lit-chiclet
                                  type="input"
                                  .label="${schema.title || name}"
                                  .value="${this.data[name]}"
                                  icon="${
                                    schema.behavior?.includes('llm-content')
                                      ? '✨'
                                      : '📄'
                                  }"
                                ></lit-chiclet>`
                              : html`<span class="port-label"
                                  >${schema.title || name}</span
                                >`
                          }
                        </div>
                      `,
                    )}
                  </div>
                `
              : ''
          }
          ${
            outputs.length > 0
              ? html`
                  <div class="outputs">
                    ${map(
                      outputs,
                      ([name, schema]: [string, any]) => html`
                        <div class="port output">
                          ${
                            this.data?.[name]
                              ? html`<lit-chiclet
                                  type="generative"
                                  .label="${schema.title || name}"
                                  .value="${this.data[name]}"
                                  icon="🪄"
                                ></lit-chiclet>`
                              : html`<span class="port-label"
                                  >${schema.title || name}</span
                                >`
                          }
                          <lit-handle
                            type="source"
                            data-handlepos="right"
                            data-handleid="${name}"
                            data-nodeid="${this.nodeId}"
                            id="${name}"
                          ></lit-handle>
                        </div>
                      `,
                    )}
                  </div>
                `
              : ''
          }
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-schema-node': LitSchemaNode;
  }
}
