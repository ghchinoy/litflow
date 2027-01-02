---
layout: base.njk
title: Examples & Showcase
---

# Examples

Explore the capabilities of LitFlow through these live interactive examples.

## Basic Features

- **[Overview](overview/)**: A comprehensive demo of all core features, custom nodes, subflows, and Gemini nodes.
- **[Basic Flow](basic/)**: The simplest setup for a dynamic flow with Material 3 slots.
- **[Static Display](static-display/)**: Using LitFlow as a read-only diagram for documentation.

## Automatic Layout & Focus

- **[Zero-Config Automatic Layout](auto-layout/)**: Automatically arrange nodes using Hierarchical (Dagre), Organic (D3-Force), or Tree (D3-Hierarchy) strategies.
- **[Pluggable Layout Adapters & Compound Dagre](layout-adapters/)**: Register custom `LayoutAdapter` engines (deterministic binary tree) and auto-layout nested `parentId` compound subflows (inspired by Ink & Switch's Keyhive).
- **[Dynamic Orientation (LR/TB)](dynamic-layout/)**: Toggle between horizontal and vertical layouts with automatic handle adaptation.
- **[Organizational Chart](org-chart/)**: Specialized tree layout using D3-Hierarchy.
- **[Subgraph Isolation API](subgraph-isolation/)**: Focus and isolate upstream, downstream, or bidirectional connected subgraphs.
- **[BeeKEM Direct Path &amp; Copath Emphasis (Keyhive)](keyhive-beekem-paths/)**: Declarative `highlightedNodeIds`/`highlightedEdgeIds` and non-destructive `focusSubgraph` dim mode walkthrough credited to Ink & Switch Keyhive.

## Customization

- **[Custom Nodes](custom-nodes/)**: Building rich, interactive nodes with internal state and custom Lit templates.
- **[Custom Edges](custom-edges/)**: Creating bespoke edge styles (Bezier, SmoothStep, Step, Straight).
- **[Edge Markers](edge-markers/)**: Showcasing arrowheads, bidirectional edges, and edge labels.
- **[Marquee Selection](marquee-selection/)**: Selecting multiple nodes and edges by dragging a selection box.
- **[Multiple Handles](multiple-handles/)**: Managing complex connectivity with multiple target and source handles.
- **[Theming & Dark Mode](theming/)**: Built-in `color-mode` (`light`, `dark`, `system`) plus custom `--lit-flow-*` brand themes.

## Advanced Patterns

- **[Subflows & Groups](subflows/)**: Nesting nodes and managing parent-child relationships with group collapse/expand.
- **[Drag & Drop](drag-and-drop/)**: Dragging new nodes from a palette onto the canvas.
- **[Dynamic Interactivity](dynamic-interactivity/)**: Adding and removing nodes and edges dynamically.
- **[Connection Validation & Snap-to-Grid](validation/)**: Live `isValidConnection` rules with valid/invalid feedback and configurable grid snapping.
- **[Authority Multigraph (Keyhive Keyline)](authority-multigraph/)**: Parallel bidirectional edges, self-loops, and sanitized live vs. revoked edge styles credited to Ink & Switch Keyhive Keyline.
- **[Floating Edges (Radial & Organic Authority Graph)](floating-edges/)**: Declarative `edge-routing="floating"` perimeter attachment for circular and rectangular nodes, inspired by React Flow `FloatingEdges` and Ink & Switch Keyhive `keyline-granovetter.svg`.

## Tools & Editors

- **[Inspector Designer](designer/)**: A full-featured authoring tool with a drag-and-drop palette, property inspector, and live JSON sync.
- **[Node Resizer & Toolbar](designer/resizer.html)**: Interactive drag-to-resize and contextual action toolbars on selection.
- **[Schema-Driven Node](schema-node/)**: A Breadboard-compatible node that auto-generates its UI from JSON Schema and runs a live simulated flow.

---

### Run locally
To explore these examples and their source code locally:
```bash
git clone https://github.com/ghchinoy/litflow.git
cd litflow
pnpm install
pnpm dev
```
