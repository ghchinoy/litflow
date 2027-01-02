/// <reference types="node" />
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, it, expect, afterEach} from 'vitest';

interface ValidationResult {
  ok: boolean;
  errors: string[];
  manifestCount: number;
  diskCount: number;
}

interface ValidatorModule {
  validateExamplesManifest: (options?: {
    examplesDir?: string;
    manifestPath?: string;
  }) => ValidationResult;
}

const validatorPath = '../scripts/validate-examples-manifest.mjs';

async function loadValidator(): Promise<ValidatorModule> {
  return (await import(validatorPath)) as ValidatorModule;
}

describe('examples/manifest.json drift validation', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  function makeTempExamples(
    files: string[],
    manifest: unknown,
  ): {examplesDir: string; manifestPath: string} {
    const examplesDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'litflow-manifest-test-'),
    );
    tempDirs.push(examplesDir);
    for (const rel of files) {
      const full = path.join(examplesDir, rel);
      fs.mkdirSync(path.dirname(full), {recursive: true});
      fs.writeFileSync(full, '<!DOCTYPE html><title>Test</title>');
    }
    const manifestPath = path.join(examplesDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    return {examplesDir, manifestPath};
  }

  it('validates the real repository examples/manifest.json with zero drift', async () => {
    const {validateExamplesManifest} = await loadValidator();
    const result = validateExamplesManifest();
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.manifestCount).toBeGreaterThanOrEqual(23);
    expect(result.manifestCount).toBe(result.diskCount);
  });

  it('fails when an HTML file under examples/*/ is missing from manifest.json', async () => {
    const {validateExamplesManifest} = await loadValidator();
    const {examplesDir, manifestPath} = makeTempExamples(
      ['basic/index.html', 'unregistered/index.html'],
      [
        {
          slug: 'basic',
          title: 'Basic',
          category: 'Basic Features',
          difficulty: 'beginner',
          tags: ['nodes'],
          description: 'Basic example',
          entry: 'basic/index.html',
        },
      ],
    );
    const result = validateExamplesManifest({examplesDir, manifestPath});
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.includes('unregistered/index.html')),
    ).toBe(true);
  });

  it('fails when a manifest entry points to a missing HTML file', async () => {
    const {validateExamplesManifest} = await loadValidator();
    const {examplesDir, manifestPath} = makeTempExamples(
      ['basic/index.html'],
      [
        {
          slug: 'basic',
          title: 'Basic',
          category: 'Basic Features',
          difficulty: 'beginner',
          tags: ['nodes'],
          description: 'Basic example',
          entry: 'basic/index.html',
        },
        {
          slug: 'ghost',
          title: 'Ghost',
          category: 'Basic Features',
          difficulty: 'beginner',
          tags: ['nodes'],
          description: 'Missing file',
          entry: 'ghost/index.html',
        },
      ],
    );
    const result = validateExamplesManifest({examplesDir, manifestPath});
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('ghost/index.html'))).toBe(
      true,
    );
  });

  it('supports multi-page directories like designer/index.html and designer/resizer.html', async () => {
    const {validateExamplesManifest} = await loadValidator();
    const {examplesDir, manifestPath} = makeTempExamples(
      ['designer/index.html', 'designer/resizer.html'],
      [
        {
          slug: 'designer',
          title: 'Designer',
          category: 'Tools & Editors',
          difficulty: 'advanced',
          tags: ['editor'],
          description: 'Designer example',
          entry: 'designer/index.html',
        },
        {
          slug: 'designer-resizer',
          title: 'Resizer',
          category: 'Tools & Editors',
          difficulty: 'intermediate',
          tags: ['resizer'],
          description: 'Resizer example',
          entry: 'designer/resizer.html',
        },
      ],
    );
    const result = validateExamplesManifest({examplesDir, manifestPath});
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });
});
