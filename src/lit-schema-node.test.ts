import {expect, test, describe, beforeAll, afterEach} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import './lit-flow';
import type {LitFlow} from './lit-flow';
import './lit-schema-node';
import {LitSchemaNode} from './lit-schema-node';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

function getSharedSchemaStyleTexts(root: Document | ShadowRoot): string[] {
  const texts: string[] = [];
  if ('adoptedStyleSheets' in root && Array.isArray(root.adoptedStyleSheets)) {
    for (const sheet of root.adoptedStyleSheets) {
      const css = Array.from(sheet.cssRules ?? [])
        .map((rule) => rule.cssText)
        .join('\n');
      if (css.includes('lit-schema-node')) {
        texts.push(css);
      }
    }
  }
  for (const styleEl of Array.from(
    root.querySelectorAll('style[data-lit-schema-node-styles]'),
  )) {
    texts.push(styleEl.textContent || '');
  }
  return texts;
}

async function fixture<T extends HTMLElement>(
  template: TemplateResult,
): Promise<T> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  render(template, container);
  const el = container.firstElementChild as T & {
    updateComplete?: Promise<boolean>;
  };
  if (el?.updateComplete) {
    await el.updateComplete;
  }
  return el;
}

describe('LitSchemaNode', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('is defined', () => {
    const el = document.createElement('lit-schema-node');
    expect(el).toBeInstanceOf(LitSchemaNode);
  });

  test('renders header label from data', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node .data="${{label: 'Gemini 3 Flash'}}"></lit-schema-node>
    `);
    const header = el.querySelector('.header');
    expect(header?.textContent).toContain('Gemini 3 Flash');
  });

  test('renders input handles based on schema', async () => {
    const schema = {
      type: 'object',
      properties: {
        prompt: {title: 'User Prompt', type: 'string'},
        temperature: {title: 'Temperature', type: 'number'},
      },
    };

    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node .data="${{inputSchema: schema}}"></lit-schema-node>
    `);

    const inputs = el.querySelectorAll('.port.input');
    expect(inputs.length).toBe(2);

    const labels = Array.from(
      el.querySelectorAll('.port.input .port-label'),
    ).map((l) => l.textContent);
    expect(labels).toContain('User Prompt');
    expect(labels).toContain('Temperature');

    const handles = el.querySelectorAll('lit-handle[type="target"]');
    expect(handles.length).toBe(2);
    handles.forEach((h) => {
      expect(h.getAttribute('data-handlepos')).toBe('left');
    });
  });

  test('renders output handles based on schema', async () => {
    const schema = {
      type: 'object',
      properties: {
        text: {title: 'Result Text', type: 'string'},
      },
    };

    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node .data="${{outputSchema: schema}}"></lit-schema-node>
    `);

    const outputs = el.querySelectorAll('.port.output');
    expect(outputs.length).toBe(1);

    const labels = Array.from(
      el.querySelectorAll('.port.output .port-label'),
    ).map((l) => l.textContent);
    expect(labels).toContain('Result Text');

    const handles = el.querySelectorAll('lit-handle[type="source"]');
    expect(handles.length).toBe(1);
    expect(handles[0].getAttribute('data-handlepos')).toBe('right');
  });

  test('renders non-color text status pills for working, success, and error', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node status="working"></lit-schema-node>
    `);
    expect(el.querySelector('.status-pill.working')?.textContent).toContain(
      'Running',
    );

    el.status = 'success';
    await el.updateComplete;
    expect(el.querySelector('.status-pill.success')?.textContent).toContain(
      'Done',
    );

    el.status = 'error';
    await el.updateComplete;
    expect(el.querySelector('.status-pill.error')?.textContent).toContain(
      'Error',
    );

    el.status = 'idle';
    await el.updateComplete;
    expect(el.querySelector('.status-pill')).toBeNull();
  });

  test('mounts persistent live status region and hides decorative status symbols', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node></lit-schema-node>
    `);
    const statusRegion = el.querySelector('.status-region');
    expect(statusRegion).not.toBeNull();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');

    el.status = 'working';
    await el.updateComplete;
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(
      statusRegion?.querySelector('.status-pill [aria-hidden="true"]')
        ?.textContent,
    ).toBe('⏳');

    el.status = 'error';
    await el.updateComplete;
    expect(statusRegion?.getAttribute('role')).toBe('alert');
    expect(
      statusRegion?.querySelector('.status-pill [aria-hidden="true"]')
        ?.textContent,
    ).toBe('⚠');
  });

  test('renders error details and dispatches schema-node-retry when status is error', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node
        data-id="schema-1"
        status="error"
        .data="${{label: 'Classifier', errorMessage: 'Upstream timeout'}}"
      ></lit-schema-node>
    `);

    const errorPanel = el.querySelector('.error-panel');
    expect(errorPanel).not.toBeNull();
    expect(errorPanel?.textContent).toContain('Upstream timeout');

    const retryBtn = el.querySelector('.retry-btn') as HTMLButtonElement;
    expect(retryBtn).not.toBeNull();

    const retryEvents: CustomEvent[] = [];
    el.addEventListener('schema-node-retry', (e) => {
      retryEvents.push(e as CustomEvent);
    });
    retryBtn.click();
    expect(retryEvents).toHaveLength(1);
    expect(retryEvents[0].detail.id).toBe('schema-1');

    // Default error message when none is supplied
    el.data = {label: 'Classifier'};
    await el.updateComplete;
    expect(el.querySelector('.error-message')?.textContent).toContain(
      'Execution failed.',
    );
  });

  test('renders explicit empty state when both input and output schemas have no properties', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node .data="${{label: 'Empty Node'}}"></lit-schema-node>
    `);

    const emptyState = el.querySelector('.empty-state');
    expect(emptyState).not.toBeNull();
    expect(emptyState?.textContent).toContain(
      'No input or output ports defined',
    );

    // Once a schema property is provided, empty state disappears
    el.inputSchema = {
      type: 'object',
      properties: {prompt: {title: 'Prompt', type: 'string'}},
    };
    await el.updateComplete;
    expect(el.querySelector('.empty-state')).toBeNull();
  });

  test('styles .status-pill.success with --lit-flow-status-success-text and accessible fallback', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node status="success"></lit-schema-node>
    `);

    expect(el.querySelector('style')).toBeNull();
    const sharedStyles = getSharedSchemaStyleTexts(document);
    expect(sharedStyles).toHaveLength(1);
    const cssText = sharedStyles[0];
    expect(cssText).toMatch(
      /\.status-pill\.success\s*\{[\s\S]*--lit-flow-status-success-text[\s\S]*--lit-flow-connection-valid,\s*#146c2e/,
    );

    const hexToLuminance = (hex: string) => {
      const clean = hex.replace('#', '');
      const [r, g, b] = [0, 2, 4].map((offset) => {
        const s = parseInt(clean.slice(offset, offset + 2), 16) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrastRatio = (fg: string, bg: string) => {
      const l1 = hexToLuminance(fg);
      const l2 = hexToLuminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    // Light mode: #146c2e on #ece6f0 (>= 5.33:1)
    expect(contrastRatio('#146c2e', '#ece6f0')).toBeGreaterThanOrEqual(5.33);
    // Dark mode: #4ade80 on #2d2d34 (>= 7.84:1)
    expect(contrastRatio('#4ade80', '#2d2d34')).toBeGreaterThanOrEqual(7.84);
  });

  test('uses --lit-flow-node-radius and renders 3px [selected] border with --lit-flow-node-selected-shadow', async () => {
    const el = await fixture<LitSchemaNode>(html`
      <lit-schema-node></lit-schema-node>
    `);
    el.selected = true;
    await el.updateComplete;
    expect(el.hasAttribute('selected')).toBe(true);

    expect(el.querySelector('style')).toBeNull();
    const sharedStyles = getSharedSchemaStyleTexts(document);
    expect(sharedStyles).toHaveLength(1);
    const cssText = sharedStyles[0];
    expect(cssText).not.toContain(':host');
    expect(cssText).toContain('--lit-flow-node-radius');
    expect(cssText).toContain('--md-sys-shape-corner-small');
    expect(cssText).not.toContain('--md-sys-shape-corner-medium');
    expect(cssText).toMatch(
      /lit-schema-node\[selected\]\s+\.node-container\s*\{[\s\S]*border:\s*3px solid[\s\S]*--lit-flow-node-selected-border[\s\S]*--lit-flow-node-selected-shadow/,
    );
  });

  test('adopts a single shared stylesheet when mounting multiple instances in document.body', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(
      html`
        <lit-schema-node .data="${{label: 'Node A'}}"></lit-schema-node>
        <lit-schema-node .data="${{label: 'Node B'}}"></lit-schema-node>
        <lit-schema-node .data="${{label: 'Node C'}}"></lit-schema-node>
      `,
      container,
    );
    const nodes = Array.from(
      container.querySelectorAll<LitSchemaNode>('lit-schema-node'),
    );
    await Promise.all(nodes.map((node) => node.updateComplete));

    expect(nodes).toHaveLength(3);
    expect(container.querySelectorAll('lit-schema-node style')).toHaveLength(0);
    expect(getSharedSchemaStyleTexts(document)).toHaveLength(1);
  });

  test('adopts a single shared stylesheet per LitFlow shadow root across multiple schema nodes', async () => {
    const flow = await fixture<LitFlow>(html`<lit-flow></lit-flow>`);
    flow.nodeTypes = {...flow.nodeTypes, schema: 'lit-schema-node'};
    flow.nodes = [
      {
        id: 's1',
        type: 'schema',
        position: {x: 0, y: 0},
        data: {label: 'Schema 1'},
      },
      {
        id: 's2',
        type: 'schema',
        position: {x: 250, y: 0},
        data: {label: 'Schema 2'},
      },
      {
        id: 's3',
        type: 'schema',
        position: {x: 500, y: 0},
        data: {label: 'Schema 3'},
      },
    ];
    await flow.updateComplete;

    const shadowRoot = flow.shadowRoot!;
    const schemaNodes = Array.from(
      shadowRoot.querySelectorAll<LitSchemaNode>('lit-schema-node'),
    );
    await Promise.all(schemaNodes.map((node) => node.updateComplete));

    expect(schemaNodes).toHaveLength(3);
    expect(shadowRoot.querySelectorAll('lit-schema-node style')).toHaveLength(
      0,
    );

    const sharedStyles = getSharedSchemaStyleTexts(shadowRoot);
    expect(sharedStyles).toHaveLength(1);
    expect(sharedStyles[0]).toContain('lit-schema-node .node-container');
    expect(sharedStyles[0]).not.toContain(':host');
  });

  test('guards disconnected elements and does not duplicate pre-existing fallback style nodes', async () => {
    const detached = document.createElement('lit-schema-node') as LitSchemaNode;
    expect(() => detached.connectedCallback()).not.toThrow();

    const host = document.createElement('div');
    const shadow = host.attachShadow({mode: 'open'});
    const existingStyle = document.createElement('style');
    existingStyle.setAttribute('data-lit-schema-node-styles', '');
    existingStyle.textContent = 'lit-schema-node { display: block; }';
    shadow.appendChild(existingStyle);
    document.body.appendChild(host);

    const node = document.createElement('lit-schema-node') as LitSchemaNode;
    shadow.appendChild(node);
    await node.updateComplete;

    expect(
      shadow.querySelectorAll('style[data-lit-schema-node-styles]'),
    ).toHaveLength(1);
    expect(node.querySelector('style')).toBeNull();
  });
});
