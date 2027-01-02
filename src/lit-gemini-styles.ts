const LIT_GEMINI_NODE_STYLE_ATTR = 'data-lit-gemini-node-styles';
const LIT_GEMINI_NODE_SHEET_MARKER = Symbol.for('lit-gemini-node.styles');

type MarkedCSSStyleSheet = CSSStyleSheet & {
  [LIT_GEMINI_NODE_SHEET_MARKER]?: boolean;
};

export const LIT_GEMINI_NODE_STYLES = `
lit-gemini-prompt-node,
lit-gemini-image-node {
  display: block;
}

lit-gemini-prompt-node .gemini-node,
lit-gemini-image-node .gemini-node {
  padding: 12px;
  background: var(--md-sys-color-surface-container-high);
  border-radius: var(
    --lit-flow-node-radius,
    var(--md-sys-shape-corner-small)
  );
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: 1px solid
    var(--lit-flow-node-border, var(--md-sys-color-outline, #74777f));
  box-shadow: var(--lit-flow-node-shadow, var(--md-sys-elevation-1));
  text-align: left;
  transition:
    border-color var(--lit-flow-transition-medium, 0.2s),
    box-shadow var(--lit-flow-transition-medium, 0.2s);
}

lit-gemini-prompt-node .gemini-node {
  width: 200px;
}

lit-gemini-image-node .gemini-node {
  width: 220px;
}

@media (prefers-reduced-motion: reduce) {
  lit-gemini-prompt-node .gemini-node,
  lit-gemini-image-node .gemini-node {
    transition-duration: 0s;
  }
}

lit-gemini-image-node .gemini-node.error {
  border-color: var(--md-sys-color-error, #ba1a1a);
}

lit-gemini-prompt-node[selected] .gemini-node,
lit-gemini-image-node[selected] .gemini-node {
  border: 3px solid
    var(
      --lit-flow-node-selected-border,
      var(--md-sys-color-primary, #005ac1)
    );
  box-shadow: var(
    --lit-flow-node-selected-shadow,
    var(--md-sys-elevation-3)
  );
  margin: -2px;
}
`;

const adoptedRoots = new WeakSet<Document | ShadowRoot>();
let sharedStyleSheet: MarkedCSSStyleSheet | null | undefined;

function getSharedStyleSheet(): MarkedCSSStyleSheet | null {
  if (sharedStyleSheet !== undefined) {
    return sharedStyleSheet;
  }
  try {
    if (
      typeof CSSStyleSheet !== 'undefined' &&
      typeof CSSStyleSheet.prototype.replaceSync === 'function'
    ) {
      const sheet = new CSSStyleSheet() as MarkedCSSStyleSheet;
      sheet.replaceSync(LIT_GEMINI_NODE_STYLES);
      sheet[LIT_GEMINI_NODE_SHEET_MARKER] = true;
      sharedStyleSheet = sheet;
      return sheet;
    }
  } catch {
    // Fall back to <style> injection when constructable stylesheets are unavailable.
  }
  sharedStyleSheet = null;
  return null;
}

function isStyleRoot(root: Node): root is Document | ShadowRoot {
  return (
    (typeof Document !== 'undefined' && root instanceof Document) ||
    (typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot)
  );
}

/**
 * Adopts the shared Gemini node stylesheet once per host root (Document or ShadowRoot),
 * falling back to a single `<style data-lit-gemini-node-styles>` element when
 * constructable stylesheets are unavailable.
 */
export function ensureGeminiNodeStyles(root: Node): void {
  if (!isStyleRoot(root) || adoptedRoots.has(root)) {
    return;
  }

  const sheet = getSharedStyleSheet();
  if (
    sheet &&
    'adoptedStyleSheets' in root &&
    Array.isArray(root.adoptedStyleSheets)
  ) {
    try {
      const alreadyAdopted = root.adoptedStyleSheets.some(
        (existing) =>
          existing === sheet ||
          (existing as MarkedCSSStyleSheet)[LIT_GEMINI_NODE_SHEET_MARKER] ===
            true,
      );
      if (!alreadyAdopted) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      }
      adoptedRoots.add(root);
      return;
    } catch {
      // Fall back to <style> injection if adopting the sheet fails (e.g. cross-document).
    }
  }

  const container =
    root instanceof Document ? (root.head ?? root.documentElement) : root;
  if (!container) {
    return;
  }

  if (!root.querySelector(`style[${LIT_GEMINI_NODE_STYLE_ATTR}]`)) {
    const doc =
      root instanceof Document ? root : (root.ownerDocument ?? document);
    const styleEl = doc.createElement('style');
    styleEl.setAttribute(LIT_GEMINI_NODE_STYLE_ATTR, '');
    styleEl.textContent = LIT_GEMINI_NODE_STYLES;
    container.appendChild(styleEl);
  }
  adoptedRoots.add(root);
}
