# LitFlow Behavioral & Visual Audit Suite (`features/`)

This directory holds **Riptide Gherkin** specifications for periodic semantic visual craft & live-site audits of `https://litflow.dev` (paired with the fast Playwright CI gate in [`tests/e2e/`](../tests/e2e/)).

## Why Hybrid (Playwright + Riptide)?

Per the `litflow-av7` shootout:
- **Playwright (`tests/e2e/`)** runs on every PR in CI (<15s, $0, deterministic): enforces zero console/page/HTTP errors, exact Shadow DOM bounding-box non-overlap, handle attribute regressions (`data-handlepos`, `data-handleid`), and interactive behaviors across all 18 examples.
- **Riptide (`features/`)** runs periodically or post-deploy against live `https://litflow.dev`: verifies perceptual visual craft in plain English (e.g., open chevron vs. filled triangle arrowheads, clean horizontal port entry, readable top-down org chart layout) with built-in Layer-1 CDP invariants.

## Authoring Rules for Riptide Gherkin

1. **One end-state per scenario**: Riptide's Layer-3 verifier evaluates the final screenshot + Accessibility Tree. Split pre-action and post-action visual assertions (such as "unselected state" vs. "selected + resized state") into separate `Scenario:` blocks rather than multi-phase `When/Then/When/Then` chains.
2. **Tag scenarios** (`@visual`, `@layout`, `@resizer`, `@schema`, `@markers`, `@handles`, `@overview`) so you can run targeted subsets with `riptide_run(feature="features/examples-visual.feature", tags="@schema")`.
