import {LitElement, html, css, svg} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {SignalWatcher, signal} from '@lit-labs/signals';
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

type Constructor<T> = new (...args: any[]) => T;

@customElement('lit-minimap')
export class LitMinimap extends (
  SignalWatcher as <T extends Constructor<LitElement>>(base: T) => T
)(LitElement) {
  static styles = css`
    :host {
      display: block;
      position: absolute;
      right: 16px;
      bottom: 16px;
      z-index: 5;
      background: var(--lit-flow-minimap-bg, var(--md-sys-color-surface));
      border: 1px solid
        var(--lit-flow-minimap-border, var(--md-sys-color-outline-variant));
      border-radius: var(--md-sys-shape-corner-small);
      box-shadow: var(--md-sys-elevation-1);
      overflow: hidden;
    }

    svg {
      display: block;
    }

    .minimap-node {
      fill: var(
        --lit-flow-minimap-node-fill,
        var(--md-sys-color-surface-variant)
      );
      stroke: var(
        --lit-flow-minimap-node-stroke,
        var(--md-sys-color-outline-variant)
      );
      stroke-width: 0.5;
    }

    .minimap-mask {
      fill: var(--lit-flow-minimap-mask);
      fill-rule: evenodd;
    }
  `;

  @property({type: Object})
  panZoom?: PanZoomInstance;

  @property({type: Object})
  nodeLookup = new Map<string, InternalNodeBase>();

  @property({type: Number})
  nodesVersion = 0;

  @property({type: Array})
  transform: Transform = [0, 0, 1];

  @property({attribute: false})
  transformSignal?: ReturnType<typeof signal<Transform>>;

  @property({type: Array})
  translateExtent: [[number, number], [number, number]] = [
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ];

  @property({type: Number})
  width = 0;

  @property({type: Number})
  height = 0;

  @state()
  private _minimapInstance?: XYMinimapInstance;

  private _cachedVersion = -1;
  private _cachedSize = -1;
  private _cachedNodesBounds: Rect | null = null;
  private _cachedRects: Array<{x: number; y: number; w: number; h: number}> =
    [];

  disconnectedCallback() {
    super.disconnectedCallback();
    this._minimapInstance?.destroy();
    this._minimapInstance = undefined;
  }

  private _getCurrentTransform(): Transform {
    return this.transformSignal ? this.transformSignal.get() : this.transform;
  }

  private _ensureNodeCache() {
    const version = this.nodesVersion;
    const size = this.nodeLookup.size;
    if (
      this._cachedVersion === version &&
      this._cachedSize === size &&
      this._cachedNodesBounds !== null
    ) {
      return;
    }
    this._cachedVersion = version;
    this._cachedSize = size;
    this._cachedNodesBounds =
      size > 0 ? getInternalNodesBounds(this.nodeLookup) : null;
    const rects: Array<{x: number; y: number; w: number; h: number}> = [];
    for (const node of this.nodeLookup.values()) {
      const {x, y} = node.internals.positionAbsolute;
      rects.push({
        x,
        y,
        w: node.measured.width || 0,
        h: node.measured.height || 0,
      });
    }
    this._cachedRects = rects;
  }

  updated(changedProperties: Map<string, any>) {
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

  render() {
    const boundingRect = this._getBoundingRect();
    const t = this._getCurrentTransform();
    const viewBB: Rect = {
      x: -t[0] / t[2],
      y: -t[1] / t[2],
      width: this.width / t[2],
      height: this.height / t[2],
    };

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

    return html`
      <svg
        role="region"
        aria-label="Graph minimap"
        width="${elementWidth}"
        height="${elementHeight}"
        viewBox="${x} ${y} ${width} ${height}"
      >
        ${this._cachedRects.map(
          (r) => svg`
            <rect
              class="minimap-node"
              x="${r.x}"
              y="${r.y}"
              width="${r.w}"
              height="${r.h}"
              rx="2"
              ry="2"
            />
          `,
        )}
        <path
          class="minimap-mask"
          d="M${x - offset},${y - offset}h${width + offset * 2}v${
            height + offset * 2
          }h${-width - offset * 2}z
             M${viewBB.x},${viewBB.y}h${viewBB.width}v${viewBB.height}h${-viewBB.width}z"
        />
      </svg>
    `;
  }
}
