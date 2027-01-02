#!/usr/bin/env node
/**
 * Deterministic release-prep script for @ghchinoy/litflow.
 *
 * Usage:
 *   node scripts/release-prep.mjs [--dry-run] [--bump patch|minor|major|X.Y.Z]
 *   node scripts/release-prep.mjs --apply [--bump ...] [--skip-e2e] [--skip-docs] [--push]
 */

import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const ROOT = process.cwd();
const PKG_PATH = path.join(ROOT, 'package.json');
const CHANGELOG_PATH = path.join(ROOT, 'CHANGELOG.md');

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: opts.stdio ?? 'pipe',
  });
}

function runInherited(cmd, args) {
  execFileSync(cmd, args, {cwd: ROOT, stdio: 'inherit'});
}

function parseArgs(argv) {
  const opts = {
    apply: false,
    bump: 'auto',
    skipE2e: false,
    skipDocs: false,
    skipChecks: false,
    push: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--dry-run') opts.apply = false;
    else if (arg === '--skip-e2e') opts.skipE2e = true;
    else if (arg === '--skip-docs') opts.skipDocs = true;
    else if (arg === '--skip-checks') opts.skipChecks = true;
    else if (arg === '--push') opts.push = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--bump' && argv[i + 1]) opts.bump = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function getLatestTag() {
  try {
    return run('git', [
      'describe',
      '--tags',
      '--abbrev=0',
      '--match',
      'v*',
    ]).trim();
  } catch {
    return '';
  }
}

function getCommitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : 'HEAD';
  const raw = run('git', [
    'log',
    range,
    '--first-parent',
    '--pretty=format:%h%x09%s',
    '--no-decorate',
  ]).trim();
  if (!raw) return [];
  return raw.split('\n').map((line) => {
    const [sha, ...rest] = line.split('\t');
    return {sha, subject: rest.join('\t')};
  });
}

function classifyCommits(commits) {
  const groups = {Added: [], Changed: [], Fixed: [], Internal: []};
  let recommendedBump = 'patch';

  for (const c of commits) {
    const s = c.subject;
    if (/BREAKING CHANGE|^[a-z]+(\([^)]+\))?!:/i.test(s)) {
      recommendedBump = 'major';
    } else if (
      /^feat(\([^)]+\))?:/i.test(s) ||
      /Merge pull request #\d+ \(.*(feat|API|edgeTypes|reconnect|imperative)/i.test(
        s,
      )
    ) {
      if (recommendedBump !== 'major') recommendedBump = 'minor';
    }

    if (
      /^feat(\([^)]+\))?:/i.test(s) ||
      /imperative|edgeTypes|reconnect/i.test(s)
    ) {
      groups.Added.push(`- ${s} (\`${c.sha}\`)`);
    } else if (/^fix(\([^)]+\))?:/i.test(s) || /fix\(/i.test(s)) {
      groups.Fixed.push(`- ${s} (\`${c.sha}\`)`);
    } else if (
      /^perf|^refactor|^docs/i.test(s) ||
      /standardize|align/i.test(s)
    ) {
      groups.Changed.push(`- ${s} (\`${c.sha}\`)`);
    } else {
      groups.Internal.push(`- ${s} (\`${c.sha}\`)`);
    }
  }
  return {groups, recommendedBump};
}

function computeNextVersion(current, bumpArg, recommended) {
  if (/^\d+\.\d+\.\d+$/.test(bumpArg)) return bumpArg;
  const mode = bumpArg === 'auto' ? recommended : bumpArg;
  const parts = current.split('.').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error(`Invalid current version: ${current}`);
  }
  const [maj, min, pat] = parts;
  if (mode === 'major') return `${maj + 1}.0.0`;
  if (mode === 'minor') return `${maj}.${min + 1}.0`;
  if (mode === 'patch') return `${maj}.${min}.${pat + 1}`;
  throw new Error(`Invalid --bump value: ${bumpArg}`);
}

function formatChangelogSection(version, dateStr, groups) {
  const lines = [`## [${version}] - ${dateStr}`, ''];
  for (const heading of ['Added', 'Changed', 'Fixed', 'Internal']) {
    if (groups[heading].length > 0) {
      lines.push(`### ${heading}`, ...groups[heading], '');
    }
  }
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Usage: node scripts/release-prep.mjs [--dry-run] [--apply] [--bump patch|minor|major|X.Y.Z] [--skip-e2e] [--skip-docs] [--skip-checks] [--push]',
    );
    return;
  }

  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  const latestTag = getLatestTag();
  const commits = getCommitsSince(latestTag);
  if (commits.length === 0) {
    console.log(
      `No commits since ${latestTag || 'start'}. Nothing to release.`,
    );
    return;
  }

  const {groups, recommendedBump} = classifyCommits(commits);
  const nextVersion = computeNextVersion(
    pkg.version,
    opts.bump,
    recommendedBump,
  );
  const today = new Date().toISOString().slice(0, 10);
  const draftSection = formatChangelogSection(nextVersion, today, groups);

  console.log(`Current version : ${pkg.version}`);
  console.log(`Latest tag      : ${latestTag || '(none)'}`);
  console.log(`Commits         : ${commits.length}`);
  console.log(
    `Next version    : ${nextVersion} (recommended: ${recommendedBump})`,
  );
  console.log('\n--- Draft CHANGELOG.md section ---\n');
  console.log(draftSection);

  if (!opts.apply) {
    console.log(
      'Dry-run complete. Re-run with --apply to run quality gates, update files, commit, and tag.',
    );
    return;
  }

  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  if (branch !== 'main') {
    throw new Error(
      `Must be on main branch to release (currently on ${branch}).`,
    );
  }
  const dirty = run('git', ['status', '--porcelain']).trim();
  if (dirty) {
    throw new Error(`Working tree is not clean:\n${dirty}`);
  }

  if (!opts.skipChecks) {
    runInherited('pnpm', ['run', 'compile']);
    runInherited('pnpm', ['run', 'build']);
    runInherited('pnpm', ['test']);
    if (!opts.skipE2e) {
      runInherited('pnpm', ['run', 'test:e2e']);
    }
    if (!opts.skipDocs) {
      runInherited('pnpm', ['--dir', 'docs', 'install', '--frozen-lockfile']);
      runInherited('pnpm', ['run', 'docs:build']);
    }
    runInherited('pnpm', ['pack', '--pack-destination', '/tmp/litflow-pack']);
  }

  pkg.version = nextVersion;
  fs.writeFileSync(PKG_PATH, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  const changelog = fs.readFileSync(CHANGELOG_PATH, 'utf8');
  const firstHeadingIdx = changelog.search(/^##\s+/m);
  const updatedChangelog =
    firstHeadingIdx >= 0
      ? `${changelog.slice(0, firstHeadingIdx)}${draftSection}\n${changelog.slice(firstHeadingIdx)}`
      : `${changelog.trimEnd()}\n\n${draftSection}`;
  fs.writeFileSync(CHANGELOG_PATH, updatedChangelog, 'utf8');

  runInherited('git', ['add', 'package.json', 'CHANGELOG.md']);
  runInherited('git', ['commit', '-m', `chore(release): v${nextVersion}`]);
  runInherited('git', [
    'tag',
    '-a',
    `v${nextVersion}`,
    '-m',
    `Release v${nextVersion}`,
  ]);

  if (opts.push) {
    runInherited('git', ['push', 'origin', 'main', '--tags']);
  } else {
    console.log(
      `\nRelease v${nextVersion} prepared locally. Run:\n  git push origin main --tags`,
    );
  }
}

main();
