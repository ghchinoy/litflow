---
layout: base.njk
title: How-to Guides
needsLitFlow: true
---

# How-to Guides

Practical solutions to specific problems and recipes for common tasks.

<lit-flow id="guides-diagram" style="height: 280px; display: block; border: 1px solid #eee; border-radius: 8px;" layout-direction="TB" auto-fit nodes-draggable="false" nodes-connectable="false" pan-on-drag="false" zoom-on-scroll="false">
  <lit-node id="root" type="input" label="Problem" position-x="250" position-y="20"></lit-node>
  <lit-node id="a" type="default" label="Solution A" position-x="100" position-y="150"></lit-node>
  <lit-node id="b" type="default" label="Solution B" position-x="400" position-y="150"></lit-node>
</lit-flow>
<script type="module">
  customElements.whenDefined('lit-flow').then(() => {
    const flow = document.getElementById('guides-diagram');
    flow.edges = [
      { id: 'e-a', source: 'root', target: 'a', markerEnd: 'arrowclosed' },
      { id: 'e-b', source: 'root', target: 'b', markerEnd: 'arrowclosed' },
    ];
  });
</script>

## Available Guides

- [v0.5 New Features & Migration](v0.5-features/)
- [Layouts & Lenses](layouts/)
- [Custom Nodes](custom-nodes/)
- [Drag & Drop](drag-and-drop/)
- [Breadboard Deprecation & Migration](breadboard/)
