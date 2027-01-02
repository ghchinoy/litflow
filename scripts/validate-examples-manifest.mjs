import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ALLOWED_DIFFICULTIES = new Set(['beginner', 'intermediate', 'advanced']);
const REQUIRED_STRING_FIELDS = [
  'slug',
  'title',
  'category',
  'difficulty',
  'description',
  'entry',
];

function collectExampleHtmlEntries(examplesDir) {
  const entries = [];

  function walk(dir, relBase) {
    const dirEntries = fs.readdirSync(dir, {withFileTypes: true});
    for (const dirent of dirEntries) {
      const fullPath = path.join(dir, dirent.name);
      const relPath = relBase ? `${relBase}/${dirent.name}` : dirent.name;
      if (dirent.isDirectory()) {
        walk(fullPath, relPath);
      } else if (dirent.isFile() && dirent.name.endsWith('.html')) {
        entries.push(relPath);
      }
    }
  }

  for (const dirent of fs.readdirSync(examplesDir, {withFileTypes: true})) {
    if (dirent.isDirectory()) {
      walk(path.join(examplesDir, dirent.name), dirent.name);
    }
  }

  return entries.sort();
}

export function validateExamplesManifest({
  examplesDir = path.resolve('examples'),
  manifestPath = path.join(examplesDir, 'manifest.json'),
} = {}) {
  const errors = [];

  if (!fs.existsSync(manifestPath)) {
    return {
      ok: false,
      errors: [`Manifest file not found: ${manifestPath}`],
      manifestCount: 0,
      diskCount: 0,
    };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return {
      ok: false,
      errors: [`Failed to parse ${manifestPath}: ${err.message}`],
      manifestCount: 0,
      diskCount: 0,
    };
  }

  if (!Array.isArray(manifest)) {
    return {
      ok: false,
      errors: [
        `Manifest ${manifestPath} must be a JSON array of example records.`,
      ],
      manifestCount: 0,
      diskCount: 0,
    };
  }

  const diskEntries = collectExampleHtmlEntries(examplesDir);
  const diskSet = new Set(diskEntries);
  const seenSlugs = new Set();
  const seenEntries = new Set();

  manifest.forEach((record, index) => {
    const label = `Record #${index + 1}`;
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      errors.push(`${label} must be a JSON object.`);
      return;
    }

    for (const field of REQUIRED_STRING_FIELDS) {
      if (typeof record[field] !== 'string' || record[field].trim() === '') {
        errors.push(
          `${label} (${record.slug || 'unknown'}) is missing required string field "${field}".`,
        );
      }
    }

    if (
      typeof record.difficulty === 'string' &&
      !ALLOWED_DIFFICULTIES.has(record.difficulty)
    ) {
      errors.push(
        `${label} (${record.slug || 'unknown'}) has invalid difficulty "${record.difficulty}". Expected one of: beginner, intermediate, advanced.`,
      );
    }

    if (
      !Array.isArray(record.tags) ||
      record.tags.length === 0 ||
      record.tags.some((t) => typeof t !== 'string' || t.trim() === '')
    ) {
      errors.push(
        `${label} (${record.slug || 'unknown'}) must have a non-empty "tags" array of non-empty strings.`,
      );
    }

    if (
      record.preview !== undefined &&
      (typeof record.preview !== 'string' || record.preview.trim() === '')
    ) {
      errors.push(
        `${label} (${record.slug || 'unknown'}) has invalid optional "preview" field (must be a non-empty string if provided).`,
      );
    }

    if (typeof record.slug === 'string' && record.slug.trim() !== '') {
      if (seenSlugs.has(record.slug)) {
        errors.push(`Duplicate slug in manifest: "${record.slug}".`);
      }
      seenSlugs.add(record.slug);
    }

    if (typeof record.entry === 'string' && record.entry.trim() !== '') {
      const normalizedEntry = record.entry.replace(/\\/g, '/');
      if (seenEntries.has(normalizedEntry)) {
        errors.push(`Duplicate entry path in manifest: "${normalizedEntry}".`);
      }
      seenEntries.add(normalizedEntry);

      if (
        !normalizedEntry.includes('/') ||
        !normalizedEntry.endsWith('.html')
      ) {
        errors.push(
          `${label} (${record.slug || 'unknown'}) entry "${normalizedEntry}" must point to an HTML file inside an examples subdirectory.`,
        );
      } else if (!diskSet.has(normalizedEntry)) {
        errors.push(
          `Orphaned manifest entry: "${normalizedEntry}" (slug "${record.slug || 'unknown'}") does not exist under ${examplesDir}.`,
        );
      }
    }
  });

  for (const diskEntry of diskEntries) {
    if (!seenEntries.has(diskEntry)) {
      errors.push(
        `Unregistered example HTML file: "${diskEntry}" is missing from examples/manifest.json.`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    manifestCount: manifest.length,
    diskCount: diskEntries.length,
  };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const result = validateExamplesManifest();
  if (!result.ok) {
    console.error('❌ Examples manifest validation failed:');
    for (const err of result.errors) {
      console.error(`   - ${err}`);
    }
    process.exit(1);
  }
  console.log(
    `✅ Examples manifest verified (${result.manifestCount} entries match ${result.diskCount} example HTML files).`,
  );
}
