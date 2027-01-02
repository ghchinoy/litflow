import {
  addEdge as addEdgeSystem,
  reconnectEdge as reconnectEdgeSystem,
  type AddEdgeOptions,
  type Connection,
  type Dimensions,
  type EdgeBase,
  type NodeBase,
  type ReconnectEdgeOptions,
  type XYPosition,
} from '@xyflow/system';

export type {AddEdgeOptions, ReconnectEdgeOptions};

export type NodePositionChange = {
  id: string;
  type: 'position';
  position?: XYPosition;
  dragging?: boolean;
};

export type NodeDimensionChange = {
  id: string;
  type: 'dimensions';
  dimensions?: Dimensions;
  resizing?: boolean;
};

export type NodeSelectionChange = {
  id: string;
  type: 'select';
  selected: boolean;
};

export type NodeRemoveChange = {
  id: string;
  type: 'remove';
};

export type NodeAddChange<NodeType extends NodeBase = NodeBase> = {
  type: 'add';
  item: NodeType;
  index?: number;
};

export type NodeReplaceChange<NodeType extends NodeBase = NodeBase> = {
  id: string;
  type: 'replace';
  item: NodeType;
};

export type NodeChange<NodeType extends NodeBase = NodeBase> =
  | NodePositionChange
  | NodeDimensionChange
  | NodeSelectionChange
  | NodeRemoveChange
  | NodeAddChange<NodeType>
  | NodeReplaceChange<NodeType>;

export type EdgeSelectionChange = {
  id: string;
  type: 'select';
  selected: boolean;
};

export type EdgeRemoveChange = {
  id: string;
  type: 'remove';
};

export type EdgeAddChange<EdgeType extends EdgeBase = EdgeBase> = {
  type: 'add';
  item: EdgeType;
  index?: number;
};

export type EdgeReplaceChange<EdgeType extends EdgeBase = EdgeBase> = {
  id: string;
  type: 'replace';
  item: EdgeType;
};

export type EdgeChange<EdgeType extends EdgeBase = EdgeBase> =
  | EdgeSelectionChange
  | EdgeRemoveChange
  | EdgeAddChange<EdgeType>
  | EdgeReplaceChange<EdgeType>;

/**
 * Applies an ordered list of incremental NodeChange objects to a nodes array,
 * returning a new array without mutating existing node references unnecessarily.
 */
export function applyNodeChanges<NodeType extends NodeBase = NodeBase>(
  changes: NodeChange<NodeType>[],
  nodes: NodeType[],
): NodeType[] {
  if (!changes.length) return nodes;

  const updatedNodes: NodeType[] = [];
  const changesById = new Map<string, NodeChange<NodeType>[]>();
  const addChanges: NodeAddChange<NodeType>[] = [];

  for (const change of changes) {
    if (change.type === 'add') {
      addChanges.push(change);
      continue;
    }
    const list = changesById.get(change.id);
    if (list) {
      list.push(change);
    } else {
      changesById.set(change.id, [change]);
    }
  }

  for (const node of nodes) {
    const itemChanges = changesById.get(node.id);
    if (!itemChanges) {
      updatedNodes.push(node);
      continue;
    }

    let current: NodeType | null = node;
    for (const change of itemChanges) {
      if (!current) break;
      switch (change.type) {
        case 'remove':
          current = null;
          break;
        case 'replace':
          current = change.item;
          break;
        case 'select':
          current = {...current, selected: change.selected};
          break;
        case 'position':
          current = {
            ...current,
            ...(change.position ? {position: change.position} : {}),
            ...(typeof change.dragging === 'boolean'
              ? {dragging: change.dragging}
              : {}),
          };
          break;
        case 'dimensions':
          current = {
            ...current,
            ...(change.dimensions
              ? {
                  measured: {
                    width: change.dimensions.width,
                    height: change.dimensions.height,
                  },
                  width: change.dimensions.width,
                  height: change.dimensions.height,
                }
              : {}),
            ...(typeof change.resizing === 'boolean'
              ? {resizing: change.resizing}
              : {}),
          };
          break;
      }
    }

    if (current) {
      updatedNodes.push(current);
    }
  }

  for (const addChange of addChanges) {
    if (
      typeof addChange.index === 'number' &&
      addChange.index >= 0 &&
      addChange.index <= updatedNodes.length
    ) {
      updatedNodes.splice(addChange.index, 0, addChange.item);
    } else {
      updatedNodes.push(addChange.item);
    }
  }

  return updatedNodes;
}

/**
 * Applies an ordered list of incremental EdgeChange objects to an edges array,
 * returning a new array without mutating unchanged edges.
 */
export function applyEdgeChanges<EdgeType extends EdgeBase = EdgeBase>(
  changes: EdgeChange<EdgeType>[],
  edges: EdgeType[],
): EdgeType[] {
  if (!changes.length) return edges;

  const updatedEdges: EdgeType[] = [];
  const changesById = new Map<string, EdgeChange<EdgeType>[]>();
  const addChanges: EdgeAddChange<EdgeType>[] = [];

  for (const change of changes) {
    if (change.type === 'add') {
      addChanges.push(change);
      continue;
    }
    const list = changesById.get(change.id);
    if (list) {
      list.push(change);
    } else {
      changesById.set(change.id, [change]);
    }
  }

  for (const edge of edges) {
    const itemChanges = changesById.get(edge.id);
    if (!itemChanges) {
      updatedEdges.push(edge);
      continue;
    }

    let current: EdgeType | null = edge;
    for (const change of itemChanges) {
      if (!current) break;
      switch (change.type) {
        case 'remove':
          current = null;
          break;
        case 'replace':
          current = change.item;
          break;
        case 'select':
          current = {...current, selected: change.selected};
          break;
      }
    }

    if (current) {
      updatedEdges.push(current);
    }
  }

  for (const addChange of addChanges) {
    if (
      typeof addChange.index === 'number' &&
      addChange.index >= 0 &&
      addChange.index <= updatedEdges.length
    ) {
      updatedEdges.splice(addChange.index, 0, addChange.item);
    } else {
      updatedEdges.push(addChange.item);
    }
  }

  return updatedEdges;
}

/**
 * Adds a new edge to an array of edges if an identical connection does not already exist.
 */
export function addEdge<EdgeType extends EdgeBase = EdgeBase>(
  edgeParams: EdgeType | Connection,
  edges: EdgeType[],
  options?: AddEdgeOptions,
): EdgeType[] {
  return addEdgeSystem(edgeParams, edges, options);
}

/**
 * Updates an existing edge in an edges array with a new connection while preserving
 * non-endpoint edge properties.
 */
export function reconnectEdge<EdgeType extends EdgeBase = EdgeBase>(
  oldEdge: EdgeType,
  newConnection: Connection,
  edges: EdgeType[],
  options: ReconnectEdgeOptions = {shouldReplaceId: true},
): EdgeType[] {
  return reconnectEdgeSystem(oldEdge, newConnection, edges, options);
}
