---
layout: base.njk
title: Breadboard Deprecation & Migration
---

# Breadboard Deprecation & Migration

> **Removed (post-`v0.10.1`):** Breadboard is deprecated and no longer bundled with `@ghchinoy/litflow`. The vendored `src/breadboard/` engine, `scripts/sync-breadboard.sh`, the `@breadboard-ai/types` and `@breadboard-ai/utils` dependencies, and the `./breadboard/runner` and `./breadboard/lit-flow-runner` package exports have been removed.

## What Changed

- **Package exports removed:** `@ghchinoy/litflow/breadboard/runner` and `@ghchinoy/litflow/breadboard/lit-flow-runner`.
- **Dependencies removed:** `@breadboard-ai/types` and `@breadboard-ai/utils`.
- **Local `Schema` type:** `<lit-schema-node>` now uses a lightweight, framework-agnostic `Schema` interface exported from `@ghchinoy/litflow/nodes/schema` (and `@ghchinoy/litflow/all`).
- **Mock runner relocated:** The zero-dependency `MockRunner` used by the Schema Node showcase now lives in `examples/schema-node/mock-runner.ts`.

## Migration Path

LitFlow remains a **visualization and interaction layer** (`<lit-flow>`, `<lit-schema-node>`, `<lit-chiclet>`) decoupled from any specific execution runtime.

### 1. Replace `Schema` imports

```ts
// Before
import type {Schema} from '@breadboard-ai/types';

// After
import '@ghchinoy/litflow/nodes/schema';
import type {Schema} from '@ghchinoy/litflow/nodes/schema';
```

### 2. Register `<lit-schema-node>` on `flow.nodeTypes`

`<lit-flow>` initializes `nodeTypes` with only `default`, `input`, and `output` (plus `group`), so you must register `schema: 'lit-schema-node'` before assigning `type: 'schema'` to nodes — otherwise they fall back to `<lit-node>`:

```ts
const flow = document.querySelector('lit-flow')!;

flow.nodeTypes = {
  ...flow.nodeTypes,
  schema: 'lit-schema-node',
};

flow.nodes = [
  {
    id: 'prompt',
    type: 'schema',
    position: {x: 100, y: 100},
    data: {
      label: 'Prompt',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: {title: 'Prompt', type: 'string', behavior: ['llm-content']},
        },
      },
    },
  },
];
```

### 3. Connect your own execution runner

Emit standard `CustomEvent` lifecycle events (`start`, `nodestart`, `nodeend`, `output`, `error`, `end`) from any `EventTarget`-based adapter — for example, wrapping **Genkit JS**, the **Google GenAI SDK**, or a custom backend:

```ts
class MyRunner extends EventTarget {
  async run(inputs: Record<string, unknown>) {
    this.dispatchEvent(new CustomEvent('start', {detail: {timestamp: Date.now()}}));
    this.dispatchEvent(
      new CustomEvent('nodestart', {detail: {data: {node: {id: 'prompt'}}}}),
    );
    // ... execute step ...
    this.dispatchEvent(
      new CustomEvent('nodeend', {detail: {data: {node: {id: 'prompt'}, outputs: inputs}}}),
    );
    this.dispatchEvent(new CustomEvent('end', {detail: {timestamp: Date.now()}}));
  }
}
```

See the [Schema Node example](/examples/schema-node/) for a complete working demonstration.
