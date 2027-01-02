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

type ChangeableItem = {
  id: string;
  selected?: boolean;
};

type RemoveChange = {
  id: string;
  type: 'remove';
};

type ReplaceChange<Item extends ChangeableItem> = {
  id: string;
  type: 'replace';
  item: Item;
};

type SelectChange = {
  id: string;
  type: 'select';
  selected: boolean;
};

type AddChange<Item extends ChangeableItem> = {
  type: 'add';
  item: Item;
  index?: number;
};

type CommonItemChange<Item extends ChangeableItem> =
  RemoveChange | ReplaceChange<Item> | SelectChange;

type CommonChange<Item extends ChangeableItem> =
  CommonItemChange<Item> | AddChange<Item>;

function applyChanges<
  Item extends ChangeableItem,
  ExtraChange extends {id: string; type: string} = never,
>(
  changes: (CommonChange<Item> | ExtraChange)[],
  items: Item[],
  applyCustomChange?: (current: Item, change: ExtraChange) => Item,
): Item[] {
  if (!changes.length) return items;

  const updatedItems: Item[] = [];
  const changesById = new Map<
    string,
    (CommonItemChange<Item> | ExtraChange)[]
  >();
  const addChanges: AddChange<Item>[] = [];

  for (const change of changes) {
    if (change.type === 'add') {
      addChanges.push(change as AddChange<Item>);
      continue;
    }
    const itemChange = change as CommonItemChange<Item> | ExtraChange;
    const list = changesById.get(itemChange.id);
    if (list) {
      list.push(itemChange);
    } else {
      changesById.set(itemChange.id, [itemChange]);
    }
  }

  for (const item of items) {
    const itemChanges = changesById.get(item.id);
    if (!itemChanges) {
      updatedItems.push(item);
      continue;
    }

    let current: Item | null = item;
    for (const change of itemChanges) {
      if (!current) break;
      switch (change.type) {
        case 'remove':
          current = null;
          break;
        case 'replace':
          current = (change as ReplaceChange<Item>).item;
          break;
        case 'select':
          current = {...current, selected: (change as SelectChange).selected};
          break;
        default:
          if (applyCustomChange) {
            current = applyCustomChange(current, change as ExtraChange);
          }
          break;
      }
    }

    if (current) {
      updatedItems.push(current);
    }
  }

  for (const addChange of addChanges) {
    if (
      typeof addChange.index === 'number' &&
      addChange.index >= 0 &&
      addChange.index <= updatedItems.length
    ) {
      updatedItems.splice(addChange.index, 0, addChange.item);
    } else {
      updatedItems.push(addChange.item);
    }
  }

  return updatedItems;
}

/**
 * Applies an ordered list of incremental NodeChange objects to a nodes array,
 * returning a new array without mutating existing node references unnecessarily.
 */
export function applyNodeChanges<NodeType extends NodeBase = NodeBase>(
  changes: NodeChange<NodeType>[],
  nodes: NodeType[],
): NodeType[] {
  return applyChanges<NodeType, NodePositionChange | NodeDimensionChange>(
    changes,
    nodes,
    (current, change) => {
      switch (change.type) {
        case 'position':
          return {
            ...current,
            ...(change.position ? {position: change.position} : {}),
            ...(typeof change.dragging === 'boolean'
              ? {dragging: change.dragging}
              : {}),
          };
        case 'dimensions':
          return {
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
      }
    },
  );
}

/**
 * Applies an ordered list of incremental EdgeChange objects to an edges array,
 * returning a new array without mutating unchanged edges.
 */
export function applyEdgeChanges<EdgeType extends EdgeBase = EdgeBase>(
  changes: EdgeChange<EdgeType>[],
  edges: EdgeType[],
): EdgeType[] {
  return applyChanges(changes, edges);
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
