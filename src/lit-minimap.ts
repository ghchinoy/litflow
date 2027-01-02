import {html, css, svg} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {guard} from 'lit/directives/guard.js';
import {signal} from '@lit-labs/signals';
import {
  getInternalNodesBounds,
  getBoundsOfRects,
  XYMinimap,
  type Rect,
  type XYMinimapInstance,
  type PanZoomInstance,
  type InternalNodeBase,
  type Transform,
} from '@xyflow/system';
import {panelPositionStyles, type PanelPosition} from './lit-panel';
import {SignalLitElement} from './signal-lit-element';

/**
 * Interactive SVG overview minimap displaying graph nodes and the active viewport rectangle with click-to-pan and keyboard navigation.
 *
 * @fires {CustomEvent<{x: number, y: number}>} minimap-pan - Dispatched when clicking the minimap centers the viewport on a flow coordinate.
 * @cssprop [--lit-flow-minimap-bg] - Background color of the minimap container.
 * @cssprop [--lit-flow-minimap-border] - Border color of the minimap container.
 * @cssprop [--lit-flow-minimap-node-fill] - Fill color of node rectangles rendered inside the minimap.
 * @cssprop [--lit-flow-minimap-node-stroke] - Stroke color of node rectangles rendered inside the minimap.
 * @cssprop [--lit-flow-minimap-mask] - Fill color of the dimmed mask outside the visible viewport region.
 * @cssprop [--lit-flow-minimap-viewport-stroke] - Outline stroke color of the visible viewport indicator rectangle.
 */
@customElement('lit-minimap')
export class LitMinimap extends SignalLitElement {
  static styles = [
    css`
      :host {
        display: block;
        position: absolute;
        right: 16px;
        bottom: 16px;
        z-index: 5;
        background: var(--lit-flow-minimap-bg, var(--md-sys-color-surface));
        border: 1px solid
          var(--lit-flow-minimap-border, var(--md-sys-color-outline));
        border-radius: var(--md-sys-shape-corner-small);
        box-shadow: var(--md-sys-elevation-1);
        overflow: hidden;
      }

      svg {
        display: block;
        cursor: pointer;
      }

      svg:focus-visible {
        outline: 2px solid var(--md-sys-color-primary, #005ac1);
        outline-offset: -2px;
      }

      .minimap-node {
        fill: var(
          --lit-flow-minimap-node-fill,
          var(--md-sys-color-surface-variant)
        );
        stroke: var(
          --lit-flow-minimap-node-stroke,
          var(--md-sys-color-outline)
        );
        stroke-width: 0.5;
      }

      .minimap-mask {
        fill: var(--lit-flow-minimap-mask);
        fill-rule: evenodd;
      }

      .minimap-viewport {
        fill: none;
        stroke: var(
          --lit-flow-minimap-viewport-stroke,
          var(--md-sys-color-primary, #005ac1)
        );
        stroke-width: 2;
        vector-effect: non-scaling-stroke;
        pointer-events: none;
      }
    `,
    panelPositionStyles,
  ];

  /** Anchor position of the minimap overlay within the canvas viewport. */
  @property({type: String, reflect: true})
  position: PanelPosition = 'bottom-right';

  connectedCallback() {
    super.connectedCallback();
    this.classList.add('nopan', 'nowheel');
  }

  /** `@xyflow/system` `PanZoomInstance` used to pan and zoom the main viewport. */
  @property({type: Object})
  panZoom?: PanZoomInstance;

  /** Map of internal nodes rendered as rectangles in the minimap. */
  @property({type: Object})
  nodeLookup = new Map<string, InternalNodeBase>();

  /** Monotonic version counter bumped when node structure or measured bounds change. */
  @property({type: Number})
  nodesVersion = 0;

  /** Viewport transform tuple `[x, y, zoom]` used when no reactive signal is bound. */
  @property({type: Array})
  transform: Transform = [0, 0, 1];

  /** Reactive signal supplying the live viewport transform `[x, y, zoom]`. */
  @property({attribute: false})
  transformSignal?: ReturnType<typeof signal<Transform>>;

  /** Allowed coordinate bounds `[[minX, minY], [maxX, maxY]]` constraining viewport panning. */
  @property({type: Array})
  translateExtent: [[number, number], [number, number]] = [
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ];

  /** Current width of the host flow canvas in pixels. */
  @property({type: Number})
  width = 0;

  /** Current height of the host flow canvas in pixels. */
  @property({type: Number})
  height = 0;

  private _minimapInstance?: XYMinimapInstance;
  private _pointerDownPos: {x: number; y: number} | null = null;
  private _lastViewBox = {x: 0, y: 0, width: 200, height: 150};

  private _cacheInitialized = false;
  private _cachedNodeLookup: Map<string, InternalNodeBase> | null = null;
  private _cachedVersion = -1;
  private _cachedSize = -1;
  private _cachedNodesBounds: Rect | null = null;
  private _cachedRects: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [];
  private _rectIndexById = new Map<string, number>();
  private _rectElById = new Map<string, SVGRectElement>();
  private _syncedRects: typeof this._cachedRects | null = null;

  disconnectedCallback() {
    super.disconnectedCallback();
    this._minimapInstance?.destroy();
    this._minimapInstance = undefined;
    this._rectElById.clear();
    this._syncedRects = null;
  }

  private _getCurrentTransform(): Transform {
    return this.transformSignal ? this.transformSignal.get() : this.transform;
  }

  private _ensureNodeCache() {
    const version = this.nodesVersion;
    const size = this.nodeLookup.size;
    if (
      this._cacheInitialized &&
      this._cachedNodeLookup === this.nodeLookup &&
      this._cachedVersion === version &&
      this._cachedSize === size
    ) {
      return;
    }
    this._cacheInitialized = true;
    this._cachedNodeLookup = this.nodeLookup;
    this._cachedVersion = version;
    this._cachedSize = size;
    this._cachedNodesBounds =
      size > 0 ? getInternalNodesBounds(this.nodeLookup) : null;
    const rects: Array<{
      id: string;
      x: number;
      y: number;
      w: number;
      h: number;
    }> = [];
    this._rectIndexById.clear();
    let idx = 0;
    for (const [id, node] of this.nodeLookup.entries()) {
      const {x, y} = node.internals.positionAbsolute;
      rects.push({
        id,
        x,
        y,
        w: node.measured?.width || node.width || node.initialWidth || 150,
        h: node.measured?.height || node.height || node.initialHeight || 50,
      });
      this._rectIndexById.set(id, idx++);
    }
    this._cachedRects = rects;
  }

  private _syncRectElementCache() {
    this._rectElById.clear();
    const rects = this.shadowRoot?.querySelectorAll<SVGRectElement>(
      'rect.minimap-node[data-node-id]',
    );
    rects?.forEach((rect) => {
      const id = rect.getAttribute('data-node-id');
      if (id) {
        this._rectElById.set(id, rect);
      }
    });
    this._syncedRects = this._cachedRects;
  }

  private _computeViewBox(boundingRect: Rect) {
    const elementWidth = 200;
    const elementHeight = 150;
    const scaledWidth = boundingRect.width / elementWidth;
    const scaledHeight = boundingRect.height / elementHeight;
    const viewScale = Math.max(scaledWidth, scaledHeight);
    const viewWidth = viewScale * elementWidth;
    const viewHeight = viewScale * elementHeight;
    const offset = 5 * viewScale;

    const x = boundingRect.x - (viewWidth - boundingRect.width) / 2 - offset;
    const y = boundingRect.y - (viewHeight - boundingRect.height) / 2 - offset;
    const width = viewWidth + offset * 2;
    const height = viewHeight + offset * 2;
    return {elementWidth, elementHeight, offset, x, y, width, height};
  }

  /**
   * Incrementally updates moved or resized node rectangles without rebuilding
   * the full node cache or triggering a full LitMinimap re-render.
   */
  updateNodeBounds(
    updates: Array<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }>,
  ) {
    if (updates.length === 0 || this._cachedNodesBounds === null) return;

    if (this._syncedRects !== this._cachedRects) {
      this._syncRectElementCache();
    }

    let boundsExpanded = false;
    let currentBounds = this._cachedNodesBounds;

    for (const u of updates) {
      const idx = this._rectIndexById.get(u.id);
      if (idx !== undefined) {
        const entry = this._cachedRects[idx];
        entry.x = u.x;
        entry.y = u.y;
        entry.w = u.width;
        entry.h = u.height;
      }

      const rectEl = this._rectElById.get(u.id);
      if (rectEl && rectEl.isConnected) {
        rectEl.setAttribute('x', String(u.x));
        rectEl.setAttribute('y', String(u.y));
        rectEl.setAttribute('width', String(u.width));
        rectEl.setAttribute('height', String(u.height));
      }

      const nextBounds = getBoundsOfRects(currentBounds, {
        x: u.x,
        y: u.y,
        width: u.width,
        height: u.height,
      });
      if (
        nextBounds.x !== currentBounds.x ||
        nextBounds.y !== currentBounds.y ||
        nextBounds.width !== currentBounds.width ||
        nextBounds.height !== currentBounds.height
      ) {
        currentBounds = nextBounds;
        boundsExpanded = true;
      }
    }

    if (boundsExpanded) {
      this._cachedNodesBounds = currentBounds;
      const svgEl = this.shadowRoot?.querySelector('svg');
      if (svgEl) {
        const t = this._getCurrentTransform();
        const viewBB: Rect = {
          x: -t[0] / t[2],
          y: -t[1] / t[2],
          width: this.width / t[2],
          height: this.height / t[2],
        };
        const boundingRect = getBoundsOfRects(currentBounds, viewBB);
        const {offset, x, y, width, height} =
          this._computeViewBox(boundingRect);
        this._lastViewBox = {x, y, width, height};
        svgEl.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
        const maskEl = svgEl.querySelector('.minimap-mask');
        if (maskEl) {
          maskEl.setAttribute(
            'd',
            `M${x - offset},${y - offset}h${width + offset * 2}v${
              height + offset * 2
            }h${-width - offset * 2}z M${viewBB.x},${viewBB.y}h${
              viewBB.width
            }v${viewBB.height}h${-viewBB.width}z`,
          );
        }
        const viewportEl = svgEl.querySelector('.minimap-viewport');
        if (viewportEl) {
          viewportEl.setAttribute('x', String(viewBB.x));
          viewportEl.setAttribute('y', String(viewBB.y));
          viewportEl.setAttribute('width', String(Math.max(0, viewBB.width)));
          viewportEl.setAttribute('height', String(Math.max(0, viewBB.height)));
        }
      }
    }
  }

  updated(changedProperties: Map<string, any>) {
    if (this._syncedRects !== this._cachedRects) {
      this._syncRectElementCache();
    }

    if (!this._minimapInstance && this.panZoom) {
      const svgEl = this.shadowRoot?.querySelector('svg');
      if (svgEl) {
        this._minimapInstance = XYMinimap({
          domNode: svgEl,
          panZoom: this.panZoom,
          getTransform: () => this._getCurrentTransform(),
          getViewScale: () => {
            const boundingRect = this._getBoundingRect();
            return Math.max(
              boundingRect.width / 200,
              boundingRect.height / 150,
            );
          },
        });
      }
    }

    if (
      this._minimapInstance &&
      (changedProperties.has('width') ||
        changedProperties.has('height') ||
        changedProperties.has('translateExtent'))
    ) {
      this._minimapInstance.update({
        width: this.width,
        height: this.height,
        translateExtent: this.translateExtent,
      });
    }
  }

  private _getBoundingRect(): Rect {
    this._ensureNodeCache();
    const t = this._getCurrentTransform();
    const viewBB: Rect = {
      x: -t[0] / t[2],
      y: -t[1] / t[2],
      width: this.width / t[2],
      height: this.height / t[2],
    };

    return this._cachedNodesBounds
      ? getBoundsOfRects(this._cachedNodesBounds, viewBB)
      : viewBB;
  }

  private _onSvgPointerDown(e: PointerEvent) {
    this._pointerDownPos = {x: e.clientX, y: e.clientY};
  }

  private _onSvgPointerUp(e: PointerEvent) {
    const down = this._pointerDownPos;
    this._pointerDownPos = null;
    if (!down || !this.panZoom) return;

    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved >= 5) return;

    const svgEl = e.currentTarget as SVGSVGElement | null;
    if (!svgEl) return;
    const svgRect = svgEl.getBoundingClientRect();
    const rectWidth = svgRect.width || 200;
    const rectHeight = svgRect.height || 150;
    const relX = (e.clientX - svgRect.left) / rectWidth;
    const relY = (e.clientY - svgRect.top) / rectHeight;

    const {x: vbX, y: vbY, width: vbW, height: vbH} = this._lastViewBox;
    const flowX = vbX + relX * vbW;
    const flowY = vbY + relY * vbH;

    const t = this._getCurrentTransform();
    const zoom = t[2] || 1;
    const nextX = this.width / 2 - flowX * zoom;
    const nextY = this.height / 2 - flowY * zoom;

    void this.panZoom.setViewport({x: nextX, y: nextY, zoom});
    this.dispatchEvent(
      new CustomEvent('minimap-pan', {
        detail: {x: flowX, y: flowY},
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onSvgKeyDown(e: KeyboardEvent) {
    if (!this.panZoom || e.metaKey || e.ctrlKey || e.altKey) return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const step = e.shiftKey ? 120 : 40;
      const dx =
        e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0;
      const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
      const t = this._getCurrentTransform();
      const nextViewport = {
        x: t[0] + dx,
        y: t[1] + dy,
        zoom: t[2],
      };
      if (typeof this.panZoom.setViewportConstrained === 'function') {
        void this.panZoom.setViewportConstrained(
          nextViewport,
          [
            [0, 0],
            [this.width, this.height],
          ],
          this.translateExtent,
        );
      } else {
        void this.panZoom.setViewport(nextViewport);
      }
      return;
    }

    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      e.stopPropagation();
      void this.panZoom.scaleBy(1.2);
      return;
    }

    if (e.key === '-') {
      e.preventDefault();
      e.stopPropagation();
      void this.panZoom.scaleBy(1 / 1.2);
    }
  }

  render() {
    const boundingRect = this._getBoundingRect();
    const t = this._getCurrentTransform();
    const viewBB: Rect = {
      x: -t[0] / t[2],
      y: -t[1] / t[2],
      width: this.width / t[2],
      height: this.height / t[2],
    };

    const {elementWidth, elementHeight, offset, x, y, width, height} =
      this._computeViewBox(boundingRect);
    this._lastViewBox = {x, y, width, height};

    return html`
      <svg
        role="region"
        tabindex="0"
        aria-label="Graph minimap. Click to center viewport, or use arrow keys to pan and plus or minus to zoom."
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight + -"
        width="${elementWidth}"
        height="${elementHeight}"
        viewBox="${x} ${y} ${width} ${height}"
        @pointerdown="${this._onSvgPointerDown}"
        @pointerup="${this._onSvgPointerUp}"
        @keydown="${this._onSvgKeyDown}"
      >
        ${guard([this._cachedRects], () =>
          this._cachedRects.map(
            (r) => svg`
              <rect
                class="minimap-node"
                data-node-id="${r.id}"
                x="${r.x}"
                y="${r.y}"
                width="${r.w}"
                height="${r.h}"
                rx="2"
                ry="2"
              />
            `,
          ),
        )}
        <path
          class="minimap-mask"
          d="M${x - offset},${y - offset}h${width + offset * 2}v${
            height + offset * 2
          }h${-width - offset * 2}z
             M${viewBB.x},${viewBB.y}h${viewBB.width}v${viewBB.height}h${-viewBB.width}z"
        />
        <rect
          class="minimap-viewport"
          x="${viewBB.x}"
          y="${viewBB.y}"
          width="${Math.max(0, viewBB.width)}"
          height="${Math.max(0, viewBB.height)}"
        />
      </svg>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-minimap': LitMinimap;
  }
}
