---
layout: base.njk
title: Tutorials
needsLitFlow: true
---

# Tutorials

Step-by-step guides to help you get started with LitFlow.

<lit-flow id="tutorials-diagram" style="height: 200px; display: block; border: 1px solid #eee; border-radius: 8px;" layout-direction="LR" auto-fit nodes-draggable="false" nodes-connectable="false" pan-on-drag="false" zoom-on-scroll="false">
  <lit-node id="1" type="input" label="1. Setup" position-x="40" position-y="70"></lit-node>
  <lit-node id="2" type="default" label="2. Create Nodes" position-x="260" position-y="70"></lit-node>
  <lit-node id="3" type="output" label="3. Connect Edges" position-x="500" position-y="70"></lit-node>
</lit-flow>
<script type="module">
  customElements.whenDefined('lit-flow').then(() => {
    const flow = document.getElementById('tutorials-diagram');
    flow.edges = [
      { id: 'e1-2', source: '1', target: '2', markerEnd: 'arrowclosed' },
      { id: 'e2-3', source: '2', target: '3', markerEnd: 'arrowclosed' },
    ];
  });
</script>

## Available Tutorials

- [Getting Started](getting-started/)
- [Building Static Documentation](static-docs/)
