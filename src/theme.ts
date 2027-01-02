import {css} from 'lit';

export const m3Tokens = css`
  :host {
    color-scheme: light;

    /* Colors - Material 3 Light Theme Defaults */
    --md-sys-color-primary: #005ac1;
    --md-sys-color-on-primary: #ffffff;
    --md-sys-color-primary-container: #d8e2ff;
    --md-sys-color-on-primary-container: #001a41;

    --md-sys-color-secondary: #575e71;
    --md-sys-color-on-secondary: #ffffff;
    --md-sys-color-secondary-container: #dbe2f9;
    --md-sys-color-on-secondary-container: #141b2c;

    --md-sys-color-tertiary: #715573;
    --md-sys-color-on-tertiary: #ffffff;
    --md-sys-color-tertiary-container: #fbd7fc;
    --md-sys-color-on-tertiary-container: #29132d;

    --md-sys-color-surface: #fefbff;
    --md-sys-color-on-surface: #1b1b1f;
    --md-sys-color-surface-variant: #e1e2ec;
    --md-sys-color-on-surface-variant: #44474f;

    --md-sys-color-surface-container-lowest: #ffffff;
    --md-sys-color-surface-container-low: #f7f2fa;
    --md-sys-color-surface-container: #f3edf7;
    --md-sys-color-surface-container-high: #ece6f0;
    --md-sys-color-surface-container-highest: #e6e0e9;

    --md-sys-color-outline: #74777f;
    --md-sys-color-outline-variant: #c4c6d0;

    --md-sys-color-background: #fefbff;
    --md-sys-color-on-background: #1b1b1f;

    --md-sys-color-error: #ba1a1a;
    --md-sys-color-on-error: #ffffff;

    /* Typography */
    --md-sys-typescale-body-medium-font: Roboto, system-ui, sans-serif;
    --md-sys-typescale-body-medium-size: 14px;
    --md-sys-typescale-title-small-font: var(
      --md-sys-typescale-body-medium-font
    );
    --md-sys-typescale-title-small-size: 14px;
    --md-sys-typescale-title-small-weight: 500;
    --md-sys-typescale-label-medium-font: var(
      --md-sys-typescale-body-medium-font
    );
    --md-sys-typescale-label-medium-size: 12px;
    --md-sys-typescale-label-small-size: 11px;

    /* Elevation */
    --md-sys-elevation-1:
      0px 1px 3px 1px rgba(0, 0, 0, 0.15), 0px 1px 2px 0px rgba(0, 0, 0, 0.3);
    --md-sys-elevation-2:
      0px 2px 6px 2px rgba(0, 0, 0, 0.15), 0px 1px 2px 0px rgba(0, 0, 0, 0.3);
    --md-sys-elevation-3:
      0px 4px 8px 3px rgba(0, 0, 0, 0.15), 0px 1px 3px 0px rgba(0, 0, 0, 0.3);

    /* Shape */
    --md-sys-shape-corner-small: 8px;
    --md-sys-shape-corner-medium: 12px;
    --md-sys-shape-corner-extra-small: 4px;

    /* LitFlow Semantic Tokens (mapped to M3 defaults) */
    --lit-flow-bg: var(--md-sys-color-background);
    --lit-flow-grid-dot-color: var(--md-sys-color-outline-variant);

    --lit-flow-node-bg: var(--md-sys-color-surface);
    --lit-flow-node-border: var(--md-sys-color-outline);
    --lit-flow-node-selected-border: var(--md-sys-color-primary);
    --lit-flow-node-text: var(--md-sys-color-on-surface);
    --lit-flow-node-input-accent: var(--md-sys-color-primary);
    --lit-flow-node-output-accent: var(--md-sys-color-secondary);
    --lit-flow-node-padding: 12px;
    --lit-flow-node-radius: var(--md-sys-shape-corner-small);
    --lit-flow-node-shadow: var(--md-sys-elevation-1);
    --lit-flow-node-selected-shadow: var(--md-sys-elevation-3);

    --lit-flow-handle-source: var(--md-sys-color-secondary);
    --lit-flow-handle-target: var(--md-sys-color-primary);
    --lit-flow-handle-outline: var(--md-sys-color-surface);

    --lit-flow-edge-stroke: var(--md-sys-color-outline);
    --lit-flow-edge-selected-stroke: var(--md-sys-color-primary);
    --lit-flow-edge-label-bg: var(--md-sys-color-surface);
    --lit-flow-edge-label-text: var(--md-sys-color-on-surface);
    --lit-flow-edge-label-border: var(--md-sys-color-outline);
    --lit-flow-connection-valid: #146c2e;
    --lit-flow-status-success-text: var(--lit-flow-connection-valid, #146c2e);

    --lit-flow-dim-opacity: 0.25;
    --lit-flow-highlight-border: var(--md-sys-color-primary);
    --lit-flow-highlight-edge-stroke: var(--md-sys-color-primary);
    --lit-flow-highlight-edge-width: 3;

    --lit-flow-controls-bg: var(--md-sys-color-surface);
    --lit-flow-controls-border: var(--md-sys-color-outline);
    --lit-flow-controls-button-text: var(--md-sys-color-on-surface-variant);
    --lit-flow-controls-button-hover-bg: var(
      --md-sys-color-secondary-container
    );
    --lit-flow-controls-button-hover-text: var(
      --md-sys-color-on-secondary-container
    );

    --lit-flow-minimap-bg: var(--md-sys-color-surface);
    --lit-flow-minimap-border: var(--md-sys-color-outline);
    --lit-flow-minimap-node-fill: #8e9099;
    --lit-flow-minimap-node-stroke: var(--md-sys-color-outline);
    --lit-flow-minimap-mask: rgba(0, 0, 0, 0.45);
    --lit-flow-minimap-viewport-stroke: var(--md-sys-color-primary);

    --lit-flow-toolbar-bg: var(--md-sys-color-surface-container-high);
    --lit-flow-toolbar-border: var(--md-sys-color-outline);
    --lit-flow-toolbar-text: var(--md-sys-color-on-surface);
    --lit-flow-toolbar-button-hover-bg: var(
      --md-sys-color-surface-container-highest
    );
    --lit-flow-toolbar-shadow: var(--md-sys-elevation-2);

    --lit-flow-sidebar-bg: var(--md-sys-color-surface);
    --lit-flow-sidebar-border: var(--md-sys-color-outline);
    --lit-flow-sidebar-title-text: var(--md-sys-color-on-surface-variant);
    --lit-flow-sidebar-item-bg: var(--md-sys-color-surface-container-low);
    --lit-flow-sidebar-item-text: var(--md-sys-color-on-surface);
    --lit-flow-sidebar-item-hover-bg: var(
      --md-sys-color-surface-container-high
    );

    --lit-flow-chiclet-border: var(--md-sys-color-secondary);
    --lit-flow-chiclet-input-border: var(--md-sys-color-primary);
    --lit-flow-chiclet-generative-bg: var(--md-sys-color-tertiary-container);
    --lit-flow-chiclet-generative-text: var(
      --md-sys-color-on-tertiary-container
    );
    --lit-flow-chiclet-generative-border: var(--md-sys-color-tertiary);

    /* Motion Tokens */
    --lit-flow-transition-fast: 0.1s;
    --lit-flow-transition-medium: 0.2s;
    --lit-flow-transition-slow: 0.4s;
    --lit-flow-edge-animation-play-state: running;
  }

  :host([color-mode='dark']) {
    color-scheme: dark;

    --md-sys-color-primary: #adc6ff;
    --md-sys-color-on-primary: #002e69;
    --md-sys-color-primary-container: #004494;
    --md-sys-color-on-primary-container: #d8e2ff;

    --md-sys-color-secondary: #bfc6dc;
    --md-sys-color-on-secondary: #293041;
    --md-sys-color-secondary-container: #3f4759;
    --md-sys-color-on-secondary-container: #dbe2f9;

    --md-sys-color-tertiary: #debcdf;
    --md-sys-color-on-tertiary: #402843;
    --md-sys-color-tertiary-container: #583e5b;
    --md-sys-color-on-tertiary-container: #fbd7fc;

    --md-sys-color-surface: #1b1b1f;
    --md-sys-color-on-surface: #e3e2e6;
    --md-sys-color-surface-variant: #44474f;
    --md-sys-color-on-surface-variant: #c4c6d0;

    --md-sys-color-surface-container-lowest: #0e0e11;
    --md-sys-color-surface-container-low: #1f1f24;
    --md-sys-color-surface-container: #232329;
    --md-sys-color-surface-container-high: #2d2d34;
    --md-sys-color-surface-container-highest: #383840;

    --md-sys-color-outline: #8e9099;
    --md-sys-color-outline-variant: #44474f;

    --md-sys-color-background: #131316;
    --md-sys-color-on-background: #e3e2e6;

    --md-sys-color-error: #ffb4ab;
    --md-sys-color-on-error: #690005;

    --md-sys-elevation-1:
      0px 1px 3px 1px rgba(0, 0, 0, 0.45), 0px 1px 2px 0px rgba(0, 0, 0, 0.6);
    --md-sys-elevation-2:
      0px 2px 6px 2px rgba(0, 0, 0, 0.5), 0px 1px 2px 0px rgba(0, 0, 0, 0.65);
    --md-sys-elevation-3:
      0px 4px 10px 3px rgba(0, 0, 0, 0.55), 0px 1px 3px 0px rgba(0, 0, 0, 0.7);

    --lit-flow-edge-stroke: var(--md-sys-color-outline);
    --lit-flow-minimap-node-fill: #6f727b;
    --lit-flow-minimap-mask: rgba(255, 255, 255, 0.35);
    --lit-flow-connection-valid: #4ade80;
    --lit-flow-status-success-text: var(--lit-flow-connection-valid, #4ade80);
  }

  @media (prefers-color-scheme: dark) {
    :host([color-mode='system']) {
      color-scheme: dark;

      --md-sys-color-primary: #adc6ff;
      --md-sys-color-on-primary: #002e69;
      --md-sys-color-primary-container: #004494;
      --md-sys-color-on-primary-container: #d8e2ff;

      --md-sys-color-secondary: #bfc6dc;
      --md-sys-color-on-secondary: #293041;
      --md-sys-color-secondary-container: #3f4759;
      --md-sys-color-on-secondary-container: #dbe2f9;

      --md-sys-color-tertiary: #debcdf;
      --md-sys-color-on-tertiary: #402843;
      --md-sys-color-tertiary-container: #583e5b;
      --md-sys-color-on-tertiary-container: #fbd7fc;

      --md-sys-color-surface: #1b1b1f;
      --md-sys-color-on-surface: #e3e2e6;
      --md-sys-color-surface-variant: #44474f;
      --md-sys-color-on-surface-variant: #c4c6d0;

      --md-sys-color-surface-container-lowest: #0e0e11;
      --md-sys-color-surface-container-low: #1f1f24;
      --md-sys-color-surface-container: #232329;
      --md-sys-color-surface-container-high: #2d2d34;
      --md-sys-color-surface-container-highest: #383840;

      --md-sys-color-outline: #8e9099;
      --md-sys-color-outline-variant: #44474f;

      --md-sys-color-background: #131316;
      --md-sys-color-on-background: #e3e2e6;

      --md-sys-color-error: #ffb4ab;
      --md-sys-color-on-error: #690005;

      --md-sys-elevation-1:
        0px 1px 3px 1px rgba(0, 0, 0, 0.45), 0px 1px 2px 0px rgba(0, 0, 0, 0.6);
      --md-sys-elevation-2:
        0px 2px 6px 2px rgba(0, 0, 0, 0.5), 0px 1px 2px 0px rgba(0, 0, 0, 0.65);
      --md-sys-elevation-3:
        0px 4px 10px 3px rgba(0, 0, 0, 0.55), 0px 1px 3px 0px rgba(0, 0, 0, 0.7);

      --lit-flow-edge-stroke: var(--md-sys-color-outline);
      --lit-flow-minimap-node-fill: #6f727b;
      --lit-flow-minimap-mask: rgba(255, 255, 255, 0.35);
      --lit-flow-connection-valid: #4ade80;
      --lit-flow-status-success-text: var(--lit-flow-connection-valid, #4ade80);
    }
  }

  @media (forced-colors: active) {
    :host {
      --lit-flow-bg: Canvas;
      --lit-flow-grid-dot-color: GrayText;
      --lit-flow-node-bg: Canvas;
      --lit-flow-node-border: CanvasText;
      --lit-flow-node-selected-border: Highlight;
      --lit-flow-node-text: CanvasText;
      --lit-flow-edge-stroke: CanvasText;
      --lit-flow-edge-selected-stroke: Highlight;
      --lit-flow-highlight-border: Highlight;
      --lit-flow-highlight-edge-stroke: Highlight;
      --lit-flow-edge-label-bg: Canvas;
      --lit-flow-edge-label-text: CanvasText;
      --lit-flow-edge-label-border: CanvasText;
      --lit-flow-controls-bg: Canvas;
      --lit-flow-controls-border: ButtonBorder;
      --lit-flow-controls-button-text: ButtonText;
      --lit-flow-minimap-bg: Canvas;
      --lit-flow-minimap-border: CanvasText;
      --lit-flow-minimap-node-fill: Canvas;
      --lit-flow-minimap-node-stroke: CanvasText;
      --lit-flow-minimap-viewport-stroke: Highlight;
      --lit-flow-toolbar-bg: Canvas;
      --lit-flow-toolbar-border: ButtonBorder;
      --lit-flow-toolbar-text: ButtonText;
      --lit-flow-toolbar-button-hover-bg: Highlight;
      --lit-flow-sidebar-bg: Canvas;
      --lit-flow-sidebar-border: CanvasText;
      --lit-flow-sidebar-title-text: CanvasText;
      --lit-flow-sidebar-item-bg: ButtonFace;
      --lit-flow-sidebar-item-text: ButtonText;
      --lit-flow-sidebar-item-hover-bg: Highlight;
      --lit-flow-chiclet-border: CanvasText;
      --lit-flow-chiclet-input-border: CanvasText;
      --lit-flow-connection-valid: Highlight;
      --lit-flow-status-success-text: CanvasText;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :host {
      --lit-flow-transition-fast: 0s;
      --lit-flow-transition-medium: 0s;
      --lit-flow-transition-slow: 0s;
      --lit-flow-edge-animation-play-state: paused;
    }
  }
`;
