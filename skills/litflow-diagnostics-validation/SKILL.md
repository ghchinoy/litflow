---
name: litflow-diagnostics-validation
description: Use when debugging LitFlow runtime warnings via FlowDiagnostics and flow-error events, or enforcing connection validation rules and snap-to-grid constraints.
category: diagnostics-validation
apis:
  - LitFlow
  - FlowDiagnostics
  - FLOW_ERROR_MESSAGES
  - FlowErrorCode
  - FlowErrorDetail
  - Connection
attributes:
  - snap-to-grid
  - nodes-connectable
diagnostics:
  - "003"
  - "004"
  - "006"
  - "008"
  - litflow-001
---

# LitFlow Diagnostics & Connection Validation

Use this skill when handling `flow-error` diagnostics or validating interactive edge connections.

## 1. Handling `flow-error` Diagnostics

`FlowDiagnostics` dispatches deduplicated, bubbling, composed, cancelable `flow-error` events (`CustomEvent<FlowErrorDetail>`) on `<lit-flow>`. If no listener calls `event.preventDefault()`, LitFlow logs `console.warn('[LitFlow:<code>] <message>')`.

```ts
import type {FlowErrorDetail, LitFlow} from '@ghchinoy/litflow';

const flow = document.querySelector('lit-flow') as LitFlow;

flow.addEventListener('flow-error', (event) => {
  const {id, message, context} = (event as CustomEvent<FlowErrorDetail>).detail;
  event.preventDefault(); // Suppress default console.warn
  console.error('LitFlow diagnostic:', id, message, context);
});
```

## 2. Diagnostic Error Code Reference (`FlowErrorCode`)

| Code | Cause | Fix |
|------|-------|-----|
| `'003'` | `node.type` missing from `flow.nodeTypes` or mapped to an invalid custom element tag. | Register a valid hyphenated tag in `flow.nodeTypes` before rendering. |
| `'004'` | `<lit-flow>` or its parent container has `0` width or height. | Give `<lit-flow>` or its parent explicit CSS dimensions (e.g., `height: 600px`). |
| `'006'` | Edge references a `source` or `target` node ID not present in `flow.nodes`. | Ensure both endpoint node IDs exist in `flow.nodes` before adding the edge. |
| `'008'` | Edge specifies `sourceHandle` or `targetHandle` that does not match any `<lit-handle data-handleid="...">`. | Add a matching `<lit-handle data-handleid="...">` on the node or fix the edge handle ID. |
| `'litflow-001'` | Custom node renders into Shadow DOM, hiding `<lit-handle>` elements from measurement. | Override `createRenderRoot() { return this; }` on the custom node class. |

## 3. Connection Validation (`isValidConnection`) & Snap-to-Grid

Provide a predicate on `flow.isValidConnection` to accept or reject connections during drag and on connect:

```ts
import type {Connection, LitFlow} from '@ghchinoy/litflow';

const flow = document.querySelector('lit-flow') as LitFlow;

flow.isValidConnection = (connection: Connection) =>
  connection.source !== connection.target;

flow.addEventListener('connect-invalid', (event) => {
  const rejected = (event as CustomEvent<Connection>).detail;
  console.info('Rejected connection:', rejected);
});
```

- Valid connections emit `connect` (`CustomEvent<Connection>`).
- Rejected attempts emit `connect-invalid` (`CustomEvent<Connection>`).
- Enable grid snapping with `snap-to-grid` and configure `flow.snapGrid = [20, 20]` (default `[15, 15]`).
