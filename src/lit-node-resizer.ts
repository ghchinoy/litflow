import {LitElement, html, nothing} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {
  XYResizer,
  XY_RESIZER_HANDLE_POSITIONS,
  XY_RESIZER_LINE_POSITIONS,
  type ControlPosition,
  type ResizeDragEvent,
  type ResizeParams,
  type ResizeParamsWithDirection,
  type ShouldResize,
  type XYResizerChange,
  type XYResizerChildChange,
  type XYResizerInstance,
  type NodeLookup,
  type NodeOrigin,
  type Transform,
} from '@xyflow/system';

const boolAttrConverter = {
  fromAttribute(value: string | null) {
    if (value === null) return false;
    return value !== 'false';
  },
};

export interface LitFlowResizerHost extends HTMLElement {
  _getResizerStoreItems(nodeId: string): {
    nodeLookup: NodeLookup;
    transform: Transform;
    snapGrid?: [number, number];
    snapToGrid: boolean;
    nodeOrigin: NodeOrigin;
    paneDomNode: HTMLDivElement | null;
  };
  _applyResizerChange(
    nodeId: string,
    change: XYResizerChange,
    childChanges: XYResizerChildChange[],
  ): void;
  _finishResizerChange(
    nodeId: string,
    finalChange: Required<XYResizerChange>,
  ): void;
}

function findHostFlow(startEl: Element): LitFlowResizerHost | null {
  let current: Node | null = startEl;
  while (current) {
    if (
      current instanceof HTMLElement &&
      typeof (current as unknown as LitFlowResizerHost)
        ._getResizerStoreItems === 'function'
    ) {
      return current as unknown as LitFlowResizerHost;
    }
    if (current.parentNode) {
      current = current.parentNode;
    } else if (current instanceof ShadowRoot) {
      current = current.host;
    } else {
      break;
    }
  }
  return null;
}

function findAncestorNodeId(startEl: Element): string {
  let current: Node | null = startEl.parentNode;
  while (current) {
    if (current instanceof HTMLElement) {
      const dataId = current.getAttribute('data-id');
      if (dataId) return dataId;
      const propId = (current as unknown as {nodeId?: string}).nodeId;
      if (propId) return propId;
    }
    if (current.parentNode) {
      current = current.parentNode;
    } else if (current instanceof ShadowRoot) {
      current = current.host;
    } else {
      break;
    }
  }
  return '';
}

const CONTROL_ARIA_LABELS: Record<ControlPosition, string> = {
  top: 'Resize top edge',
  right: 'Resize right edge',
  bottom: 'Resize bottom edge',
  left: 'Resize left edge',
  'top-left': 'Resize top-left corner',
  'top-right': 'Resize top-right corner',
  'bottom-left': 'Resize bottom-left corner',
  'bottom-right': 'Resize bottom-right corner',
};

/**
 * Eight-direction pointer and keyboard resize control overlay rendered inside Light DOM nodes.
 *
 * @fires {CustomEvent<{nodeId: string, event: ResizeDragEvent, params: ResizeParams}>} resize-start - Dispatched when a pointer resize drag begins.
 * @fires {CustomEvent<{nodeId: string, event: ResizeDragEvent, params: ResizeParamsWithDirection}>} resize - Dispatched continuously while dragging a resize handle or border line.
 * @fires {CustomEvent<{nodeId: string, event: ResizeDragEvent, params: ResizeParams}>} resize-end - Dispatched when a pointer resize drag finishes.
 * @fires {CustomEvent<{nodeId: string, dw: number, dh: number, deltaWidth: number, deltaHeight: number}>} node-resize-step - Dispatched when a focused resize handle is adjusted with arrow keys.
 * @cssprop [--lit-flow-resizer-color] - Stroke and handle dot color for resize controls.
 * @cssprop [--lit-flow-zoom=1] - Current canvas zoom level used to keep control hit targets constant when `autoScale` is enabled.
 * @cssprop [--lit-flow-node-bg=#ffffff] - Border color separating resize corner dots from the node surface.
 */
@customElement('lit-node-resizer')
export class LitNodeResizer extends LitElement {
  createRenderRoot() {
    return this;
  }

  /** Target node ID to resize; inferred from the nearest ancestor node if omitted. */
  @property({type: String, attribute: 'node-id'})
  nodeId = '';

  /** Whether the resize lines and corner handles are rendered and active. */
  @property({
    type: Boolean,
    attribute: 'is-visible',
    converter: boolAttrConverter,
  })
  isVisible = true;

  /** Minimum allowed node width in pixels. */
  @property({type: Number, attribute: 'min-width'})
  minWidth = 10;

  /** Minimum allowed node height in pixels. */
  @property({type: Number, attribute: 'min-height'})
  minHeight = 10;

  /** Maximum allowed node width in pixels. */
  @property({type: Number, attribute: 'max-width'})
  maxWidth = Number.MAX_VALUE;

  /** Maximum allowed node height in pixels. */
  @property({type: Number, attribute: 'max-height'})
  maxHeight = Number.MAX_VALUE;

  /** Whether resizing preserves the node's current width-to-height aspect ratio. */
  @property({
    type: Boolean,
    attribute: 'keep-aspect-ratio',
    converter: boolAttrConverter,
  })
  keepAspectRatio = false;

  /** Whether resize handles and lines counter-scale inversely with canvas zoom. */
  @property({
    type: Boolean,
    attribute: 'auto-scale',
    converter: boolAttrConverter,
  })
  autoScale = true;

  /** Explicit CSS color overriding `--lit-flow-resizer-color` for resize controls. */
  @property({type: String})
  color = '';

  /** Additional CSS class name(s) applied to corner handle buttons. */
  @property({type: String, attribute: 'handle-class-name'})
  handleClassName = '';

  /** Additional CSS class name(s) applied to edge resize line elements. */
  @property({type: String, attribute: 'line-class-name'})
  lineClassName = '';

  /** Accessible node label used in resize handle `aria-label` descriptions. */
  @property({type: String, attribute: 'node-label'})
  nodeLabel = '';

  /** Optional predicate callback invoked before applying each resize step to allow or block resizing. */
  @property({attribute: false})
  shouldResize?: ShouldResize;

  private _resizers = new Map<
    ControlPosition,
    {instance: XYResizerInstance; el: HTMLElement; nodeId: string}
  >();

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyResizers();
  }

  updated() {
    if (!this.isVisible) {
      this._destroyResizers();
      return;
    }
    this._syncResizers();
  }

  private _resolveNodeId(): string {
    return this.nodeId || findAncestorNodeId(this);
  }

  private _destroyResizers() {
    for (const entry of this._resizers.values()) {
      entry.instance.destroy();
    }
    this._resizers.clear();
  }

  private _syncResizers() {
    const resolvedNodeId = this._resolveNodeId();
    const flow = findHostFlow(this);
    if (!resolvedNodeId || !flow) {
      this._destroyResizers();
      return;
    }

    const controls = Array.from(
      this.querySelectorAll<HTMLElement>('.xyflow__resize-control'),
    );
    const activePositions = new Set<ControlPosition>();

    for (const el of controls) {
      const position = el.dataset.position as ControlPosition | undefined;
      if (!position) continue;
      activePositions.add(position);

      let entry = this._resizers.get(position);
      if (!entry || entry.el !== el || entry.nodeId !== resolvedNodeId) {
        entry?.instance.destroy();
        const instance = XYResizer({
          domNode: el as HTMLDivElement,
          nodeId: resolvedNodeId,
          getStoreItems: () => flow._getResizerStoreItems(resolvedNodeId),
          onChange: (
            changes: XYResizerChange,
            childChanges: XYResizerChildChange[],
          ) => {
            flow._applyResizerChange(resolvedNodeId, changes, childChanges);
          },
          onEnd: (finalChange: Required<XYResizerChange>) => {
            flow._finishResizerChange(resolvedNodeId, finalChange);
          },
        });
        entry = {instance, el, nodeId: resolvedNodeId};
        this._resizers.set(position, entry);
      }

      entry.instance.update({
        controlPosition: position,
        boundaries: {
          minWidth: this.minWidth,
          minHeight: this.minHeight,
          maxWidth: this.maxWidth,
          maxHeight: this.maxHeight,
        },
        keepAspectRatio: this.keepAspectRatio,
        onResizeStart: (event: ResizeDragEvent, params: ResizeParams) => {
          this.dispatchEvent(
            new CustomEvent('resize-start', {
              detail: {nodeId: resolvedNodeId, event, params},
              bubbles: true,
              composed: true,
            }),
          );
        },
        onResize: (
          event: ResizeDragEvent,
          params: ResizeParamsWithDirection,
        ) => {
          this.dispatchEvent(
            new CustomEvent('resize', {
              detail: {nodeId: resolvedNodeId, event, params},
              bubbles: true,
              composed: true,
            }),
          );
        },
        onResizeEnd: (event: ResizeDragEvent, params: ResizeParams) => {
          this.dispatchEvent(
            new CustomEvent('resize-end', {
              detail: {nodeId: resolvedNodeId, event, params},
              bubbles: true,
              composed: true,
            }),
          );
        },
        shouldResize: this.shouldResize,
      });
    }

    for (const [pos, entry] of this._resizers.entries()) {
      if (!activePositions.has(pos)) {
        entry.instance.destroy();
        this._resizers.delete(pos);
      }
    }
  }

  private _stopControlEvent(e: Event) {
    e.stopPropagation();
  }

  private _onHandleKeyDown(e: KeyboardEvent, position: ControlPosition) {
    const step = e.shiftKey ? 40 : 20;
    let dw = 0;
    let dh = 0;
    if (e.key === 'ArrowRight') dw = position.includes('left') ? -step : step;
    else if (e.key === 'ArrowLeft')
      dw = position.includes('left') ? step : -step;
    else if (e.key === 'ArrowDown')
      dh = position.includes('top') ? -step : step;
    else if (e.key === 'ArrowUp') dh = position.includes('top') ? step : -step;
    else return;

    const resolvedNodeId = this._resolveNodeId();
    if (!resolvedNodeId) return;

    e.preventDefault();
    e.stopPropagation();
    this.dispatchEvent(
      new CustomEvent('node-resize-step', {
        detail: {
          nodeId: resolvedNodeId,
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

  private _getLineStyle(position: ControlPosition): string {
    const color =
      this.color ||
      'var(--lit-flow-resizer-color, var(--md-sys-color-primary, #005ac1))';
    const scaleExpr = this.autoScale
      ? 'calc(1px / var(--lit-flow-zoom, 1))'
      : '1px';
    const hitSize = this.autoScale
      ? 'calc(8px / var(--lit-flow-zoom, 1))'
      : '8px';

    const base =
      'position: absolute; pointer-events: all; z-index: 9; box-sizing: border-box; background: transparent;';

    if (position === 'top') {
      return `${base} top: 0; left: 0; right: 0; height: ${hitSize}; transform: translateY(-50%); cursor: ns-resize; border-top: ${scaleExpr} solid ${color};`;
    }
    if (position === 'bottom') {
      return `${base} bottom: 0; left: 0; right: 0; height: ${hitSize}; transform: translateY(50%); cursor: ns-resize; border-bottom: ${scaleExpr} solid ${color};`;
    }
    if (position === 'left') {
      return `${base} top: 0; bottom: 0; left: 0; width: ${hitSize}; transform: translateX(-50%); cursor: ew-resize; border-left: ${scaleExpr} solid ${color};`;
    }
    return `${base} top: 0; bottom: 0; right: 0; width: ${hitSize}; transform: translateX(50%); cursor: ew-resize; border-right: ${scaleExpr} solid ${color};`;
  }

  private _getHandleStyle(position: ControlPosition): string {
    const hitSize = this.autoScale
      ? 'calc(24.5px / var(--lit-flow-zoom, 1))'
      : '24.5px';
    const cursor =
      position === 'top-left' || position === 'bottom-right'
        ? 'nwse-resize'
        : 'nesw-resize';

    const base = `position: absolute; width: ${hitSize}; height: ${hitSize}; padding: 0; margin: 0; border: none; background: transparent; display: flex; align-items: center; justify-content: center; cursor: ${cursor}; pointer-events: all; z-index: 100; box-sizing: border-box;`;

    if (position === 'top-left') {
      return `${base} top: 0; left: 0; transform: translate(-50%, -50%);`;
    }
    if (position === 'top-right') {
      return `${base} top: 0; right: 0; transform: translate(50%, -50%);`;
    }
    if (position === 'bottom-left') {
      return `${base} bottom: 0; left: 0; transform: translate(-50%, 50%);`;
    }
    return `${base} bottom: 0; right: 0; transform: translate(50%, 50%);`;
  }

  private _getHandleDotStyle(): string {
    const color =
      this.color ||
      'var(--lit-flow-resizer-color, var(--md-sys-color-primary, #005ac1))';
    const dotSize = this.autoScale
      ? 'calc(8px / var(--lit-flow-zoom, 1))'
      : '8px';
    const borderWidth = this.autoScale
      ? 'calc(1.5px / var(--lit-flow-zoom, 1))'
      : '1.5px';
    return `width: ${dotSize}; height: ${dotSize}; background: ${color}; border: ${borderWidth} solid var(--lit-flow-node-bg, #ffffff); border-radius: 2px; pointer-events: none; box-sizing: border-box; display: block;`;
  }

  render() {
    if (!this.isVisible) {
      return nothing;
    }

    const labelTarget = this.nodeLabel || this._resolveNodeId();

    return html`
      ${XY_RESIZER_LINE_POSITIONS.map((position) => {
        const classes = [
          'xyflow__resize-control',
          'nodrag',
          'nopan',
          'line',
          position,
          this.lineClassName,
        ]
          .filter(Boolean)
          .join(' ');
        return html`<div
          class="${classes}"
          data-position="${position}"
          data-variant="line"
          style="${this._getLineStyle(position)}"
          @pointerdown="${this._stopControlEvent}"
          @mousedown="${this._stopControlEvent}"
          @touchstart="${this._stopControlEvent}"
          @click="${this._stopControlEvent}"
        ></div>`;
      })}
      ${XY_RESIZER_HANDLE_POSITIONS.map((position) => {
        const isBottomRight = position === 'bottom-right';
        const classes = [
          'xyflow__resize-control',
          'nodrag',
          'nopan',
          'handle',
          position,
          isBottomRight ? 'resize-handle' : '',
          this.handleClassName,
        ]
          .filter(Boolean)
          .join(' ');
        const ariaLabel = isBottomRight
          ? `Resize node ${labelTarget}`
          : `${CONTROL_ARIA_LABELS[position]} of node ${labelTarget}`;
        return html`<button
          type="button"
          class="${classes}"
          data-position="${position}"
          data-variant="handle"
          aria-label="${ariaLabel}"
          aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
          title="Drag to resize node, or use arrow keys"
          style="${this._getHandleStyle(position)}"
          @pointerdown="${this._stopControlEvent}"
          @mousedown="${this._stopControlEvent}"
          @touchstart="${this._stopControlEvent}"
          @click="${this._stopControlEvent}"
          @keydown="${(e: KeyboardEvent) => this._onHandleKeyDown(e, position)}"
        >
          <span
            class="xyflow__resize-control-dot ${
              isBottomRight ? 'resize-handle-grip' : ''
            }"
            aria-hidden="true"
            style="${this._getHandleDotStyle()}"
          ></span>
        </button>`;
      })}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-node-resizer': LitNodeResizer;
  }
}
