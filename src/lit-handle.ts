import {LitElement, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {Position} from '@xyflow/system';

/**
 * Connection port element rendered inside Light DOM nodes to initiate or receive edges.
 *
 * @fires {CustomEvent<{handleId: string | undefined, nodeId: string | null, type: 'source' | 'target', handleDomNode: LitHandle}>} handle-activate - Dispatched when the handle is clicked or activated via keyboard for click-to-connect workflows.
 * @fires {CustomEvent<{event: MouseEvent | TouchEvent, handleId: string | undefined, nodeId: string | null, type: 'source' | 'target', handleDomNode: LitHandle}>} handle-pointer-down - Dispatched when a pointer press begins a drag-to-connect interaction.
 * @cssprop [--lit-flow-handle-outline=#ffffff] - Outline border color around the handle dot.
 * @cssprop [--lit-flow-handle-dot-bg=currentColor] - Fill color of the inner handle dot.
 * @cssprop [--lit-flow-handle-source] - Background color for source (output) handles.
 * @cssprop [--lit-flow-handle-target] - Background color for target (input) handles.
 */
@customElement('lit-handle')
export class LitHandle extends LitElement {
  createRenderRoot() {
    return this;
  }

  /** Whether this handle acts as an outgoing `'source'` or incoming `'target'` port. */
  @property({type: String, reflect: true})
  type: 'source' | 'target' = 'source';

  /** Side of the parent node where this handle is positioned (`top`, `right`, `bottom`, or `left`). */
  @property({type: String, reflect: true, attribute: 'data-handlepos'})
  position: Position = Position.Top;

  /** Optional unique identifier distinguishing multiple handles of the same type on a node. */
  @property({type: String, reflect: true, attribute: 'data-handleid'})
  handleId?: string;

  /** Identifier of the parent node that owns this handle. */
  @property({type: String, reflect: true, attribute: 'data-nodeid'})
  nodeId?: string;

  private _downPos: {x: number; y: number} | null = null;

  constructor() {
    super();
    this.addEventListener('mousedown', (e) => {
      this._downPos = {x: e.clientX, y: e.clientY};
      this._onPointerDown(e);
    });
    this.addEventListener('touchstart', (e) => this._onPointerDown(e));
    this.addEventListener('click', (e) => {
      e.stopPropagation();
      // Trigger single-pointer click-to-connect if pointer didn't drag (>5px) or via keyboard
      const moved =
        this._downPos &&
        Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y) >
          5;
      this._downPos = null;
      if (!moved) {
        this._emitActivate();
      }
    });
    this.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        this._emitActivate();
      }
    });
  }

  private _emitActivate() {
    const nodeId = this.getAttribute('data-nodeid');
    this.dispatchEvent(
      new CustomEvent('handle-activate', {
        bubbles: true,
        composed: true,
        detail: {
          handleId: this.handleId,
          nodeId,
          type: this.type,
          handleDomNode: this,
        },
      }),
    );
  }

  private _onPointerDown(e: MouseEvent | TouchEvent) {
    e.stopPropagation();
    const nodeId = this.getAttribute('data-nodeid');

    this.dispatchEvent(
      new CustomEvent('handle-pointer-down', {
        bubbles: true,
        composed: true,
        detail: {
          event: e,
          handleId: this.handleId,
          nodeId,
          type: this.type,
          handleDomNode: this,
        },
      }),
    );
  }

  connectedCallback() {
    super.connectedCallback();
    this.classList.add('lit-flow__handle');
    this.classList.add(this.type);
    this.classList.add('connectable');
    this.classList.add('connectableend');
    if (!this.hasAttribute('tabindex')) {
      this.setAttribute('tabindex', '0');
    }
    if (!this.hasAttribute('role')) {
      this.setAttribute('role', 'button');
    }
    this._syncAriaLabel();
  }

  private _syncAriaLabel() {
    const prefix = this.type === 'source' ? 'Output' : 'Input';
    const suffix = this.handleId ? ` ${this.handleId}` : '';
    const pos = this.position ? ` (${this.position})` : '';
    this.setAttribute('aria-label', `${prefix} handle${suffix}${pos}`);
  }

  updated(changedProperties: Map<string, any>) {
    if (
      changedProperties.has('nodeId') ||
      changedProperties.has('handleId') ||
      changedProperties.has('type')
    ) {
      this.setAttribute(
        'data-id',
        `lit-flow-${this.nodeId || ''}-${this.handleId || ''}-${this.type}`,
      );
      this._syncAriaLabel();
    } else if (changedProperties.has('position')) {
      this._syncAriaLabel();
    }
  }

  render() {
    return html`
      <div
        class="lit-flow__handle-dot"
        style="
          width: 10px;
          height: 10px;
          border-radius: 50%;
          box-sizing: border-box;
          border: 2px solid var(--lit-flow-handle-outline, #ffffff);
          background-color: var(--lit-flow-handle-dot-bg, currentColor);
          background-clip: padding-box;
          pointer-events: none;
        "
      ></div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-handle': LitHandle;
  }
}
