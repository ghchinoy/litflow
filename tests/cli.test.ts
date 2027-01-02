// @vitest-environment node
import {describe, expect, test} from 'vitest';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {runCli} from '../src/cli/litflow-validate';

const VALID_JSON = JSON.stringify({
  nodes: [
    {id: '1', position: {x: 0, y: 0}, data: {label: 'One'}},
    {id: '2', position: {x: 200, y: 0}, data: {label: 'Two'}},
  ],
  edges: [{id: 'e1-2', source: '1', target: '2'}],
  viewport: {x: 0, y: 0, zoom: 1},
});

const INVALID_JSON = JSON.stringify({
  nodes: [
    {
      id: '1',
      parentId: '1',
      position: {x: 0, y: 0},
      data: {},
      style: {position: 'absolute'},
    },
    {id: '1', position: {x: 50, y: 0}, data: {}},
  ],
  edges: [
    {
      id: 'e1',
      source: '1',
      target: 'missing-node',
      label: {tag: 'div'},
    },
  ],
  viewport: {x: 0, y: 0, zoom: 1},
});

describe('litflow-validate CLI', () => {
  test('exits 0 on valid flow via stdin and prints structured JSON with --json', async () => {
    let stdout = '';
    let stderr = '';
    const code = await runCli(['--json'], {
      stdout: (s) => (stdout += s),
      stderr: (s) => (stderr += s),
      readStdin: async () => VALID_JSON,
      stdinIsTTY: false,
    });
    expect(code).toBe(0);
    expect(stderr).toBe('');
    const parsed = JSON.parse(stdout);
    expect(parsed).toEqual({
      source: '<stdin>',
      valid: true,
      errors: [],
      warnings: [],
    });
  });

  test('exits 1 on invalid flow and reports JSON Pointer paths', async () => {
    let stdout = '';
    const code = await runCli(['flow.json', '--json'], {
      stdout: (s) => (stdout += s),
      stderr: () => {},
      readFile: () => INVALID_JSON,
    });
    expect(code).toBe(1);
    const parsed = JSON.parse(stdout);
    expect(parsed.valid).toBe(false);
    const paths = parsed.errors.map((e: {path: string}) => e.path);
    expect(paths).toContain('/nodes/0/style/position');
    expect(paths).toContain('/nodes/0/parentId');
    expect(paths).toContain('/nodes/1/id');
    expect(paths).toContain('/edges/0/target');
    expect(paths).toContain('/edges/0/label/tag');
  });

  test('supports --strict flag to fail on warnings', async () => {
    const withWarning = JSON.stringify({
      nodes: [{id: '1', position: {x: 0, y: 0}, data: {}}],
      edges: [{id: 'e1', source: '1', target: '1', markerEnd: 'custom-marker'}],
      viewport: {x: 0, y: 0, zoom: 1},
    });

    const nonStrictCode = await runCli(['flow.json'], {
      stdout: () => {},
      stderr: () => {},
      readFile: () => withWarning,
    });
    expect(nonStrictCode).toBe(0);

    const strictCode = await runCli(['flow.json', '--strict'], {
      stdout: () => {},
      stderr: () => {},
      readFile: () => withWarning,
    });
    expect(strictCode).toBe(1);
  });

  test('supports --node-type and --edge-type flags', async () => {
    const customFlow = JSON.stringify({
      nodes: [{id: '1', type: 'prompt', position: {x: 0, y: 0}, data: {}}],
      edges: [{id: 'e1', source: '1', target: '1', type: 'floating'}],
      viewport: {x: 0, y: 0, zoom: 1},
    });

    const code = await runCli(
      [
        '--node-type',
        'prompt=lit-gemini-prompt-node',
        '--edge-type',
        'floating',
        'flow.json',
      ],
      {
        stdout: () => {},
        stderr: () => {},
        readFile: () => customFlow,
      },
    );
    expect(code).toBe(0);
  });

  test('executes built dist/cli/litflow-validate.js binary on temp files', () => {
    const binPath = path.resolve(process.cwd(), 'dist/cli/litflow-validate.js');
    if (!fs.existsSync(binPath)) {
      return;
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'litflow-cli-'));
    try {
      const validFile = path.join(tmpDir, 'valid.json');
      const invalidFile = path.join(tmpDir, 'invalid.json');
      fs.writeFileSync(validFile, VALID_JSON, 'utf8');
      fs.writeFileSync(invalidFile, INVALID_JSON, 'utf8');

      const okRes = spawnSync(process.execPath, [binPath, validFile], {
        encoding: 'utf8',
      });
      expect(okRes.status).toBe(0);
      expect(okRes.stdout).toContain('OK');

      const failRes = spawnSync(
        process.execPath,
        [binPath, invalidFile, '--json'],
        {encoding: 'utf8'},
      );
      expect(failRes.status).toBe(1);
      const parsed = JSON.parse(failRes.stdout);
      expect(parsed.valid).toBe(false);
      expect(parsed.errors.length).toBeGreaterThanOrEqual(5);
    } finally {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    }
  });
});
