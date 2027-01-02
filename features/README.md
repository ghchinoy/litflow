# LitFlow Behavioral & Visual Audit Suite (`features/`)

This directory holds **Riptide Gherkin** specifications and the [`suite.json`](./suite.json) manifest for periodic semantic visual craft & live-site audits of `https://litflow.dev` (paired with the fast Playwright CI gate in [`tests/e2e/`](../tests/e2e/)).

See [`RIPTIDE_BDD_PLAN.md`](./RIPTIDE_BDD_PLAN.md) for the full phased rollout plan and expected outcomes (`litflow-7yd.4`).

## Why Hybrid (Playwright + Riptide)?

Per the `litflow-av7` shootout:
- **Playwright (`tests/e2e/`)** runs on every PR in CI (~20s, $0, deterministic): enforces zero console/page/HTTP errors, exact Shadow DOM bounding-box non-overlap, `axe-core` accessibility checks, handle attribute regressions, and interactive behaviors across all 27 examples.
- **Riptide (`features/`)** runs periodically or post-deploy against live `https://litflow.dev`: verifies perceptual visual craft in plain English (e.g., open chevron vs. filled triangle arrowheads, dark-mode legibility, parallel edge separation, clean nested group collapse) with built-in Layer-1 CDP invariants and custom DOM predicates.

## Running the Suite

Via the Riptide MCP (`riptide_test`):

- **Dry-run matrix check (zero cost):** `riptide_test(target="features/suite.json", dry_run=true)`
- **Fast post-release `@smoke` subset (5 scenarios):** `riptide_test(target="features/suite.json", tags="@smoke", format="markdown")`
- **Targeted tag slice:** `riptide_test(target="features/suite.json", tags="@keyhive", format="markdown")`
- **Full visual audit (18 scenarios across 17 examples):** `riptide_test(target="features/suite.json", format="all")`

Generated scratch reports (`sessions/litflow-bdd-results.{md,json,xml}`) write to the gitignored `sessions/` directory.

## Baseline & Before/After Validation (`features/baselines/`)

To track perceptual quality across fixes and releases (mirroring `benchmarks/results/`):

1. Archive the initial failing or pre-change run under `features/baselines/<YYYY-MM-DD>-<version>-<scope>-before.{md,json}`.
2. Apply the fix, verify deterministic Playwright tests pass, and re-run Riptide against the updated page.
3. Archive the verified post-fix result as `features/baselines/<YYYY-MM-DD>-<version>-<scope>-after.{md,json}` so `FAIL → PASS` evidence is preserved in Git.

Current baselines:
- [`baselines/2027-01-02-v0.18.0-smoke-before.md`](./baselines/2027-01-02-v0.18.0-smoke-before.md) (`.json`) — Initial Phase 1 `@smoke` baseline (`4/5 PASS`; `overview_showcase FAIL` surfaced `litflow-7yd.5`).
- [`baselines/2027-01-02-v0.18.0-overview-after.md`](./baselines/2027-01-02-v0.18.0-overview-after.md) (`.json`) — Post-fix `overview_showcase` verification for `litflow-7yd.5` (`FAIL → PASS`, 0 runtime/console errors, no edges cutting across text labels).

## Authoring Rules for Riptide Gherkin

1. **One end-state per scenario**: Riptide's Layer-3 verifier evaluates the final screenshot + Accessibility Tree. Split pre-action and post-action visual assertions (such as "unselected state" vs. "selected + resized state") into separate `Scenario:` blocks rather than multi-phase `When/Then/When/Then` chains.
2. **Tag scenarios** (`@smoke`, `@visual`, `@layout`, `@resizer`, `@schema`, `@markers`, `@handles`, `@overview`, `@designer`, `@theming`, `@validation`, `@edges`, `@subflows`, `@keyhive`, `@gemini`) so targeted subsets run quickly.
