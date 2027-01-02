# Changelog

All notable changes to this project will be documented in this file.

## [0.18.0] - 2027-01-02

### Added
- **Opt-In Viewport Culling with Spatial Grid Indexing (`#80`, `litflow-yg4.1`)**: Added `src/spatial-grid.ts` and opt-in viewport culling properties on `<lit-flow>` so large graphs can mount only visible nodes/edges inside the viewport without altering default `fitView` or auto-layout behavior.
- **Isolated Schema Generator & Opt-In Validation Injection (`#86`, `litflow-yg4.2`)**: Moved JSON Schema generation into `dist/internal/schema-generator.js`, narrowed `package.json` `sideEffects`, and added `fromObjectValidated()`, `registerFlowValidator()`, and `FromObjectOptions.validator`—while keeping the root `validateFlow` export and synchronous `flow.fromObject(snapshot, { validate: true })` backwards-compatible for `v0.18.x`.

## [0.17.0] - 2027-01-02

### Changed
- **Dedicated `zoomPercent` Signal for `<lit-controls>` (`#73`, `litflow-3fg.1`)**: Subscribed `<lit-controls>` to a rounded integer `zoomPercentSignal` so pan-only and sub-percent zoom updates trigger `0` redundant toolbar re-renders while preserving WCAG 2.2 readout labels.
- **Cached Edge Bundles & Visited-Set Reuse (`#79`, `litflow-3fg.2`)**: Cached edge bundle topology across drag, resize, position-only node updates, and marquee sweeps, and reused scratch `Set` instances in `_resolveEdgeEndpoint` with cycle safety.
- **Batched Layout Reads & Cached Toolbar/Handle Geometry (`#75`, `litflow-3fg.3`)**: Eliminated forced synchronous reflows during pan, drag, and resize by batching toolbar portal reads/writes, tracking portal dimensions via `ResizeObserver`, and computing handle bounds arithmetically during resize drags.
- **Imperative Selection Fast Path with No-Op Guards (`#85`, `litflow-3fg.4`)**: Added O(1) index/selection sets (`_nodeIndexMap`, `_selectedNodeIds`), imperative DOM patching for standard nodes/edges, no-op empty-pane click guards, and an imperative `_selectionToolbarHostRef` host preserving `v0.16.1` accessible labels.
- **History Controller Resize Coalescing & Shared Snapshots (`#82`, `litflow-3fg.5`)**: Coalesced continuous resize updates, added structural diffing before recording history snapshots, and shared immutable snapshots to reduce memory pressure on large graphs.

## [0.16.1] - 2027-01-02

### Fixed
- **Core Controls Accessibility & Alert Region (`#84`, `litflow-gjs.1`)**: Aligned visible labels, accessible names, `aria-pressed` toggle states, and live connection error alert announcements across `<lit-controls>` and `<lit-flow>`.
- **Accessible Edge Reconnection (`#83`, `litflow-gjs.2`)**: Added focusable, zoom-compensated edge reconnect anchors with keyboard and single-pointer click-to-connect support meeting WCAG 2.2 AA `>=24×24px` target sizes.
- **Node Editing Focus & Portaled Toolbar Handoff (`#81`, `litflow-gjs.3`)**: Restored focus to `<lit-node>` after inline editing completes or cancels, and added keyboard handoff for portaled `<lit-node-toolbar>` actions.
- **Example Border Contrast & Collapse Target Size (`#78`, `litflow-gjs.4`)**: Raised shared example border contrast tokens (`>=3:1`) and enlarged `.pane-collapse-btn` targets in Designer.
- **Example Landmarks & Predictable Navigation (`#76`, `litflow-gjs.5`)**: Upgraded `<litflow-example-shell>` with skip links, `<main id="main-content" tabindex="-1">` landmarks across example pages, and explicit Go button navigation.
- **Gemini Workflow Keyboard Scroll, Reflow & Heading (`#74`, `litflow-gjs.6`)**: Added semantic `<h1>`, keyboard-focusable scrollable `#snippets-drawer` and `<pre>` regions, and `320px` responsive wrapping CSS.
- **Keyhive Examples Accessibility (`#77`, `litflow-gjs.7`)**: Fixed ARIA roles, focus handling, and link underlines across `keyhive-beekem-paths` and `keyhive-inspector`.

## [0.16.0] - 2027-01-01

### Breaking Changes
- **Subpath Exports & Lazy D3 Layouts (`#53`)**: The root `@ghchinoy/litflow` entry now exports only core graph components (`<lit-flow>`, `<lit-node>`, `<lit-group-node>`, `<lit-node-resizer>`, `<lit-handle>`, `<lit-controls>`, `<lit-minimap>`, `<lit-background>`, `<lit-panel>`), pure edge helpers (`src/base-edge.ts`), layout/store/diagnostics/validation utilities, and theme tokens.
  - **Migration:** Import optional components via subpaths (`@ghchinoy/litflow/sidebar`, `@ghchinoy/litflow/node-toolbar`, `@ghchinoy/litflow/nodes/schema`, `@ghchinoy/litflow/nodes/gemini`, `@ghchinoy/litflow/chiclet`, `@ghchinoy/litflow/edge`), **or** switch to `import '@ghchinoy/litflow/all'` for a one-line drop-in migration.
  - Disabled `emitDecoratorMetadata` and switched `d3-force` / `d3-hierarchy` to lazy dynamic imports, reducing core bundle size by ~41 KiB raw / ~7 KiB gzip.

### Added
- **Shared Flow Contract, `validateFlow()` API, JSON Schemas & CLI (`#70`)**: Added `src/flow-contract.ts`, `validateFlow()`, generated JSON Schemas (`schemas/flow.schema.json`, `node.schema.json`, `edge.schema.json`, `viewport.schema.json`), and the `litflow-validate` CLI (`dist/cli/litflow-validate.js`).
- **Agent Skills, Plugin Manifests & `llms.txt` (`#67`)**: Bundled 4 modular `SKILL.md` guides (`skills/`), `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `scripts/validate-skills.mjs`, and Eleventy-generated `llms.txt` / `llms-full.txt`.
- **Custom Elements Manifest (`#69`)**: Added automated `custom-elements.json` generation (`pnpm run build:cem`) and parity checking (`pnpm run check:cem`) covering all 16 components.
- **`LitFlowCustomNodeBase` & `Position` Re-Export (`#66`)**: Exported typed `LitFlowCustomNodeBase` base class, re-exported `Position`, and handled `node-data-change` cleanly with updated guides and examples.
- **Opt-In `FlowHistoryController` & `FlowClipboardController` (`#71`)**: Added reusable Lit reactive controllers for undo/redo history and clipboard copy/paste workflows.
- **Generated API Reference & CI Parity (`#72`)**: Added `scripts/generate-api-reference.mjs` (checked in `docs:verify`) to keep `docs/src/reference/index.md` synced with source metadata.
- **Shared Example Shell (`#65`)**: Added `litflow-example-shell` Web Component and `examples/shared/example-base.css` across example pages.
- **Gemini AI Workflow Example & Shared Stylesheet (`beads_litflow-1so`)**: Deduplicated `<lit-gemini-prompt-node>` and `<lit-gemini-image-node>` styles via `src/lit-gemini-styles.ts` and added `examples/gemini-workflow/` with a zero-dep pluggable mock runner and backend snippets (`@google/genai`, Genkit JS, Go GenAI SDK).

### Fixed
- **CSS Cascades & Visual Cues (`#68`)**: Restored CSS cascades and added visual feedback cues for handles, connection previews, and edges.

## [0.15.0] - 2027-01-01

### Added
- **Responsive Layout Stylesheet for Examples (`#47`)**: Added shared `examples/shared/responsive.css` and mobile viewport handling across example pages so canvases and controls remain usable on narrow screens.
- **First-Party Zero-Cookie Docs Telemetry (`#55`)**: Added `docs/src/public/telemetry.js` for privacy-friendly, zero-cookie usage analytics on the docs and examples site, with unit and Playwright coverage.
- **Manifest-Driven Examples Gallery & Drift Check (`#63`)**: Unified local `examples/index.html` and docs gallery via `examples/manifest.json` with automated drift validation (`scripts/validate-examples-manifest.mjs`).
- **Lefthook Pre-Commit Quality Checks (`#51`)**: Added tracked `lefthook.yml` running staged ESLint, TypeScript compilation, and Beads chaining on commit.
- **Shared `SignalLitElement` Base Class (`#42`)**: Extracted centralized `SignalWatcher` base class to remove repeated type-cast boilerplate across reactive components.
- **Shared `applyChanges` & Dark-Mode Token Helpers (`#49`, `#50`)**: Extracted shared `applyChanges` graph-mutation helper and deduplicated dark-mode CSS tokens in `src/theme.ts`.

### Performance
- **Imperative Overlay DOM & Zero-Allocation Marquee (`#52`)**: Updated overlay transforms imperatively and avoided per-frame graph rerenders during marquee selection.
- **Shared `<lit-schema-node>` Stylesheet (`#48`)**: Adopted a single shared stylesheet per host root instead of injecting duplicate `<style>` elements per mounted node.
- **Memoized `<lit-minimap>` Node Rects (`#62`)**: Memoized minimap SVG node rects using Lit's `guard` directive to avoid redundant rerenders on viewport transforms.
- **O(1) Tree Layout Edge Indexing (`#64`)**: Indexed tree parent edges in a `Map` during stratification lookup instead of scanning edges linearly per node.
- **Gated Docs Scripts & Lazy Designer Iframe (`#61`)**: Gated LitFlow script loading via Eleventy frontmatter and lazy-loaded the Designer iframe, verified by `scripts/verify-docs-html.mjs`.

### Fixed & Hardened
- **CSS Resource Function Filtering (`#58`)**: Blocked CSS `image-set()` and related resource functions in `isSafeCssValue()`.
- **Resize Drag Isolation & Adaptive Toolbar Placement (`#60`)**: Isolated resize drags, clamped `120px` min-width, and added adaptive floating toolbar placement.
- **Semantic Tokens & Theming Sync (`#46`, `#56`)**: Unified built-in components on semantic design tokens / host color-mode and synced the theming showcase toolbar with active presets.
- **Onboarding Docs & Shared Importmap (`#57`, `#59`)**: Fixed consumer onboarding snippets and derived importmap entries from `scripts/importmap.mjs`.
- **Accessibility & Build Cleanup (`#43`, `#44`, `#45`, `#54`)**: Removed unused `SignalWatcher` mixin from `<lit-edge>` (with tests), replaced deprecated CSS `clip` with `clip-path` in `.sr-only`, renamed `build.rollupOptions` to `build.rolldownOptions` in `vite.config.ts`, and consolidated selection/change dispatch helpers.

### Deprecated (Coming in `v0.16.0`)
- **Root Entry Re-Exports for Optional Components (`#53`)**: In `v0.16.0`, the root `@ghchinoy/litflow` entry will stop registering 7 optional custom elements (`<lit-sidebar>`, `<lit-node-toolbar>`, `<lit-schema-node>`, `<lit-chiclet>`, `<lit-gemini-prompt-node>`, `<lit-gemini-image-node>`, and `<lit-edge>`). Migrate either to granular subpath imports (e.g. `@ghchinoy/litflow/sidebar`, `@ghchinoy/litflow/nodes/schema`) or `@ghchinoy/litflow/all` when `v0.16.0` ships.

## [0.14.0] - 2027-01-01

### Added
- **Built-in `<lit-group-node>`, Collapse, Edge Proxying, & `expandParent` (`#31`)**: Added `<lit-group-node>` with recursive multi-level collapse, non-mutating boundary edge proxying, expanded dimension caching, `expandAllGroups()`/`collapseAllGroups()`, and recursive `expandParent` sizing, plus the `examples/causal-encryption/` showcase.
- **Declarative Emphasis Sets & Non-Destructive Focus Modes (`#32`)**: Added `highlightedNodeIds`, `highlightedEdgeIds`, `focus-mode="dim" | "hide"`, and `FocusSubgraphOptions` (`{ mode, fitView }`), plus the `examples/keyhive-beekem-paths/` showcase.
- **Floating Edge Routing & Perimeter Geometry (`#33`)**: Added `edge-routing="floating" | "handles"` with per-edge overrides and `src/floating-edges.ts` geometry helpers, plus the `examples/floating-edges/` showcase.
- **Standalone `<lit-node-resizer>` & Portal-Layered `<lit-node-toolbar>` (`#36`)**: Built `<lit-node-resizer>` on `@xyflow/system`'s `XYResizer` (8 controls, min/max, `keepAspectRatio`, `snapToGrid`) and portaled `<lit-node-toolbar>` into `.xyflow__node-toolbars` so toolbars stay unscaled across zoom.
- **Composable `<lit-background>` & `<lit-panel>` Components (`#37`)**: Added `<lit-background>` and `<lit-panel>` with named overlay slots, `controls-position`, and `minimap-position` anchoring.
- **Pan-on-Scroll, `preventScrolling`, & Viewport Extents (`#28`)**: Exposed `pan-on-scroll`, `pan-on-scroll-mode`, `pan-on-scroll-speed`, `prevent-scrolling`, `nodeExtent`, and `translateExtent` on `<lit-flow>`.
- **Runtime Diagnostics & `flow-error` Event (`#30`)**: Added `FlowDiagnostics`, `FLOW_ERROR_MESSAGES`, and cancelable `flow-error` events for unregistered node types, zero-size `fitView`, missing edge endpoints, missing handles, and Shadow DOM custom nodes.
- **Designer Pan Toggle & Space/Middle-Drag Pan (`#38`)**: Gated marquee selection to primary button and added Spacebar temporary pan plus Select/Pan toolbar toggle in Designer.

### Improved (Accessibility & Design Tokens)
- **Designer Accessibility (`#27`)**: Fixed modal, toolbar, tablist, toast, and node ID accessibility contracts in `examples/designer/index.html`.
- **Semantic Contrast Tokens & Non-Color States (`#29`, `#40`)**: Added WCAG 1.4.11 contrast tokens, forced-colors mappings, minimap viewport outline, non-color stroke patterns/badges for connection states, and deduplicated live-region announcements.
- **Example Form Control Labels (`#34`)**: Added programmatic labels to remaining example form controls and integrated `@axe-core/playwright` checks.
- **Motion Tokens & Pause Control (`#35`)**: Centralized transition tokens, added `prefers-reduced-motion: reduce` guards, and added `animations-paused` + `<lit-controls>` pause/resume button.
- **Safe-Viewport Focus Auto-Pan & Delete Handoff (`#39`)**: Added overlay-aware focus auto-pan (`viewportInsets` + CSS custom property fallback) and DOM-order focus handoff on element deletion.
- **Keyboard Resize, Pan, & Focus Rings (`#41`)**: Added arrow-key resizing (with `Shift` 40px steps), viewport arrow-key panning on `.xyflow__renderer`, minimap keyboard navigation, and 2px `:focus-visible` outlines.

## [0.13.0] - 2027-01-01

### Added
- **Composed Pointer & Hover Events (`#22`)**: Added bubbling, composed `node-*`, `edge-*`, and `pane-*` pointer, hover, double-click, and `contextmenu` events on `<lit-flow>`, plus the `examples/keyhive-inspector/` showcase.
- **Multigraph Routing, Self-Loops, & Sanitized Edge Styling (`#24`)**: Added built-in parallel/bidirectional edge separation, self-loop routing scaled outside node bounds, sanitized `edge.style`/`edge.className`, Shadow DOM parts, matching marker colors, and the `examples/authority-multigraph/` showcase.
- **Pluggable `LayoutAdapter` Registry & Compound Dagre (`#25`)**: Added `LayoutAdapter`, `LayoutContext`, `LayoutOptions`, and `LayoutResult` exports, custom async adapter execution with abort/cancellation, compound Dagre layout support for nested `parentId` subflows, and the `examples/layout-adapters/` showcase.
- **WCAG 2.2 Target Sizes & Single-Pointer Controls (`#26`)**: Expanded `<lit-handle>` host target boxes (`>= 24×24px` under zoom-out), added directional pan and multi-select controls in `<lit-controls>`, click-to-center in `<lit-minimap>`, single-pointer Move/Resize toolbar actions, and `addNodeFromPalette()`.
- **Palette Click Wiring (`#20`)**: Wired `palette-add-node` listeners in `examples/drag-and-drop/` and `examples/overview/` with E2E coverage.
- **Release Checksums & Build Provenance (`#18`)**: Generated `SHA256SUMS` and attached `actions/attest-build-provenance@v4` attestations in `.github/workflows/release.yml`.

### Changed
- **Shared Reusable Verification Workflow (`#17`)**: Extracted `.github/workflows/verify.yml` so both `ci.yml` and `release.yml` run the full `build`, `unit-lint`, `e2e`, and `docs` stages.
- **Strict ESLint Across All Extensions (`#19`, `#21`)**: Switched `lint`/`fix` to `eslint . --max-warnings=0`, restored `@typescript-eslint/no-floating-promises`, `@typescript-eslint/no-unused-vars: error`, and `eqeqeq: error`, and fixed floating promises in `src/lit-controls.ts` and `src/lit-flow.ts`.

### Fixed
- **Defensive Setters, Node Error States, & Designer JSON Validation (`#23`)**: Hardened `nodes`/`edges` setters against nullish and non-object entries, added error/empty states in `LitGeminiImageNode`, `LitGeminiPromptNode`, and `LitSchemaNode`, and validated Designer JSON schema and clipboard rejections.

## [0.12.0] - 2027-01-01

### Removed
- **Deprecated Breadboard Engine & Exports (`beads_litflow-5sz`)**: Removed the vendored `src/breadboard/` engine, `scripts/sync-breadboard.sh`, `@breadboard-ai/types` and `@breadboard-ai/utils` dependencies, and the `./breadboard/runner` and `./breadboard/lit-flow-runner` package exports (`a8aa855`).

### Changed
- **Standalone Schema & Example Runner**: Replaced the `@breadboard-ai/types` `Schema` import in `src/lit-schema-node.ts` with a local `SchemaNodeSchema` interface, moved `MockRunner` to `examples/schema-node/mock-runner.ts`, and updated `docs/src/guides/breadboard.md` and `AGENTS.md` to reflect the Breadboard-free architecture.

## [0.11.0] - 2027-01-01

### Added
- **Imperative Instance API & Graph Utilities (`#12`)**: Added `getNodes`, `getNode`, `getEdges`, `getEdge`, `getNodesBounds`, `getIntersectingNodes`, `getNodeConnections`, `setNodes`, `setEdges`, `addNodes`, `addEdges`, `updateNode`, `updateNodeData`, `updateEdge`, `updateEdgeData`, `deleteElements`, `toObject`, `fromObject`, `getViewport`, `setViewport`, `getZoom`, `zoomIn`, `zoomOut`, `zoomTo`, `setCenter`, `fitBounds`, `screenToFlowPosition`, and `flowToScreenPosition` on `<lit-flow>`, plus `src/utils.ts` re-exports from `@xyflow/system`.
- **Edge Reconnect Anchors & Lifecycle Events (`#13`)**: Added SVG edge reconnect anchors (`.xyflow__edgeupdater`), `edges-reconnectable`, `reconnect-radius`, per-edge `reconnectable`, `reconnect-start`/`reconnect`/`reconnect-end` events, and `addEdge`/`reconnectEdge` helpers.
- **`edgeTypes` Registry, `BaseEdge`, & HTML `EdgeLabelRenderer` (`#14`)**: Added `edgeTypes` custom edge rendering, `BaseEdge`/`renderBaseEdge` and path helpers (`getBezierPath`, `getSmoothStepPath`, `getStraightPath`), and an HTML `.xyflow__edgelabel-renderer` layer replacing `<foreignObject>` edge labels.
- **Standardized Selection, Inline Editing, Undo/Redo, & Controls (`#15`)**: Added built-in bounded undo/redo history (`undo`, `redo`, `historyLimit`, `disableHistory`), inline node label editing (drop, double-click, `F2`), `marqueeMode` (`partial` | `full`), `Ctrl`/`Meta`/`Shift` multi-select parity, and `<lit-controls>` zoom readout, mode toggle, and lock toggle.
- **Deterministic Release Prep Script**: Added `scripts/release-prep.mjs` (`pnpm run release:prep`) for preflight checks, commit classification, quality-gate execution, `CHANGELOG.md`/`package.json` updates, and annotated tagging.

### Changed
- **Imperative Drag & Resize Fast Path (`#5`)**: Updated drag and resize interactions to mutate element transforms imperatively during pointer moves and commit state on pointer release.
- **Accessibility & ARIA Alignment (`#4`)**: Aligned edge selection buttons to `aria-pressed`, added toolbar/landmark ARIA roles, and refined live-region announcements.
- **Breadboard & Dependency Pruning (`#9`, `#10`)**: Pruned unreachable vendored Breadboard modules and removed unused direct dependencies and dead imports.
- **CI Parallelization & Hardening (`#6`, `#7`, `#8`)**: Split CI into parallel `build`, `unit-lint`, `e2e`, and `docs` jobs with Playwright Chromium caching and scoped workflow write permissions.

### Fixed
- **Designer CSS Cascade & Drawers (`#16`)**: Fixed Designer CSS cascade, added collapsible drawers, and improved authoring safety.
- **Lifecycle & Connection Fixes (`#2`, `#3`, `#11`)**: Removed reactive state writes from Lit update hooks, emitted `connect-invalid` from `XYHandle.onConnectEnd` on rejected drags, and removed the no-op `.xyflow__renderer` `ResizeObserver` target.

## [0.10.1] - 2026-12-31

### Fixed
- **Handle Layering Over Connected Edges**: Added explicit CSS `z-index` stacking (`.xyflow__edges { z-index: 0 }`, `.xyflow__node { z-index: 1 }`, `.xyflow__node[type='group'] { z-index: 0 }`) in `src/lit-flow.ts` so wide `.xyflow__edge-interaction` hit-paths never intercept pointer events on already-connected `<lit-handle>` elements, while keeping group edges above group containers. Also stabilized the Designer connection-line Playwright E2E test for post-`fitView` settling.

### Added
- **Versioned Benchmark Suite & Progress Baselines**: Added [benchmarks/ft8-benchmark.mjs](./benchmarks/ft8-benchmark.mjs), [benchmarks/README.md](./benchmarks/README.md), `pnpm run benchmark`, and baseline snapshots in `benchmarks/results/` (`2026-12-31-v0.9.0-before.json` and `2026-12-31-v0.10.0-after.json`).
- **Docs & Developer Guide Updates**: Updated [AGENTS.md](./AGENTS.md), [README.md](./README.md), and [docs/src/reference/index.md](./docs/src/reference/index.md) with `v0.10.x` security, accessibility, lazy-chunking, and benchmarking conventions.

## [0.10.0] - 2026-12-31

### Added
- **WCAG 2.2 Accessibility & Keyboard Operations (`litflow-ft8.6`, `litflow-ft8.8`, `litflow-ft8.10`)**:
  - Added `tabindex="0"`, `role="group"` / `role="button"`, `aria-label`, `aria-selected`, and `Enter`/`Space` selection on `<lit-flow>` nodes and SVG edges, plus two-color `:focus-visible` focus rings across nodes, edges, handles, controls, and sidebar buttons.
  - Added an `aria-live="polite"` status announcer inside `<lit-flow>` and fixed `_onKeyDown` using `composedPath()[0]` so inputs inside Shadow DOM or nested custom nodes are ignored cleanly.
  - Upgraded `<lit-handle>` (`tabindex="0"`, `role="button"`, `aria-label`) with click-to-connect / keyboard-activate (`Enter`/`Space`) two-step node wiring, and expanded pointer hit areas to `>= 24×24px` (`24×24px` handles, `26×26px` resize grip) without changing visual handle geometry.
  - Converted `<lit-sidebar>` palette items to accessible `<button>` elements emitting `palette-add-node`, labeled `<lit-gemini-prompt-node>`'s prompt textarea, replaced orphan `<label>` ports in `<lit-schema-node>` with `.port-label`, and added non-color status pills (`⏳ Running`, `✓ Done`, `⚠ Error`).
  - Strengthened `--lit-flow-*` light/dark contrast defaults (`--md-sys-color-outline`), added `@media (forced-colors: active)` support, and updated `examples/designer/index.html` with a `<= 900px` responsive breakpoint, semantic `<main>`/`<h1>`, and inline JSON validation banners.

### Changed
- **Lazy `dagre` Code Splitting (`litflow-ft8.4`)**: Loaded `dagre` on demand via dynamic `import('dagre')`, shrinking `dist/litflow.js` from `210.72 kB` (`46.61 kB` gzip) to `95.54 kB` (`21.48 kB` gzip) and deferring the `132.19 kB` `dagre` chunk until hierarchical layout runs.
- **Imperative Pan/Zoom & Batched Measurements (`litflow-ft8.2`, `litflow-ft8.5`, `litflow-ft8.7`, `litflow-ft8.9`)**:
  - Updated `_viewport.style.transform` and `_state.transform` imperatively so pan/zoom triggers `0` `<lit-flow>` renders per frame, and cached minimap node bounds & rects keyed by `nodesVersion` (with `disconnectedCallback` cleanup).
  - Consolidated `<lit-node>` slot projections (1 root `<slot>` on `<lit-flow>`, `0` on `<lit-node>`), switched node/edge templates to keyed `repeat()`, batched `ResizeObserver` handle measurements via `_batchUpdateNodeDimensions`, tracked draggable elements incrementally, and time-sliced D3-Force organic layout across `requestAnimationFrame` frames with generation cancellation.

### Fixed
- **Security Hardening (`litflow-ft8.1`)**: Validated custom node tag names with `Object.hasOwn` and strict custom-element regex checks, and sanitized `node.style` via an allowlist and safe CSS value guard using Lit's `styleMap`.
- **Correctness & File System Hardening (`litflow-ft8.3`, `litflow-ft8.11`)**:
  - Fixed `marquee` selection persistence after pointer release (`_isPaneClick` now recognizes `.xyflow__reveal-container` and suppresses the post-release pane `click`).
  - Fixed `isolateSubgraph('both')` leaking unrelated sibling branches, ensured handle re-measurement runs on `layoutStrategy`/`layoutDirection` changes when `layoutEnabled` is `false`, and fixed Breadboard `FileSystemImpl.write` read-only move enforcement and unconditional persistent-source deletion on copy (persisted in `scripts/sync-breadboard.sh`).

## [0.9.0] - 2026-12-31

### Added
- **Configurable Zoom & Auto-Fit Bounds (`litflow-5kz`)**: Exposed declarative `min-zoom` (`minZoom = 0.2`), `max-zoom` (`maxZoom = 2`), `fit-view-padding` (`fitViewPadding = 50`), `fit-view-duration` (`fitViewDuration = 400`), `fit-view-min-zoom` (`fitViewMinZoom`), and `fit-view-max-zoom` (`fitViewMaxZoom = 1`) attributes/properties on `<lit-flow>`.
- **`FitViewOptions` Object Support**: Updated `fitView()` to accept either `{ padding?, duration?, minZoom?, maxZoom? }` or legacy positional `(padding, duration)` arguments, dynamically syncing `XYPanZoom.setScaleExtent([minZoom, maxZoom])` whenever zoom bounds change.

## [0.8.0] - 2026-12-31

### Added
- **Built-in Dark Mode (`color-mode="light" | "dark" | "system"`)**: Added reflected `colorMode` property on `<lit-flow>` and full Material 3 dark-theme token palettes in `src/theme.ts` (including automatic `prefers-color-scheme: dark` support under `color-mode="system"`).
- **Complete `--lit-flow-*` Semantic Token Contract**: Added and wired `--lit-flow-bg`, `--lit-flow-grid-dot-color`, `--lit-flow-node-input-accent`, `--lit-flow-node-output-accent`, `--lit-flow-node-padding`, `--lit-flow-node-radius`, `--lit-flow-node-shadow`, `--lit-flow-node-selected-shadow`, `--lit-flow-edge-label-*`, `--lit-flow-controls-*`, `--lit-flow-minimap-*`, and `--lit-flow-chiclet-generative-*` across `<lit-flow>`, `<lit-node>`, `<lit-controls>`, `<lit-minimap>`, `<lit-schema-node>`, and `<lit-chiclet>`.
- **Theming Showcase & Token Reference**: Added [examples/theming/index.html](./examples/theming/index.html) (Material 3 Light/Dark/System + Blueprint Cyan + Warm Editorial brand presets) and a complete token reference table in `docs/src/reference/index.md`.

### Fixed
- **Shadow DOM `:host` Leak in `<lit-schema-node>`**: Scoped Light-DOM styles in `src/lit-schema-node.ts` to `lit-schema-node` instead of `:host` so schema nodes no longer overwrite `<lit-flow>`'s dark/custom tokens with hardcoded light-mode hex colors.
- **Child Token Inheritance in `<lit-chiclet>`**: Removed re-declared `m3Tokens` on `src/lit-chiclet.ts` and replaced hardcoded purple hex values with theme-inheriting tokens so chiclets adapt automatically to dark and custom themes.
- **Missing M3 Tokens & Double Node Padding**: Defined previously missing M3 tokens (`title-small-*`, `label-medium-font`, `surface-container-lowest`, `surface-container-highest`, `tertiary-*`) in `src/theme.ts` and removed redundant inner `padding: 12px` on `<lit-node>`'s `.content-wrapper`.

## [0.7.1] - 2026-12-31

### Fixed
- **Interim Connection Line Coordinate Space (`litflow-2lr`)**: Converted `XYHandle`'s container-space `conn.to` coordinates into flow space via `pointToRendererPoint` inside `_renderConnectionLine()` so the dragged `.xyflow__connection-path` tracks the pointer accurately under any pan/zoom transform (e.g. after `fitView()` in `examples/designer`). Also resolved `fromHandle` offsets against `closest('.xyflow__node')` for nested custom-node handles. Added unit and Playwright drag-to-connect coordinate accuracy tests.

## [0.7.0] - 2026-12-31

### Added
- **Connection Validation (`isValidConnection`)**: Added `isValidConnection` callback property on `<lit-flow>` (wired into `XYHandle.onPointerDown` and `onConnect`), live valid/invalid green/red connection preview line styling, `connect-invalid` event, and the new [examples/validation/index.html](./examples/validation/index.html) showcase.
- **Snap to Grid (`snap-to-grid` / `snapGrid`)**: Added `snapToGrid` boolean attribute and `snapGrid: [number, number]` (default `[15, 15]`) across drag interactions (`XYDrag`), drop positioning, and keyboard arrow nudges.
- **Change-Based Updates (`applyNodeChanges` / `applyEdgeChanges`)**: Exported typed `applyNodeChanges` and `applyEdgeChanges` reducers (`src/changes.ts`) and emitted `nodes-change` / `edges-change` events from `<lit-flow>`.
- **Clickable & Animated Edges + Unified `selection-change`**: Added transparent `.xyflow__edge-interaction` hit-paths for clicking edges directly, `.xyflow__edge-path.animated` dashed animation when `edge.animated` is `true`, and consistent `selection-change` events on node click, edge click, marquee, delete, and pane deselect.
- **Inspector Designer Overhaul (`examples/designer/index.html`)**: Added **Properties / Raw JSON** tabs with two-way bound Node Properties (`Label`, `ID`, `Type`, `Position X/Y`), Edge Configuration UI (`Label`, `Type`, `ArrowHead`, `Animated`), and a floating **Canvas Actions Toolbar** (`Delete Selected`, `Clear Graph`, `Fit View`, and `Help / Shortcuts` modal).

### Testing & Docs
- Expanded Vitest unit suite to **20 tests** (`src/lit-flow.test.ts`) and Playwright E2E suite to **28 tests** covering all 19 examples and 9 interactive regressions.
- Documented all new properties, events, and change reducers in `docs/src/reference/index.md` and added `validation/` to `examples/index.html` and `docs/src/examples/index.md`.

## [0.6.2] - 2026-12-30

### Fixed
- **Compact Multi-line `<lit-node>` Height**: Moved `white-space: pre-line` from `.headline`/`.supporting-text` containers onto their inner `<slot>` elements so Prettier template-literal indentation newlines no longer render as blank vertical lines inside nodes.

## [0.6.1] - 2026-12-30

### Fixed
- **Multi-line Node & Edge Labels**: Added `white-space: pre-line` and `line-height: 1.35` to `<lit-node>` `.headline` and `.supporting-text` so embedded `\n` newlines render cleanly as multi-line labels instead of collapsing into wide single lines. Expanded edge-label `<foreignObject>` containers (`220×64`, `white-space: pre-line`, `overflow: visible`) so multi-line edge labels no longer clip.
- **Dedicated Edge Stroke Tokens**: Added `--lit-flow-edge-stroke` and `--lit-flow-edge-selected-stroke` CSS tokens in `src/theme.ts` and wired edge paths and SVG arrow markers to use them (with fallbacks to M3 outline/primary tokens), allowing dark-mode themes to tune edge contrast independently of subtle grid dots and borders.

## [0.6.0] - 2026-12-30

### Core & Dependencies
- **Upgraded `@xyflow/system` to `^1.0.2`**: Adopted `PanZoomUpdateOptions.paneDragThreshold` and updated pinned `esm.sh` importmaps across `docs/` and `scripts/sync-docs-examples.sh`.
- **Upgraded Build & Test Toolchain**: Upgraded to `vite` `^8.4.6` (Rolldown, switching `vite.config.ts` to `import.meta.dirname`), `vitest` `^5.1.2`, `jsdom` `^31.3.0`, and `typescript` `^6.0.3` (`moduleResolution: "bundler"`), maintaining `0` vulnerabilities across root and `docs/`.

### Fixed
- **Declarative `<lit-flow>` Shadow DOM Slot Assignment**: Placed `<lit-flow>`'s hidden default `<slot style="display: none;"></slot>` before `.xyflow__renderer` so Light-DOM declarative `<lit-node>` children are no longer captured into the first rendered `<lit-node>`'s `<slot></slot>`. Added a Vitest regression test in `src/lit-flow.test.ts`.
- **`LitSchemaNode` Port Orientation**: Fixed `src/lit-schema-node.ts` to bind `data-handlepos="left"/"right"` and `data-nodeid` so horizontal schema edges route out the side ports instead of downward.
- **Edge Markers & Tree Layout**: Updated `lit-flow__arrow` to render a true open-chevron marker distinct from filled `lit-flow__arrowclosed`, balanced TB/LR D3-Hierarchy tree spacing, and added a `150×50` fallback in `fitView()` for unmeasured nodes.
- **Examples & Custom Nodes**: Fixed `data-handleid` bindings in `examples/multiple-handles/`, forwarded `.orientation` in `examples/designer/custom-toolbar-node.ts`, added orientation-aware handles for collapsed groups in `examples/subflows/group-node.ts`, and aligned `layout-direction`/`auto-fit`/spacing across 15 examples.

### Documentation & Testing
- **Docs Site Audit (`litflow.dev`)**: Updated embedded `<lit-flow>` diagrams on `/tutorials/`, `/guides/`, `/explanation/`, and `/reference/` with explicit `layout-direction`, `auto-fit`, and edges; fixed Breadboard and custom-node imports and handle attributes across guides, API reference, and `README.md`.
- **Automated Visual & Behavioral E2E Suites**: Added Playwright CI suite (`tests/e2e/examples.spec.ts`, 25 tests across all 18 examples + 7 behavioral regressions, wired into `.github/workflows/ci.yml`) and Riptide Gherkin visual acceptance scenarios (`features/examples-visual.feature`).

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

