import {afterEach, describe, expect, test, vi} from 'vitest';
import {html, render} from 'lit';
import '../src/lit-flow';
import type {LitFlow} from '../src/lit-flow';
import type {FlowErrorDetail} from '../src/diagnostics';
import {registerFlowValidator} from '../src/validator-registry';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

async function fixture<T extends HTMLElement>(
  template: ReturnType<typeof html>,
): Promise<T> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  render(template, container);
  const el = container.firstElementChild as T & {
    updateComplete?: Promise<unknown>;
  };
  if (el?.updateComplete) {
    await el.updateComplete;
  }
  return el;
}

describe('fromObject() optional validation mode', () => {
  afterEach(() => {
    registerFlowValidator(null);
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  test('keeps backward-compatible default behavior without emitting validation diagnostics', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const events: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      events.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    const result = flow.fromObject({
      nodes: [
        {
          id: '1',
          position: {x: 0, y: 0},
          data: {label: 'Node 1'},
          style: {position: 'fixed', width: 120},
        },
      ],
      edges: [],
      viewport: {x: 0, y: 0, zoom: 1},
    });

    expect(result).toBeUndefined();
    expect(flow.nodes).toHaveLength(1);
    expect(events).toEqual([]);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  test('validates synchronously out of the box when validate: true is passed without a custom validator', async () => {
    registerFlowValidator(null);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const events: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      events.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    const result = flow.fromObject(
      {
        nodes: [
          {
            id: '1',
            position: {x: 0, y: 0},
            data: {label: 'Node 1'},
            style: {position: 'fixed', backgroundColor: '#fff'},
          },
        ],
        edges: [
          {
            id: 'e1',
            source: '1',
            target: 'missing-node',
            style: {fill: 'red'},
          },
        ],
        viewport: {x: 0, y: 0, zoom: 1},
      },
      {validate: true},
    );

    expect(result).toBeDefined();
    expect(result?.valid).toBe(false);
    expect(flow.nodes).toHaveLength(1);
    expect(events.map((e) => [e.id, e.context?.path])).toEqual([
      ['NODE_DISALLOWED_STYLE_PROP', '/nodes/0/style/position'],
      ['EDGE_MISSING_TARGET', '/edges/0/target'],
      ['EDGE_DISALLOWED_STYLE_PROP', '/edges/0/style/fill'],
    ]);
    expect(warnSpy).toHaveBeenCalledTimes(3);
  });

  test('emits structured FlowDiagnostics when explicit validator is passed to fromObject()', async () => {
    const {validateFlow} = await import('../src/validate');
    registerFlowValidator(null);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const events: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      events.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    const result = flow.fromObject(
      {
        nodes: [
          {
            id: '1',
            position: {x: 0, y: 0},
            data: {label: 'Node 1'},
            style: {position: 'fixed', backgroundColor: '#fff'},
          },
        ],
        edges: [
          {
            id: 'e1',
            source: '1',
            target: 'missing-node',
            style: {fill: 'red'},
          },
        ],
        viewport: {x: 0, y: 0, zoom: 1},
      },
      {validate: true, validator: validateFlow},
    );

    expect(result).toBeDefined();
    expect(result?.valid).toBe(false);
    expect(events.map((e) => [e.id, e.context?.path])).toEqual([
      ['NODE_DISALLOWED_STYLE_PROP', '/nodes/0/style/position'],
      ['EDGE_MISSING_TARGET', '/edges/0/target'],
      ['EDGE_DISALLOWED_STYLE_PROP', '/edges/0/style/fill'],
    ]);
    expect(warnSpy).toHaveBeenCalledTimes(3);
  });

  test('validates synchronously when @ghchinoy/litflow/validate registers the validator', async () => {
    const {validateFlow} = await import('../src/validate');
    registerFlowValidator(validateFlow);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const events: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      events.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    const result = flow.fromObject(
      {
        nodes: [
          {
            id: '1',
            position: {x: 0, y: 0},
            data: {label: 'Node 1'},
            style: {position: 'fixed', backgroundColor: '#fff'},
          },
        ],
        edges: [
          {
            id: 'e1',
            source: '1',
            target: 'missing-node',
            style: {fill: 'red'},
          },
        ],
        viewport: {x: 0, y: 0, zoom: 1},
      },
      {validate: true},
    );

    expect(result).toBeDefined();
    expect(result?.valid).toBe(false);
    expect(events.map((e) => [e.id, e.context?.path])).toEqual([
      ['NODE_DISALLOWED_STYLE_PROP', '/nodes/0/style/position'],
      ['EDGE_MISSING_TARGET', '/edges/0/target'],
      ['EDGE_DISALLOWED_STYLE_PROP', '/edges/0/style/fill'],
    ]);
    expect(warnSpy).toHaveBeenCalledTimes(3);
  });

  test('respects event.preventDefault() to suppress console.warn for validation diagnostics', async () => {
    const {validateFlow} = await import('../src/validate');
    registerFlowValidator(validateFlow);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const events: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      e.preventDefault();
      events.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    flow.fromObject(
      {
        nodes: [
          {
            id: '1',
            parentId: '1',
            position: {x: 0, y: 0},
            data: {},
          },
        ],
        edges: [],
      },
      {validate: true},
    );

    expect(events).toHaveLength(1);
    expect(events[0].id).toBe('NODE_CYCLIC_PARENT');
    expect(events[0].context?.path).toBe('/nodes/0/parentId');
    expect(warnSpy).not.toHaveBeenCalled();
  });

  test('fromObjectValidated() lazily loads validator and emits structured diagnostics', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    const events: FlowErrorDetail[] = [];
    flow.addEventListener('flow-error', (e) => {
      events.push((e as CustomEvent<FlowErrorDetail>).detail);
    });

    const result = await flow.fromObjectValidated({
      nodes: [
        {
          id: '1',
          parentId: '1',
          position: {x: 0, y: 0},
          data: {label: 'Node 1'},
          style: {position: 'fixed', backgroundColor: '#fff'},
        },
      ],
      edges: [],
      viewport: {x: 0, y: 0, zoom: 1},
    });

    expect(result.valid).toBe(false);
    expect(flow.nodes).toHaveLength(1);
    expect(events.map((e) => [e.id, e.context?.path])).toEqual([
      ['NODE_DISALLOWED_STYLE_PROP', '/nodes/0/style/position'],
      ['NODE_CYCLIC_PARENT', '/nodes/0/parentId'],
    ]);
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });
});
