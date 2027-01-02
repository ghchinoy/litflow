export function validateCemSchema(manifest: unknown): {
  valid: boolean;
  errors: Array<{instancePath?: string; message?: string}>;
};

export function checkCem(options?: {cwd?: string}): {
  ok: boolean;
  errors: string[];
  elementCount?: number;
};
