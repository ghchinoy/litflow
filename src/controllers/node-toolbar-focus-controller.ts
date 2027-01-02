import type {LitNodeToolbar} from '../lit-node-toolbar';

export type FocusableElement = HTMLElement | SVGElement;

const FOCUSABLE_CONTROL_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isElementHidden(el: Element): boolean {
  if (el.hasAttribute('hidden')) return true;
  if (el.getAttribute('aria-hidden') === 'true') return true;
  if (el.closest('[hidden]')) return true;
  if (el instanceof HTMLElement || el instanceof SVGElement) {
    if (el.style.display === 'none' || el.style.visibility === 'hidden') {
      return true;
    }
  }
  return false;
}

function isEditableControl(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    el.isContentEditable ||
    el.getAttribute('contenteditable') === 'true' ||
    el.getAttribute('contenteditable') === ''
  );
}

function getEventPrimaryTarget(e: Event): EventTarget | null {
  const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
  return path[0] ?? e.target;
}

export function getFocusableToolbarControls(
  container: HTMLElement,
): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_CONTROL_SELECTOR),
  ).filter((el) => !isElementHidden(el) && typeof el.focus === 'function');
}

export function handleToolbarRovingKeyDown(
  container: HTMLElement,
  e: KeyboardEvent,
): boolean {
  if (e.ctrlKey || e.altKey || e.metaKey) return false;
  if (
    e.key !== 'ArrowRight' &&
    e.key !== 'ArrowLeft' &&
    e.key !== 'Home' &&
    e.key !== 'End'
  ) {
    return false;
  }

  const target = getEventPrimaryTarget(e);
  if (isEditableControl(target)) return false;

  const controls = getFocusableToolbarControls(container);
  if (controls.length === 0) return false;

  const activeIndex = controls.findIndex(
    (el) => el === target || (target instanceof Node && el.contains(target)),
  );

  let nextIndex = 0;
  if (e.key === 'ArrowRight') {
    nextIndex = activeIndex === -1 ? 0 : (activeIndex + 1) % controls.length;
  } else if (e.key === 'ArrowLeft') {
    nextIndex =
      activeIndex === -1
        ? controls.length - 1
        : (activeIndex - 1 + controls.length) % controls.length;
  } else if (e.key === 'Home') {
    nextIndex = 0;
  } else if (e.key === 'End') {
    nextIndex = controls.length - 1;
  }

  e.preventDefault();
  e.stopPropagation();
  controls[nextIndex].focus({preventScroll: true});
  return true;
}

export interface NodeToolbarFocusHost {
  getToolbars(): Iterable<LitNodeToolbar>;
  getNodeElement(nodeId: string): HTMLElement | null;
  getNextFocusableAfterNode(nodeEl: HTMLElement): FocusableElement | null;
}

interface VisibleToolbarEntry {
  source: LitNodeToolbar;
  portal: LitNodeToolbar;
  controls: HTMLElement[];
}

/**
 * Shared keyboard focus controller coordinating focus handoff between
 * focused `<lit-node>` hosts in `.xyflow__nodes` and portaled
 * `<lit-node-toolbar>` overlays in `.xyflow__node-toolbars`.
 */
export class NodeToolbarFocusController {
  private readonly _host: NodeToolbarFocusHost;
  private readonly _lastOwnerByPortal = new WeakMap<LitNodeToolbar, string>();

  constructor(host: NodeToolbarFocusHost) {
    this._host = host;
  }

  private _getVisibleToolbarsForNode(nodeId: string): VisibleToolbarEntry[] {
    const entries: VisibleToolbarEntry[] = [];
    for (const source of this._host.getToolbars()) {
      if (!source.isConnected) continue;
      if (!source._getResolvedNodeIds().includes(nodeId)) continue;
      const portal = source._getPortalElement();
      if (
        !portal ||
        !portal.isConnected ||
        portal.hidden ||
        portal.style.display === 'none'
      ) {
        continue;
      }
      const controls = getFocusableToolbarControls(portal);
      if (controls.length === 0) continue;
      entries.push({source, portal, controls});
    }
    return entries;
  }

  private _findSourceForPortal(portal: LitNodeToolbar): LitNodeToolbar | null {
    for (const source of this._host.getToolbars()) {
      if (source._getPortalElement() === portal) {
        return source;
      }
    }
    return null;
  }

  private _resolveOwnerNodeId(
    portal: LitNodeToolbar,
    source: LitNodeToolbar | null,
  ): string | null {
    const resolvedIds = source ? source._getResolvedNodeIds() : [];
    const lastOwner = this._lastOwnerByPortal.get(portal);
    if (
      lastOwner &&
      (resolvedIds.length === 0 || resolvedIds.includes(lastOwner)) &&
      this._host.getNodeElement(lastOwner)
    ) {
      return lastOwner;
    }
    for (const id of resolvedIds) {
      if (this._host.getNodeElement(id)) {
        return id;
      }
    }
    return resolvedIds[0] ?? lastOwner ?? null;
  }

  handleNodeKeyDown(
    nodeEl: HTMLElement,
    nodeId: string,
    e: KeyboardEvent,
  ): boolean {
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) {
      return false;
    }

    const target = getEventPrimaryTarget(e);
    if (target !== nodeEl) {
      return false;
    }

    const toolbars = this._getVisibleToolbarsForNode(nodeId);
    if (toolbars.length === 0) {
      return false;
    }

    const first = toolbars[0];
    e.preventDefault();
    e.stopPropagation();
    this._lastOwnerByPortal.set(first.portal, nodeId);
    first.controls[0].focus({preventScroll: true});
    return true;
  }

  handleToolbarKeyDown(portal: LitNodeToolbar, e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.altKey || e.metaKey) return false;

    const source = this._findSourceForPortal(portal);
    const ownerNodeId = this._resolveOwnerNodeId(portal, source);
    const ownerNodeEl = ownerNodeId
      ? this._host.getNodeElement(ownerNodeId)
      : null;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      ownerNodeEl?.focus({preventScroll: true});
      return true;
    }

    if (handleToolbarRovingKeyDown(portal, e)) {
      return true;
    }

    if (e.key !== 'Tab') {
      return false;
    }

    const controls = getFocusableToolbarControls(portal);
    if (controls.length === 0) {
      return false;
    }

    const target = getEventPrimaryTarget(e);
    const activeIndex = controls.findIndex(
      (el) => el === target || (target instanceof Node && el.contains(target)),
    );

    if (e.shiftKey) {
      if (activeIndex > 0) {
        e.preventDefault();
        e.stopPropagation();
        controls[activeIndex - 1].focus({preventScroll: true});
        return true;
      }

      if (ownerNodeId) {
        const ownerToolbars = this._getVisibleToolbarsForNode(ownerNodeId);
        const portalIndex = ownerToolbars.findIndex(
          (entry) => entry.portal === portal,
        );
        if (portalIndex > 0) {
          const prev = ownerToolbars[portalIndex - 1];
          e.preventDefault();
          e.stopPropagation();
          this._lastOwnerByPortal.set(prev.portal, ownerNodeId);
          prev.controls[prev.controls.length - 1].focus({preventScroll: true});
          return true;
        }
      }

      if (ownerNodeEl) {
        e.preventDefault();
        e.stopPropagation();
        ownerNodeEl.focus({preventScroll: true});
        return true;
      }

      return false;
    }

    // Forward Tab
    if (activeIndex >= 0 && activeIndex < controls.length - 1) {
      e.preventDefault();
      e.stopPropagation();
      controls[activeIndex + 1].focus({preventScroll: true});
      return true;
    }

    if (ownerNodeId) {
      const ownerToolbars = this._getVisibleToolbarsForNode(ownerNodeId);
      const portalIndex = ownerToolbars.findIndex(
        (entry) => entry.portal === portal,
      );
      if (portalIndex >= 0 && portalIndex < ownerToolbars.length - 1) {
        const next = ownerToolbars[portalIndex + 1];
        e.preventDefault();
        e.stopPropagation();
        this._lastOwnerByPortal.set(next.portal, ownerNodeId);
        next.controls[0].focus({preventScroll: true});
        return true;
      }
    }

    if (ownerNodeEl) {
      const nextFocusable = this._host.getNextFocusableAfterNode(ownerNodeEl);
      if (nextFocusable) {
        e.preventDefault();
        e.stopPropagation();
        nextFocusable.focus({preventScroll: true});
        return true;
      }
    }

    return false;
  }
}
