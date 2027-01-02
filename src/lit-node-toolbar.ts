import {LitElement, html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {Position, type Align} from '@xyflow/system';
import {handleToolbarRovingKeyDown} from './controllers/node-toolbar-focus-controller';

const triStateBoolConverter = {
  fromAttribute(value: string | null): boolean | undefined {
    if (value === null) return undefined;
    return value !== 'false';
  },
};

export interface LitFlowToolbarHost extends HTMLElement {
  _getNodeToolbarsContainer(): HTMLElement | null;
  _registerNodeToolbar(toolbar: LitNodeToolbar): void;
  _unregisterNodeToolbar(toolbar: LitNodeToolbar): void;
  _updateNodeToolbars(): void;
  _handleNodeToolbarKeyDown?(portal: LitNodeToolbar, e: KeyboardEvent): boolean;
}

function findHostFlow(startEl: Element): LitFlowToolbarHost | null {
  let current: Node | null = startEl;
  while (current) {
    if (
      current instanceof HTMLElement &&
      typeof (current as unknown as LitFlowToolbarHost)._registerNodeToolbar ===
        'function'
    ) {
      return current as unknown as LitFlowToolbarHost;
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

/**
 * Contextual floating action toolbar anchored to one or more selected nodes and portaled above the canvas.
 *
 * @slot - Action buttons or controls rendered inside the floating toolbar.
 * @cssprop [--lit-flow-toolbar-bg] - Background color of the toolbar container.
 * @cssprop [--lit-flow-toolbar-border] - Border color of the toolbar container.
 * @cssprop [--lit-flow-toolbar-shadow] - Box shadow elevation of the toolbar container.
 * @cssprop [--lit-flow-toolbar-text] - Text and icon color of slotted toolbar buttons.
 * @cssprop [--lit-flow-toolbar-button-hover-bg] - Hover background color of slotted toolbar buttons.
 * @cssprop [--lit-flow-transition-medium=0.2s] - Transition duration for slotted button hover states.
 */
@customElement('lit-node-toolbar')
export class LitNodeToolbar extends LitElement {
  static styles = css`
    :host {
      display: flex;
      gap: 8px;
      padding: 4px;
      background-color: var(
        --lit-flow-toolbar-bg,
        var(--md-sys-color-surface-container-high)
      );
      border: 1px solid
        var(--lit-flow-toolbar-border, var(--md-sys-color-outline, #74777f));
      border-radius: var(--md-sys-shape-corner-small);
      box-shadow: var(--lit-flow-toolbar-shadow, var(--md-sys-elevation-2));
      pointer-events: all;
    }

    :host([data-portaled]) {
      display: none !important;
    }

    :host([data-portal]) {
      position: absolute;
      top: 0;
      left: 0;
      z-index: 100;
      pointer-events: all;
    }

    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    ::slotted(button) {
      background: none;
      border: none;
      min-width: 24px;
      min-height: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      padding: 4px 8px;
      cursor: pointer;
      color: var(--lit-flow-toolbar-text, var(--md-sys-color-on-surface));
      font-family: var(--md-sys-typescale-label-medium-font);
      font-size: var(--md-sys-typescale-label-medium-size);
      border-radius: var(--md-sys-shape-corner-extra-small);
      transition: background-color var(--lit-flow-transition-medium, 0.2s);
    }

    @media (prefers-reduced-motion: reduce) {
      ::slotted(button) {
        transition-duration: 0s;
      }
    }

    ::slotted(button:hover) {
      background-color: var(
        --lit-flow-toolbar-button-hover-bg,
        var(--md-sys-color-surface-container-highest)
      );
    }

    ::slotted(button:focus-visible) {
      outline: 2px solid var(--md-sys-color-primary, #005ac1);
      outline-offset: 2px;
    }
  `;

  /** Accessible label applied to the `role="toolbar"` container. */
  @property({type: String})
  label = 'Node actions';

  /** Target node ID (or array of IDs); defaults to the nearest ancestor node when omitted. */
  @property({attribute: 'node-id'})
  nodeId?: string | string[];

  /** Side of the target node bounds where the toolbar is anchored (`top`, `right`, `bottom`, or `left`). */
  @property({type: String})
  position: Position = Position.Top;

  /** Alignment of the toolbar along the chosen side (`start`, `center`, or `end`). */
  @property({type: String})
  align: Align = 'center';

  /** Distance in pixels between the target node bounds and the toolbar. */
  @property({type: Number})
  offset = 10;

  /** Explicit visibility override; when omitted, visibility follows target node selection. */
  @property({attribute: 'is-visible', converter: triStateBoolConverter})
  isVisible?: boolean;

  /** Internal marker indicating this element instance is the portaled overlay clone. */
  @property({type: Boolean, attribute: 'data-portal', reflect: true})
  private _isPortal = false;

  private _flowHost: LitFlowToolbarHost | null = null;
  private _portalEl: LitNodeToolbar | null = null;
  private _childObserver: MutationObserver | null = null;

  private _boundStopEvent = (e: Event) => {
    e.stopPropagation();
  };

  private _boundOnKeyDown = (e: KeyboardEvent) => {
    if (this._isPortal) {
      if (this._flowHost?._handleNodeToolbarKeyDown) {
        this._flowHost._handleNodeToolbarKeyDown(this, e);
        return;
      }
      handleToolbarRovingKeyDown(this, e);
      return;
    }
    if (!this._flowHost) {
      handleToolbarRovingKeyDown(this, e);
    }
  };

  connectedCallback() {
    super.connectedCallback();
    if (this._isPortal) {
      this.addEventListener('pointerdown', this._boundStopEvent);
      this.addEventListener('mousedown', this._boundStopEvent);
      this.addEventListener('touchstart', this._boundStopEvent);
      this.addEventListener('click', this._boundStopEvent);
      this.addEventListener('keydown', this._boundOnKeyDown);
      return;
    }

    const flow = findHostFlow(this);
    if (flow) {
      this._flowHost = flow;
      this.setAttribute('data-portaled', '');
      this._childObserver = new MutationObserver(() => {
        this._projectChildren();
      });
      this._childObserver.observe(this, {childList: true});
      flow._registerNodeToolbar(this);
      this._ensurePortalMounted();
      flow._updateNodeToolbars();
    } else {
      this.addEventListener('keydown', this._boundOnKeyDown);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._isPortal) {
      this.removeEventListener('pointerdown', this._boundStopEvent);
      this.removeEventListener('mousedown', this._boundStopEvent);
      this.removeEventListener('touchstart', this._boundStopEvent);
      this.removeEventListener('click', this._boundStopEvent);
      this.removeEventListener('keydown', this._boundOnKeyDown);
      return;
    }

    this.removeEventListener('keydown', this._boundOnKeyDown);
    this._childObserver?.disconnect();
    this._childObserver = null;

    if (this._portalEl) {
      while (this._portalEl.firstChild) {
        this.appendChild(this._portalEl.firstChild);
      }
      this._portalEl.remove();
      this._portalEl = null;
    }

    if (this._flowHost) {
      this._flowHost._unregisterNodeToolbar(this);
      this._flowHost = null;
    }
    this.removeAttribute('data-portaled');
  }

  updated() {
    if (this._isPortal) return;
    if (this._flowHost) {
      this._ensurePortalMounted();
      if (this._portalEl) {
        this._portalEl.label = this.label;
      }
      this._flowHost._updateNodeToolbars();
    }
  }

  /** @internal */
  _getResolvedNodeIds(): string[] {
    if (Array.isArray(this.nodeId)) {
      return this.nodeId.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      );
    }
    if (typeof this.nodeId === 'string' && this.nodeId.trim().length > 0) {
      return [this.nodeId.trim()];
    }
    const ancestorId = findAncestorNodeId(this);
    return ancestorId ? [ancestorId] : [];
  }

  /** @internal */
  _ensurePortalMounted(): LitNodeToolbar | null {
    if (this._isPortal || !this._flowHost) return null;
    const container = this._flowHost._getNodeToolbarsContainer();
    if (!container) return null;

    if (!this._portalEl) {
      const portal = document.createElement(
        'lit-node-toolbar',
      ) as LitNodeToolbar;
      portal.setAttribute('data-portal', '');
      portal.className = 'xyflow__node-toolbar nopan nodrag';
      portal.label = this.label;
      portal.style.display = 'none';
      portal._flowHost = this._flowHost;
      this._portalEl = portal;
    } else if (!this._portalEl._flowHost) {
      this._portalEl._flowHost = this._flowHost;
    }

    if (this._portalEl.parentElement !== container) {
      container.appendChild(this._portalEl);
    }

    this._projectChildren();
    return this._portalEl;
  }

  /** @internal */
  _getPortalElement(): LitNodeToolbar | null {
    return this._portalEl;
  }

  private _projectChildren() {
    if (!this._portalEl) return;
    while (this.firstChild) {
      this._portalEl.appendChild(this.firstChild);
    }
  }

  render() {
    if (!this._isPortal && this._flowHost) {
      return html``;
    }
    return html`
      <div
        class="toolbar"
        role="toolbar"
        aria-label="${this.label || 'Node actions'}"
      >
        <slot></slot>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-node-toolbar': LitNodeToolbar;
  }
}
