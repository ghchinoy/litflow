import type {FlowValidationResult, ValidateFlowOptions} from './validate';

export type FlowValidator = (
  input: unknown,
  options?: ValidateFlowOptions,
) => FlowValidationResult;

let registeredFlowValidator: FlowValidator | null = null;

/**
 * Registers the default flow validator used synchronously by
 * `LitFlow.fromObject()` when `{ validate: true }` is passed without an
 * explicit `validator` callback. Importing `@ghchinoy/litflow/validate`
 * calls this automatically.
 */
export function registerFlowValidator(validator: FlowValidator | null): void {
  registeredFlowValidator = validator;
}

/**
 * Returns the currently registered flow validator, if any.
 */
export function getRegisteredFlowValidator(): FlowValidator | null {
  return registeredFlowValidator;
}
