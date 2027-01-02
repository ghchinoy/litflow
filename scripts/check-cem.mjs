import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import Ajv from 'ajv';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

const EXPECTED_ELEMENTS = [
  'lit-flow',
  'lit-node',
  'lit-group-node',
  'lit-node-resizer',
  'lit-node-toolbar',
  'lit-edge',
  'lit-handle',
  'lit-controls',
  'lit-minimap',
  'lit-background',
  'lit-panel',
  'lit-sidebar',
  'lit-gemini-prompt-node',
  'lit-gemini-image-node',
  'lit-schema-node',
  'lit-chiclet',
];

export function validateCemSchema(manifest) {
  const schemaPath = require.resolve('custom-elements-manifest/schema.json');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const ajv = new Ajv({allErrors: true, strict: false});
  const validate = ajv.compile(schema);
  const valid = validate(manifest);
  return {
    valid: Boolean(valid),
    errors: validate.errors ?? [],
  };
}

export function checkCem({cwd = rootDir} = {}) {
  const errors = [];
  const manifestPath = path.join(cwd, 'custom-elements.json');

  if (!fs.existsSync(manifestPath)) {
    return {
      ok: false,
      errors: [
        'custom-elements.json not found. Run `pnpm run build:cem` to generate it.',
      ],
    };
  }

  const committedRaw = fs.readFileSync(manifestPath, 'utf8');
  let committedManifest;
  try {
    committedManifest = JSON.parse(committedRaw);
  } catch (err) {
    return {
      ok: false,
      errors: [`Failed to parse custom-elements.json: ${err.message}`],
    };
  }

  // 1. Validate against official Custom Elements Manifest JSON schema
  const schemaResult = validateCemSchema(committedManifest);
  if (!schemaResult.valid) {
    for (const err of schemaResult.errors.slice(0, 10)) {
      errors.push(`Schema error at ${err.instancePath || '/'}: ${err.message}`);
    }
  }

  // 2. Verify all 16 custom elements exist with non-empty descriptions
  const declarationsByTag = new Map();
  for (const mod of committedManifest.modules ?? []) {
    for (const decl of mod.declarations ?? []) {
      if (decl.customElement && decl.tagName) {
        declarationsByTag.set(decl.tagName, decl);
      }
    }
  }

  for (const tag of EXPECTED_ELEMENTS) {
    const decl = declarationsByTag.get(tag);
    if (!decl) {
      errors.push(`Missing custom element declaration for <${tag}>.`);
      continue;
    }
    if (!decl.description || !decl.description.trim()) {
      errors.push(`Custom element <${tag}> is missing a class description.`);
    }
  }

  // 3. Verify freshness by regenerating into a temporary directory and comparing
  const tmpDir = fs.mkdtempSync(path.join(cwd, '.cem-check-'));
  try {
    const relTmpDir = path.relative(cwd, tmpDir);
    const cemBin = path.join(
      cwd,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'cem.cmd' : 'cem',
    );
    execFileSync(
      cemBin,
      [
        'analyze',
        '--config',
        'custom-elements-manifest.config.mjs',
        '--outdir',
        relTmpDir,
        '--quiet',
      ],
      {cwd, stdio: 'pipe'},
    );
    const freshPath = path.join(tmpDir, 'custom-elements.json');
    const freshRaw = fs.readFileSync(freshPath, 'utf8');
    if (committedRaw !== freshRaw) {
      errors.push(
        'custom-elements.json is out of sync with component source files. Run `pnpm run build:cem` and commit the updated manifest.',
      );
    }
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }

  return {
    ok: errors.length === 0,
    errors,
    elementCount: declarationsByTag.size,
  };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const result = checkCem();
  if (!result.ok) {
    console.error('❌ Custom Elements Manifest check failed:');
    for (const err of result.errors) {
      console.error(`   - ${err}`);
    }
    process.exit(1);
  }
  console.log(
    `✅ Custom Elements Manifest verified (${result.elementCount} custom elements, schema valid and up to date).`,
  );
}
