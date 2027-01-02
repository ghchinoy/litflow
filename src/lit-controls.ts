import {html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {signal} from '@lit-labs/signals';
import {type PanZoomInstance, type Transform} from '@xyflow/system';
import {panelPositionStyles, type PanelPosition} from './lit-panel';
import {SignalLitElement} from './signal-lit-element';

/**
 * Floating canvas control bar providing zoom, pan, fit-view, selection mode, interactivity lock, and edge animation controls.
 *
 * @fires {CustomEvent<void>} reset-zoom - Dispatched when the zoom readout button is clicked to reset zoom to 100%.
 * @fires {CustomEvent<void>} fit-view - Dispatched when the Fit View button is clicked.
 * @fires {CustomEvent<{selectionMode: 'pan' | 'select'}>} selection-mode-change - Dispatched when toggling between pan mode and marquee selection mode.
 * @fires {CustomEvent<{multiSelectMode: boolean}>} multi-select-change - Dispatched when toggling sticky multi-select mode.
 * @fires {CustomEvent<{dx: number, dy: number, direction: 'up' | 'down' | 'left' | 'right'}>} pan-viewport - Dispatched when one of the directional pan buttons is clicked.
 * @fires {CustomEvent<{locked: boolean}>} toggle-lock - Dispatched when toggling canvas interactivity lock.
 * @fires {CustomEvent<{paused: boolean}>} toggle-animations - Dispatched when pausing or resuming animated edges.
 * @cssprop [--lit-flow-controls-bg] - Background color of the controls container.
 * @cssprop [--lit-flow-controls-border] - Border and divider color of the controls container.
 * @cssprop [--lit-flow-controls-button-text] - Icon and text color of control buttons.
 * @cssprop [--lit-flow-controls-button-hover-bg] - Hover background color of control buttons.
 * @cssprop [--lit-flow-controls-button-hover-text] - Hover text and icon color of control buttons.
 * @cssprop [--lit-flow-controls-button-active-bg] - Active (`aria-pressed="true"`) background color of toggle buttons.
 * @cssprop [--lit-flow-controls-button-active-text] - Active (`aria-pressed="true"`) icon color of toggle buttons.
 * @cssprop [--lit-flow-transition-medium=0.2s] - Transition duration for button hover states.
 */
@customElement('lit-controls')
export class LitControls extends SignalLitElement {
  static styles = [
    css`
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
          var(--lit-flow-controls-border, var(--md-sys-color-outline));
      }

      .controls-toolbar {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
      }

      .pan-controls {
        display: grid;
        grid-template-columns: repeat(3, 32px);
        grid-template-rows: repeat(2, 32px);
        gap: 2px;
        align-items: center;
        justify-items: center;
      }

      .pan-up {
        grid-column: 2;
        grid-row: 1;
      }

      .pan-left {
        grid-column: 1;
        grid-row: 2;
      }

      .pan-down {
        grid-column: 2;
        grid-row: 2;
      }

      .pan-right {
        grid-column: 3;
        grid-row: 2;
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
          background-color var(--lit-flow-transition-medium, 0.2s) ease,
          color var(--lit-flow-transition-medium, 0.2s) ease;
      }

      @media (prefers-reduced-motion: reduce) {
        button {
          transition-duration: 0s;
        }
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
          var(--md-sys-color-outline)
        );
        margin: 2px 0;
      }
    `,
    panelPositionStyles,
  ];

  /** Anchor position of the controls overlay within the canvas viewport. */
  @property({type: String, reflect: true})
  position: PanelPosition = 'bottom-left';

  connectedCallback() {
    super.connectedCallback();
    this.classList.add('nopan', 'nowheel');
  }

  /** `@xyflow/system` `PanZoomInstance` used to execute zoom and pan commands. */
  @property({type: Object})
  panZoom?: PanZoomInstance;

  /** Reactive signal supplying the live viewport transform `[x, y, zoom]` for the zoom percentage readout. */
  @property({attribute: false})
  transformSignal?: ReturnType<typeof signal<Transform>>;

  /** Reactive signal supplying the rounded integer zoom percentage (e.g. `100` for `100%`) so pan-only and sub-percent zoom updates do not re-render the controls toolbar. */
  @property({attribute: false})
  zoomPercentSignal?: ReturnType<typeof signal<number>>;

  /** Active pointer drag mode (`pan` or `select`). */
  @property({type: String, attribute: 'selection-mode'})
  selectionMode: 'pan' | 'select' = 'pan';

  /** Whether clicking nodes adds to the current selection without holding Shift. */
  @property({type: Boolean, attribute: 'multi-select-mode'})
  multiSelectMode = false;

  /** Whether node dragging, connecting, and editing are currently locked. */
  @property({type: Boolean})
  locked = false;

  /** Whether animated edge dashes are currently paused. */
  @property({type: Boolean, attribute: 'animations-paused'})
  animationsPaused = false;

  /** Whether the graph currently contains any animated edges (controls visibility of the pause/resume button). */
  @property({type: Boolean, attribute: 'has-animated-edges'})
  hasAnimatedEdges = false;

  /** Distance in pixels to pan the viewport per directional pan button click. */
  @property({type: Number, attribute: 'pan-step'})
  panStep = 100;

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

  private _toggleMultiSelect() {
    const next = !this.multiSelectMode;
    this.multiSelectMode = next;
    this.dispatchEvent(
      new CustomEvent('multi-select-change', {
        detail: {multiSelectMode: next},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _pan(
    dx: number,
    dy: number,
    direction: 'up' | 'down' | 'left' | 'right',
  ) {
    if (this.panZoom) {
      const vp = this.panZoom.getViewport();
      void this.panZoom.setViewport({
        x: vp.x + dx,
        y: vp.y + dy,
        zoom: vp.zoom,
      });
    }
    this.dispatchEvent(
      new CustomEvent('pan-viewport', {
        detail: {dx, dy, direction},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _panUp() {
    this._pan(0, this.panStep, 'up');
  }

  private _panLeft() {
    this._pan(this.panStep, 0, 'left');
  }

  private _panDown() {
    this._pan(0, -this.panStep, 'down');
  }

  private _panRight() {
    this._pan(-this.panStep, 0, 'right');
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

  private _toggleAnimations() {
    const nextPaused = !this.animationsPaused;
    this.animationsPaused = nextPaused;
    this.dispatchEvent(
      new CustomEvent('toggle-animations', {
        detail: {paused: nextPaused},
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    const zoomPercent = this.zoomPercentSignal
      ? this.zoomPercentSignal.get()
      : Math.round((this.transformSignal?.get()[2] ?? 1) * 100);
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
        <div class="pan-controls" role="group" aria-label="Pan canvas">
          <button
            type="button"
            class="pan-up"
            @click="${this._panUp}"
            title="Pan Up"
            aria-label="Pan Up"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z" />
            </svg>
          </button>
          <button
            type="button"
            class="pan-left"
            @click="${this._panLeft}"
            title="Pan Left"
            aria-label="Pan Left"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15.41 16.59L10.83 12l4.58-4.59L14 6l-6 6 6 6z" />
            </svg>
          </button>
          <button
            type="button"
            class="pan-down"
            @click="${this._panDown}"
            title="Pan Down"
            aria-label="Pan Down"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z" />
            </svg>
          </button>
          <button
            type="button"
            class="pan-right"
            @click="${this._panRight}"
            title="Pan Right"
            aria-label="Pan Right"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z" />
            </svg>
          </button>
        </div>
        <div class="divider" role="separator"></div>
        <button
          type="button"
          class="multi-select-toggle"
          @click="${this._toggleMultiSelect}"
          aria-pressed="${this.multiSelectMode ? 'true' : 'false'}"
          title="${
            this.multiSelectMode
              ? 'Disable Multi-Select Mode'
              : 'Enable Multi-Select Mode'
          }"
          aria-label="${
            this.multiSelectMode
              ? 'Disable Multi-Select Mode'
              : 'Enable Multi-Select Mode'
          }"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            style="fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;"
          >
            <rect x="3" y="3" width="8" height="8" rx="1.5" />
            <rect x="13" y="13" width="8" height="8" rx="1.5" />
            <path d="M15 6h6M18 3v6" />
          </svg>
        </button>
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
        ${
          this.hasAnimatedEdges || this.animationsPaused
            ? html`
                <button
                  type="button"
                  class="animations-toggle"
                  @click="${this._toggleAnimations}"
                  aria-pressed="${this.animationsPaused ? 'true' : 'false'}"
                  title="${
                    this.animationsPaused
                      ? 'Resume Edge Animations'
                      : 'Pause Edge Animations'
                  }"
                  aria-label="${
                    this.animationsPaused
                      ? 'Resume Edge Animations'
                      : 'Pause Edge Animations'
                  }"
                >
                  ${
                    this.animationsPaused
                      ? html`<svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M8 5v14l11-7z" />
                        </svg>`
                      : html`<svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                        </svg>`
                  }
                </button>
              `
            : ''
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-controls': LitControls;
  }
}
