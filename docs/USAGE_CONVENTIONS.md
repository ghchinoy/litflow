# LitFlow Usage & Interaction Conventions

This document is the single source of truth for standardized interaction, editing, accessibility, and toolbar conventions in `@ghchinoy/litflow`. Future features, components, and pull requests should be reviewed against these conventions to keep graph editing predictable, safe, and self-discoverable across macOS, Windows, and Linux.

---

## 1. Selection & Multi-Select Semantics

### Single-Click Persistence
- Single-clicking (or pressing `Enter`/`Space` without modifier keys on) an **unselected** node or edge selects that item and clears all other selected nodes and edges.
- Single-clicking an **already-selected** node or edge **keeps it selected** (`selected: true`); it must **never** toggle off the clicked item when `multi` is `false`.
- Clicking empty canvas background (pane) or pressing `Escape` clears the current selection.

### Cross-Platform Multi-Select
- All pointer and keyboard multi-select checks **must** accept `e.shiftKey || e.metaKey || e.ctrlKey`:
  - **Pointer**: `Shift+Click`, `Cmd+Click` (macOS), and `Ctrl+Click` (Windows/Linux) toggle the clicked node or edge in the current selection without clearing other selected items.
  - **Keyboard**: `Shift+Enter`, `Cmd+Enter`, `Ctrl+Enter` (and `Space` with the same modifiers) toggle the focused node or edge in the current selection.
- When focus is inside an interactive form control (`input`, `textarea`, `select`, `button`, or `contenteditable`), node/edge keyboard selection handlers must yield to the focused control.

---

## 2. Marquee Selection

- `<lit-flow>` exposes `marqueeMode` (attribute `marquee-mode`): `'partial' | 'full'`, defaulting to `'partial'`.
  - **`'partial'` (default)**: Selects any node whose bounding box intersects the marquee `selectionBox`.
  - **`'full'`**: Selects a node only when its entire bounding box lies completely inside `selectionBox`.
- Edges are selected when both their `source` and `target` nodes are selected.
- Marquee drag is activated by:
  - Holding `Shift` and dragging on the canvas pane in `'pan'` mode (`Shift+Drag`), or
  - Dragging directly on the canvas pane when `selectionMode === 'select'`.
- Holding a multi-select modifier (`Shift`, `Cmd`, or `Ctrl`) during marquee selection preserves previously selected items.

---

## 3. Canvas Cursor & Mode Conventions

- `<lit-flow>` exposes `selectionMode` (attribute `selection-mode`): `'pan' | 'select'`, defaulting to `'pan'`.
- `.xyflow__renderer` reflects the active mode via `.mode-pan` / `.mode-select` classes and displays clear cursor cues:
  - **`selectionMode === 'pan'`**: `cursor: grab` at rest, and `cursor: grabbing` during active pan (via imperative `.dragging` class toggling inside `XYPanZoom`'s `onDraggingChange` callback so panning triggers zero `<lit-flow>` re-renders).
  - **`selectionMode === 'select'`**: `cursor: crosshair`.

---

## 4. Inline Label Editing

- **No blocking browser dialogs**: Never call synchronous `window.prompt()`, `window.alert()`, or `window.confirm()` during canvas editing or drag-and-drop.
- **Drop with `prompt-on-drop`**: When `promptOnDrop` (`prompt-on-drop`) is enabled on `<lit-flow>`, dropping a node immediately places it at the drop position with its default label and activates inline editing on that node.
- **Direct triggers on editable `<lit-node>` elements**:
  - Double-clicking a `<lit-node>` (ignoring clicks on `<lit-handle>`, `.resize-handle`, or `<lit-node-toolbar>`), or
  - Pressing `F2` while the node has focus (when not already inside an editable form field).
  - Custom or read-only nodes can opt out by setting `editable = false`.
- **Commit & Cancel Semantics**:
  - **`Enter`** or **`blur`**: Commits the edited label (falling back to the previous label if the input is blank/whitespace), exits edit mode, records an undo snapshot (if changed), updates `node.data.label`, and emits `nodes-change` with a `{id, type: 'replace', item}` change.
  - **`Escape`**: Cancels editing and reverts to the previous label without modifying graph state or history.
  - Pointer and click events inside the inline `<input>` stop propagation so text selection does not drag the node or clear selection.

---

## 5. Undo / Redo History Conventions

### Snapshot Boundaries & Drag Batching
- `<lit-flow>` includes a built-in bounded history stack capturing `{nodes, edges}` snapshots before:
  1. Node or edge deletion (`Delete` / `Backspace`)
  2. Node drop (`_onDrop`)
  3. Edge connection (`_completeConnection`)
  4. Node drag completion (**one snapshot per completed drag**, captured before the first pointer-move mutation and committed on drag end only if a node actually moved — never per pointer-move frame)
  5. Inline label edit commit (`_onNodeLabelCommit`)
- Any new recorded edit clears the redo stack.

### Capacity & Controlled-Host Opt-Out
- `historyLimit` (attribute `history-limit`, default `50`): Bounds both undo and redo stack lengths to keep memory usage predictable.
- `disableHistory` (attribute `disable-history`, default `false`): Allows controlled-state host applications that manage undo/redo externally to opt out completely. When enabled, snapshots are not recorded, `canUndo`/`canRedo` return `false`, and undo/redo keyboard shortcuts are not intercepted.

### Keyboard Shortcuts & Focus Guards
- **Undo**: `Cmd+Z` (macOS) / `Ctrl+Z` (Windows & Linux).
- **Redo**: `Cmd+Shift+Z` (macOS) / `Ctrl+Shift+Z` or `Ctrl+Y` (Windows & Linux).
- **Input Focus Guard**: Shortcuts in `_onKeyDown` inspect `e.composedPath()[0]` (to detect inputs inside nested Shadow DOM custom nodes) and ignore events originating from `HTMLInputElement`, `HTMLTextAreaElement`, `HTMLSelectElement`, or `contenteditable` elements.

### Public API & Accessibility Announcements
- `<lit-flow>` exposes:
  - `undo(): boolean`
  - `redo(): boolean`
  - `canUndo: boolean`
  - `canRedo: boolean`
- Successful `undo()` and `redo()` operations announce status updates through `<lit-flow>`'s existing `aria-live="polite"` region.

---

## 6. `LitControls` Toolbar Conventions

`<lit-controls>` (mounted when `show-controls` is enabled on `<lit-flow>`) provides discoverable, WCAG 2.2 accessible controls:

| Control | Behavior | Accessibility & State |
|---------|----------|-----------------------|
| **Zoom In** (`+`) | Scales viewport up via `panZoom.scaleBy(1.2)`. | `type="button"`, `aria-label="Zoom In"` |
| **Zoom Percentage** (`100%`) | Live readout bound to `FlowState.transform` signal; clicking resets zoom to `100%` (`panZoom.scaleTo(1)` + `reset-zoom` event). | `type="button"`, dynamic `aria-label="Reset zoom to 100% (currently N%)"` |
| **Zoom Out** (`-`) | Scales viewport down via `panZoom.scaleBy(1 / 1.2)`. | `type="button"`, `aria-label="Zoom Out"` |
| **Fit View** | Dispatches `fit-view` to fit visible nodes in the viewport. | `type="button"`, `aria-label="Fit View"` |
| **Pan / Select Mode Toggle** | Toggles `selectionMode` between `'pan'` and `'select'` via `selection-mode-change`. | `type="button"`, `aria-pressed="true\|false"`, dynamic `aria-label` |
| **Interactivity Lock Toggle** | Toggles canvas lock via `toggle-lock`, updating both `nodesDraggable` and `nodesConnectable`. | `type="button"`, `aria-pressed="true\|false"`, dynamic `aria-label` |

All toggle buttons visually distinguish `aria-pressed="true"` using Material 3 primary-container tokens and maintain `:focus-visible` outlines.

---

## 7. Event Compatibility Guarantees

All existing LitFlow custom events and payloads are preserved without breaking changes:

| Event | Payload (`event.detail`) | Notes |
|-------|--------------------------|-------|
| `nodes-change` | `{ changes: NodeChange[] }` | Compatible with `applyNodeChanges`; inline label commits emit `{ id, type: 'replace', item }`. |
| `edges-change` | `{ changes: EdgeChange[] }` | Compatible with `applyEdgeChanges`. |
| `selection-change` | `{ nodes: NodeBase[], edges: EdgeBase[] }` | Fired when selection changes via click, keyboard, marquee, or deletion. |
| `nodes-delete` | `{ nodes: NodeBase[] }` | Fired on `Delete`/`Backspace` removal of selected nodes. |
| `edges-delete` | `{ edges: EdgeBase[] }` | Fired on `Delete`/`Backspace` removal of selected edges. |
| `node-drop` | `{ node: NodeBase, event: DragEvent }` | Fired immediately when a node is dropped (including when `prompt-on-drop` opens inline editing). |
| `change` | `{ nodes: NodeBase[], edges: EdgeBase[] }` | Fired globally on graph mutations including undo/redo restoration. |
