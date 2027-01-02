#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

/**
 * Lightweight Draft 2020-12 JSON Schema validator supporting the contract
 * keywords used by LitFlow's skill frontmatter and plugin manifest schemas.
 */
export function validateAgainstSchema(data, schema, pointer = '$') {
  const errors = [];

  if (schema.const !== undefined && data !== schema.const) {
    errors.push(
      `${pointer}: expected constant ${JSON.stringify(schema.const)}`,
    );
    return errors;
  }

  if (schema.enum && !schema.enum.includes(data)) {
    errors.push(
      `${pointer}: value ${JSON.stringify(data)} must be one of ${JSON.stringify(schema.enum)}`,
    );
  }

  if (schema.type) {
    const actualType = Array.isArray(data)
      ? 'array'
      : data === null
        ? 'null'
        : typeof data;
    if (actualType !== schema.type) {
      errors.push(
        `${pointer}: expected type "${schema.type}", got "${actualType}"`,
      );
      return errors;
    }
  }

  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push(
        `${pointer}: string length ${data.length} < minLength ${schema.minLength}`,
      );
    }
    if (schema.maxLength !== undefined && data.length > schema.maxLength) {
      errors.push(
        `${pointer}: string length ${data.length} > maxLength ${schema.maxLength}`,
      );
    }
    if (schema.pattern !== undefined) {
      const re = new RegExp(schema.pattern);
      if (!re.test(data)) {
        errors.push(
          `${pointer}: "${data}" does not match pattern /${schema.pattern}/`,
        );
      }
    }
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push(
        `${pointer}: array length ${data.length} < minItems ${schema.minItems}`,
      );
    }
    if (schema.uniqueItems) {
      const seen = new Set();
      for (let i = 0; i < data.length; i++) {
        const key = JSON.stringify(data[i]);
        if (seen.has(key)) {
          errors.push(`${pointer}[${i}]: duplicate item ${key}`);
        }
        seen.add(key);
      }
    }
    if (schema.items) {
      for (let i = 0; i < data.length; i++) {
        errors.push(
          ...validateAgainstSchema(data[i], schema.items, `${pointer}[${i}]`),
        );
      }
    }
  }

  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    if (schema.required) {
      for (const reqKey of schema.required) {
        if (!Object.hasOwn(data, reqKey)) {
          errors.push(`${pointer}: missing required property "${reqKey}"`);
        }
      }
    }
    const props = schema.properties ?? {};
    for (const [key, val] of Object.entries(data)) {
      if (Object.hasOwn(props, key)) {
        errors.push(
          ...validateAgainstSchema(val, props[key], `${pointer}.${key}`),
        );
      } else if (schema.additionalProperties === false) {
        errors.push(`${pointer}: unexpected property "${key}"`);
      }
    }
  }

  return errors;
}

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Parses YAML frontmatter from a SKILL.md document (supports scalar values,
 * block arrays, and inline flow arrays).
 */
export function parseSkillFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return {frontmatter: null, body: markdown};
  }

  const frontmatter = {};
  let currentListKey = null;

  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const listMatch = line.match(/^\s+-\s+(.+)$/);
    if (listMatch && currentListKey) {
      frontmatter[currentListKey].push(unquoteYamlScalar(listMatch[1]));
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kvMatch) {
      currentListKey = null;
      continue;
    }

    const key = kvMatch[1];
    const value = kvMatch[2].trim();

    if (value === '') {
      frontmatter[key] = [];
      currentListKey = key;
    } else if (value.startsWith('[') && value.endsWith(']')) {
      const inner = value.slice(1, -1).trim();
      frontmatter[key] = inner
        ? inner.split(',').map((item) => unquoteYamlScalar(item))
        : [];
      currentListKey = null;
    } else {
      frontmatter[key] = unquoteYamlScalar(value);
      currentListKey = null;
    }
  }

  return {frontmatter, body: markdown.slice(match[0].length).trim()};
}

function collectModuleExports(filePath, visited = new Set()) {
  const symbols = new Set();
  const resolved = path.resolve(filePath);
  if (visited.has(resolved) || !fs.existsSync(resolved)) {
    return symbols;
  }
  visited.add(resolved);

  const source = fs.readFileSync(resolved, 'utf8');

  // Direct declarations: export (declare)? (async)? (class|function|const|let|var|interface|type|enum) Name
  const declRe =
    /\bexport\s+(?:declare\s+)?(?:async\s+)?(?:class|function|const|let|var|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  for (const m of source.matchAll(declRe)) {
    symbols.add(m[1]);
  }

  // Named export blocks: export { a, type b, c as d } (from '...')?
  const namedRe = /\bexport\s+(?:type\s+)?\{([^}]+)\}/g;
  for (const m of source.matchAll(namedRe)) {
    for (const part of m[1].split(',')) {
      const cleaned = part.replace(/\btype\s+/, '').trim();
      if (!cleaned) continue;
      const asMatch = cleaned.match(/\bas\s+([A-Za-z_$][A-Za-z0-9_$]*)$/);
      const name = asMatch
        ? asMatch[1]
        : cleaned.split(/\s+/)[0].replace(/[^A-Za-z0-9_$]/g, '');
      if (name) symbols.add(name);
    }
  }

  // Wildcard re-exports: export * from './...'
  const starRe = /\bexport\s+\*\s+from\s+['"]([^'"]+)['"]/g;
  for (const m of source.matchAll(starRe)) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const base = path.resolve(path.dirname(resolved), spec);
    const candidate = fs.existsSync(`${base}.ts`)
      ? `${base}.ts`
      : fs.existsSync(path.join(base, 'index.ts'))
        ? path.join(base, 'index.ts')
        : base;
    for (const sym of collectModuleExports(candidate, visited)) {
      symbols.add(sym);
    }
  }

  return symbols;
}

function collectElementAttributes(srcDir) {
  const attrs = new Set();
  for (const fileName of ['lit-flow.ts', 'lit-node.ts', 'lit-handle.ts']) {
    const filePath = path.join(srcDir, fileName);
    if (!fs.existsSync(filePath)) continue;
    const source = fs.readFileSync(filePath, 'utf8');

    // Explicit attribute: 'kebab-name'
    for (const m of source.matchAll(
      /attribute:\s*['"]([a-z][a-z0-9-]*)['"]/g,
    )) {
      attrs.add(m[1]);
    }
    // Lowercase @property() declarations without explicit attribute name
    for (const m of source.matchAll(
      /@property\([^)]*\)\s*(?:declare\s+)?([a-z][a-z0-9]*)\b/g,
    )) {
      attrs.add(m[1]);
    }
  }
  return attrs;
}

function collectDiagnosticCodes(diagnosticsPath) {
  const codes = new Set();
  if (!fs.existsSync(diagnosticsPath)) return codes;
  const source = fs.readFileSync(diagnosticsPath, 'utf8');
  const typeMatch = source.match(
    /export\s+type\s+FlowErrorCode\s*=\s*([^;]+);/,
  );
  if (typeMatch) {
    for (const m of typeMatch[1].matchAll(/['"]([^'"]+)['"]/g)) {
      codes.add(m[1]);
    }
  }
  return codes;
}

export function validateSkillsAndManifests(options = {}) {
  const rootDir = options.rootDir ?? DEFAULT_ROOT;
  const skillsDir = options.skillsDir ?? path.join(rootDir, 'skills');
  const schemasDir = path.join(skillsDir, 'schemas');
  const pkgPath = path.join(rootDir, 'package.json');
  const srcDir = path.join(rootDir, 'src');
  const indexPath = path.join(srcDir, 'index.ts');
  const diagnosticsPath = path.join(srcDir, 'diagnostics.ts');

  const errors = [];

  if (!fs.existsSync(pkgPath)) {
    return {
      ok: false,
      errors: [`Missing package.json at ${pkgPath}`],
      skillCount: 0,
      manifestCount: 0,
    };
  }

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  // 1. Validate package.json files whitelist hygiene
  const files = Array.isArray(pkg.files) ? pkg.files : [];
  for (const requiredEntry of [
    'skills',
    '.claude-plugin/plugin.json',
    '.cursor-plugin/plugin.json',
    'README.md',
    'LICENSE',
    'CHANGELOG.md',
    '!src/**/*.test.ts',
  ]) {
    if (!files.includes(requiredEntry)) {
      errors.push(`package.json "files" must include "${requiredEntry}"`);
    }
  }
  if (files.includes('AGENTS.md')) {
    errors.push('package.json "files" must exclude "AGENTS.md"');
  }

  // 2. Load JSON Schemas
  const skillSchemaPath = path.join(
    schemasDir,
    'skill-frontmatter.schema.json',
  );
  const pluginSchemaPath = path.join(schemasDir, 'plugin-manifest.schema.json');

  if (!fs.existsSync(skillSchemaPath)) {
    errors.push(`Missing skill frontmatter schema: ${skillSchemaPath}`);
  }
  if (!fs.existsSync(pluginSchemaPath)) {
    errors.push(`Missing plugin manifest schema: ${pluginSchemaPath}`);
  }
  if (errors.length > 0) {
    return {ok: false, errors, skillCount: 0, manifestCount: 0};
  }

  const skillSchema = JSON.parse(fs.readFileSync(skillSchemaPath, 'utf8'));
  const pluginSchema = JSON.parse(fs.readFileSync(pluginSchemaPath, 'utf8'));

  // 3. Collect authoritative runtime symbols, attributes, and diagnostic codes
  const exportedSymbols = collectModuleExports(indexPath);
  const allPath = path.join(srcDir, 'all.ts');
  if (fs.existsSync(allPath)) {
    for (const sym of collectModuleExports(allPath)) {
      exportedSymbols.add(sym);
    }
  }
  const knownAttributes = collectElementAttributes(srcDir);
  const knownDiagnostics = collectDiagnosticCodes(diagnosticsPath);

  // 4. Validate plugin manifests
  const manifestRelPaths = [
    '.claude-plugin/plugin.json',
    '.cursor-plugin/plugin.json',
  ];
  let manifestCount = 0;

  for (const relPath of manifestRelPaths) {
    const fullPath = path.join(rootDir, relPath);
    if (!fs.existsSync(fullPath)) {
      errors.push(`Missing plugin manifest: ${relPath}`);
      continue;
    }
    let manifest;
    try {
      manifest = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    } catch (err) {
      errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
      continue;
    }
    manifestCount++;
    for (const err of validateAgainstSchema(manifest, pluginSchema, relPath)) {
      errors.push(err);
    }
    if (manifest.version !== pkg.version) {
      errors.push(
        `${relPath}: version "${manifest.version}" does not match package.json version "${pkg.version}"`,
      );
    }
    if (typeof manifest.skills === 'string') {
      const resolvedSkillsDir = path.resolve(rootDir, manifest.skills);
      if (!fs.existsSync(resolvedSkillsDir)) {
        errors.push(
          `${relPath}: referenced skills directory "${manifest.skills}" does not exist`,
        );
      }
    }
  }

  // 5. Validate modular skills/*/SKILL.md files
  let skillCount = 0;
  if (!fs.existsSync(skillsDir)) {
    errors.push(`Missing skills directory: ${skillsDir}`);
  } else {
    const entries = fs
      .readdirSync(skillsDir, {withFileTypes: true})
      .filter((e) => e.isDirectory() && e.name !== 'schemas')
      .sort((a, b) => a.name.localeCompare(b.name));

    if (entries.length === 0) {
      errors.push('No skill directories found under skills/');
    }

    for (const entry of entries) {
      const skillRel = `skills/${entry.name}/SKILL.md`;
      const skillFile = path.join(skillsDir, entry.name, 'SKILL.md');
      if (!fs.existsSync(skillFile)) {
        errors.push(`Missing SKILL.md in skills/${entry.name}/`);
        continue;
      }

      skillCount++;
      const markdown = fs.readFileSync(skillFile, 'utf8');
      const {frontmatter, body} = parseSkillFrontmatter(markdown);

      if (!frontmatter) {
        errors.push(`${skillRel}: missing YAML frontmatter block`);
        continue;
      }

      for (const err of validateAgainstSchema(
        frontmatter,
        skillSchema,
        skillRel,
      )) {
        errors.push(err);
      }

      if (frontmatter.name && frontmatter.name !== entry.name) {
        errors.push(
          `${skillRel}: frontmatter name "${frontmatter.name}" must match directory name "${entry.name}"`,
        );
      }

      if (!body || body.length < 40) {
        errors.push(`${skillRel}: skill body is empty or too short`);
      }

      // Verify every documented API symbol exists in src/index.ts or src/all.ts exports
      if (Array.isArray(frontmatter.apis)) {
        for (const symbol of frontmatter.apis) {
          if (!exportedSymbols.has(symbol)) {
            errors.push(
              `${skillRel}: API symbol "${symbol}" is not exported by src/index.ts or src/all.ts`,
            );
          }
        }
      }

      // Verify every documented attribute exists on LitFlow custom elements
      if (Array.isArray(frontmatter.attributes)) {
        for (const attr of frontmatter.attributes) {
          if (!knownAttributes.has(attr)) {
            errors.push(
              `${skillRel}: attribute "${attr}" is not declared on LitFlow custom elements`,
            );
          }
        }
      }

      // Verify every documented diagnostic code exists in src/diagnostics.ts
      if (Array.isArray(frontmatter.diagnostics)) {
        for (const code of frontmatter.diagnostics) {
          if (!knownDiagnostics.has(code)) {
            errors.push(
              `${skillRel}: diagnostic code "${code}" is not defined in src/diagnostics.ts`,
            );
          }
        }
      }

      // Verify any [LitFlow:<code>] references in the markdown body
      for (const m of body.matchAll(/\[LitFlow:([a-z0-9-]+)\]/gi)) {
        const code = m[1];
        if (!knownDiagnostics.has(code)) {
          errors.push(
            `${skillRel}: body references unknown diagnostic code "${code}"`,
          );
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    skillCount,
    manifestCount,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename)
) {
  const result = validateSkillsAndManifests();
  if (!result.ok) {
    console.error('❌ Agent skills and manifests validation failed:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log(
    `✅ Validated ${result.skillCount} skills and ${result.manifestCount} plugin manifests against JSON Schemas and runtime exports.`,
  );
}
