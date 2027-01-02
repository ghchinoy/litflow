import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  generateFlowSchemas,
  validateJsonSchemaDraft202012,
} from '../dist/internal/schema-generator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const schemasDir = path.join(rootDir, 'schemas');

const checkOnly = process.argv.includes('--check');

const generated = generateFlowSchemas();
const fileNames = Object.keys(generated);
const knownFiles = new Set(fileNames);

// Validate every generated schema against Draft 2020-12 structural meta-schema rules
const metaErrors = [];
for (const [fileName, schema] of Object.entries(generated)) {
  const issues = validateJsonSchemaDraft202012(schema, knownFiles);
  for (const issue of issues) {
    metaErrors.push(`${fileName}: ${issue}`);
  }
}

if (metaErrors.length > 0) {
  console.error('Generated JSON Schemas failed meta-schema validation:');
  for (const err of metaErrors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

if (checkOnly) {
  const drift = [];
  for (const [fileName, schema] of Object.entries(generated)) {
    const targetPath = path.join(schemasDir, fileName);
    const expected = `${JSON.stringify(schema, null, 2)}\n`;
    if (!fs.existsSync(targetPath)) {
      drift.push(`Missing schema file: schemas/${fileName}`);
      continue;
    }
    const actual = fs.readFileSync(targetPath, 'utf8');
    if (actual !== expected) {
      drift.push(
        `Out-of-sync schema file: schemas/${fileName} (run "pnpm run build" to regenerate)`,
      );
    }
  }
  if (drift.length > 0) {
    console.error('Schema parity check failed:');
    for (const msg of drift) {
      console.error(`  - ${msg}`);
    }
    process.exit(1);
  }
  console.log(
    `Verified ${fileNames.length} JSON Schema files in schemas/ match flow-contract.`,
  );
} else {
  fs.mkdirSync(schemasDir, {recursive: true});
  for (const [fileName, schema] of Object.entries(generated)) {
    const targetPath = path.join(schemasDir, fileName);
    const serialized = `${JSON.stringify(schema, null, 2)}\n`;
    fs.writeFileSync(targetPath, serialized, 'utf8');
  }
  console.log(
    `Generated and verified ${fileNames.length} JSON Schema files in schemas/.`,
  );
}
