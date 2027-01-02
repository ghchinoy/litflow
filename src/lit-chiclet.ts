import {LitElement, html, css} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('lit-chiclet')
export class LitChiclet extends LitElement {
  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      background: var(--md-sys-color-secondary-container, #dbe2f9);
      color: var(--md-sys-color-on-secondary-container, #141b2c);
      border-radius: 16px;
      font-family: var(--md-sys-typescale-body-medium-font, sans-serif);
      font-size: 11px;
      line-height: 1;
      border: 1px solid
        var(--lit-flow-chiclet-border, var(--md-sys-color-secondary, #575e71));
      white-space: nowrap;
      user-select: none;
    }

    .icon {
      font-size: 14px;
    }

    .value {
      font-weight: 500;
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :host([type='generative']) {
      background: var(
        --lit-flow-chiclet-generative-bg,
        var(--md-sys-color-tertiary-container, #fbd7fc)
      );
      color: var(
        --lit-flow-chiclet-generative-text,
        var(--md-sys-color-on-tertiary-container, #29132d)
      );
      border-color: var(
        --lit-flow-chiclet-generative-border,
        var(--md-sys-color-tertiary, #715573)
      );
    }

    :host([type='input']) {
      background: var(--md-sys-color-primary-container, #d8e2ff);
      color: var(--md-sys-color-on-primary-container, #001a41);
      border-color: var(
        --lit-flow-chiclet-input-border,
        var(--md-sys-color-primary, #005ac1)
      );
    }
  `;

  @property({type: String})
  label = '';

  @property({type: String})
  value = '';

  @property({type: String, reflect: true})
  type: 'default' | 'generative' | 'input' | 'output' = 'default';

  @property({type: String})
  icon = '📄';

  render() {
    return html`
      ${
        this.icon
          ? html`<span class="icon" aria-hidden="true">${this.icon}</span>`
          : ''
      }
      ${this.label ? html`<span class="label">${this.label}:</span>` : ''}
      <span class="value">${this.value || '...'}</span>
    `;
  }
}
