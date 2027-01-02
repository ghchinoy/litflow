import {html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {LitFlowCustomNodeBase, Position} from '../../src/index.ts';

let nextColorPickerId = 0;

export interface ColorPickerNodeData extends Record<string, unknown> {
  label?: string;
  color?: string;
}

@customElement('color-picker-node')
export class ColorPickerNode extends LitFlowCustomNodeBase<ColorPickerNodeData> {
  private readonly _inputId = `color-picker-input-${++nextColorPickerId}`;

  @property({type: Object})
  get data(): ColorPickerNodeData {
    return super.data;
  }

  set data(val: ColorPickerNodeData) {
    super.data = val;
    if (val && typeof val === 'object') {
      if (typeof val.color === 'string') this.color = val.color;
      if (typeof val.label === 'string') this.label = val.label;
    }
  }

  @property({type: String})
  color = '#0041d0';

  @property({type: String})
  label = 'Color Picker';

  private _onColorChange(e: Event) {
    const target = e.target as HTMLInputElement;
    this.color = target.value;
    this.emitDataChange({color: this.color});
  }

  render() {
    const labelText = (this.label ?? '').trim() || 'Color Picker';
    return html`
      <div
        class="color-picker-container"
        style="
        padding: 10px;
        background: white;
        border-radius: 8px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 150px;
        box-sizing: border-box;
      "
      >
        <label
          for="${this._inputId}"
          style="display: block; font-size: 10px; color: var(--md-sys-color-on-surface-variant, #44474f); text-transform: uppercase; font-weight: bold; cursor: pointer;"
        >
          ${labelText}
        </label>

        <div style="display: flex; align-items: center; gap: 10px;">
          <input
            id="${this._inputId}"
            type="color"
            .value="${this.color}"
            @input="${this._onColorChange}"
            style="width: 30px; height: 30px; border: none; padding: 0; cursor: pointer; background: none;"
          />
          <span style="font-family: monospace; font-size: 12px;"
            >${this.color}</span
          >
        </div>

        <div
          style="
          height: 4px; 
          width: 100%; 
          background: ${this.color}; 
          border-radius: 2px;
        "
        ></div>

        <lit-handle
          type="target"
          data-handlepos="${Position.Top}"
          data-nodeid="${this.nodeId}"
        ></lit-handle>

        <lit-handle
          type="source"
          data-handlepos="${Position.Bottom}"
          data-nodeid="${this.nodeId}"
        ></lit-handle>
      </div>
    `;
  }
}
