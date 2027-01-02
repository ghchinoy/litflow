import type {EdgeBase, NodeBase, Viewport} from '@xyflow/system';

/**
 * Valid custom element tag name pattern (must start with a lowercase letter and
 * contain at least one hyphen).
 */
export const CUSTOM_ELEMENT_TAG_RE = /^[a-z][a-z0-9._-]*-[a-z0-9._-]*$/;

/**
 * Safe CSS class token pattern used when sanitizing `className` values.
 */
export const SAFE_CLASS_TOKEN_RE = /^[A-Za-z_-][A-Za-z0-9_-]*$/;

/**
 * Pattern rejecting unsafe CSS values (URLs, legacy expressions, CSS injection
 * delimiters, and directives).
 */
export const UNSAFE_CSS_VALUE_RE =
  /(?:url|expression|-webkit-image-set|image-set|image|src|-webkit-cross-fade|cross-fade)\s*\(|-moz-binding|@import|\/\*|[;{}<>\\]/i;

/**
 * Built-in edge type keys supported by `<lit-flow>`.
 */
export const BUILT_IN_EDGE_TYPE_LIST = [
  'default',
  'bezier',
  'straight',
  'smoothstep',
  'step',
] as const;

export type BuiltInEdgeType = (typeof BUILT_IN_EDGE_TYPE_LIST)[number];

export const BUILT_IN_EDGE_TYPES: ReadonlySet<string> = new Set(
  BUILT_IN_EDGE_TYPE_LIST,
);

/**
 * Built-in SVG marker types supported by `<lit-flow>`.
 */
export const BUILT_IN_MARKER_TYPE_LIST = ['arrow', 'arrowclosed'] as const;

export type BuiltInMarkerType = (typeof BUILT_IN_MARKER_TYPE_LIST)[number];

export const BUILT_IN_MARKER_TYPES: ReadonlySet<string> = new Set(
  BUILT_IN_MARKER_TYPE_LIST,
);

/**
 * Property keys rejected to prevent prototype pollution.
 */
export const UNSAFE_PROP_KEY_LIST = [
  '__proto__',
  'constructor',
  'prototype',
] as const;

export const UNSAFE_PROP_KEYS: ReadonlySet<string> = new Set(
  UNSAFE_PROP_KEY_LIST,
);

/**
 * Allowlisted inline style properties for nodes.
 */
export const ALLOWED_NODE_STYLE_PROP_LIST = [
  'background',
  'backgroundColor',
  'border',
  'borderColor',
  'borderRadius',
  'borderStyle',
  'borderWidth',
  'boxShadow',
  'color',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'height',
  'maxHeight',
  'maxWidth',
  'minHeight',
  'minWidth',
  'opacity',
  'padding',
  'textAlign',
  'width',
  'zIndex',
] as const;

export type AllowedNodeStyleProp =
  (typeof ALLOWED_NODE_STYLE_PROP_LIST)[number];

export const ALLOWED_NODE_STYLE_PROPS: ReadonlySet<string> = new Set(
  ALLOWED_NODE_STYLE_PROP_LIST,
);

/**
 * Numeric node style properties that automatically receive a `px` suffix.
 */
export const PX_NUMERIC_STYLE_PROP_LIST = [
  'width',
  'height',
  'minWidth',
  'minHeight',
  'maxWidth',
  'maxHeight',
  'borderRadius',
  'borderWidth',
  'fontSize',
  'padding',
] as const;

export const PX_NUMERIC_STYLE_PROPS: ReadonlySet<string> = new Set(
  PX_NUMERIC_STYLE_PROP_LIST,
);

/**
 * Allowlisted inline style properties for edges.
 */
export const ALLOWED_EDGE_STYLE_PROP_LIST = [
  'stroke',
  'strokeWidth',
  'strokeDasharray',
  'strokeDashoffset',
  'strokeLinecap',
  'strokeLinejoin',
  'strokeOpacity',
  'opacity',
] as const;

export type AllowedEdgeStyleProp =
  (typeof ALLOWED_EDGE_STYLE_PROP_LIST)[number];

export const ALLOWED_EDGE_STYLE_PROPS: ReadonlySet<string> = new Set(
  ALLOWED_EDGE_STYLE_PROP_LIST,
);

/**
 * Default `nodeTypes` mapping used by `<lit-flow>`.
 */
export const DEFAULT_NODE_TYPES: Readonly<Record<string, string>> =
  Object.freeze({
    default: 'lit-node',
    input: 'lit-node',
    output: 'lit-node',
    group: 'lit-group-node',
  });

export const DEFAULT_NODE_TYPE_KEYS = Object.freeze(
  Object.keys(DEFAULT_NODE_TYPES),
) as readonly string[];

export const NODE_POSITIONS = ['top', 'right', 'bottom', 'left'] as const;

export const NODE_ORIENTATIONS = ['vertical', 'horizontal'] as const;

/**
 * Returns true if `val` is a safe CSS property value without unsafe directives,
 * injection delimiters, or ASCII control characters.
 */
export function isSafeCssValue(val: string): boolean {
  if (UNSAFE_CSS_VALUE_RE.test(val)) return false;
  for (let i = 0; i < val.length; i++) {
    if (val.charCodeAt(i) < 32) return false;
  }
  return true;
}

export interface GroupSize {
  width: number;
  height: number;
}

export type ParentPadding =
  | number
  | {
      top?: number;
      right?: number;
      bottom?: number;
      left?: number;
    };

export type LitFlowNodeStyle = Partial<
  Record<AllowedNodeStyleProp, string | number | undefined>
> &
  Record<string, string | number | undefined>;

export type LitFlowEdgeStyle = Partial<
  Record<AllowedEdgeStyleProp, string | number | undefined>
> &
  Record<string, string | number | undefined>;

export interface LitFlowNode<
  T extends Record<string, unknown> = Record<string, unknown>,
> extends NodeBase<T> {
  collapsed?: boolean;
  collapsedSize?: GroupSize;
  expandParent?: boolean;
  parentPadding?: ParentPadding;
  resizable?: boolean;
  orientation?: 'vertical' | 'horizontal';
  className?: string;
  style?: LitFlowNodeStyle;
}

export interface LitFlowEdge<
  T extends Record<string, unknown> = Record<string, unknown>,
> extends EdgeBase<T> {
  label?: unknown;
  className?: string;
  floating?: boolean;
  reconnecting?: boolean;
  style?: LitFlowEdgeStyle;
}

export interface LitFlowObject<
  NodeType extends NodeBase = LitFlowNode,
  EdgeType extends EdgeBase = LitFlowEdge,
> {
  nodes: NodeType[];
  edges: EdgeType[];
  viewport: Viewport;
}
