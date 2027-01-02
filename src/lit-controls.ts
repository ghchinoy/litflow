import {LitElement, html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {SignalWatcher, signal} from '@lit-labs/signals';
import {type PanZoomInstance, type Transform} from '@xyflow/system';

type Constructor<T> = new (...args: any[]) => T;

@customElement('lit-controls')
export class LitControls extends (
  SignalWatcher as <T extends Constructor<LitElement>>(base: T) => T
)(LitElement) {
  static styles = css`
    :host {
      position: absolute;
      left: 16px;
      bottom: 16px;
      z-index: 5;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      background: var(--lit-flow-controls-bg, var(--md-sys-color-surface));
      padding: 4px;
      border-radius: var(--md-sys-shape-corner-small);
      box-shadow: var(--md-sys-elevation-1);
      border: 1px solid
        var(--lit-flow-controls-border, var(--md-sys-color-outline-variant));
    }

    .controls-toolbar {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    button {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: none;
      border-radius: var(--md-sys-shape-corner-extra-small);
      cursor: pointer;
      padding: 0;
      color: var(
        --lit-flow-controls-button-text,
        var(--md-sys-color-on-surface-variant)
      );
      transition:
        background-color 0.2s ease,
        color 0.2s ease;
    }

    button:hover {
      background: var(
        --lit-flow-controls-button-hover-bg,
        var(--md-sys-color-secondary-container)
      );
      color: var(
        --lit-flow-controls-button-hover-text,
        var(--md-sys-color-on-secondary-container)
      );
    }

    button[aria-pressed='true'] {
      background: var(
        --lit-flow-controls-button-active-bg,
        var(--md-sys-color-primary-container)
      );
      color: var(
        --lit-flow-controls-button-active-text,
        var(--md-sys-color-on-primary-container)
      );
    }

    button:focus-visible {
      outline: 2px solid var(--md-sys-color-primary, #005ac1);
      outline-offset: 2px;
    }

    button svg {
      width: 20px;
      height: 20px;
      fill: currentColor;
    }

    .zoom-readout {
      width: auto;
      min-width: 32px;
      height: 28px;
      padding: 0 4px;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      font-family: var(--md-sys-typescale-label-small-font, inherit);
    }

    .divider {
      width: 24px;
      height: 1px;
      background: var(
        --lit-flow-controls-border,
        var(--md-sys-color-outline-variant)
      );
      margin: 2px 0;
    }
  `;

  @property({type: Object})
  panZoom?: PanZoomInstance;

  @property({attribute: false})
  transformSignal?: ReturnType<typeof signal<Transform>>;

  @property({type: String, attribute: 'selection-mode'})
  selectionMode: 'pan' | 'select' = 'pan';

  @property({type: Boolean})
  locked = false;

  private _zoomIn() {
    void this.panZoom?.scaleBy(1.2);
  }

  private _zoomOut() {
    void this.panZoom?.scaleBy(1 / 1.2);
  }

  private _resetZoom() {
    void this.panZoom?.scaleTo(1);
    this.dispatchEvent(
      new CustomEvent('reset-zoom', {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _fitView() {
    this.dispatchEvent(
      new CustomEvent('fit-view', {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _toggleSelectionMode() {
    const nextMode: 'pan' | 'select' =
      this.selectionMode === 'select' ? 'pan' : 'select';
    this.selectionMode = nextMode;
    this.dispatchEvent(
      new CustomEvent('selection-mode-change', {
        detail: {selectionMode: nextMode},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _toggleLock() {
    const nextLocked = !this.locked;
    this.locked = nextLocked;
    this.dispatchEvent(
      new CustomEvent('toggle-lock', {
        detail: {locked: nextLocked},
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    const zoom = this.transformSignal ? this.transformSignal.get()[2] : 1;
    const zoomPercent = Math.round(zoom * 100);
    const isSelectMode = this.selectionMode === 'select';

    return html`
      <div class="controls-toolbar" role="toolbar" aria-label="Canvas controls">
        <button
          type="button"
          @click="${this._zoomIn}"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
          </svg>
        </button>
        <button
          type="button"
          class="zoom-readout"
          @click="${this._resetZoom}"
          title="Reset zoom to 100%"
          aria-label="Reset zoom to 100% (currently ${zoomPercent}%)"
        >
          ${zoomPercent}%
        </button>
        <button
          type="button"
          @click="${this._zoomOut}"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 13H5v-2h14v2z" />
          </svg>
        </button>
        <button
          type="button"
          @click="${this._fitView}"
          title="Fit View"
          aria-label="Fit View"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M6 16h12V8H6v8zm2-6h8v4H8v-4zM4 4h16v16H4V4zm2 2v12h12V6H6z"
            />
          </svg>
        </button>
        <div class="divider" role="separator"></div>
        <button
          type="button"
          class="mode-toggle"
          @click="${this._toggleSelectionMode}"
          aria-pressed="${isSelectMode ? 'true' : 'false'}"
          title="${
            isSelectMode ? 'Switch to Pan Mode' : 'Switch to Select Mode'
          }"
          aria-label="${
            isSelectMode ? 'Switch to Pan Mode' : 'Switch to Select Mode'
          }"
        >
          ${
            isSelectMode
              ? html`<svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  style="fill: none; stroke: currentColor; stroke-width: 2;"
                >
                  <rect
                    x="4"
                    y="4"
                    width="16"
                    height="16"
                    rx="2"
                    stroke-dasharray="3 2"
                  />
                </svg>`
              : html`<svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  style="fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;"
                >
                  <path d="M12 3v18M3 12h18" />
                  <path
                    d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"
                  />
                </svg>`
          }
        </button>
        <button
          type="button"
          class="lock-toggle"
          @click="${this._toggleLock}"
          aria-pressed="${this.locked ? 'true' : 'false'}"
          title="${this.locked ? 'Unlock Interactivity' : 'Lock Interactivity'}"
          aria-label="${
            this.locked ? 'Unlock Interactivity' : 'Lock Interactivity'
          }"
        >
          ${
            this.locked
              ? html`<svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  style="fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;"
                >
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>`
              : html`<svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  style="fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;"
                >
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 7.5-1.9" />
                </svg>`
          }
        </button>
      </div>
    `;
  }
}
