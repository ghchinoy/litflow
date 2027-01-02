import type {EdgeBase, NodeBase, XYPosition} from '@xyflow/system';

/**
 * Options passed to a {@link LayoutAdapter} invocation.
 */
export interface LayoutOptions {
  /** Primary flow direction for directional layouts (`'LR'` or `'TB'`). */
  direction: 'LR' | 'TB';
  /** Spacing / padding hint configured on `<lit-flow layout-padding="...">`. */
  padding: number;
  /** Signal aborted when a newer layout run supersedes this invocation. */
  signal: AbortSignal;
}

/**
 * Input context describing a layout pass over measured nodes and edges.
 */
export interface LayoutContext<
  NodeType extends NodeBase = NodeBase,
  EdgeType extends EdgeBase = EdgeBase,
> {
  nodes: NodeType[];
  edges: EdgeType[];
  options: LayoutOptions;
}

/**
 * Minimal per-node layout update returned by a {@link LayoutAdapter}.
 */
export interface LayoutNodeUpdate {
  id: string;
  position: XYPosition;
  width?: number;
  height?: number;
}

/**
 * Return value accepted from a {@link LayoutAdapter}.
 * Adapters may return an array of updated nodes/position records or an object
 * containing a `nodes` array.
 */
export type LayoutResult<NodeType extends NodeBase = NodeBase> =
  | Array<NodeType | LayoutNodeUpdate>
  | {
      nodes: Array<NodeType | LayoutNodeUpdate>;
    };

/**
 * Pluggable synchronous or asynchronous layout function invoked after nodes
 * have been measured by `<lit-flow>`.
 */
export type LayoutAdapter<
  NodeType extends NodeBase = NodeBase,
  EdgeType extends EdgeBase = EdgeBase,
> = (
  nodes: NodeType[],
  edges: EdgeType[],
  options: LayoutOptions,
) => LayoutResult<NodeType> | Promise<LayoutResult<NodeType>>;

/**
 * Registry mapping `layoutStrategy` names to {@link LayoutAdapter} functions.
 */
export type LayoutAdapterMap<
  NodeType extends NodeBase = NodeBase,
  EdgeType extends EdgeBase = EdgeBase,
> = Record<string, LayoutAdapter<NodeType, EdgeType>>;
