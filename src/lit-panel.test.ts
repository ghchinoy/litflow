import {expect, test, describe, afterEach} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import {LitPanel, type PanelPosition} from './lit-panel';
import {LitControls} from './lit-controls';
import {LitMinimap} from './lit-minimap';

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

const ALL_POSITIONS: PanelPosition[] = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

describe('LitPanel and overlay widget positioning', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('LitPanel defaults to top-left, adds nopan/nowheel, and supports all six positions', async () => {
    const panel = await fixture<LitPanel>(html`
      <lit-panel><button type="button">Action</button></lit-panel>
    `);

    expect(panel).toBeInstanceOf(LitPanel);
    expect(panel.position).toBe('top-left');
    expect(panel.getAttribute('position')).toBe('top-left');
    expect(panel.classList.contains('nopan')).toBe(true);
    expect(panel.classList.contains('nowheel')).toBe(true);
    expect(panel.querySelector('button')?.textContent).toBe('Action');

    const slot = panel.shadowRoot?.querySelector('slot');
    expect(slot).not.toBeNull();
    expect(slot?.assignedElements().length).toBe(1);

    for (const pos of ALL_POSITIONS) {
      panel.position = pos;
      await panel.updateComplete;
      expect(panel.getAttribute('position')).toBe(pos);
    }
  });

  test('LitControls defaults to bottom-left, isolates events, and supports all six positions', async () => {
    const controls = await fixture<LitControls>(html`
      <lit-controls></lit-controls>
    `);

    expect(controls).toBeInstanceOf(LitControls);
    expect(controls.position).toBe('bottom-left');
    expect(controls.getAttribute('position')).toBe('bottom-left');
    expect(controls.classList.contains('nopan')).toBe(true);
    expect(controls.classList.contains('nowheel')).toBe(true);

    for (const pos of ALL_POSITIONS) {
      controls.position = pos;
      await controls.updateComplete;
      expect(controls.getAttribute('position')).toBe(pos);
    }
  });

  test('LitMinimap defaults to bottom-right, isolates events, and supports all six positions', async () => {
    const minimap = await fixture<LitMinimap>(html`
      <lit-minimap></lit-minimap>
    `);

    expect(minimap).toBeInstanceOf(LitMinimap);
    expect(minimap.position).toBe('bottom-right');
    expect(minimap.getAttribute('position')).toBe('bottom-right');
    expect(minimap.classList.contains('nopan')).toBe(true);
    expect(minimap.classList.contains('nowheel')).toBe(true);

    for (const pos of ALL_POSITIONS) {
      minimap.position = pos;
      await minimap.updateComplete;
      expect(minimap.getAttribute('position')).toBe(pos);
    }
  });
});
