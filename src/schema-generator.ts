import {
  ALLOWED_EDGE_STYLE_PROP_LIST,
  ALLOWED_NODE_STYLE_PROP_LIST,
  BUILT_IN_EDGE_TYPE_LIST,
  BUILT_IN_MARKER_TYPE_LIST,
  CUSTOM_ELEMENT_TAG_RE,
  DEFAULT_NODE_TYPE_KEYS,
  NODE_ORIENTATIONS,
  NODE_POSITIONS,
  SAFE_CLASS_TOKEN_RE,
  UNSAFE_PROP_KEY_LIST,
} from './flow-contract';

export const JSON_SCHEMA_DRAFT_2020_12 =
  'https://json-schema.org/draft/2020-12/schema';

export const SCHEMA_BASE_URI = 'https://litflow.dev/schemas';

export type JsonSchemaDocument = Record<string, unknown>;

export interface GeneratedFlowSchemas {
  'viewport.schema.json': JsonSchemaDocument;
  'node.schema.json': JsonSchemaDocument;
  'edge.schema.json': JsonSchemaDocument;
  'flow.schema.json': JsonSchemaDocument;
}

const STYLE_VALUE_SCHEMA = {
  oneOf: [{type: 'string'}, {type: 'number'}],
};

function buildSafeClassNamePattern(): string {
  // Strip ^ and $ from SAFE_CLASS_TOKEN_RE to compose a whitespace-separated token pattern
  const tokenBody = SAFE_CLASS_TOKEN_RE.source.replace(/^\^|\$$/g, '');
  return `^\\s*(?:${tokenBody}(?:\\s+${tokenBody})*)?\\s*$`;
}

function buildStyleProperties(
  keys: readonly string[],
): Record<string, Record<string, unknown>> {
  const properties: Record<string, Record<string, unknown>> = {};
  for (const key of keys) {
    properties[key] = STYLE_VALUE_SCHEMA;
  }
  return properties;
}

/**
 * Generates JSON Schema Draft 2020-12 documents for viewport, node, edge, and
 * full flow snapshots directly from the shared `flow-contract.ts` constants.
 */
export function generateFlowSchemas(): GeneratedFlowSchemas {
  const safeClassNamePattern = buildSafeClassNamePattern();

  const viewportSchema: JsonSchemaDocument = {
    $schema: JSON_SCHEMA_DRAFT_2020_12,
    $id: `${SCHEMA_BASE_URI}/viewport.schema.json`,
    title: 'LitFlow Viewport',
    description: 'Pan and zoom state for a LitFlow canvas.',
    type: 'object',
    required: ['x', 'y', 'zoom'],
    additionalProperties: false,
    properties: {
      x: {
        type: 'number',
        description: 'Horizontal viewport offset in pixels.',
      },
      y: {
        type: 'number',
        description: 'Vertical viewport offset in pixels.',
      },
      zoom: {
        type: 'number',
        exclusiveMinimum: 0,
        description: 'Positive zoom scale factor.',
      },
    },
  };

  const nodeSchema: JsonSchemaDocument = {
    $schema: JSON_SCHEMA_DRAFT_2020_12,
    $id: `${SCHEMA_BASE_URI}/node.schema.json`,
    title: 'LitFlow Node',
    description: 'A node definition in a LitFlow graph snapshot.',
    type: 'object',
    required: ['id', 'position', 'data'],
    additionalProperties: true,
    $defs: {
      customElementTag: {
        type: 'string',
        pattern: CUSTOM_ELEMENT_TAG_RE.source,
        description: 'Valid hyphenated custom element tag name.',
      },
      position: {
        type: 'string',
        enum: [...NODE_POSITIONS],
      },
      nodeHandle: {
        type: 'object',
        required: ['type'],
        additionalProperties: true,
        properties: {
          id: {
            type: ['string', 'null'],
          },
          type: {
            type: 'string',
            enum: ['source', 'target'],
          },
          position: {
            $ref: '#/$defs/position',
          },
          x: {type: 'number'},
          y: {type: 'number'},
          width: {type: 'number', minimum: 0},
          height: {type: 'number', minimum: 0},
        },
      },
      nodeStyle: {
        type: 'object',
        description: 'Allowlisted inline CSS properties applied to a node.',
        additionalProperties: false,
        properties: buildStyleProperties(ALLOWED_NODE_STYLE_PROP_LIST),
      },
    },
    properties: {
      id: {
        type: 'string',
        minLength: 1,
        description: 'Unique identifier for the node.',
      },
      type: {
        description:
          'Built-in node type key or custom key registered in flow.nodeTypes.',
        anyOf: [
          {
            type: 'string',
            enum: [...DEFAULT_NODE_TYPE_KEYS],
          },
          {
            type: 'string',
            minLength: 1,
            not: {
              enum: [...UNSAFE_PROP_KEY_LIST],
            },
          },
        ],
      },
      position: {
        type: 'object',
        required: ['x', 'y'],
        additionalProperties: false,
        properties: {
          x: {type: 'number'},
          y: {type: 'number'},
        },
      },
      data: {
        type: 'object',
        additionalProperties: true,
        description: 'Arbitrary JSON payload passed to the node element.',
      },
      sourcePosition: {$ref: '#/$defs/position'},
      targetPosition: {$ref: '#/$defs/position'},
      hidden: {type: 'boolean'},
      selected: {type: 'boolean'},
      dragging: {type: 'boolean'},
      draggable: {type: 'boolean'},
      selectable: {type: 'boolean'},
      connectable: {type: 'boolean'},
      deletable: {type: 'boolean'},
      resizing: {type: 'boolean'},
      resizable: {type: 'boolean'},
      collapsed: {type: 'boolean'},
      expandParent: {type: 'boolean'},
      collapsedSize: {
        type: 'object',
        required: ['width', 'height'],
        additionalProperties: false,
        properties: {
          width: {type: 'number', minimum: 0},
          height: {type: 'number', minimum: 0},
        },
      },
      parentPadding: {
        oneOf: [
          {type: 'number', minimum: 0},
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              top: {type: 'number', minimum: 0},
              right: {type: 'number', minimum: 0},
              bottom: {type: 'number', minimum: 0},
              left: {type: 'number', minimum: 0},
            },
          },
        ],
      },
      orientation: {
        type: 'string',
        enum: [...NODE_ORIENTATIONS],
      },
      dragHandle: {type: 'string'},
      ariaLabel: {type: 'string'},
      className: {
        type: 'string',
        pattern: safeClassNamePattern,
      },
      width: {type: 'number', minimum: 0},
      height: {type: 'number', minimum: 0},
      initialWidth: {type: 'number', minimum: 0},
      initialHeight: {type: 'number', minimum: 0},
      parentId: {
        type: 'string',
        minLength: 1,
        description: 'Identifier of the parent group node.',
      },
      zIndex: {type: 'number'},
      handles: {
        type: 'array',
        items: {$ref: '#/$defs/nodeHandle'},
      },
      style: {$ref: '#/$defs/nodeStyle'},
    },
  };

  const edgeSchema: JsonSchemaDocument = {
    $schema: JSON_SCHEMA_DRAFT_2020_12,
    $id: `${SCHEMA_BASE_URI}/edge.schema.json`,
    title: 'LitFlow Edge',
    description: 'An edge connecting two nodes in a LitFlow graph snapshot.',
    type: 'object',
    required: ['id', 'source', 'target'],
    additionalProperties: true,
    $defs: {
      customElementTag: {
        type: 'string',
        pattern: CUSTOM_ELEMENT_TAG_RE.source,
        description: 'Valid hyphenated custom element tag name.',
      },
      edgeMarker: {
        oneOf: [
          {
            type: 'string',
            enum: [...BUILT_IN_MARKER_TYPE_LIST],
          },
          {
            type: 'string',
            minLength: 1,
          },
          {
            type: 'object',
            required: ['type'],
            additionalProperties: true,
            properties: {
              type: {
                anyOf: [
                  {type: 'string', enum: [...BUILT_IN_MARKER_TYPE_LIST]},
                  {type: 'string', minLength: 1},
                ],
              },
              color: {type: ['string', 'null']},
              width: {type: 'number', minimum: 0},
              height: {type: 'number', minimum: 0},
              markerUnits: {type: 'string'},
              orient: {type: 'string'},
              strokeWidth: {type: 'number', minimum: 0},
            },
          },
        ],
      },
      edgeStyle: {
        type: 'object',
        description: 'Allowlisted inline CSS properties applied to an edge.',
        additionalProperties: false,
        properties: buildStyleProperties(ALLOWED_EDGE_STYLE_PROP_LIST),
      },
      edgeLabelDescriptor: {
        type: 'object',
        additionalProperties: true,
        properties: {
          x: {type: 'number'},
          y: {type: 'number'},
          content: {type: ['string', 'number', 'null']},
          tag: {$ref: '#/$defs/customElementTag'},
          className: {type: 'string', pattern: safeClassNamePattern},
          props: {type: 'object', additionalProperties: true},
        },
      },
    },
    properties: {
      id: {
        type: 'string',
        minLength: 1,
        description: 'Unique identifier for the edge.',
      },
      source: {
        type: 'string',
        minLength: 1,
        description: 'Identifier of the source node.',
      },
      target: {
        type: 'string',
        minLength: 1,
        description: 'Identifier of the target node.',
      },
      sourceHandle: {type: ['string', 'null']},
      targetHandle: {type: ['string', 'null']},
      type: {
        description:
          'Built-in edge type or custom type registered in flow.edgeTypes.',
        anyOf: [
          {
            type: 'string',
            enum: [...BUILT_IN_EDGE_TYPE_LIST],
          },
          {
            type: 'string',
            minLength: 1,
            not: {
              enum: [...UNSAFE_PROP_KEY_LIST],
            },
          },
        ],
      },
      animated: {type: 'boolean'},
      hidden: {type: 'boolean'},
      deletable: {type: 'boolean'},
      selectable: {type: 'boolean'},
      selected: {type: 'boolean'},
      floating: {type: 'boolean'},
      reconnecting: {type: 'boolean'},
      ariaLabel: {type: 'string'},
      zIndex: {type: 'number'},
      interactionWidth: {type: 'number', minimum: 0},
      className: {
        type: 'string',
        pattern: safeClassNamePattern,
      },
      label: {
        oneOf: [
          {type: 'string'},
          {type: 'number'},
          {type: 'null'},
          {$ref: '#/$defs/edgeLabelDescriptor'},
        ],
      },
      markerStart: {$ref: '#/$defs/edgeMarker'},
      markerEnd: {$ref: '#/$defs/edgeMarker'},
      data: {
        type: 'object',
        additionalProperties: true,
      },
      style: {$ref: '#/$defs/edgeStyle'},
    },
  };

  const flowSchema: JsonSchemaDocument = {
    $schema: JSON_SCHEMA_DRAFT_2020_12,
    $id: `${SCHEMA_BASE_URI}/flow.schema.json`,
    title: 'LitFlow Graph Snapshot',
    description:
      'Complete serializable LitFlow graph snapshot produced by toObject() and accepted by fromObject().',
    type: 'object',
    required: ['nodes', 'edges', 'viewport'],
    additionalProperties: false,
    properties: {
      nodes: {
        type: 'array',
        description: 'Nodes in the flow graph.',
        items: {
          $ref: './node.schema.json',
        },
      },
      edges: {
        type: 'array',
        description: 'Edges connecting nodes in the flow graph.',
        items: {
          $ref: './edge.schema.json',
        },
      },
      viewport: {
        $ref: './viewport.schema.json',
      },
    },
  };

  return {
    'viewport.schema.json': viewportSchema,
    'node.schema.json': nodeSchema,
    'edge.schema.json': edgeSchema,
    'flow.schema.json': flowSchema,
  };
}

const VALID_JSON_SCHEMA_TYPES = new Set([
  'array',
  'boolean',
  'integer',
  'null',
  'number',
  'object',
  'string',
]);

const ALLOWED_DRAFT_2020_12_KEYWORDS = new Set([
  '$schema',
  '$id',
  '$ref',
  '$defs',
  'title',
  'description',
  'type',
  'enum',
  'const',
  'required',
  'properties',
  'additionalProperties',
  'items',
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'oneOf',
  'anyOf',
  'allOf',
  'not',
]);

/**
 * Validates that a schema document conforms to JSON Schema Draft 2020-12
 * structural meta-schema rules (valid keywords, regex patterns, local $refs,
 * and type values) with zero external dependencies.
 */
export function validateJsonSchemaDraft202012(
  schema: unknown,
  knownSchemaFiles: ReadonlySet<string> = new Set([
    'viewport.schema.json',
    'node.schema.json',
    'edge.schema.json',
    'flow.schema.json',
  ]),
): string[] {
  const issues: string[] = [];
  if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) {
    return ['Schema root must be a JSON object.'];
  }
  const root = schema as Record<string, unknown>;
  if (root.$schema !== JSON_SCHEMA_DRAFT_2020_12) {
    issues.push(
      `Root $schema must be "${JSON_SCHEMA_DRAFT_2020_12}", got "${String(root.$schema)}".`,
    );
  }
  if (typeof root.$id !== 'string' || !root.$id.startsWith('https://')) {
    issues.push('Root $id must be a valid https:// URI string.');
  }

  const rootDefs =
    typeof root.$defs === 'object' && root.$defs !== null
      ? (root.$defs as Record<string, unknown>)
      : {};

  function walk(node: unknown, pointer: string): void {
    if (typeof node !== 'object' || node === null || Array.isArray(node)) {
      issues.push(`${pointer || '/'}: subschema must be an object.`);
      return;
    }
    const obj = node as Record<string, unknown>;

    for (const key of Object.keys(obj)) {
      if (!ALLOWED_DRAFT_2020_12_KEYWORDS.has(key)) {
        issues.push(
          `${pointer}/${key}: unknown or disallowed keyword "${key}".`,
        );
      }
    }

    if (obj.type !== undefined) {
      if (typeof obj.type === 'string') {
        if (!VALID_JSON_SCHEMA_TYPES.has(obj.type)) {
          issues.push(`${pointer}/type: invalid type "${obj.type}".`);
        }
      } else if (Array.isArray(obj.type)) {
        for (const t of obj.type) {
          if (typeof t !== 'string' || !VALID_JSON_SCHEMA_TYPES.has(t)) {
            issues.push(`${pointer}/type: invalid union type "${String(t)}".`);
          }
        }
      } else {
        issues.push(`${pointer}/type: must be a string or array of strings.`);
      }
    }

    if (obj.pattern !== undefined) {
      if (typeof obj.pattern !== 'string') {
        issues.push(`${pointer}/pattern: must be a string.`);
      } else {
        try {
          new RegExp(obj.pattern);
        } catch (err) {
          issues.push(
            `${pointer}/pattern: invalid regular expression (${String(err)}).`,
          );
        }
      }
    }

    if (obj.$ref !== undefined) {
      if (typeof obj.$ref !== 'string') {
        issues.push(`${pointer}/$ref: must be a string.`);
      } else if (obj.$ref.startsWith('#/$defs/')) {
        const defName = obj.$ref.slice('#/$defs/'.length);
        if (!Object.hasOwn(rootDefs, defName)) {
          issues.push(
            `${pointer}/$ref: unresolved local $defs ref "${obj.$ref}".`,
          );
        }
      } else if (obj.$ref.startsWith('./')) {
        const fileName = obj.$ref.slice('./'.length);
        if (!knownSchemaFiles.has(fileName)) {
          issues.push(
            `${pointer}/$ref: unresolved sibling schema ref "${obj.$ref}".`,
          );
        }
      } else {
        issues.push(`${pointer}/$ref: unexpected $ref format "${obj.$ref}".`);
      }
    }

    if (obj.required !== undefined) {
      if (
        !Array.isArray(obj.required) ||
        obj.required.some((r) => typeof r !== 'string')
      ) {
        issues.push(`${pointer}/required: must be an array of strings.`);
      }
    }

    if (obj.properties !== undefined) {
      if (
        typeof obj.properties !== 'object' ||
        obj.properties === null ||
        Array.isArray(obj.properties)
      ) {
        issues.push(`${pointer}/properties: must be an object.`);
      } else {
        for (const [propKey, propSchema] of Object.entries(
          obj.properties as Record<string, unknown>,
        )) {
          walk(propSchema, `${pointer}/properties/${propKey}`);
        }
      }
    }

    if (obj.$defs !== undefined) {
      if (
        typeof obj.$defs !== 'object' ||
        obj.$defs === null ||
        Array.isArray(obj.$defs)
      ) {
        issues.push(`${pointer}/$defs: must be an object.`);
      } else {
        for (const [defKey, defSchema] of Object.entries(
          obj.$defs as Record<string, unknown>,
        )) {
          walk(defSchema, `${pointer}/$defs/${defKey}`);
        }
      }
    }

    if (obj.items !== undefined) {
      walk(obj.items, `${pointer}/items`);
    }

    if (
      obj.additionalProperties !== undefined &&
      typeof obj.additionalProperties !== 'boolean'
    ) {
      walk(obj.additionalProperties, `${pointer}/additionalProperties`);
    }

    for (const combinator of ['oneOf', 'anyOf', 'allOf'] as const) {
      if (obj[combinator] !== undefined) {
        if (!Array.isArray(obj[combinator])) {
          issues.push(`${pointer}/${combinator}: must be an array.`);
        } else {
          (obj[combinator] as unknown[]).forEach((branch, idx) => {
            walk(branch, `${pointer}/${combinator}/${idx}`);
          });
        }
      }
    }

    if (obj.not !== undefined) {
      walk(obj.not, `${pointer}/not`);
    }
  }

  walk(root, '');
  return issues;
}
