import {html, css, svg} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {styleMap} from 'lit/directives/style-map.js';
import {signal} from '@lit-labs/signals';
import type {Transform} from '@xyflow/system';
import {SignalLitElement} from './signal-lit-element';

export type BackgroundVariant = 'dots' | 'lines' | 'cross';

let nextPatternId = 0;

function parseGapOrOffset(
  value: string | null,
  fallback: number,
): number | [number, number] {
  if (value === null) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length >= 2) {
        const x = Number(parsed[0]);
        const y = Number(parsed[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          return [x, y];
        }
      }
    } catch {
      // Fall through to comma/single number parsing.
    }
  }

  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((part) => Number(part.trim()));
    if (
      parts.length >= 2 &&
      Number.isFinite(parts[0]) &&
      Number.isFinite(parts[1])
    ) {
      return [parts[0], parts[1]];
    }
  }

  const single = Number(trimmed);
  return Number.isFinite(single) ? single : fallback;
}

const gapConverter = {
  fromAttribute: (value: string | null) => parseGapOrOffset(value, 20),
};

const offsetConverter = {
  fromAttribute: (value: string | null) => parseGapOrOffset(value, 0),
};

/**
 * SVG pattern background layer supporting `dots`, `lines`, and `cross` variants synchronized with the canvas viewport transform.
 *
 * @cssprop [--lit-flow-background-pattern-color] - Override color for the background pattern dots, lines, or crosses.
 * @cssprop [--lit-flow-grid-dot-color] - Fallback color for the background grid pattern.
 */
@customElement('lit-background')
export class LitBackground extends SignalLitElement {
  static styles = css`
    :host {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 0;
      display: block;
    }

    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      display: block;
    }
  `;

  private readonly _defaultPatternId = `lit-flow-bg-pattern-${++nextPatternId}`;

  /** Pattern style rendered across the canvas (`dots`, `lines`, or `cross`). */
  @property({type: String, reflect: true})
  variant: BackgroundVariant = 'dots';

  /** Spacing between pattern repetitions in pixels (single value or `[x, y]` tuple). */
  @property({converter: gapConverter})
  gap: number | [number, number] = 20;

  /** Diameter of dots or size of crosses in pixels. */
  @property({type: Number})
  size?: number;

  /** Stroke width in pixels for `lines` and `cross` variants. */
  @property({type: Number, attribute: 'line-width'})
  lineWidth = 1;

  /** Pattern origin offset in pixels (single value or `[x, y]` tuple). */
  @property({converter: offsetConverter})
  offset: number | [number, number] = 0;

  /** Explicit CSS color for the pattern strokes or dots. */
  @property({type: String})
  color?: string;

  /** Optional CSS background color applied to the underlying SVG canvas. */
  @property({type: String, attribute: 'bg-color'})
  bgColor?: string;

  /** Custom SVG `<pattern>` element ID; auto-generated when omitted. */
  @property({type: String, attribute: 'pattern-id'})
  patternId?: string;

  /** Viewport transform tuple `[x, y, zoom]` used to align the pattern when no signal is bound. */
  @property({type: Array})
  transform: Transform = [0, 0, 1];

  /** Reactive signal supplying the live viewport transform `[x, y, zoom]`. */
  @property({attribute: false})
  transformSignal?: ReturnType<typeof signal<Transform>>;

  /**
   * Returns the resolved SVG `<pattern>` ID used by this background instance.
   */
  get resolvedPatternId(): string {
    return this.patternId || this._defaultPatternId;
  }

  private _getCurrentTransform(): Transform {
    return this.transformSignal ? this.transformSignal.get() : this.transform;
  }

  render() {
    const [tx, ty, rawZoom] = this._getCurrentTransform();
    const zoom = rawZoom > 0 && Number.isFinite(rawZoom) ? rawZoom : 1;

    const gapTuple: [number, number] = Array.isArray(this.gap)
      ? [
          this.gap[0] > 0 && Number.isFinite(this.gap[0]) ? this.gap[0] : 20,
          this.gap[1] > 0 && Number.isFinite(this.gap[1]) ? this.gap[1] : 20,
        ]
      : [
          this.gap > 0 && Number.isFinite(this.gap) ? this.gap : 20,
          this.gap > 0 && Number.isFinite(this.gap) ? this.gap : 20,
        ];

    const scaledGap: [number, number] = [
      gapTuple[0] * zoom,
      gapTuple[1] * zoom,
    ];

    const offsetTuple: [number, number] = Array.isArray(this.offset)
      ? [
          Number.isFinite(this.offset[0]) ? this.offset[0] : 0,
          Number.isFinite(this.offset[1]) ? this.offset[1] : 0,
        ]
      : [
          Number.isFinite(this.offset) ? this.offset : 0,
          Number.isFinite(this.offset) ? this.offset : 0,
        ];

    const scaledOffset: [number, number] = [
      offsetTuple[0] * zoom,
      offsetTuple[1] * zoom,
    ];

    const isDots = this.variant === 'dots';
    const isCross = this.variant === 'cross';
    const defaultSize = isDots ? 2 : isCross ? 6 : 1;
    const patternSize =
      typeof this.size === 'number' &&
      this.size > 0 &&
      Number.isFinite(this.size)
        ? this.size
        : defaultSize;
    const scaledSize = patternSize * zoom;

    const patternDimensions: [number, number] = isCross
      ? [scaledSize, scaledSize]
      : scaledGap;

    const patternOffset: [number, number] = isDots
      ? [scaledOffset[0] + scaledSize / 2, scaledOffset[1] + scaledSize / 2]
      : [
          scaledOffset[0] + patternDimensions[0] / 2,
          scaledOffset[1] + patternDimensions[1] / 2,
        ];

    const patternX = tx % scaledGap[0];
    const patternY = ty % scaledGap[1];
    const patternId = this.resolvedPatternId;
    const patternColor =
      this.color ||
      'var(--lit-flow-background-pattern-color, var(--lit-flow-grid-dot-color, var(--md-sys-color-outline-variant, #c4c6d0)))';
    const strokeWidth =
      Number.isFinite(this.lineWidth) && this.lineWidth > 0
        ? this.lineWidth
        : 1;

    const svgStyle = this.bgColor ? {backgroundColor: this.bgColor} : {};

    let patternContent;
    if (isDots) {
      const radius = scaledSize / 2;
      patternContent = svg`<circle cx="${radius}" cy="${radius}" r="${radius}" fill="${patternColor}" />`;
    } else if (isCross) {
      const half = scaledSize / 2;
      patternContent = svg`<path stroke="${patternColor}" stroke-width="${strokeWidth}" d="M${half} 0 V${scaledSize} M0 ${half} H${scaledSize}" />`;
    } else {
      const halfX = scaledGap[0] / 2;
      const halfY = scaledGap[1] / 2;
      patternContent = svg`<path stroke="${patternColor}" stroke-width="${strokeWidth}" d="M${halfX} 0 V${scaledGap[1]} M0 ${halfY} H${scaledGap[0]}" />`;
    }

    return html`
      <svg
        class="xyflow__background"
        aria-hidden="true"
        style="${styleMap(svgStyle)}"
      >
        <defs>
          <pattern
            id="${patternId}"
            x="${patternX}"
            y="${patternY}"
            width="${scaledGap[0]}"
            height="${scaledGap[1]}"
            patternUnits="userSpaceOnUse"
            patternTransform="translate(-${patternOffset[0]}, -${patternOffset[1]})"
          >
            ${patternContent}
          </pattern>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="url(#${patternId})"
        />
      </svg>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lit-background': LitBackground;
  }
}
