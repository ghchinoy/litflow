import {expect, test, describe, beforeAll, afterEach, vi} from 'vitest';
import {html, render, type TemplateResult} from 'lit';
import {signal} from '@lit-labs/signals';
import type {Transform} from '@xyflow/system';
import {LitControls} from './lit-controls';
import {LitFlow} from './lit-flow';
import './lit-controls';
import './lit-flow';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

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

describe('LitControls', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('runs 0 renders during 60 pan-only updates and 20 sub-percent zoom updates, and 1 render per integer zoom change', async () => {
    const flow = await fixture<LitFlow>(html`
      <lit-flow show-controls></lit-flow>
    `);
    await flow.updateComplete;

    const controls = flow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls | null;
    expect(controls).not.toBeNull();
    await controls!.updateComplete;

    const controlsRenderSpy = vi.spyOn(controls!, 'render');
    const flowRenderSpy = vi.spyOn(flow, 'render');

    // 60 pan-only frames at zoom 1.0
    for (let i = 1; i <= 60; i++) {
      flow.viewport = {x: i * 10, y: -i * 5, zoom: 1};
      await controls!.updateComplete;
    }
    expect(controlsRenderSpy).toHaveBeenCalledTimes(0);
    expect(flowRenderSpy).toHaveBeenCalledTimes(0);

    // 20 sub-percent zoom updates that all round to 100%
    for (let i = 0; i < 20; i++) {
      const subPercentZoom = 0.996 + i * 0.0004; // 0.996 .. 1.0036 -> all round to 100
      flow.viewport = {x: 600 + i, y: -300, zoom: subPercentZoom};
      await controls!.updateComplete;
    }
    expect(controlsRenderSpy).toHaveBeenCalledTimes(0);
    expect(flowRenderSpy).toHaveBeenCalledTimes(0);

    // Integer zoom percentage changes -> 1 render per distinct rounded percentage
    const targetZooms = [1.01, 1.25, 1.5, 0.75, 2.0];
    for (let i = 0; i < targetZooms.length; i++) {
      const zoom = targetZooms[i];
      flow.viewport = {x: 0, y: 0, zoom};
      await controls!.updateComplete;

      const expectedPercent = Math.round(zoom * 100);
      const readout = controls!.shadowRoot?.querySelector('.zoom-readout');
      expect(readout?.textContent?.trim()).toBe(`${expectedPercent}%`);
      expect(readout?.getAttribute('aria-label')).toBe(
        `Reset zoom to 100% (currently ${expectedPercent}%)`,
      );
      expect(controlsRenderSpy).toHaveBeenCalledTimes(i + 1);
    }
    expect(flowRenderSpy).toHaveBeenCalledTimes(0);
  });

  test('syncs initial non-1.0 viewport zoom so first zoom readout is accurate', async () => {
    const flow = document.createElement('lit-flow') as LitFlow;
    flow.showControls = true;
    flow.viewport = {x: 40, y: 20, zoom: 1.5};
    document.body.appendChild(flow);
    await flow.updateComplete;

    const controls = flow.shadowRoot?.querySelector(
      'lit-controls',
    ) as LitControls | null;
    expect(controls).not.toBeNull();
    await controls!.updateComplete;

    const readout = controls!.shadowRoot?.querySelector('.zoom-readout');
    expect(readout?.textContent?.trim()).toBe('150%');
  });

  test('falls back to transformSignal when zoomPercentSignal is undefined', async () => {
    const transformSignal = signal<Transform>([0, 0, 1.25]);
    const controls = await fixture<LitControls>(html`
      <lit-controls .transformSignal="${transformSignal}"></lit-controls>
    `);

    const readout = controls.shadowRoot?.querySelector('.zoom-readout');
    expect(readout?.textContent?.trim()).toBe('125%');

    transformSignal.set([50, 25, 0.8]);
    await controls.updateComplete;
    expect(readout?.textContent?.trim()).toBe('80%');
  });

  test('prefers zoomPercentSignal over transformSignal when both are set and ignores transformSignal updates', async () => {
    const transformSignal = signal<Transform>([0, 0, 1]);
    const zoomPercentSignal = signal<number>(150);
    const controls = await fixture<LitControls>(html`
      <lit-controls
        .transformSignal="${transformSignal}"
        .zoomPercentSignal="${zoomPercentSignal}"
      ></lit-controls>
    `);

    const readout = controls.shadowRoot?.querySelector('.zoom-readout');
    expect(readout?.textContent?.trim()).toBe('150%');

    const renderSpy = vi.spyOn(controls, 'render');
    transformSignal.set([100, 200, 2]);
    await controls.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(0);
    expect(readout?.textContent?.trim()).toBe('150%');

    zoomPercentSignal.set(200);
    await controls.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(readout?.textContent?.trim()).toBe('200%');
  });

  test('directional pan buttons dispatch pan-viewport with expected dx, dy, and direction', async () => {
    const controls = await fixture<LitControls>(html`
      <lit-controls pan-step="80"></lit-controls>
    `);

    const received: Array<{dx: number; dy: number; direction: string}> = [];
    controls.addEventListener('pan-viewport', (e: Event) => {
      received.push(
        (e as CustomEvent<{dx: number; dy: number; direction: string}>).detail,
      );
    });

    (
      controls.shadowRoot?.querySelector('.pan-up') as HTMLButtonElement | null
    )?.click();
    (
      controls.shadowRoot?.querySelector(
        '.pan-left',
      ) as HTMLButtonElement | null
    )?.click();
    (
      controls.shadowRoot?.querySelector(
        '.pan-down',
      ) as HTMLButtonElement | null
    )?.click();
    (
      controls.shadowRoot?.querySelector(
        '.pan-right',
      ) as HTMLButtonElement | null
    )?.click();

    expect(received).toEqual([
      {dx: 0, dy: 80, direction: 'up'},
      {dx: 80, dy: 0, direction: 'left'},
      {dx: 0, dy: -80, direction: 'down'},
      {dx: -80, dy: 0, direction: 'right'},
    ]);
  });
});
