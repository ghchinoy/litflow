/// <reference types="node" />
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, it, expect, afterEach} from 'vitest';

interface SkillsValidationResult {
  ok: boolean;
  errors: string[];
  skillCount: number;
  manifestCount: number;
}

interface SkillsValidatorModule {
  validateSkillsAndManifests: (options?: {
    rootDir?: string;
    skillsDir?: string;
  }) => SkillsValidationResult;
}

const validatorPath = '../scripts/validate-skills.mjs';

async function loadValidator(): Promise<SkillsValidatorModule> {
  return (await import(validatorPath)) as SkillsValidatorModule;
}

function copyFixtureRepo(tempDirs: string[]): string {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'litflow-skills-'));
  tempDirs.push(tmpRoot);

  const repoRoot = path.resolve('.');
  fs.cpSync(
    path.join(repoRoot, 'package.json'),
    path.join(tmpRoot, 'package.json'),
  );
  fs.cpSync(path.join(repoRoot, 'skills'), path.join(tmpRoot, 'skills'), {
    recursive: true,
  });
  fs.cpSync(
    path.join(repoRoot, '.claude-plugin'),
    path.join(tmpRoot, '.claude-plugin'),
    {recursive: true},
  );
  fs.cpSync(
    path.join(repoRoot, '.cursor-plugin'),
    path.join(tmpRoot, '.cursor-plugin'),
    {recursive: true},
  );
  fs.cpSync(path.join(repoRoot, 'src'), path.join(tmpRoot, 'src'), {
    recursive: true,
  });

  return tmpRoot;
}

describe('agent skills, JSON schemas, and plugin manifests validation', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('validates the real repository skills, schemas, manifests, and API parity', async () => {
    const {validateSkillsAndManifests} = await loadValidator();
    const result = validateSkillsAndManifests();
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.skillCount).toBeGreaterThanOrEqual(4);
    expect(result.manifestCount).toBe(2);
  });

  it('fails when a plugin manifest version diverges from package.json', async () => {
    const {validateSkillsAndManifests} = await loadValidator();
    const tmpRoot = copyFixtureRepo(tempDirs);
    const claudePath = path.join(tmpRoot, '.claude-plugin', 'plugin.json');
    const manifest = JSON.parse(fs.readFileSync(claudePath, 'utf8'));
    manifest.version = '0.0.1';
    fs.writeFileSync(claudePath, JSON.stringify(manifest, null, 2));

    const result = validateSkillsAndManifests({rootDir: tmpRoot});
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) =>
        e.includes('does not match package.json version'),
      ),
    ).toBe(true);
  });

  it('fails when a skill cites an API symbol not exported by src/index.ts', async () => {
    const {validateSkillsAndManifests} = await loadValidator();
    const tmpRoot = copyFixtureRepo(tempDirs);
    const skillPath = path.join(tmpRoot, 'skills', 'litflow-setup', 'SKILL.md');
    const content = fs.readFileSync(skillPath, 'utf8');
    fs.writeFileSync(
      skillPath,
      content.replace('  - LitFlow\n', '  - LitFlow\n  - NonExistentSymbol\n'),
    );

    const result = validateSkillsAndManifests({rootDir: tmpRoot});
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('NonExistentSymbol'))).toBe(
      true,
    );
  });

  it('fails when a skill cites an unknown diagnostic code', async () => {
    const {validateSkillsAndManifests} = await loadValidator();
    const tmpRoot = copyFixtureRepo(tempDirs);
    const skillPath = path.join(
      tmpRoot,
      'skills',
      'litflow-diagnostics-validation',
      'SKILL.md',
    );
    const content = fs.readFileSync(skillPath, 'utf8');
    fs.writeFileSync(
      skillPath,
      content.replace('  - litflow-001\n', '  - litflow-999\n'),
    );

    const result = validateSkillsAndManifests({rootDir: tmpRoot});
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('litflow-999'))).toBe(true);
  });

  it('fails when SKILL.md frontmatter violates the JSON Schema', async () => {
    const {validateSkillsAndManifests} = await loadValidator();
    const tmpRoot = copyFixtureRepo(tempDirs);
    const skillPath = path.join(tmpRoot, 'skills', 'litflow-setup', 'SKILL.md');
    const content = fs.readFileSync(skillPath, 'utf8');
    fs.writeFileSync(
      skillPath,
      content.replace('category: setup', 'category: invalid-category'),
    );

    const result = validateSkillsAndManifests({rootDir: tmpRoot});
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('invalid-category'))).toBe(
      true,
    );
  });
});
