import {describe, expect, test, afterEach} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {
  LitFlowCustomNodeBase,
  Position,
  ConnectionMode,
  type LitFlowCustomNodeProps,
  type NodeDataChangeEventDetail,
  type Align,
  type Dimensions,
  type InternalNodeBase,
} from './index';

interface TestNodeData extends Record<string, unknown> {
  label?: string;
  count?: number;
  color?: string;
}

@customElement('test-basic-custom-node')
class TestBasicCustomNode extends LitFlowCustomNodeBase<TestNodeData> {
  render() {
    return html`
      <div class="test-node-body">
        <span class="test-node-id">${this.nodeId}</span>
        <span class="test-node-label">${this.data.label ?? this.label}</span>
        <span class="test-node-count">${this.data.count ?? 0}</span>
      </div>
    `;
  }
}

@customElement('test-setter-custom-node')
class TestSetterCustomNode extends LitFlowCustomNodeBase<TestNodeData> {
  @property({type: Object})
  get data(): TestNodeData {
    return super.data;
  }

  set data(val: TestNodeData) {
    super.data = val;
    if (val && typeof val === 'object') {
      if (typeof val.color === 'string') {
        this.color = val.color;
      }
      if (typeof val.label === 'string') {
        this.label = val.label;
      }
    }
  }

  @property({type: String})
  color = '#000000';

  render() {
    return html`<div class="setter-node" data-color="${this.color}">
      ${this.label}:${this.color}
    </div>`;
  }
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

afterEach(() => {
  document.body.innerHTML = '';
});

describe('public re-exports from src/index.ts', () => {
  test('re-exports Position, ConnectionMode, LitFlowCustomNodeBase, and core types', () => {
    expect(Position.Top).toBe('top');
    expect(Position.Right).toBe('right');
    expect(Position.Bottom).toBe('bottom');
    expect(Position.Left).toBe('left');
    expect(ConnectionMode.Strict).toBe('strict');
    expect(ConnectionMode.Loose).toBe('loose');
    expect(typeof LitFlowCustomNodeBase).toBe('function');

    // Type-level checks for exported interfaces and @xyflow/system types
    const align: Align = 'center';
    const dims: Dimensions = {width: 100, height: 50};
    const propsCheck: Partial<LitFlowCustomNodeProps<TestNodeData>> = {
      nodeId: 'n1',
      data: {label: 'Test', count: 1},
      orientation: 'vertical',
    };
    const detailCheck: NodeDataChangeEventDetail<TestNodeData> = {
      id: 'n1',
      data: {count: 2},
    };
    const internalNodeTypeRef: InternalNodeBase | null = null;

    expect(align).toBe('center');
    expect(dims).toEqual({width: 100, height: 50});
    expect(propsCheck.nodeId).toBe('n1');
    expect(detailCheck.id).toBe('n1');
    expect(internalNodeTypeRef).toBeNull();
  });
});

describe('LitFlowCustomNodeBase', () => {
  test('renders in Light DOM and reflects data-id attribute', async () => {
    const el = await fixture<TestBasicCustomNode>(html`
      <test-basic-custom-node
        .nodeId="${'node-42'}"
        .data="${{label: 'Hello', count: 3}}"
      ></test-basic-custom-node>
    `);

    expect(el.shadowRoot).toBeNull();
    expect(el.getAttribute('data-id')).toBe('node-42');
    expect(el.querySelector('.test-node-id')?.textContent).toBe('node-42');
    expect(el.querySelector('.test-node-label')?.textContent).toBe('Hello');
    expect(el.querySelector('.test-node-count')?.textContent).toBe('3');

    el.nodeId = 'node-99';
    await el.updateComplete;
    expect(el.getAttribute('data-id')).toBe('node-99');
  });

  test('supports all nine injected properties with expected defaults and reflection', async () => {
    const el = await fixture<TestBasicCustomNode>(html`
      <test-basic-custom-node></test-basic-custom-node>
    `);

    expect(el.nodeId).toBe('');
    expect(el.data).toEqual({});
    expect(el.label).toBe('');
    expect(el.type).toBe('default');
    expect(el.selected).toBe(false);
    expect(el.resizable).toBe(false);
    expect(el.collapsed).toBe(false);
    expect(el.editing).toBe(false);
    expect(el.orientation).toBe('vertical');

    el.nodeId = 'n-1';
    el.data = {label: 'Custom', count: 7};
    el.label = 'Custom';
    el.type = 'customCard';
    el.selected = true;
    el.resizable = true;
    el.collapsed = true;
    el.editing = true;
    el.orientation = 'horizontal';
    await el.updateComplete;

    expect(el.getAttribute('data-id')).toBe('n-1');
    expect(el.getAttribute('type')).toBe('customCard');
    expect(el.hasAttribute('selected')).toBe(true);
    expect(el.hasAttribute('resizable')).toBe(true);
    expect(el.hasAttribute('collapsed')).toBe(true);
    expect(el.hasAttribute('editing')).toBe(true);
    expect(el.getAttribute('orientation')).toBe('horizontal');
  });

  test('emitDataChange dispatches bubbling composed node-data-change event', async () => {
    const el = await fixture<TestBasicCustomNode>(html`
      <test-basic-custom-node .nodeId="${'node-7'}"></test-basic-custom-node>
    `);

    const received: CustomEvent<NodeDataChangeEventDetail<TestNodeData>>[] = [];
    document.body.addEventListener('node-data-change', (e) => {
      received.push(e as CustomEvent<NodeDataChangeEventDetail<TestNodeData>>);
    });

    const dispatched = el.emitDataChange({count: 5});
    expect(dispatched).toBe(true);
    expect(received).toHaveLength(1);
    expect(received[0].bubbles).toBe(true);
    expect(received[0].composed).toBe(true);
    expect(received[0].detail).toEqual({id: 'node-7', data: {count: 5}});
  });

  test('emitDataChange is a no-op when nodeId is empty', async () => {
    const el = await fixture<TestBasicCustomNode>(html`
      <test-basic-custom-node></test-basic-custom-node>
    `);

    const received: Event[] = [];
    document.body.addEventListener('node-data-change', (e) => {
      received.push(e);
    });

    const dispatched = el.emitDataChange({count: 1});
    expect(dispatched).toBe(false);
    expect(received).toHaveLength(0);
  });

  test('subclasses overriding the data setter trigger updates cleanly', async () => {
    const el = await fixture<TestSetterCustomNode>(html`
      <test-setter-custom-node
        .nodeId="${'setter-1'}"
        .data="${{label: 'Swatch', color: '#ff0072'}}"
      ></test-setter-custom-node>
    `);

    expect(el.color).toBe('#ff0072');
    expect(el.label).toBe('Swatch');
    expect(el.querySelector('.setter-node')?.getAttribute('data-color')).toBe(
      '#ff0072',
    );

    el.data = {label: 'Updated', color: '#00ffaa'};
    await el.updateComplete;

    expect(el.color).toBe('#00ffaa');
    expect(el.label).toBe('Updated');
    expect(el.querySelector('.setter-node')?.textContent?.trim()).toBe(
      'Updated:#00ffaa',
    );
  });
});
