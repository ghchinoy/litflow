import type {FlowValidationCode, FlowValidationDiagnostic} from './validate';

export type FlowErrorCode =
  '003' | '004' | '006' | '008' | 'litflow-001' | 'litflow-002';

export interface FlowErrorDetail {
  id: FlowErrorCode | FlowValidationCode;
  message: string;
  context?: Record<string, unknown>;
}

export const FLOW_ERROR_MESSAGES: Record<
  FlowErrorCode,
  (context?: Record<string, unknown>) => string
> = {
  '003': (context) => {
    const nodeType = context?.nodeType ? String(context.nodeType) : 'unknown';
    const tagName = context?.tagName ? String(context.tagName) : undefined;
    if (tagName) {
      return `Node type "${nodeType}" maps to invalid custom element tag "${tagName}". Using fallback "lit-node". Register a valid hyphenated custom element tag in flow.nodeTypes.`;
    }
    return `Node type "${nodeType}" not found in nodeTypes. Using fallback type "default". Register it on flow.nodeTypes before rendering.`;
  },
  '004': () =>
    'The parent container needs a width and a height to render the graph. Ensure <lit-flow> or its parent has explicit CSS dimensions (e.g. width: 100%; height: 600px).',
  '006': (context) => {
    const edgeId = context?.edgeId
      ? ` (edge id: "${String(context.edgeId)}")`
      : '';
    const missing: string[] = [];
    if (context?.missingSource) {
      missing.push(`source "${String(context.source ?? '')}"`);
    }
    if (context?.missingTarget) {
      missing.push(`target "${String(context.target ?? '')}"`);
    }
    const detail =
      missing.length > 0
        ? ` Missing ${missing.join(' and ')} in flow.nodes.`
        : '';
    return `Can't create edge${edgeId}. An edge needs a valid source and target node.${detail}`;
  },
  '008': (context) => {
    const handleType = context?.handleType
      ? String(context.handleType)
      : 'source';
    const handleId = context?.handleId ? String(context.handleId) : '';
    const edgeId = context?.edgeId ? String(context.edgeId) : '';
    const nodeId = context?.nodeId ? String(context.nodeId) : '';
    return `Couldn't create edge for ${handleType} handle id: "${handleId}" on node "${nodeId}", edge id: "${edgeId}". Verify that a matching <lit-handle data-handleid="${handleId}"> exists on the node.`;
  },
  'litflow-001': (context) => {
    const nodeId = context?.nodeId ? ` "${String(context.nodeId)}"` : '';
    const tagName = context?.tagName ? ` (<${String(context.tagName)}>)` : '';
    return `Custom node${nodeId}${tagName} uses Shadow DOM, which hides <lit-handle> elements from LitFlow handle measurement. Override createRenderRoot() { return this; } on custom node classes to render in Light DOM.`;
  },
  'litflow-002': () =>
    'fromObject() was called with { validate: true }, but no flow validator is registered. Import "@ghchinoy/litflow/validate", pass { validator } in FromObjectOptions, or call await flow.fromObjectValidated(snapshot, options).',
};

export class FlowDiagnostics {
  private readonly _host: EventTarget;
  private readonly _emitted = new Set<string>();

  constructor(host: EventTarget) {
    this._host = host;
  }

  /**
   * Emits a deduplicated `flow-error` event on the host element and logs a
   * `console.warn` message unless a listener calls `event.preventDefault()`.
   */
  warn(
    code: FlowErrorCode,
    targetId: string,
    context?: Record<string, unknown>,
  ): boolean {
    const cacheKey = `${code}:${targetId}`;
    if (this._emitted.has(cacheKey)) {
      return false;
    }
    this._emitted.add(cacheKey);

    const message = FLOW_ERROR_MESSAGES[code](context);
    const detail: FlowErrorDetail = context
      ? {id: code, message, context}
      : {id: code, message};

    const event = new CustomEvent<FlowErrorDetail>('flow-error', {
      detail,
      bubbles: true,
      composed: true,
      cancelable: true,
    });

    const notCanceled = this._host.dispatchEvent(event);
    if (notCanceled) {
      console.warn(`[LitFlow:${code}] ${message}`);
    }
    return true;
  }

  /**
   * Emits a deduplicated `flow-error` event for an offline/snapshot validation
   * diagnostic and logs a `console.warn` unless canceled via `preventDefault()`.
   */
  reportValidation(diagnostic: FlowValidationDiagnostic): boolean {
    const cacheKey = `${diagnostic.code}:${diagnostic.path}`;
    if (this._emitted.has(cacheKey)) {
      return false;
    }
    this._emitted.add(cacheKey);

    const context: Record<string, unknown> = {
      path: diagnostic.path,
      severity: diagnostic.severity,
      ...(diagnostic.hint ? {hint: diagnostic.hint} : {}),
    };
    const detail: FlowErrorDetail = {
      id: diagnostic.code,
      message: diagnostic.message,
      context,
    };

    const event = new CustomEvent<FlowErrorDetail>('flow-error', {
      detail,
      bubbles: true,
      composed: true,
      cancelable: true,
    });

    const notCanceled = this._host.dispatchEvent(event);
    if (notCanceled) {
      const loc = diagnostic.path ? ` (${diagnostic.path})` : '';
      console.warn(`[LitFlow:${diagnostic.code}]${loc} ${diagnostic.message}`);
    }
    return true;
  }

  /**
   * Clears the per-instance deduplication cache.
   */
  clear(): void {
    this._emitted.clear();
  }
}
