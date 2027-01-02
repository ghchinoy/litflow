import fs from 'node:fs';
import process from 'node:process';
import {pathToFileURL} from 'node:url';
import {
  validateFlow,
  type FlowValidationDiagnostic,
  type FlowValidationResult,
  type ValidateFlowOptions,
} from '../validate';

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  readFile: (filePath: string) => string;
  readStdin: () => Promise<string>;
  stdinIsTTY: boolean;
}

export interface FileValidationOutput {
  source: string;
  valid: boolean;
  errors: FlowValidationDiagnostic[];
  warnings: FlowValidationDiagnostic[];
}

const HELP_TEXT = `Usage: litflow-validate [options] [file ...]

Validate LitFlow graph snapshot JSON files (or stdin) offline.

Options:
  --json                   Output structured JSON diagnostics
  --strict                 Treat warnings as validation failures (exit 1)
  --node-type <name=tag>   Register a custom nodeType mapping (repeatable)
  --edge-type <name>       Register a custom edgeType name (repeatable)
  -h, --help               Show this help message

Examples:
  litflow-validate flow.json
  litflow-validate flow.json --json --strict
  cat flow.json | litflow-validate --json
  litflow-validate --node-type prompt=lit-gemini-prompt-node flow.json
`;

function formatHuman(outputs: FileValidationOutput[]): string {
  const lines: string[] = [];
  for (const out of outputs) {
    if (out.valid) {
      const warnSuffix =
        out.warnings.length > 0
          ? ` (${out.warnings.length} warning${out.warnings.length === 1 ? '' : 's'})`
          : '';
      lines.push(`OK ${out.source}${warnSuffix}`);
    } else {
      lines.push(
        `FAIL ${out.source} (${out.errors.length} error${out.errors.length === 1 ? '' : 's'}, ${out.warnings.length} warning${out.warnings.length === 1 ? '' : 's'})`,
      );
    }
    for (const diag of [...out.errors, ...out.warnings]) {
      const loc = diag.path || '/';
      lines.push(
        `  [${diag.severity.toUpperCase()}] ${diag.code} at ${loc}: ${diag.message}`,
      );
      if (diag.hint) {
        lines.push(`    hint: ${diag.hint}`);
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

function makeCliErrorResult(
  code: string,
  message: string,
  hint?: string,
): FlowValidationResult {
  const diagnostic: FlowValidationDiagnostic = {
    code: code as FlowValidationDiagnostic['code'],
    path: '',
    severity: 'error',
    message,
    ...(hint ? {hint} : {}),
  };
  return {
    valid: false,
    errors: [diagnostic],
    warnings: [],
  };
}

function defaultReadStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    process.stdin.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    process.stdin.on('error', reject);
  });
}

export async function runCli(
  argv: string[],
  ioOverrides: Partial<CliIo> = {},
): Promise<number> {
  const io: CliIo = {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    readFile: (filePath) => fs.readFileSync(filePath, 'utf8'),
    readStdin: defaultReadStdin,
    stdinIsTTY: Boolean(process.stdin.isTTY),
    ...ioOverrides,
  };

  let jsonMode = false;
  let strict = false;
  const nodeTypes: Record<string, string> = {};
  const edgeTypes: string[] = [];
  const files: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      io.stdout(HELP_TEXT);
      return 0;
    } else if (arg === '--json') {
      jsonMode = true;
    } else if (arg === '--strict') {
      strict = true;
    } else if (arg === '--node-type') {
      const pair = argv[++i];
      if (!pair || !pair.includes('=')) {
        io.stderr(
          'Error: --node-type requires a <name=tag> argument (e.g. --node-type custom=my-node).\n',
        );
        return 1;
      }
      const eqIdx = pair.indexOf('=');
      const name = pair.slice(0, eqIdx);
      const tag = pair.slice(eqIdx + 1);
      nodeTypes[name] = tag;
    } else if (arg === '--edge-type') {
      const name = argv[++i];
      if (!name) {
        io.stderr('Error: --edge-type requires a <name> argument.\n');
        return 1;
      }
      edgeTypes.push(name);
    } else if (arg.startsWith('-') && arg !== '-') {
      io.stderr(`Error: Unknown option "${arg}". Use --help for usage.\n`);
      return 1;
    } else {
      files.push(arg);
    }
  }

  if (files.length === 0) {
    if (io.stdinIsTTY) {
      io.stderr(HELP_TEXT);
      return 1;
    }
    files.push('-');
  }

  const options: ValidateFlowOptions = {
    strict,
    ...(Object.keys(nodeTypes).length > 0 ? {nodeTypes} : {}),
    ...(edgeTypes.length > 0 ? {edgeTypes} : {}),
  };

  const outputs: FileValidationOutput[] = [];

  for (const file of files) {
    const source = file === '-' ? '<stdin>' : file;
    let raw: string;
    try {
      raw = file === '-' ? await io.readStdin() : io.readFile(file);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const res = makeCliErrorResult(
        'FLOW_INVALID_TYPE',
        `Failed to read "${source}": ${message}`,
      );
      outputs.push({source, ...res});
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const res = makeCliErrorResult(
        'FLOW_INVALID_TYPE',
        `Invalid JSON in "${source}": ${message}`,
        'Fix the JSON syntax error before re-running litflow-validate.',
      );
      outputs.push({source, ...res});
      continue;
    }

    const res = validateFlow(parsed, options);
    outputs.push({source, ...res});
  }

  const allValid = outputs.every((o) => o.valid);

  if (jsonMode) {
    if (outputs.length === 1) {
      io.stdout(`${JSON.stringify(outputs[0], null, 2)}\n`);
    } else {
      io.stdout(
        `${JSON.stringify({valid: allValid, results: outputs}, null, 2)}\n`,
      );
    }
  } else {
    io.stdout(formatHuman(outputs));
  }

  return allValid ? 0 : 1;
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isDirectExecution) {
  runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      process.stderr.write(
        `Unexpected error: ${err instanceof Error ? err.message : String(err)}\n`,
      );
      process.exitCode = 1;
    },
  );
}
