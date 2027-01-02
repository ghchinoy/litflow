---
layout: base.njk
title: Explanation
needsLitFlow: true
---

# Explanation

High-level conceptual overviews and architectural discussions.

<lit-flow id="explanation-diagram" style="height: 300px; display: block; border: 1px solid #eee; border-radius: 8px;" layout-direction="TB" auto-fit nodes-draggable="false" nodes-connectable="false" pan-on-drag="false" zoom-on-scroll="false">
  <lit-node id="core" type="input" label="@xyflow/system" position-x="250" position-y="20"></lit-node>
  <lit-node id="lit" type="default" label="Lit Integration" position-x="250" position-y="120"></lit-node>
  <lit-node id="wc" type="output" label="Web Component" position-x="250" position-y="220"></lit-node>
</lit-flow>
<script type="module">
  customElements.whenDefined('lit-flow').then(() => {
    const flow = document.getElementById('explanation-diagram');
    flow.edges = [
      { id: 'e1', source: 'core', target: 'lit', markerEnd: 'arrowclosed' },
      { id: 'e2', source: 'lit', target: 'wc', markerEnd: 'arrowclosed' },
    ];
  });
</script>

## Available Topics

- [Lit vs. React Architecture](lit-vs-react/)
