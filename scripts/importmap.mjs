import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

export const REQUIRED_IMPORTMAP_PACKAGES = [
  'lit',
  '@lit-labs/signals',
  '@xyflow/system',
  'd3-drag',
  'd3-force',
  'd3-hierarchy',
  'd3-interpolate',
  'd3-selection',
  'd3-zoom',
];

const RANGE_PREFIX_RE = /^(?:\^|~|>=|<=|>|<|=)?\s*v?/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Strips a leading semver range prefix (e.g. `^`, `~`) and validates that
 * the remaining string is a concrete semantic version.
 *
 * @param {unknown} rawVersion
 * @param {string} pkgName
 * @returns {string}
 */
export function stripVersionRange(rawVersion, pkgName) {
  if (typeof rawVersion !== 'string') {
    throw new Error(
      `Invalid version for "${pkgName}": expected a string, got ${typeof rawVersion}`,
    );
  }
  const trimmed = rawVersion.trim();
  if (!trimmed) {
    throw new Error(`Invalid version for "${pkgName}": version is empty`);
  }
  const stripped = trimmed.replace(RANGE_PREFIX_RE, '');
  if (!SEMVER_RE.test(stripped)) {
    throw new Error(
      `Invalid semver version "${rawVersion}" for "${pkgName}" (parsed as "${stripped}")`,
    );
  }
  return stripped;
}

/**
 * Extracts resolved dependency versions for `@xyflow/system` from a
 * `pnpm-lock.yaml` file (used for transitive `d3-*` packages not listed as
 * direct dependencies in root `package.json`).
 *
 * @param {string} lockfileText
 * @param {string} [xyflowVersion]
 * @returns {Record<string, string>}
 */
export function parseLockfileDependencyVersions(lockfileText, xyflowVersion) {
  if (typeof lockfileText !== 'string' || !lockfileText) {
    return {};
  }

  const lines = lockfileText.split(/\r?\n/);
  const snapshotsStart = lines.findIndex((line) => line === 'snapshots:');
  if (snapshotsStart === -1) {
    return {};
  }

  const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactPattern = xyflowVersion
    ? new RegExp(
        `^  ['"]?@xyflow/system@${escapeRegex(xyflowVersion)}(?:\\([^)]*\\))?['"]?:\\s*$`,
      )
    : null;
  const anyPattern = /^ {2}['"]?@xyflow\/system@[^'":]+['"]?:\s*$/;

  const extractDepsAt = (startIdx) => {
    const deps = {};
    let inDeps = false;
    for (let i = startIdx + 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^\S/.test(line)) break;
      if (/^ {2}\S/.test(line)) break;
      if (/^ {4}dependencies:\s*$/.test(line)) {
        inDeps = true;
        continue;
      }
      if (/^ {4}\S/.test(line)) {
        inDeps = false;
        continue;
      }
      if (inDeps) {
        const match = line.match(
          /^ {6}['"]?([^'":\s]+)['"]?:\s*['"]?([^\s'"(]+)/,
        );
        if (match) {
          deps[match[1]] = match[2];
        }
      }
    }
    return deps;
  };

  if (exactPattern) {
    for (let i = snapshotsStart + 1; i < lines.length; i++) {
      if (/^\S/.test(lines[i])) break;
      if (exactPattern.test(lines[i])) {
        return extractDepsAt(i);
      }
    }
  }

  for (let i = snapshotsStart + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    if (anyPattern.test(lines[i])) {
      return extractDepsAt(i);
    }
  }

  return {};
}

/**
 * Builds the canonical ten-entry `esm.sh` importmap object from parsed
 * `package.json` metadata (with optional `pnpm-lock.yaml` fallback for
 * transitive `@xyflow/system` `d3-*` packages).
 *
 * @param {{dependencies?: Record<string, string>}} packageJson
 * @param {{lockfileText?: string}} [options]
 * @returns {Record<string, string>}
 */
export function buildImportMap(packageJson, options = {}) {
  const deps = packageJson?.dependencies;
  if (!deps || typeof deps !== 'object') {
    throw new Error(
      'Missing "dependencies" object in package.json when building importmap',
    );
  }

  const xyflowRaw = Object.hasOwn(deps, '@xyflow/system')
    ? deps['@xyflow/system']
    : undefined;
  const xyflowVersion =
    xyflowRaw !== undefined
      ? stripVersionRange(xyflowRaw, '@xyflow/system')
      : undefined;

  let lockfileDeps = null;
  const getLockfileDeps = () => {
    if (lockfileDeps === null) {
      lockfileDeps = options.lockfileText
        ? parseLockfileDependencyVersions(options.lockfileText, xyflowVersion)
        : {};
    }
    return lockfileDeps;
  };

  const versions = {};
  for (const pkg of REQUIRED_IMPORTMAP_PACKAGES) {
    let rawVersion;
    if (Object.hasOwn(deps, pkg) && deps[pkg] !== undefined) {
      rawVersion = deps[pkg];
    } else {
      const fallbackDeps = getLockfileDeps();
      if (Object.hasOwn(fallbackDeps, pkg)) {
        rawVersion = fallbackDeps[pkg];
      }
    }

    if (rawVersion === undefined) {
      throw new Error(
        `Missing required dependency "${pkg}" for importmap (not found in package.json dependencies or pnpm-lock.yaml)`,
      );
    }

    versions[pkg] = stripVersionRange(rawVersion, pkg);
  }

  return {
    lit: `https://esm.sh/lit@${versions.lit}`,
    'lit/': `https://esm.sh/lit@${versions.lit}/`,
    '@lit-labs/signals': `https://esm.sh/@lit-labs/signals@${versions['@lit-labs/signals']}?external=lit`,
    '@xyflow/system': `https://esm.sh/@xyflow/system@${versions['@xyflow/system']}`,
    'd3-drag': `https://esm.sh/d3-drag@${versions['d3-drag']}`,
    'd3-force': `https://esm.sh/d3-force@${versions['d3-force']}`,
    'd3-hierarchy': `https://esm.sh/d3-hierarchy@${versions['d3-hierarchy']}`,
    'd3-interpolate': `https://esm.sh/d3-interpolate@${versions['d3-interpolate']}`,
    'd3-selection': `https://esm.sh/d3-selection@${versions['d3-selection']}`,
    'd3-zoom': `https://esm.sh/d3-zoom@${versions['d3-zoom']}`,
  };
}

/**
 * Reads root `package.json` (and `pnpm-lock.yaml` if present) at runtime and
 * returns the canonical ten-entry `esm.sh` importmap object.
 *
 * @param {string} [rootDir]
 * @returns {Record<string, string>}
 */
export function getImportMap(rootDir = DEFAULT_ROOT_DIR) {
  const packageJsonPath = path.join(rootDir, 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

  const lockfilePath = path.join(rootDir, 'pnpm-lock.yaml');
  const lockfileText = fs.existsSync(lockfilePath)
    ? fs.readFileSync(lockfilePath, 'utf8')
    : undefined;

  return buildImportMap(packageJson, {lockfileText});
}
