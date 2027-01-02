// @vitest-environment node
import {describe, expect, test} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_EDGE_STYLE_PROP_LIST,
  ALLOWED_NODE_STYLE_PROP_LIST,
  BUILT_IN_EDGE_TYPE_LIST,
  BUILT_IN_MARKER_TYPE_LIST,
  CUSTOM_ELEMENT_TAG_RE,
  DEFAULT_NODE_TYPE_KEYS,
} from '../src/flow-contract';
import {
  JSON_SCHEMA_DRAFT_2020_12,
  generateFlowSchemas,
  validateJsonSchemaDraft202012,
} from '../src/schema-generator';

const SCHEMAS_DIR = path.resolve(process.cwd(), 'schemas');
const EXPECTED_FILES = [
  'flow.schema.json',
  'node.schema.json',
  'edge.schema.json',
  'viewport.schema.json',
] as const;

describe('generated JSON Schema Draft 2020-12 files', () => {
  const generated = generateFlowSchemas();
  const knownFiles = new Set<string>(EXPECTED_FILES);

  test('all 4 schema files exist on disk and match generated output byte-for-byte', () => {
    for (const fileName of EXPECTED_FILES) {
      const filePath = path.join(SCHEMAS_DIR, fileName);
      expect(fs.existsSync(filePath)).toBe(true);
      const diskContent = fs.readFileSync(filePath, 'utf8');
      const expectedContent = `${JSON.stringify(generated[fileName], null, 2)}\n`;
      expect(diskContent).toBe(expectedContent);
    }
  });

  test('all schema files pass Draft 2020-12 structural meta-schema validation', () => {
    for (const fileName of EXPECTED_FILES) {
      const filePath = path.join(SCHEMAS_DIR, fileName);
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      expect(parsed.$schema).toBe(JSON_SCHEMA_DRAFT_2020_12);
      const issues = validateJsonSchemaDraft202012(parsed, knownFiles);
      expect(issues).toEqual([]);
    }
  });

  test('node.schema.json and edge.schema.json match exact style allowlists and tag patterns', () => {
    const nodeSchema = JSON.parse(
      fs.readFileSync(path.join(SCHEMAS_DIR, 'node.schema.json'), 'utf8'),
    );
    const edgeSchema = JSON.parse(
      fs.readFileSync(path.join(SCHEMAS_DIR, 'edge.schema.json'), 'utf8'),
    );

    expect(Object.keys(nodeSchema.$defs.nodeStyle.properties)).toEqual([
      ...ALLOWED_NODE_STYLE_PROP_LIST,
    ]);
    expect(nodeSchema.$defs.nodeStyle.additionalProperties).toBe(false);
    expect(nodeSchema.$defs.customElementTag.pattern).toBe(
      CUSTOM_ELEMENT_TAG_RE.source,
    );
    expect(nodeSchema.properties.type.anyOf[0].enum).toEqual([
      ...DEFAULT_NODE_TYPE_KEYS,
    ]);

    expect(Object.keys(edgeSchema.$defs.edgeStyle.properties)).toEqual([
      ...ALLOWED_EDGE_STYLE_PROP_LIST,
    ]);
    expect(edgeSchema.$defs.edgeStyle.additionalProperties).toBe(false);
    expect(edgeSchema.$defs.customElementTag.pattern).toBe(
      CUSTOM_ELEMENT_TAG_RE.source,
    );
    expect(edgeSchema.properties.type.anyOf[0].enum).toEqual([
      ...BUILT_IN_EDGE_TYPE_LIST,
    ]);
    expect(edgeSchema.$defs.edgeMarker.oneOf[0].enum).toEqual([
      ...BUILT_IN_MARKER_TYPE_LIST,
    ]);
  });

  test('package.json ships schemas, ./validate, ./schemas/*, and litflow-validate bin', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'),
    );
    expect(pkg.files).toContain('schemas');
    expect(pkg.exports['./validate']).toEqual({
      types: './dist/validate.d.ts',
      import: './dist/validate.js',
    });
    expect(pkg.exports['./schemas/*']).toBe('./schemas/*');
    expect(pkg.bin['litflow-validate']).toBe('./dist/cli/litflow-validate.js');
  });
});
