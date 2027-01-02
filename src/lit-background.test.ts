import {expect, test, describe, afterEach} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import {signal} from '@lit-labs/signals';
import type {Transform} from '@xyflow/system';
import {LitBackground} from './lit-background';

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

describe('LitBackground', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('renders dots variant by default and syncs with transformSignal', async () => {
    const transformSignal = signal<Transform>([0, 0, 1]);
    const bg = await fixture<LitBackground>(html`
      <lit-background .transformSignal="${transformSignal}"></lit-background>
    `);

    expect(bg).toBeInstanceOf(LitBackground);
    expect(bg.variant).toBe('dots');

    let pattern = bg.shadowRoot?.querySelector('pattern');
    let circle = bg.shadowRoot?.querySelector('circle');
    expect(pattern).not.toBeNull();
    expect(circle).not.toBeNull();
    expect(pattern?.getAttribute('width')).toBe('20');
    expect(pattern?.getAttribute('height')).toBe('20');
    expect(pattern?.getAttribute('x')).toBe('0');
    expect(pattern?.getAttribute('y')).toBe('0');
    expect(circle?.getAttribute('r')).toBe('1');

    // Update transformSignal (pan + zoom)
    transformSignal.set([35, -15, 2]);
    await bg.updateComplete;

    pattern = bg.shadowRoot?.querySelector('pattern');
    circle = bg.shadowRoot?.querySelector('circle');
    // scaledGap = 20 * 2 = 40; x = 35 % 40 = 35; y = -15 % 40 = -15
    expect(pattern?.getAttribute('width')).toBe('40');
    expect(pattern?.getAttribute('height')).toBe('40');
    expect(pattern?.getAttribute('x')).toBe('35');
    expect(pattern?.getAttribute('y')).toBe('-15');
    // default dots size = 2 => scaledSize = 4 => radius = 2
    expect(circle?.getAttribute('r')).toBe('2');
  });

  test('renders lines and cross variants with line-width, size, offset, color, and bg-color', async () => {
    const linesBg = await fixture<LitBackground>(html`
      <lit-background
        variant="lines"
        gap="24, 32"
        line-width="2"
        offset="4, 6"
        color="#336699"
        bg-color="#f0f4f8"
        pattern-id="custom-lines"
      ></lit-background>
    `);

    const linesPattern = linesBg.shadowRoot?.querySelector('pattern');
    const linesPath = linesBg.shadowRoot?.querySelector('path');
    const linesSvg = linesBg.shadowRoot?.querySelector('svg');
    const linesRect = linesBg.shadowRoot?.querySelector('rect');

    expect(linesPattern?.getAttribute('id')).toBe('custom-lines');
    expect(linesRect?.getAttribute('fill')).toBe('url(#custom-lines)');
    expect(linesPattern?.getAttribute('width')).toBe('24');
    expect(linesPattern?.getAttribute('height')).toBe('32');
    expect(linesPattern?.getAttribute('patternTransform')).toBe(
      'translate(-16, -22)',
    );
    expect(linesPath?.getAttribute('stroke')).toBe('#336699');
    expect(linesPath?.getAttribute('stroke-width')).toBe('2');
    expect(linesPath?.getAttribute('d')).toBe('M12 0 V32 M0 16 H24');
    expect(linesSvg?.style.backgroundColor).toBe('rgb(240, 244, 248)');

    const crossBg = await fixture<LitBackground>(html`
      <lit-background
        variant="cross"
        gap="[30, 30]"
        size="8"
        line-width="1.5"
        color="#cc0000"
      ></lit-background>
    `);

    const crossPattern = crossBg.shadowRoot?.querySelector('pattern');
    const crossPath = crossBg.shadowRoot?.querySelector('path');
    expect(crossPattern?.getAttribute('width')).toBe('30');
    expect(crossPattern?.getAttribute('height')).toBe('30');
    expect(crossPattern?.getAttribute('patternTransform')).toBe(
      'translate(-4, -4)',
    );
    expect(crossPath?.getAttribute('stroke')).toBe('#cc0000');
    expect(crossPath?.getAttribute('stroke-width')).toBe('1.5');
    expect(crossPath?.getAttribute('d')).toBe('M4 0 V8 M0 4 H8');
  });

  test('generates unique pattern IDs across multiple instances', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(
      html`
        <lit-background gap="20"></lit-background>
        <lit-background gap="100"></lit-background>
      `,
      container,
    );
    const [bg1, bg2] = Array.from(
      container.querySelectorAll('lit-background'),
    ) as LitBackground[];
    await Promise.all([bg1.updateComplete, bg2.updateComplete]);

    const id1 = bg1.shadowRoot?.querySelector('pattern')?.getAttribute('id');
    const id2 = bg2.shadowRoot?.querySelector('pattern')?.getAttribute('id');
    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe(id2);
    expect(bg1.shadowRoot?.querySelector('rect')?.getAttribute('fill')).toBe(
      `url(#${id1})`,
    );
    expect(bg2.shadowRoot?.querySelector('rect')?.getAttribute('fill')).toBe(
      `url(#${id2})`,
    );
  });
});
