import {
  ALLOWED_EDGE_STYLE_PROPS,
  ALLOWED_EDGE_STYLE_PROP_LIST,
  ALLOWED_NODE_STYLE_PROPS,
  ALLOWED_NODE_STYLE_PROP_LIST,
  BUILT_IN_EDGE_TYPES,
  BUILT_IN_EDGE_TYPE_LIST,
  BUILT_IN_MARKER_TYPES,
  BUILT_IN_MARKER_TYPE_LIST,
  CUSTOM_ELEMENT_TAG_RE,
  DEFAULT_NODE_TYPES,
  NODE_ORIENTATIONS,
  NODE_POSITIONS,
  SAFE_CLASS_TOKEN_RE,
  UNSAFE_PROP_KEYS,
  isSafeCssValue,
} from './flow-contract';

export * from './flow-contract';
export {
  JSON_SCHEMA_DRAFT_2020_12,
  SCHEMA_BASE_URI,
  generateFlowSchemas,
  validateJsonSchemaDraft202012,
  type GeneratedFlowSchemas,
  type JsonSchemaDocument,
} from './schema-generator';

export type ValidationSeverity = 'error' | 'warning';

export type FlowValidationCode =
  | 'FLOW_INVALID_TYPE'
  | 'FLOW_MISSING_NODES'
  | 'FLOW_INVALID_NODES'
  | 'FLOW_MISSING_EDGES'
  | 'FLOW_INVALID_EDGES'
  | 'FLOW_MISSING_VIEWPORT'
  | 'FLOW_INVALID_VIEWPORT'
  | 'VIEWPORT_INVALID_COORDINATE'
  | 'VIEWPORT_INVALID_ZOOM'
  | 'NODE_TYPE_UNSAFE_KEY'
  | 'NODE_TYPE_INVALID_TAG'
  | 'EDGE_TYPE_UNSAFE_KEY'
  | 'EDGE_TYPE_INVALID_TAG'
  | 'NODE_INVALID_TYPE'
  | 'NODE_INVALID_ID'
  | 'NODE_DUPLICATE_ID'
  | 'NODE_INVALID_POSITION'
  | 'NODE_INVALID_DATA'
  | 'NODE_UNSAFE_TYPE'
  | 'NODE_UNKNOWN_TYPE'
  | 'NODE_INVALID_TAG'
  | 'NODE_INVALID_DIMENSION'
  | 'NODE_INVALID_FIELD'
  | 'NODE_INVALID_CLASS_NAME'
  | 'NODE_INVALID_STYLE'
  | 'NODE_DISALLOWED_STYLE_PROP'
  | 'NODE_UNSAFE_CSS_VALUE'
  | 'NODE_INVALID_STYLE_VALUE'
  | 'NODE_INVALID_HANDLES'
  | 'NODE_INVALID_PARENT_ID'
  | 'NODE_MISSING_PARENT'
  | 'NODE_CYCLIC_PARENT'
  | 'EDGE_INVALID_TYPE'
  | 'EDGE_INVALID_ID'
  | 'EDGE_DUPLICATE_ID'
  | 'EDGE_INVALID_SOURCE'
  | 'EDGE_INVALID_TARGET'
  | 'EDGE_MISSING_SOURCE'
  | 'EDGE_MISSING_TARGET'
  | 'EDGE_UNSAFE_TYPE'
  | 'EDGE_UNKNOWN_TYPE'
  | 'EDGE_INVALID_TAG'
  | 'EDGE_INVALID_STYLE'
  | 'EDGE_DISALLOWED_STYLE_PROP'
  | 'EDGE_UNSAFE_CSS_VALUE'
  | 'EDGE_INVALID_STYLE_VALUE'
  | 'EDGE_INVALID_CLASS_NAME'
  | 'EDGE_INVALID_MARKER'
  | 'EDGE_UNKNOWN_MARKER_TYPE'
  | 'EDGE_UNSAFE_MARKER_COLOR'
  | 'EDGE_INVALID_LABEL_TAG'
  | 'EDGE_UNSAFE_LABEL_PROP'
  | 'EDGE_INVALID_HANDLE_ID'
  | 'EDGE_MISSING_SOURCE_HANDLE'
  | 'EDGE_MISSING_TARGET_HANDLE'
  | 'EDGE_INVALID_FIELD';

export interface FlowValidationDiagnostic {
  code: FlowValidationCode;
  /** RFC 6901 JSON Pointer path to the offending field (e.g. "/edges/0/target"). */
  path: string;
  severity: ValidationSeverity;
  message: string;
  hint?: string;
}

export interface FlowValidationResult {
  valid: boolean;
  errors: FlowValidationDiagnostic[];
  warnings: FlowValidationDiagnostic[];
}

export interface NodeHandleSpec {
  id?: string | null;
  type: 'source' | 'target';
  position?: 'top' | 'right' | 'bottom' | 'left';
}

export interface ValidateFlowOptions {
  /**
   * Additional custom node type mappings (`typeName -> custom-element-tag`)
   * merged with `DEFAULT_NODE_TYPES`.
   */
  nodeTypes?: Record<string, string>;
  /**
   * Additional allowed edge type names (array of type names or a `Record` like
   * `flow.edgeTypes`).
   */
  edgeTypes?: readonly string[] | Record<string, unknown>;
  /**
   * Optional per-node handle definitions (`nodeId -> handle specs or IDs`)
   * checked in addition to `node.handles`.
   */
  handles?: Record<string, readonly (string | NodeHandleSpec)[]>;
  /**
   * When true, missing top-level `nodes`, `edges`, or `viewport` keys are
   * allowed (useful for `fromObject()` partial snapshots). Defaults to false.
   */
  partial?: boolean;
  /**
   * When true, warnings also cause `result.valid` to be `false`.
   */
  strict?: boolean;
}

const POSITION_SET: ReadonlySet<string> = new Set(NODE_POSITIONS);
const ORIENTATION_SET: ReadonlySet<string> = new Set(NODE_ORIENTATIONS);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function escapePointer(segment: string | number): string {
  return String(segment).replace(/~/g, '~0').replace(/\//g, '~1');
}

function joinPointer(...segments: (string | number)[]): string {
  if (segments.length === 0) return '';
  return `/${segments.map(escapePointer).join('/')}`;
}

function hasInvalidClassTokens(className: string): string[] {
  return className
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !SAFE_CLASS_TOKEN_RE.test(token));
}

interface HandleLookup {
  any: Set<string>;
  source: Set<string>;
  target: Set<string>;
}

function addHandleEntries(
  lookup: HandleLookup,
  entries: readonly (string | NodeHandleSpec)[],
): void {
  for (const entry of entries) {
    if (typeof entry === 'string') {
      lookup.any.add(entry);
      lookup.source.add(entry);
      lookup.target.add(entry);
    } else if (isPlainObject(entry) && typeof entry.id === 'string') {
      lookup.any.add(entry.id);
      if (entry.type === 'source') {
        lookup.source.add(entry.id);
      } else if (entry.type === 'target') {
        lookup.target.add(entry.id);
      }
    }
  }
}

/**
 * Validates a LitFlow graph snapshot (`{ nodes, edges, viewport }`) offline
 * without requiring a browser or DOM runtime.
 */
export function validateFlow(
  input: unknown,
  options: ValidateFlowOptions = {},
): FlowValidationResult {
  const errors: FlowValidationDiagnostic[] = [];
  const warnings: FlowValidationDiagnostic[] = [];

  const addDiagnostic = (
    severity: ValidationSeverity,
    code: FlowValidationCode,
    path: string,
    message: string,
    hint?: string,
  ): void => {
    const diagnostic: FlowValidationDiagnostic = hint
      ? {code, path, severity, message, hint}
      : {code, path, severity, message};
    if (severity === 'error') {
      errors.push(diagnostic);
    } else {
      warnings.push(diagnostic);
    }
  };

  // Validate caller-supplied nodeTypes / edgeTypes registries
  const effectiveNodeTypes: Record<string, string> = Object.assign(
    Object.create(null) as Record<string, string>,
    DEFAULT_NODE_TYPES,
  );
  if (options.nodeTypes) {
    for (const [key, tag] of Object.entries(options.nodeTypes)) {
      if (UNSAFE_PROP_KEYS.has(key)) {
        addDiagnostic(
          'error',
          'NODE_TYPE_UNSAFE_KEY',
          '',
          `nodeTypes contains unsafe key "${key}".`,
          'Avoid prototype property names (__proto__, constructor, prototype).',
        );
        continue;
      }
      if (typeof tag !== 'string' || !CUSTOM_ELEMENT_TAG_RE.test(tag)) {
        addDiagnostic(
          'error',
          'NODE_TYPE_INVALID_TAG',
          '',
          `nodeTypes["${key}"] maps to invalid custom element tag "${String(tag)}".`,
          'Use a lowercase custom element tag containing a hyphen (e.g. "my-custom-node").',
        );
      }
      effectiveNodeTypes[key] = tag;
    }
  }

  const effectiveEdgeTypes = new Set<string>(BUILT_IN_EDGE_TYPES);
  const customEdgeTagMap = new Map<string, string>();
  if (Array.isArray(options.edgeTypes)) {
    for (const key of options.edgeTypes) {
      if (UNSAFE_PROP_KEYS.has(key)) {
        addDiagnostic(
          'error',
          'EDGE_TYPE_UNSAFE_KEY',
          '',
          `edgeTypes contains unsafe key "${key}".`,
          'Avoid prototype property names (__proto__, constructor, prototype).',
        );
        continue;
      }
      effectiveEdgeTypes.add(key);
    }
  } else if (isPlainObject(options.edgeTypes)) {
    for (const [key, entry] of Object.entries(options.edgeTypes)) {
      if (UNSAFE_PROP_KEYS.has(key)) {
        addDiagnostic(
          'error',
          'EDGE_TYPE_UNSAFE_KEY',
          '',
          `edgeTypes contains unsafe key "${key}".`,
          'Avoid prototype property names (__proto__, constructor, prototype).',
        );
        continue;
      }
      effectiveEdgeTypes.add(key);
      if (typeof entry === 'string') {
        customEdgeTagMap.set(key, entry);
        if (!CUSTOM_ELEMENT_TAG_RE.test(entry)) {
          addDiagnostic(
            'error',
            'EDGE_TYPE_INVALID_TAG',
            '',
            `edgeTypes["${key}"] maps to invalid custom element tag "${entry}".`,
            'Use a lowercase custom element tag containing a hyphen (e.g. "my-custom-edge").',
          );
        }
      }
    }
  }

  if (!isPlainObject(input)) {
    addDiagnostic(
      'error',
      'FLOW_INVALID_TYPE',
      '',
      'Flow snapshot must be a JSON object with "nodes", "edges", and "viewport" fields.',
      'Provide an object matching { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } }.',
    );
    return {
      valid: false,
      errors,
      warnings,
    };
  }

  const partial = options.partial === true;

  // Validate top-level presence & container types
  let nodes: unknown[] | undefined;
  if (input.nodes === undefined) {
    if (!partial) {
      addDiagnostic(
        'error',
        'FLOW_MISSING_NODES',
        '/nodes',
        'Missing required "nodes" array.',
        'Add a "nodes": [] array to the flow object.',
      );
    }
  } else if (!Array.isArray(input.nodes)) {
    addDiagnostic(
      'error',
      'FLOW_INVALID_NODES',
      '/nodes',
      '"nodes" must be an array.',
      'Replace "nodes" with an array of node objects.',
    );
  } else {
    nodes = input.nodes;
  }

  let edges: unknown[] | undefined;
  if (input.edges === undefined) {
    if (!partial) {
      addDiagnostic(
        'error',
        'FLOW_MISSING_EDGES',
        '/edges',
        'Missing required "edges" array.',
        'Add an "edges": [] array to the flow object.',
      );
    }
  } else if (!Array.isArray(input.edges)) {
    addDiagnostic(
      'error',
      'FLOW_INVALID_EDGES',
      '/edges',
      '"edges" must be an array.',
      'Replace "edges" with an array of edge objects.',
    );
  } else {
    edges = input.edges;
  }

  let viewport: Record<string, unknown> | undefined;
  if (input.viewport === undefined) {
    if (!partial) {
      addDiagnostic(
        'error',
        'FLOW_MISSING_VIEWPORT',
        '/viewport',
        'Missing required "viewport" object.',
        'Add "viewport": { "x": 0, "y": 0, "zoom": 1 } to the flow object.',
      );
    }
  } else if (!isPlainObject(input.viewport)) {
    addDiagnostic(
      'error',
      'FLOW_INVALID_VIEWPORT',
      '/viewport',
      '"viewport" must be an object with numeric "x", "y", and "zoom" fields.',
      'Provide { "x": 0, "y": 0, "zoom": 1 }.',
    );
  } else {
    viewport = input.viewport;
  }

  // Track node metadata for semantic validation
  const nodeIds = new Set<string>();
  const nodeIndexById = new Map<string, number>();
  const parentById = new Map<string, {parentId: string; index: number}>();
  const handleLookupByNodeId = new Map<string, HandleLookup>();

  if (options.handles) {
    for (const [nodeId, entries] of Object.entries(options.handles)) {
      if (Array.isArray(entries)) {
        const lookup: HandleLookup = {
          any: new Set(),
          source: new Set(),
          target: new Set(),
        };
        addHandleEntries(lookup, entries);
        handleLookupByNodeId.set(nodeId, lookup);
      }
    }
  }

  // 1. Validate nodes
  if (nodes) {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const basePath = joinPointer('nodes', i);
      if (!isPlainObject(node)) {
        addDiagnostic(
          'error',
          'NODE_INVALID_TYPE',
          basePath,
          `Node at index ${i} must be an object.`,
          'Provide an object with "id", "position", and "data" fields.',
        );
        continue;
      }

      // id
      let nodeId: string | undefined;
      if (typeof node.id !== 'string' || node.id.length === 0) {
        addDiagnostic(
          'error',
          'NODE_INVALID_ID',
          joinPointer('nodes', i, 'id'),
          `Node at index ${i} must have a non-empty string "id".`,
          'Set a unique string identifier such as "node-1".',
        );
      } else {
        nodeId = node.id;
        if (nodeIds.has(nodeId)) {
          addDiagnostic(
            'error',
            'NODE_DUPLICATE_ID',
            joinPointer('nodes', i, 'id'),
            `Duplicate node id "${nodeId}" (first declared at /nodes/${nodeIndexById.get(nodeId)}).`,
            'Ensure every node in "nodes" has a unique "id".',
          );
        } else {
          nodeIds.add(nodeId);
          nodeIndexById.set(nodeId, i);
        }
      }

      // position
      if (!isPlainObject(node.position)) {
        addDiagnostic(
          'error',
          'NODE_INVALID_POSITION',
          joinPointer('nodes', i, 'position'),
          `Node "${nodeId ?? i}" must have a "position" object with finite numeric "x" and "y".`,
          'Set "position": { "x": 0, "y": 0 }.',
        );
      } else {
        if (!isFiniteNumber(node.position.x)) {
          addDiagnostic(
            'error',
            'NODE_INVALID_POSITION',
            joinPointer('nodes', i, 'position', 'x'),
            `Node "${nodeId ?? i}" position.x must be a finite number.`,
            'Use a finite numeric coordinate (not NaN or Infinity).',
          );
        }
        if (!isFiniteNumber(node.position.y)) {
          addDiagnostic(
            'error',
            'NODE_INVALID_POSITION',
            joinPointer('nodes', i, 'position', 'y'),
            `Node "${nodeId ?? i}" position.y must be a finite number.`,
            'Use a finite numeric coordinate (not NaN or Infinity).',
          );
        }
      }

      // data
      if (!isPlainObject(node.data)) {
        addDiagnostic(
          'error',
          'NODE_INVALID_DATA',
          joinPointer('nodes', i, 'data'),
          `Node "${nodeId ?? i}" must have a plain object "data" field.`,
          'Set "data": {} or provide a data object (e.g. { "label": "Node" }).',
        );
      }

      // type
      if (node.type !== undefined) {
        if (typeof node.type !== 'string' || node.type.length === 0) {
          addDiagnostic(
            'error',
            'NODE_UNKNOWN_TYPE',
            joinPointer('nodes', i, 'type'),
            `Node "${nodeId ?? i}" has invalid "type" (must be a non-empty string).`,
            `Use a built-in type (${Object.keys(DEFAULT_NODE_TYPES).join(', ')}) or register a custom type in options.nodeTypes.`,
          );
        } else if (UNSAFE_PROP_KEYS.has(node.type)) {
          addDiagnostic(
            'error',
            'NODE_UNSAFE_TYPE',
            joinPointer('nodes', i, 'type'),
            `Node "${nodeId ?? i}" uses unsafe type name "${node.type}".`,
            'Avoid prototype property names (__proto__, constructor, prototype).',
          );
        } else if (!Object.hasOwn(effectiveNodeTypes, node.type)) {
          addDiagnostic(
            'error',
            'NODE_UNKNOWN_TYPE',
            joinPointer('nodes', i, 'type'),
            `Node "${nodeId ?? i}" references unknown node type "${node.type}".`,
            `Use one of [${Object.keys(effectiveNodeTypes).join(', ')}] or register "${node.type}" in options.nodeTypes.`,
          );
        } else {
          const mappedTag = effectiveNodeTypes[node.type];
          if (
            typeof mappedTag !== 'string' ||
            !CUSTOM_ELEMENT_TAG_RE.test(mappedTag)
          ) {
            addDiagnostic(
              'error',
              'NODE_INVALID_TAG',
              joinPointer('nodes', i, 'type'),
              `Node "${nodeId ?? i}" type "${node.type}" maps to invalid custom element tag "${String(mappedTag)}".`,
              'Map node types to lowercase custom element tags containing a hyphen (e.g. "my-node").',
            );
          }
        }
      }

      // numeric dimensions & zIndex
      for (const dimKey of [
        'width',
        'height',
        'initialWidth',
        'initialHeight',
      ] as const) {
        if (node[dimKey] !== undefined) {
          if (!isFiniteNumber(node[dimKey]) || node[dimKey] < 0) {
            addDiagnostic(
              'error',
              'NODE_INVALID_DIMENSION',
              joinPointer('nodes', i, dimKey),
              `Node "${nodeId ?? i}" "${dimKey}" must be a non-negative finite number.`,
            );
          }
        }
      }
      if (node.zIndex !== undefined && !isFiniteNumber(node.zIndex)) {
        addDiagnostic(
          'error',
          'NODE_INVALID_FIELD',
          joinPointer('nodes', i, 'zIndex'),
          `Node "${nodeId ?? i}" "zIndex" must be a finite number.`,
        );
      }

      // boolean fields
      for (const boolKey of [
        'collapsed',
        'expandParent',
        'resizable',
        'hidden',
        'selected',
        'dragging',
        'draggable',
        'selectable',
        'connectable',
        'deletable',
        'resizing',
      ] as const) {
        if (node[boolKey] !== undefined && typeof node[boolKey] !== 'boolean') {
          addDiagnostic(
            'error',
            'NODE_INVALID_FIELD',
            joinPointer('nodes', i, boolKey),
            `Node "${nodeId ?? i}" "${boolKey}" must be a boolean.`,
          );
        }
      }

      // collapsedSize
      if (node.collapsedSize !== undefined) {
        if (
          !isPlainObject(node.collapsedSize) ||
          !isFiniteNumber(node.collapsedSize.width) ||
          node.collapsedSize.width < 0 ||
          !isFiniteNumber(node.collapsedSize.height) ||
          node.collapsedSize.height < 0
        ) {
          addDiagnostic(
            'error',
            'NODE_INVALID_FIELD',
            joinPointer('nodes', i, 'collapsedSize'),
            `Node "${nodeId ?? i}" "collapsedSize" must be an object with non-negative finite "width" and "height".`,
          );
        }
      }

      // parentPadding
      if (node.parentPadding !== undefined) {
        if (typeof node.parentPadding === 'number') {
          if (!Number.isFinite(node.parentPadding) || node.parentPadding < 0) {
            addDiagnostic(
              'error',
              'NODE_INVALID_FIELD',
              joinPointer('nodes', i, 'parentPadding'),
              `Node "${nodeId ?? i}" "parentPadding" must be a non-negative finite number.`,
            );
          }
        } else if (isPlainObject(node.parentPadding)) {
          for (const side of ['top', 'right', 'bottom', 'left'] as const) {
            const sideVal = node.parentPadding[side];
            if (
              sideVal !== undefined &&
              (!isFiniteNumber(sideVal) || sideVal < 0)
            ) {
              addDiagnostic(
                'error',
                'NODE_INVALID_FIELD',
                joinPointer('nodes', i, 'parentPadding', side),
                `Node "${nodeId ?? i}" parentPadding.${side} must be a non-negative finite number.`,
              );
            }
          }
        } else {
          addDiagnostic(
            'error',
            'NODE_INVALID_FIELD',
            joinPointer('nodes', i, 'parentPadding'),
            `Node "${nodeId ?? i}" "parentPadding" must be a number or { top?, right?, bottom?, left? } object.`,
          );
        }
      }

      // orientation
      if (
        node.orientation !== undefined &&
        (typeof node.orientation !== 'string' ||
          !ORIENTATION_SET.has(node.orientation))
      ) {
        addDiagnostic(
          'error',
          'NODE_INVALID_FIELD',
          joinPointer('nodes', i, 'orientation'),
          `Node "${nodeId ?? i}" "orientation" must be "vertical" or "horizontal".`,
        );
      }

      // sourcePosition / targetPosition
      for (const posKey of ['sourcePosition', 'targetPosition'] as const) {
        if (
          node[posKey] !== undefined &&
          (typeof node[posKey] !== 'string' || !POSITION_SET.has(node[posKey]))
        ) {
          addDiagnostic(
            'error',
            'NODE_INVALID_FIELD',
            joinPointer('nodes', i, posKey),
            `Node "${nodeId ?? i}" "${posKey}" must be one of: ${NODE_POSITIONS.join(', ')}.`,
          );
        }
      }

      // className
      if (node.className !== undefined) {
        if (typeof node.className !== 'string') {
          addDiagnostic(
            'error',
            'NODE_INVALID_CLASS_NAME',
            joinPointer('nodes', i, 'className'),
            `Node "${nodeId ?? i}" "className" must be a string.`,
          );
        } else {
          const invalidTokens = hasInvalidClassTokens(node.className);
          if (invalidTokens.length > 0) {
            addDiagnostic(
              'error',
              'NODE_INVALID_CLASS_NAME',
              joinPointer('nodes', i, 'className'),
              `Node "${nodeId ?? i}" "className" contains invalid CSS class token(s): ${invalidTokens.join(', ')}.`,
              `Class tokens must match ${SAFE_CLASS_TOKEN_RE.toString()}.`,
            );
          }
        }
      }

      // style
      if (node.style !== undefined) {
        if (!isPlainObject(node.style)) {
          addDiagnostic(
            'error',
            'NODE_INVALID_STYLE',
            joinPointer('nodes', i, 'style'),
            `Node "${nodeId ?? i}" "style" must be a plain object.`,
          );
        } else {
          for (const [k, v] of Object.entries(node.style)) {
            if (v === undefined) continue;
            const stylePath = joinPointer('nodes', i, 'style', k);
            if (UNSAFE_PROP_KEYS.has(k) || !ALLOWED_NODE_STYLE_PROPS.has(k)) {
              addDiagnostic(
                'error',
                'NODE_DISALLOWED_STYLE_PROP',
                stylePath,
                `Node "${nodeId ?? i}" style property "${k}" is not allowed and would be dropped at render time.`,
                `Allowed node style properties: ${ALLOWED_NODE_STYLE_PROP_LIST.join(', ')}.`,
              );
              continue;
            }
            if (typeof v === 'number') {
              if (!Number.isFinite(v)) {
                addDiagnostic(
                  'error',
                  'NODE_INVALID_STYLE_VALUE',
                  stylePath,
                  `Node "${nodeId ?? i}" style.${k} must be a finite number.`,
                );
              }
            } else if (typeof v === 'string') {
              if (!isSafeCssValue(v)) {
                addDiagnostic(
                  'error',
                  'NODE_UNSAFE_CSS_VALUE',
                  stylePath,
                  `Node "${nodeId ?? i}" style.${k} contains an unsafe CSS value.`,
                  'Remove url(), expression(), @import, comments, control characters, or delimiters (; { } < > \\).',
                );
              }
            } else {
              addDiagnostic(
                'error',
                'NODE_INVALID_STYLE_VALUE',
                stylePath,
                `Node "${nodeId ?? i}" style.${k} must be a string or finite number.`,
              );
            }
          }
        }
      }

      // handles
      if (node.handles !== undefined) {
        if (!Array.isArray(node.handles)) {
          addDiagnostic(
            'error',
            'NODE_INVALID_HANDLES',
            joinPointer('nodes', i, 'handles'),
            `Node "${nodeId ?? i}" "handles" must be an array.`,
          );
        } else {
          const validHandleSpecs: NodeHandleSpec[] = [];
          for (let h = 0; h < node.handles.length; h++) {
            const handle = node.handles[h];
            const handlePath = joinPointer('nodes', i, 'handles', h);
            if (!isPlainObject(handle)) {
              addDiagnostic(
                'error',
                'NODE_INVALID_HANDLES',
                handlePath,
                `Handle at index ${h} on node "${nodeId ?? i}" must be an object.`,
              );
              continue;
            }
            if (handle.type !== 'source' && handle.type !== 'target') {
              addDiagnostic(
                'error',
                'NODE_INVALID_HANDLES',
                joinPointer('nodes', i, 'handles', h, 'type'),
                `Handle at index ${h} on node "${nodeId ?? i}" must have "type" equal to "source" or "target".`,
              );
            }
            if (
              handle.id !== undefined &&
              handle.id !== null &&
              typeof handle.id !== 'string'
            ) {
              addDiagnostic(
                'error',
                'NODE_INVALID_HANDLES',
                joinPointer('nodes', i, 'handles', h, 'id'),
                `Handle at index ${h} on node "${nodeId ?? i}" "id" must be a string or null.`,
              );
            }
            if (
              handle.position !== undefined &&
              (typeof handle.position !== 'string' ||
                !POSITION_SET.has(handle.position))
            ) {
              addDiagnostic(
                'error',
                'NODE_INVALID_HANDLES',
                joinPointer('nodes', i, 'handles', h, 'position'),
                `Handle at index ${h} on node "${nodeId ?? i}" "position" must be one of: ${NODE_POSITIONS.join(', ')}.`,
              );
            }
            if (handle.type === 'source' || handle.type === 'target') {
              validHandleSpecs.push({
                id:
                  typeof handle.id === 'string' || handle.id === null
                    ? handle.id
                    : undefined,
                type: handle.type,
              });
            }
          }
          if (nodeId) {
            let lookup = handleLookupByNodeId.get(nodeId);
            if (!lookup) {
              lookup = {any: new Set(), source: new Set(), target: new Set()};
              handleLookupByNodeId.set(nodeId, lookup);
            }
            addHandleEntries(lookup, validHandleSpecs);
          }
        }
      }

      // parentId
      if (node.parentId !== undefined) {
        if (typeof node.parentId !== 'string' || node.parentId.length === 0) {
          addDiagnostic(
            'error',
            'NODE_INVALID_PARENT_ID',
            joinPointer('nodes', i, 'parentId'),
            `Node "${nodeId ?? i}" "parentId" must be a non-empty string.`,
          );
        } else if (nodeId) {
          parentById.set(nodeId, {parentId: node.parentId, index: i});
        }
      }
    }

    // 2. Semantic node parentId checks (missing parents and cycles)
    for (const [nodeId, {parentId, index}] of parentById.entries()) {
      const parentPath = joinPointer('nodes', index, 'parentId');
      if (parentId === nodeId) {
        addDiagnostic(
          'error',
          'NODE_CYCLIC_PARENT',
          parentPath,
          `Node "${nodeId}" cannot reference itself as "parentId".`,
          'Remove "parentId" or point it to an existing ancestor group node.',
        );
        continue;
      }
      if (!nodeIds.has(parentId)) {
        addDiagnostic(
          'error',
          'NODE_MISSING_PARENT',
          parentPath,
          `Node "${nodeId}" references missing parentId "${parentId}".`,
          `Add a node with id "${parentId}" to "nodes" or remove "parentId".`,
        );
        continue;
      }

      // Cycle detection along ancestor chain
      const visited = new Set<string>([nodeId]);
      const chain: string[] = [nodeId];
      let current: string | undefined = parentId;
      while (current !== undefined) {
        chain.push(current);
        if (visited.has(current)) {
          addDiagnostic(
            'error',
            'NODE_CYCLIC_PARENT',
            parentPath,
            `Cyclic parentId chain detected for node "${nodeId}": ${chain.join(' -> ')}.`,
            'Break the cycle so parentId relationships form a directed acyclic tree.',
          );
          break;
        }
        visited.add(current);
        current = parentById.get(current)?.parentId;
      }
    }
  }

  // 3. Validate edges
  const edgeIds = new Set<string>();
  const edgeIndexById = new Map<string, number>();

  if (edges) {
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const basePath = joinPointer('edges', i);
      if (!isPlainObject(edge)) {
        addDiagnostic(
          'error',
          'EDGE_INVALID_TYPE',
          basePath,
          `Edge at index ${i} must be an object.`,
          'Provide an object with "id", "source", and "target" fields.',
        );
        continue;
      }

      // id
      let edgeId: string | undefined;
      if (typeof edge.id !== 'string' || edge.id.length === 0) {
        addDiagnostic(
          'error',
          'EDGE_INVALID_ID',
          joinPointer('edges', i, 'id'),
          `Edge at index ${i} must have a non-empty string "id".`,
          'Set a unique string identifier such as "e1-2".',
        );
      } else {
        edgeId = edge.id;
        if (edgeIds.has(edgeId)) {
          addDiagnostic(
            'error',
            'EDGE_DUPLICATE_ID',
            joinPointer('edges', i, 'id'),
            `Duplicate edge id "${edgeId}" (first declared at /edges/${edgeIndexById.get(edgeId)}).`,
            'Ensure every edge in "edges" has a unique "id".',
          );
        } else {
          edgeIds.add(edgeId);
          edgeIndexById.set(edgeId, i);
        }
      }

      // source
      let sourceId: string | undefined;
      if (typeof edge.source !== 'string' || edge.source.length === 0) {
        addDiagnostic(
          'error',
          'EDGE_INVALID_SOURCE',
          joinPointer('edges', i, 'source'),
          `Edge "${edgeId ?? i}" must have a non-empty string "source".`,
        );
      } else {
        sourceId = edge.source;
        if (nodes && !nodeIds.has(sourceId)) {
          addDiagnostic(
            'error',
            'EDGE_MISSING_SOURCE',
            joinPointer('edges', i, 'source'),
            `Edge "${edgeId ?? i}" references missing source node "${sourceId}".`,
            `Add a node with id "${sourceId}" to "nodes" or fix edge.source.`,
          );
        }
      }

      // target
      let targetId: string | undefined;
      if (typeof edge.target !== 'string' || edge.target.length === 0) {
        addDiagnostic(
          'error',
          'EDGE_INVALID_TARGET',
          joinPointer('edges', i, 'target'),
          `Edge "${edgeId ?? i}" must have a non-empty string "target".`,
        );
      } else {
        targetId = edge.target;
        if (nodes && !nodeIds.has(targetId)) {
          addDiagnostic(
            'error',
            'EDGE_MISSING_TARGET',
            joinPointer('edges', i, 'target'),
            `Edge "${edgeId ?? i}" references missing target node "${targetId}".`,
            `Add a node with id "${targetId}" to "nodes" or fix edge.target.`,
          );
        }
      }

      // sourceHandle / targetHandle
      if (edge.sourceHandle !== undefined && edge.sourceHandle !== null) {
        if (typeof edge.sourceHandle !== 'string') {
          addDiagnostic(
            'error',
            'EDGE_INVALID_HANDLE_ID',
            joinPointer('edges', i, 'sourceHandle'),
            `Edge "${edgeId ?? i}" "sourceHandle" must be a string or null.`,
          );
        } else if (sourceId && handleLookupByNodeId.has(sourceId)) {
          const lookup = handleLookupByNodeId.get(sourceId)!;
          if (!lookup.source.has(edge.sourceHandle)) {
            addDiagnostic(
              'error',
              'EDGE_MISSING_SOURCE_HANDLE',
              joinPointer('edges', i, 'sourceHandle'),
              `Edge "${edgeId ?? i}" references unknown sourceHandle "${edge.sourceHandle}" on node "${sourceId}".`,
              lookup.source.size > 0
                ? `Available source handles on "${sourceId}": ${[...lookup.source].join(', ')}.`
                : `Node "${sourceId}" declares no matching source handle IDs.`,
            );
          }
        }
      }

      if (edge.targetHandle !== undefined && edge.targetHandle !== null) {
        if (typeof edge.targetHandle !== 'string') {
          addDiagnostic(
            'error',
            'EDGE_INVALID_HANDLE_ID',
            joinPointer('edges', i, 'targetHandle'),
            `Edge "${edgeId ?? i}" "targetHandle" must be a string or null.`,
          );
        } else if (targetId && handleLookupByNodeId.has(targetId)) {
          const lookup = handleLookupByNodeId.get(targetId)!;
          if (!lookup.target.has(edge.targetHandle)) {
            addDiagnostic(
              'error',
              'EDGE_MISSING_TARGET_HANDLE',
              joinPointer('edges', i, 'targetHandle'),
              `Edge "${edgeId ?? i}" references unknown targetHandle "${edge.targetHandle}" on node "${targetId}".`,
              lookup.target.size > 0
                ? `Available target handles on "${targetId}": ${[...lookup.target].join(', ')}.`
                : `Node "${targetId}" declares no matching target handle IDs.`,
            );
          }
        }
      }

      // type
      if (edge.type !== undefined) {
        if (typeof edge.type !== 'string' || edge.type.length === 0) {
          addDiagnostic(
            'error',
            'EDGE_UNKNOWN_TYPE',
            joinPointer('edges', i, 'type'),
            `Edge "${edgeId ?? i}" has invalid "type" (must be a non-empty string).`,
            `Use one of [${BUILT_IN_EDGE_TYPE_LIST.join(', ')}] or register a custom type in options.edgeTypes.`,
          );
        } else if (UNSAFE_PROP_KEYS.has(edge.type)) {
          addDiagnostic(
            'error',
            'EDGE_UNSAFE_TYPE',
            joinPointer('edges', i, 'type'),
            `Edge "${edgeId ?? i}" uses unsafe type name "${edge.type}".`,
            'Avoid prototype property names (__proto__, constructor, prototype).',
          );
        } else if (!effectiveEdgeTypes.has(edge.type)) {
          addDiagnostic(
            'error',
            'EDGE_UNKNOWN_TYPE',
            joinPointer('edges', i, 'type'),
            `Edge "${edgeId ?? i}" references unknown edge type "${edge.type}".`,
            `Use one of [${[...effectiveEdgeTypes].join(', ')}] or pass "${edge.type}" in options.edgeTypes.`,
          );
        } else if (customEdgeTagMap.has(edge.type)) {
          const tag = customEdgeTagMap.get(edge.type)!;
          if (!CUSTOM_ELEMENT_TAG_RE.test(tag)) {
            addDiagnostic(
              'error',
              'EDGE_INVALID_TAG',
              joinPointer('edges', i, 'type'),
              `Edge "${edgeId ?? i}" type "${edge.type}" maps to invalid custom element tag "${tag}".`,
              'Map custom edge types to lowercase custom element tags containing a hyphen.',
            );
          }
        }
      }

      // style
      if (edge.style !== undefined) {
        if (!isPlainObject(edge.style)) {
          addDiagnostic(
            'error',
            'EDGE_INVALID_STYLE',
            joinPointer('edges', i, 'style'),
            `Edge "${edgeId ?? i}" "style" must be a plain object.`,
          );
        } else {
          for (const [k, v] of Object.entries(edge.style)) {
            if (v === undefined) continue;
            const stylePath = joinPointer('edges', i, 'style', k);
            if (UNSAFE_PROP_KEYS.has(k) || !ALLOWED_EDGE_STYLE_PROPS.has(k)) {
              addDiagnostic(
                'error',
                'EDGE_DISALLOWED_STYLE_PROP',
                stylePath,
                `Edge "${edgeId ?? i}" style property "${k}" is not allowed and would be dropped at render time.`,
                `Allowed edge style properties: ${ALLOWED_EDGE_STYLE_PROP_LIST.join(', ')}.`,
              );
              continue;
            }
            if (typeof v === 'number') {
              if (!Number.isFinite(v)) {
                addDiagnostic(
                  'error',
                  'EDGE_INVALID_STYLE_VALUE',
                  stylePath,
                  `Edge "${edgeId ?? i}" style.${k} must be a finite number.`,
                );
              }
            } else if (typeof v === 'string') {
              if (!isSafeCssValue(v)) {
                addDiagnostic(
                  'error',
                  'EDGE_UNSAFE_CSS_VALUE',
                  stylePath,
                  `Edge "${edgeId ?? i}" style.${k} contains an unsafe CSS value.`,
                  'Remove url(), expression(), @import, comments, control characters, or delimiters (; { } < > \\).',
                );
              }
            } else {
              addDiagnostic(
                'error',
                'EDGE_INVALID_STYLE_VALUE',
                stylePath,
                `Edge "${edgeId ?? i}" style.${k} must be a string or finite number.`,
              );
            }
          }
        }
      }

      // className
      if (edge.className !== undefined) {
        if (typeof edge.className !== 'string') {
          addDiagnostic(
            'error',
            'EDGE_INVALID_CLASS_NAME',
            joinPointer('edges', i, 'className'),
            `Edge "${edgeId ?? i}" "className" must be a string.`,
          );
        } else {
          const invalidTokens = hasInvalidClassTokens(edge.className);
          if (invalidTokens.length > 0) {
            addDiagnostic(
              'error',
              'EDGE_INVALID_CLASS_NAME',
              joinPointer('edges', i, 'className'),
              `Edge "${edgeId ?? i}" "className" contains invalid CSS class token(s): ${invalidTokens.join(', ')}.`,
              `Class tokens must match ${SAFE_CLASS_TOKEN_RE.toString()}.`,
            );
          }
        }
      }

      // markerStart / markerEnd
      for (const markerKey of ['markerStart', 'markerEnd'] as const) {
        const marker = edge[markerKey];
        if (marker === undefined) continue;
        const markerPath = joinPointer('edges', i, markerKey);
        if (typeof marker === 'string') {
          if (marker.length === 0) {
            addDiagnostic(
              'error',
              'EDGE_INVALID_MARKER',
              markerPath,
              `Edge "${edgeId ?? i}" "${markerKey}" must be a non-empty string or marker object.`,
            );
          } else if (!BUILT_IN_MARKER_TYPES.has(marker)) {
            addDiagnostic(
              'warning',
              'EDGE_UNKNOWN_MARKER_TYPE',
              markerPath,
              `Edge "${edgeId ?? i}" "${markerKey}" uses non-built-in marker "${marker}".`,
              `Built-in marker types are: ${BUILT_IN_MARKER_TYPE_LIST.join(', ')}.`,
            );
          }
        } else if (isPlainObject(marker)) {
          if (typeof marker.type !== 'string' || marker.type.length === 0) {
            addDiagnostic(
              'error',
              'EDGE_INVALID_MARKER',
              joinPointer('edges', i, markerKey, 'type'),
              `Edge "${edgeId ?? i}" ${markerKey}.type must be a non-empty string.`,
              `Use one of: ${BUILT_IN_MARKER_TYPE_LIST.join(', ')}.`,
            );
          } else if (!BUILT_IN_MARKER_TYPES.has(marker.type)) {
            addDiagnostic(
              'warning',
              'EDGE_UNKNOWN_MARKER_TYPE',
              joinPointer('edges', i, markerKey, 'type'),
              `Edge "${edgeId ?? i}" ${markerKey}.type "${marker.type}" is not a built-in marker type.`,
              `Built-in marker types are: ${BUILT_IN_MARKER_TYPE_LIST.join(', ')}.`,
            );
          }
          if (marker.color !== undefined && marker.color !== null) {
            if (typeof marker.color !== 'string') {
              addDiagnostic(
                'error',
                'EDGE_INVALID_MARKER',
                joinPointer('edges', i, markerKey, 'color'),
                `Edge "${edgeId ?? i}" ${markerKey}.color must be a string or null.`,
              );
            } else if (!isSafeCssValue(marker.color)) {
              addDiagnostic(
                'error',
                'EDGE_UNSAFE_MARKER_COLOR',
                joinPointer('edges', i, markerKey, 'color'),
                `Edge "${edgeId ?? i}" ${markerKey}.color contains an unsafe CSS value.`,
              );
            }
          }
        } else {
          addDiagnostic(
            'error',
            'EDGE_INVALID_MARKER',
            markerPath,
            `Edge "${edgeId ?? i}" "${markerKey}" must be a string or marker object.`,
          );
        }
      }

      // label descriptor tag & props validation
      if (isPlainObject(edge.label)) {
        if (edge.label.tag !== undefined) {
          if (
            typeof edge.label.tag !== 'string' ||
            !CUSTOM_ELEMENT_TAG_RE.test(edge.label.tag)
          ) {
            addDiagnostic(
              'error',
              'EDGE_INVALID_LABEL_TAG',
              joinPointer('edges', i, 'label', 'tag'),
              `Edge "${edgeId ?? i}" label.tag "${String(edge.label.tag)}" is not a valid custom element tag.`,
              'Use a lowercase custom element tag containing a hyphen (e.g. "my-edge-label").',
            );
          }
        }
        if (isPlainObject(edge.label.props)) {
          for (const propKey of Object.keys(edge.label.props)) {
            if (UNSAFE_PROP_KEYS.has(propKey)) {
              addDiagnostic(
                'error',
                'EDGE_UNSAFE_LABEL_PROP',
                joinPointer('edges', i, 'label', 'props', propKey),
                `Edge "${edgeId ?? i}" label.props contains unsafe key "${propKey}".`,
              );
            }
          }
        }
      }

      // boolean fields
      for (const boolKey of [
        'animated',
        'hidden',
        'deletable',
        'selectable',
        'selected',
        'floating',
        'reconnecting',
      ] as const) {
        if (edge[boolKey] !== undefined && typeof edge[boolKey] !== 'boolean') {
          addDiagnostic(
            'error',
            'EDGE_INVALID_FIELD',
            joinPointer('edges', i, boolKey),
            `Edge "${edgeId ?? i}" "${boolKey}" must be a boolean.`,
          );
        }
      }

      // numeric fields
      for (const numKey of ['zIndex', 'interactionWidth'] as const) {
        if (edge[numKey] !== undefined && !isFiniteNumber(edge[numKey])) {
          addDiagnostic(
            'error',
            'EDGE_INVALID_FIELD',
            joinPointer('edges', i, numKey),
            `Edge "${edgeId ?? i}" "${numKey}" must be a finite number.`,
          );
        }
      }

      // data
      if (edge.data !== undefined && !isPlainObject(edge.data)) {
        addDiagnostic(
          'error',
          'EDGE_INVALID_FIELD',
          joinPointer('edges', i, 'data'),
          `Edge "${edgeId ?? i}" "data" must be a plain object.`,
        );
      }
    }
  }

  // 4. Validate viewport
  if (viewport) {
    if (!isFiniteNumber(viewport.x)) {
      addDiagnostic(
        'error',
        'VIEWPORT_INVALID_COORDINATE',
        '/viewport/x',
        'Viewport "x" must be a finite number.',
      );
    }
    if (!isFiniteNumber(viewport.y)) {
      addDiagnostic(
        'error',
        'VIEWPORT_INVALID_COORDINATE',
        '/viewport/y',
        'Viewport "y" must be a finite number.',
      );
    }
    if (!isFiniteNumber(viewport.zoom) || viewport.zoom <= 0) {
      addDiagnostic(
        'error',
        'VIEWPORT_INVALID_ZOOM',
        '/viewport/zoom',
        'Viewport "zoom" must be a finite positive number (> 0).',
        'Use a positive zoom factor such as 1.',
      );
    }
  }

  const valid =
    options.strict === true
      ? errors.length === 0 && warnings.length === 0
      : errors.length === 0;

  return {
    valid,
    errors,
    warnings,
  };
}
