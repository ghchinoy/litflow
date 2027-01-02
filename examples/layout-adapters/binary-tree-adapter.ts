/**
 * Deterministic complete binary-tree LayoutAdapter using implicit array
 * indexing (leaves at even indices 2i, inner nodes at odd indices 2j + 1).
 *
 * Inspired by the BeeKEM binary tree diagrams from Ink & Switch's Keyhive
 * project (https://github.com/inkandswitch/keyhive/blob/main/beekem/README.md).
 */
import type {LayoutAdapter} from '../../src/index.ts';

interface BinaryTreeNodeData {
  label?: string;
  treeIndex?: number;
  slotState?: 'leaf' | 'inner' | 'blank' | 'conflict';
}

/**
 * Returns the 0-based level (height above leaves) of an implicit in-order
 * binary tree index:
 *   - even indices (0, 2, 4, 6, ...) -> level 0 (leaves)
 *   - 1, 5, 9, ...                   -> level 1
 *   - 3, 11, ...                     -> level 2
 *   - 7, ...                         -> level 3
 */
function treeLevel(index: number): number {
  let level = 0;
  let k = index;
  while ((k & 1) === 1) {
    level++;
    k >>= 1;
  }
  return level;
}

export const binaryTreeAdapter: LayoutAdapter = (nodes, _edges, options) => {
  const {direction, padding} = options;

  let maxLevel = 0;
  let maxWidth = 140;
  let maxHeight = 52;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const data = (node.data || {}) as BinaryTreeNodeData;
    const idx = typeof data.treeIndex === 'number' ? data.treeIndex : i;
    maxLevel = Math.max(maxLevel, treeLevel(idx));
    maxWidth = Math.max(maxWidth, node.measured?.width || 140);
    maxHeight = Math.max(maxHeight, node.measured?.height || 52);
  }

  const isHorizontal = direction === 'LR';
  const slotStep = isHorizontal
    ? maxHeight + Math.max(padding * 0.7, 24)
    : maxWidth * 0.72 + Math.max(padding * 0.7, 24);
  const levelStep = isHorizontal
    ? maxWidth + Math.max(padding * 1.8, 72)
    : maxHeight + Math.max(padding * 1.6, 68);

  return {
    nodes: nodes.map((node, i) => {
      const data = (node.data || {}) as BinaryTreeNodeData;
      const idx = typeof data.treeIndex === 'number' ? data.treeIndex : i;
      const level = treeLevel(idx);
      const depthFromRoot = maxLevel - level;
      const width = node.measured?.width || 140;
      const height = node.measured?.height || 52;

      if (isHorizontal) {
        return {
          id: node.id,
          position: {
            x: depthFromRoot * levelStep,
            y: idx * slotStep + (maxHeight - height) / 2,
          },
        };
      }

      return {
        id: node.id,
        position: {
          x: idx * slotStep + (maxWidth - width) / 2,
          y: depthFromRoot * levelStep,
        },
      };
    }),
  };
};
