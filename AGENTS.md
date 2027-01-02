# Agent Instructions — LitFlow (`@ghchinoy/litflow`)

LitFlow integrates [`@xyflow/system`](https://xyflow.com/) with [Lit 3](https://lit.dev/) WebComponents and `@lit-labs/signals` to build framework-agnostic, Material 3 styled node-based UIs.

---

## Issue Tracking (Beads v1.4.2 + Dolt)

This project tracks work with **bd** (beads) backed by a local Dolt server (`.beads/`). Git `pre-commit` hooks are managed by **Lefthook** ([lefthook.yml](./lefthook.yml)), which runs staged ESLint and TypeScript (`pnpm run compile`) checks in parallel and chains `bd hooks run pre-commit` automatically whenever `bd` is available on `PATH` — do not manually run legacy SQLite `bd sync` commands.

```bash
bd ready                                # Find unblocked work
bd show <id>                            # View issue details
bd create "Title" --type task -p 2      # Create an issue
bd update <id> --status in_progress     # Claim work
bd close <id> --reason "..."            # Complete work
```

> **Sandbox note:** Because the Dolt server listens on a local loopback port (`127.0.0.1`), `bd` commands and `git commit` (when `bd` is installed and Lefthook chains `bd hooks run pre-commit`) require loopback/git access outside restrictive sandboxes. In clean environments without `bd`, Lefthook skips the Beads step gracefully while still running lint and typecheck.

---

## Runtime, Package Management & Tooling

- **Node.js**: `>=22.23.4` (enforced via `engines.node` in [package.json](./package.json) and [docs/package.json](./docs/package.json), and pinned in CI).
- **Package Manager**: **pnpm v12+** (`pnpm install`, `pnpm dev`, `pnpm run build`).
  - Build script approvals and transitive security overrides live in [pnpm-workspace.yaml](./pnpm-workspace.yaml) (`allowBuilds` + `overrides`) — pnpm 12 no longer reads `"pnpm"` keys from `package.json`.
  - Keep `eslint` listed directly in `devDependencies` alongside `gts` so `eslint . --max-warnings=0` finds `./node_modules/.bin/eslint` under pnpm's strict `node_modules` isolation.
- **Pre-Commit Hooks (Lefthook)**: Configured in [lefthook.yml](./lefthook.yml) and installed automatically during local `pnpm install` via `prepare` (skipped when `CI` is set).
  - Runs strict staged ESLint (`pnpm exec eslint --max-warnings=0 --no-warn-ignored {staged_files}`), `pnpm run compile`, and `bd hooks run pre-commit` (only when `bd` is installed) in parallel.
  - Useful manual commands:
    - `pnpm exec lefthook install` — reinstall Git hooks locally (use `pnpm exec lefthook install -f` if replacing an existing standalone Beads `.git/hooks/pre-commit` hook to avoid running `bd hooks run pre-commit` twice).
    - `pnpm exec lefthook run pre-commit` — run all configured pre-commit checks manually on currently staged files.
    - `pnpm run lint` / `pnpm run fix` / `pnpm run compile` — run full-repo lint, auto-fix, or TypeScript check manually.
- **Files Whitelist**: When updating `"files"` in `package.json`, always explicitly include `README.md`, `LICENSE`, and `CHANGELOG.md`, and exclude test files (`!src/**/*.test.ts`).
- **Node.js Module Context**: Check the nearest `package.json` for `"type": "module"`. Both root and `docs/` use ESM (`import`, `export default`, `import.meta.url`). CommonJS config files use the `.cjs` extension (`eslint.config.cjs`, `eslint.ignores.cjs`).

---

## Architecture & Coding Conventions

### Core Components
- `<lit-flow>` ([src/lit-flow.ts](./src/lit-flow.ts)): Root viewport, `XYPanZoom`/`XYDrag`/`XYHandle` orchestration, automatic layout engines (Hierarchical/Dagre, Organic/D3-Force, Tree/D3-Hierarchy), marquee selection, keyboard shortcuts, and subgraph isolation.
- `<lit-node>` ([src/lit-node.ts](./src/lit-node.ts)): Base reactive node using **Light DOM**.
- `<lit-handle>` ([src/lit-handle.ts](./src/lit-handle.ts)): Connection port component using **Light DOM**.
- `<lit-edge>` ([src/lit-edge.ts](./src/lit-edge.ts)): Standalone edge helper (canvas edges render via Lit `svg` templates inside `<lit-flow>`).
- `<lit-controls>`, `<lit-minimap>`, `<lit-sidebar>`, `<lit-node-toolbar>`, `<lit-schema-node>`, `<lit-chiclet>`, `<lit-gemini-prompt-node>`, `<lit-gemini-image-node>`: Built-in UI & AI/schema components.
- [src/store.ts](./src/store.ts): Fine-grained signal state container powered by `@lit-labs/signals`.
- [src/theme.ts](./src/theme.ts): Material 3 CSS design tokens (`m3Tokens`).

### Key Engineering Rules & Lessons Learned
- **State & Signals**: Components observing signals must extend `SignalLitElement` from [src/signal-lit-element.ts](./src/signal-lit-element.ts) (which centralizes the `SignalWatcher` type cast required to prevent `TS4020` declaration errors). Always unwrap signals (`.get()`) before passing state to `@xyflow/system`. Use `ReturnType<typeof signal<T>>` for store types.
- **Light DOM for Nodes & Handles**: `<lit-node>`, `<lit-handle>`, and custom nodes override `createRenderRoot() { return this; }` so `@xyflow/system` DOM utilities (`elementFromPoint`, attribute queries) work reliably inside `<lit-flow>`'s Shadow Root.
  - Keep `<lit-node>` **slot-free** (`_preLine()` single-line helper) so mounting nodes never creates quadratic per-node `<slot>` projections or Prettier indentation newlines inside `white-space: pre-line`.
  - Because Light DOM has no Shadow Root, use **conditional rendering** (`${this.selected ? html\`...\` : ''}`) rather than CSS `display: none` for toolbars/resizers, and rely on Lit's `@property({type: Boolean, reflect: true})` rather than manually syncing `hasAttribute` inside `willUpdate`.
  - Reflect critical attributes (`data-id`, `data-handlepos`, `data-handleid`, `data-nodeid`) so `@xyflow/system` sees them immediately.
  - Stop propagation of `mousedown` and `touchstart` in `<lit-handle>` so starting a connection does not drag the node, and preserve `inset: -9px` `::after` hit targets (`>= 24×24px`) plus `handle-activate` two-step click/keyboard connections.
- **Security Guards (`nodeTypes` & `node.style`)**: Keep `_resolveNodeTag` (`Object.hasOwn` + `CUSTOM_ELEMENT_TAG_RE`) before `unsafeStatic` and `_sanitizeNodeStyle` (`ALLOWED_NODE_STYLE_PROPS` + safe CSS value checks with `styleMap`). Never inject raw `node.type` tags or unvalidated CSS strings.
- **Boolean Attribute Conversion**: Lit treats any present boolean attribute (even `attr="false"`) as `true`. Always attach `converter: boolConverter` to boolean attributes on `<lit-flow>` (`show-controls`, `show-minimap`, `show-grid`, `pan-on-drag`, etc.).
- **Measurements & Two-Pass Layout (Render-Measure-Reflow)**: Batch handle/dimension updates in `_batchUpdateNodeDimensions` (`ResizeObserver`) and store handle bounds in `node.internals.handleBounds`. Bump `_graphVersion` only on structural graph or dimension changes so `<lit-minimap>` caches bounds/rects across pan/zoom. For auto-layout, render unmeasured nodes at `opacity: 0`, wait a double `requestAnimationFrame`, run layout with real dimensions, and reveal.
- **Lazy Dagre, Async Organic Layout & Stability**: Keep `dagre` dynamically imported via `loadDagre()` (`dist/dagre-*.js` lazy chunk) and time-slice D3-Force organic ticks across `requestAnimationFrame` frames, guarding commits with `_layoutGeneration` cancellation. Always stringify node/edge IDs in Dagre, initialize `new dagre.graphlib.Graph({multigraph: true})`, verify both endpoints exist via `g.hasNode(...)`, and pass `{}` to `g.setEdge(v, w, {}, name)`. Note that `docs:prepare` must copy `dist/*.js` chunks and `.gitignore` must ignore `docs/src/public/dagre-*.js` and `docs/src/public/rolldown-runtime-*.js`.
- **Interactive Performance**: Update `_state.transform` + `_viewport.style.transform` imperatively inside the `viewport` setter (`0` `<lit-flow>` renders per pan/zoom frame). Update `el.style.transform` directly during dragging (`XYDrag` tracked incrementally via `_dragElements`), disable CSS `transition` via `:active` / `.dragging`, and include `.xyflow__reveal-container` in `_isPaneClick` so pane clicks/marquee drags work even when zoomed/panned.
- **Subflows & Z-Index**: Call `updateAbsolutePositions` immediately after `adoptUserNodes` for nested coordinates; use non-negative `zIndex` values (`0` for groups, `1` for children) so nodes stay above the canvas background.
- **Keyboard & Accessibility (WCAG 2.2)**: Keep `tabindex="0"`, ARIA roles/labels, `:focus-visible` outlines, and an `aria-live="polite"` announcer across `.xyflow__renderer`, `.xyflow__node`, SVG edges, handles, controls, and sidebar `<button>` items; use `e.composedPath()[0]` in `_onKeyDown` to ignore Shadow DOM inputs; keep `type="button"`, `aria-label`, and `@media (forced-colors: active)` support.
- **Global Observability & State Persistence**: Dispatch bubbling, composed `change` events via `_notifyChange()` on all graph mutations. Custom nodes should dispatch `node-data-change` and persist state through `flow.nodes = ...` rather than mutating leaf DOM properties.
- **Decorators**: Root [tsconfig.json](./tsconfig.json) uses `experimentalDecorators: true` and `useDefineForClassFields: false` for Lit v3. Do not switch `tsconfig.json` to standard decorators.
- **TypeScript Declarations & Exports**: [tsconfig.types.json](./tsconfig.types.json) sets `"rootDir": "src"`, `"composite": false`, `"incremental": false`, `"noEmitOnError": true`, and excludes `src/**/*.test.ts` so declarations emit cleanly to `dist/index.d.ts` and `dist/theme.d.ts` matching `package.json` `exports` and [vite.config.ts](./vite.config.ts).

---

## Docs & Live Examples (`litflow.dev`)

- Documentation lives in `docs/` (Eleventy 3 + Diataxis structure) and deploys automatically via [.github/workflows/deploy-docs.yml](.github/workflows/deploy-docs.yml).
- **Syncing Examples**: `pnpm run docs:build` runs `docs:prepare` → Eleventy → [scripts/sync-docs-examples.sh](./scripts/sync-docs-examples.sh).
  - The sync script copies example subdirectories (preserving Eleventy's themed `/examples/index.html`), transpiles example `.ts` modules to `.js` via TypeScript (`experimentalDecorators: true`, `useDefineForClassFields: false`), rewrites `src/index.ts` / `src/lit-handle` imports to `public/`, and injects version-pinned `esm.sh` importmaps.
  - Importmap `esm.sh` versions for [docs/src/_includes/base.njk](./docs/src/_includes/base.njk) (via [docs/src/_data/project.js](./docs/src/_data/project.js)) and [scripts/sync-docs-examples.sh](./scripts/sync-docs-examples.sh) derive automatically from `package.json` (and `pnpm-lock.yaml` for transitive `@xyflow/system` `d3-*` packages) through [scripts/importmap.mjs](./scripts/importmap.mjs).
- **Browser Compatibility**: Avoid TypeScript decorators inside inline `<script type="module">` tags in `examples/**/*.html`; keep custom element classes in separate `.ts` files (transpiled for GitHub Pages by `sync-docs-examples.sh`) or standard JS.

---

## Stability & Quality Checklist

CI ([.github/workflows/ci.yml](./.github/workflows/ci.yml)) and Release ([.github/workflows/release.yml](./.github/workflows/release.yml)) share [.github/workflows/verify.yml](./.github/workflows/verify.yml), which runs `build`, `unit-lint`, `e2e`, and `docs` as separate stages (`unit-lint`, `e2e`, and `docs` run in parallel after `build` uploads `dist/`, aggregated by `verify` in CI). Before completing any feature, bug fix, or dependency update, run the local command for each stage:

1. **Typecheck & Build (`build`)**: Run `pnpm run compile && pnpm run build` and confirm `dist/index.d.ts`, `dist/theme.d.ts`, `dist/litflow.js`, and `dist/theme.js` emit cleanly.
2. **Unit Tests & Lint (`unit-lint`)**: Run `pnpm test` (runs `compile` → `vitest run` → `eslint . --max-warnings=0`). Write new component tests using Vitest + jsdom with Lit's native `render` fixture helper (avoid `@open-wc/testing`).
3. **E2E & Live Browser Verification (`e2e`)** (Playwright E2E + `benchmarks/ft8-benchmark.mjs`):
   - Run `pnpm run test:e2e` (or `CI=1 ./node_modules/.bin/playwright test --reporter=list`, which uses `./node_modules/.bin/vite` in `playwright.config.ts` to avoid `pnpm exec` teardown hangs) and `pnpm run benchmark -- --compare benchmarks/results/2026-12-31-v0.10.0-after.json`.
   - In the shared verification workflow ([.github/workflows/verify.yml](.github/workflows/verify.yml)), `~/.cache/ms-playwright` is cached by runner OS and the locked `@playwright/test` version in `pnpm-lock.yaml` (without `restore-keys` fallback): `pnpm exec playwright install chromium` runs only on cache misses, while `pnpm exec playwright install-deps chromium` always runs to install OS libraries on fresh runners.
   - `examples/auto-layout/index.html`: Nodes must not stack at `(0,0)` and must transition cleanly.
   - `examples/designer/resizer.html`: Toolbars and resize handle appear only on selection; resizing updates edges without visual lag.
   - `examples/overview/index.html`, `examples/designer/index.html`, `examples/schema-node/index.html`, `examples/dynamic-layout/index.html`: Verify rendering and core interactivity.
4. **Docs & Package Verification (`docs`)**: Run `pnpm --dir docs install --frozen-lockfile && pnpm run docs:build` (verify zero raw `.ts` imports remain in `docs/_site/examples/`) and `pnpm pack --ignore-scripts --pack-destination /tmp/litflow-pack` when changing exports or `files`.

---

## Releasing & Publishing (`@ghchinoy/litflow`)

Releases are automated via [.github/workflows/release.yml](.github/workflows/release.yml) using **npm OIDC Trusted Publishing** (with `--provenance --access public`) and automatic GitHub Release creation:

1. Verify all quality gates pass (`pnpm run compile && pnpm run build && pnpm test && pnpm run test:e2e && pnpm run docs:build`).
2. Add a `## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](./CHANGELOG.md) (used to auto-populate GitHub Release notes).
3. Bump `version` in `package.json`, commit on `main`, and create an annotated tag `vX.Y.Z` matching `package.json`.
4. Push `main` and the tag (`git push origin main --tags`). `.github/workflows/release.yml` verifies tag parity and runs the shared verification workflow ([.github/workflows/verify.yml](.github/workflows/verify.yml)) before publishing to npm with provenance and attaching the packed `.tgz` to a GitHub Release.

---

## Landing the Plane (Session Completion)

**When ending a work session**, complete all steps below. Work is not complete until `git push` succeeds:

1. **File beads** for any follow-up or deferred work (`bd create ...`).
2. **Run quality gates** (if code/config changed): `pnpm run compile && pnpm run build && pnpm test && pnpm run docs:build`.
3. **Update issue status**: Close finished beads (`bd close <id> --reason "..."`) and update in-progress items.
4. **Commit & Push to Remote** (stage explicit paths if unrelated local files exist):
   ```bash
   git pull --rebase
   git push
   git status -sb   # Must show clean and up to date with origin/main
   ```
5. **Hand off**: Summarize verification results, pushed commit SHAs, and any open blockers.
