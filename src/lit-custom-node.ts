import {LitElement} from 'lit';
import {property} from 'lit/decorators.js';

/**
 * Runtime properties injected by `<lit-flow>` onto every custom node element.
 */
export interface LitFlowCustomNodeProps<
  TData extends Record<string, unknown> = Record<string, unknown>,
> {
  nodeId: string;
  data: TData;
  label: string;
  type: string;
  selected: boolean;
  resizable: boolean;
  collapsed: boolean;
  editing: boolean;
  orientation: 'vertical' | 'horizontal';
}

/**
 * Event detail payload for `node-data-change` events dispatched by custom nodes.
 */
export interface NodeDataChangeEventDetail<
  TData extends Record<string, unknown> = Record<string, unknown>,
> {
  id: string;
  data: Partial<TData>;
}

/**
 * Typed Light DOM base class for LitFlow custom nodes.
 *
 * Provides Light DOM rendering for `@xyflow/system` compatibility, reflected
 * `data-id` and state attributes, all nine properties injected by `<lit-flow>`,
 * and an `emitDataChange()` helper for immutable node data updates.
 */
export class LitFlowCustomNodeBase<
  TData extends Record<string, unknown> = Record<string, unknown>,
>
  extends LitElement
  implements LitFlowCustomNodeProps<TData>
{
  private _data: TData = {} as TData;

  createRenderRoot() {
    return this;
  }

  @property({type: String, attribute: 'data-id', reflect: true})
  nodeId = '';

  @property({type: Object})
  get data(): TData {
    return this._data;
  }

  set data(val: TData) {
    const oldVal = this._data;
    this._data = (val ?? ({} as TData)) as TData;
    this.requestUpdate('data', oldVal);
  }

  @property({type: String})
  label = '';

  @property({type: String, reflect: true})
  type = 'default';

  @property({type: Boolean, reflect: true})
  selected = false;

  @property({type: Boolean, reflect: true})
  resizable = false;

  @property({type: Boolean, reflect: true})
  collapsed = false;

  @property({type: Boolean, reflect: true})
  editing = false;

  @property({type: String, reflect: true})
  orientation: 'vertical' | 'horizontal' = 'vertical';

  /**
   * Dispatches a bubbling, composed `node-data-change` event handled by
   * `<lit-flow>` via `updateNodeData()`. No-op when `nodeId` is empty.
   */
  emitDataChange(patch: Partial<TData>): boolean {
    if (!this.nodeId) {
      return false;
    }
    return this.dispatchEvent(
      new CustomEvent<NodeDataChangeEventDetail<TData>>('node-data-change', {
        bubbles: true,
        composed: true,
        detail: {
          id: this.nodeId,
          data: patch,
        },
      }),
    );
  }
}
