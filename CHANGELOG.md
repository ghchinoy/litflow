# Changelog

All notable changes to this project will be documented in this file.

## [0.5.3] - 2026-12-30

### Security & Dependencies
- Resolved all 153 npm/pnpm advisories across root and `docs/` (`0` vulnerabilities).
- Upgraded `vite` (`^7.3.8`), `vitest` (`^4.1.12`), `typescript` (`^5.9.3`), `@xyflow/system` (`^0.0.84`), `@lit-labs/signals` (`^0.3.0`), `lit` (`^3.3.3`), `d3-*`, `idb`, `signal-polyfill`, and `@11ty/eleventy` (`^3.2.0`).
- Removed unused `@vitest/browser`, `@web/test-runner-playwright`, and `@open-wc/testing` dev dependencies, eliminating Node `DEP0151` warnings.
- Enforced `engines.node >= 22.23.4` and configured `pnpm-workspace.yaml` for pnpm 12 compatibility.

### Fixed
- **Packaging & TypeScript Declarations**: Fixed `tsconfig.types.json` (`rootDir: "src"`, excluded `*.test.ts`) so `dist/index.d.ts`, `dist/theme.d.ts`, and `dist/breadboard/*.d.ts` match `package.json` `exports`; added `vite.config.ts` entries for `./breadboard/runner` and `./breadboard/lit-flow-runner`; included `LICENSE` and excluded test files from published tarballs.
- **`LitNode` Selection Sync**: Removed the broken `willUpdate` attribute override that reset programmatic `node.selected = true` back to `false` before Lit reflected the attribute; switched toolbar container to conditional rendering.
- **`LitFlow` Core**: Fixed missing semicolon in node `styleString` concatenation, added `boolConverter` to `show-controls`, guarded `fitView()` against zero-dimension graphs, cleaned up listeners/instances in `disconnectedCallback()`, removed debug `console.log` spam, and added WCAG `aria-label`/`type="button"` attributes to `LitControls`.
- **Linting**: Added `eslint` directly to `devDependencies` so `gts lint` executes cleanly under pnpm's strict `node_modules` layout, and ignored vendored Breadboard engine/data paths.
- **Live Docs (`litflow.dev`)**: Updated `scripts/sync-docs-examples.sh` to transpile example `.ts` modules to `.js`, publish `breadboard/runner.js`, pin `esm.sh` importmap versions, and preserve Eleventy's themed `/examples/` index across all 18 showcases.

### Infrastructure
- Added `.github/workflows/ci.yml`, `.github/workflows/release.yml` (tag-driven npm OIDC Trusted Publishing + provenance + GitHub Release), and upgraded all workflow actions to Node 24-native majors.
- Expanded Vitest unit test coverage (`src/lit-flow.test.ts`, 15 passing tests).
- Consolidated `GEMINI.md` into `AGENTS.md` and completed Beads v1.4.2 + Dolt migration.

## 2025-12-26
- Packaging and Distribution (litflow-b9b)
- Implement manual edge connections (litflow-ycn)
- Investigate and fix node jumping on subsequent drags (litflow-v7y)
- Example: Custom Nodes with Lit templates (litflow-aop)
- Implement Controls and MiniMap components (litflow-04c)
- Example: Dynamic Interactivity (Add/Remove) (litflow-4bd)
- Integrate Lit Signals for state management (litflow-txd)
- Refactor store.ts to use @lit-labs/signals (litflow-jdv)
- Migrate from npm to pnpm (litflow-ytd)
- Example: Multiple Handles/Ports (litflow-e6c)
- Setup examples/ directory and base runner (litflow-8oj)

## 2025-12-27
- Example: Overview (litflow-59h)
- Implement project method in LitFlow (litflow-ypx)
- Tutorial: Building Static Documentation with LitFlow (litflow-vgd)
- Project Documentation System (Eleventy + Diataxis + gh-pages) (litflow-46j)
- Draft Welcome Landing Page (litflow-46j.5)
- Configure GitHub Actions Deployment (litflow-46j.4)
- Implement Live Example integration (litflow-46j.3)
- Migrate and structure docs using Diataxis (litflow-46j.2)
- Initialize Eleventy project in docs/ (litflow-46j.1)

## 2025-12-29
- Implement Real LitFlowRunner (litflow-wmj)
- Implement Mock Runner (litflow-wjn)
- Implement LitSchemaNode (litflow-ztw)
- Analysis: Phase 2 - Graph Execution (The Core) (litflow-i81)
- Designer: Integrate Drag & Drop Palette (litflow-aa8)
- Example: Inspector Designer with live JSON sync (litflow-0i5)

## 2026-01-03
- Feature: Dynamic Handle Orientation (litflow-766)
- Bug: Node movement lag vs Edges (litflow-a3q)
- Bug: Designer/Resizer UI visibility issues (litflow-e5o)
- Bug: Auto-Layout Dagre Stacking (litflow-87j)
- Example: Node Resizer & Toolbar (litflow-p3c)
- Specialized Layout Engines (litflow-f3m)
- Example: Organizational Chart (litflow-h83)
- The Tree Lens (D3-Hierarchy) (litflow-vd7)
- Advanced Layout & Topology Lenses (litflow-oog)
- Declarative Focus & Reactive Isolation (litflow-8vm)
- Smart Auto-Fit & Viewport Stability (litflow-bmb)
- The Organic Lens (D3-Force) (litflow-njk)
- Agentic Visual Reveal & Transitions (litflow-4hg)
- Implement Render-Measure-Reflow Cycle (litflow-t55)
- Docs: Pragmatic Use Findings (litflow-hf4.6)
- Epic: Tasker Integration Enhancements (litflow-hf4)
- Improvement: Define static styles on LitNode (litflow-hf4.7)
- Docs: "Getting Started" Tutorial (litflow-kev)
- Example: Subgraph Isolation API (litflow-c5l)
- Example: Zero-Config Automatic Layout (litflow-8np)
- Feature: Sub-Graph Focus/Isolate API (litflow-hf4.2)
- Feature: Built-in Layout Orchestration (litflow-hf4.1)
- Fix: TypeScript Type Fidelity (litflow-hf4.3)

## 2026-01-07
- Fix edge re-rendering on orientation change and documentation pathing (litflow-75t)

