Feature: LitFlow Live Examples Semantic & Visual Craft Audit

  # Authoring rule (from litflow-av7 shootout):
  # Keep each Riptide scenario atomic with a single end-state Then block so
  # Layer-3 verification evaluates the exact final screenshot + AXTree cleanly.
  # Target URLs default to live https://litflow.dev; swap to http://localhost:5173
  # when auditing uncommitted local changes.

  @smoke @visual @layout
  Scenario: Auto-layout arranges 7 nodes left-to-right cleanly
    Given I navigate to "https://litflow.dev/examples/auto-layout/index.html"
    When I wait 1 second for automatic layout to settle
    Then all 7 nodes ("Start", "Process A", "Process B", "Process C", "Process D", "Process E", "End") are visibly arranged left-to-right without overlapping or stacking, connected by smooth horizontal edges with right-pointing arrowheads

  @smoke @visual @layout
  Scenario: Org chart renders top-down hierarchy from CEO
    Given I navigate to "https://litflow.dev/examples/org-chart/index.html"
    When I wait 1 second for automatic tree layout to settle
    Then "CEO" appears centered at the top above "CTO", "CFO", and "COO", cascading top-to-bottom down to the manager row with clean downward edges and no overlapping nodes

  @visual @resizer
  Scenario: Designer resizer hides toolbar and resizer before selection
    Given I navigate to "https://litflow.dev/examples/designer/resizer.html"
    When I wait 1 second for the initial view to fit
    Then "Resizable Node" and "Node with Toolbar" are connected by a straight horizontal left-to-right edge, and neither the "Duplicate"/"Delete" toolbar nor any resize handle is visible

  @visual @resizer
  Scenario: Designer resizer reveals toolbar on click and resizes smoothly
    Given I navigate to "https://litflow.dev/examples/designer/resizer.html"
    When I wait 1 second, click on "Resizable Node", and drag its bottom-right resize handle down and right by roughly 60 pixels
    Then "Resizable Node" shows a blue selection border, a toolbar with "Duplicate" and "Delete" buttons, a bottom-right resize handle, enlarged dimensions, and an intact edge connected to "Node with Toolbar"

  @smoke @visual @schema
  Scenario: Schema node connects horizontally and executes simulated Gemini flow
    Given I navigate to "https://litflow.dev/examples/schema-node/index.html"
    When I wait 1 second, click the "Run Flow" button, and wait 3 seconds
    Then "User Input", "Gemini 3 Flash Preview", and "Output" are connected by clean horizontal edges entering their left ports, "Gemini 3 Flash Preview" shows a "Response: Hello from Gemini!" chiclet, and "Output" shows a "Final Text: Hello from Gemini!" chiclet

  @visual @markers
  Scenario: Edge markers distinguish open chevron, closed triangle, and bidirectional arrows
    Given I navigate to "https://litflow.dev/examples/edge-markers/index.html"
    When I wait 1 second for the view to fit
    Then three horizontal node pairs are centered cleanly: "Open Arrow" uses an open chevron arrowhead, "Closed Arrow" uses a filled triangle arrowhead, and "Bidirectional" has arrowheads on both ends

  @visual @handles
  Scenario: Multiple handles routes Source A to Input A and Source B to Input B separately
    Given I navigate to "https://litflow.dev/examples/multiple-handles/index.html"
    When I wait 1 second for the view to fit
    Then "Source A" connects to the "Input A" port, "Source B" connects distinctly to the "Input B" port, and "Output" connects horizontally to "Result"

  @smoke @visual @overview
  Scenario: Overview showcase renders top-to-bottom flow with subflow and Gemini nodes
    Given I navigate to "https://litflow.dev/examples/overview/index.html"
    When I wait 1 second for the view to fit
    Then the left node palette, minimap, controls, "Welcome to LitFlow!", "Standard Node", purple color-picker custom node, "Subflow Group" containing "Nested 1" and "Nested 2", "Gemini Prompt" and "Gemini Image" cards, and "Output" all render cleanly with top-to-bottom edge flow and no edges cutting across text labels

  @smoke @visual @designer
  Scenario: Inspector Designer renders three-pane authoring layout cleanly
    Given I navigate to "https://litflow.dev/examples/designer/index.html"
    When I wait 1 second for the canvas to fit
    Then the left node palette with View Settings, the center graph canvas with nodes and floating actions toolbar, and the right Graph Inspector with Properties and Raw JSON tabs are all visibly aligned without overlapping or clipped controls

  @visual @theming
  Scenario: Theming showcase switches cleanly to Material 3 Dark mode
    Given I navigate to "https://litflow.dev/examples/theming/index.html"
    When I wait 1 second and click the "Material 3 Dark" button
    Then the canvas background, "Source Input", "Schema Transform", and "Themed Output" cards switch to a cohesive dark surface palette with legible light text, visible borders, and clear edges

  @visual @validation
  Scenario: Connection validation showcase displays allowed and locked targets clearly
    Given I navigate to "https://litflow.dev/examples/validation/index.html"
    When I wait 1 second for the view to fit
    Then "Source A (Allowed)", "Source B (Allowed)", "Processor (Accepts Inputs)", "Locked Sink (Rejects Connections)", and "Output Sink (Valid Target)" render without overlap alongside the Snap to Grid toggle and connection event log

  @visual @edges
  Scenario: Floating edges routes cleanly to circular and rectangular perimeters
    Given I navigate to "https://litflow.dev/examples/floating-edges/index.html"
    When I wait 1 second for the radial layout to settle
    Then circular principal nodes ("Alice", "Bob", "Carol") and the rectangular "Doc Vault" node are connected by smooth perimeter-anchored floating edges with readable labels and no overlapping nodes

  @visual @layout
  Scenario: Layout adapters switches from Compound Dagre to Binary Tree cleanly
    Given I navigate to "https://litflow.dev/examples/layout-adapters/index.html"
    When I wait 1 second and click the Binary Tree adapter button
    Then the status pill updates from hierarchical to the binary tree strategy and nodes reflow cleanly into a balanced top-down tree without overlapping

  @visual @edges
  Scenario: Authority multigraph separates parallel edges and capability states visually
    Given I navigate to "https://litflow.dev/examples/authority-multigraph/index.html"
    When I wait 1 second for the view to fit
    Then "Dan (Founder)", "Caretaker (Recovery Agent)", "Members (Role)", "Alice (Collaborator)", and "Project Doc (Resource)" render left-to-right with visibly separated parallel edges, readable edge labels, and a Capability States legend

  @visual @subflows
  Scenario: Causal encryption DAG renders nested groups and collapses cleanly
    Given I navigate to "https://litflow.dev/examples/causal-encryption/index.html"
    When I wait 1 second and click the "Collapse All" button
    Then nested group headers ("Block 1 (Genesis)", "Block 2 (Edit)") collapse cleanly without overlapping cards and the status pill confirms "Edges intact"

  @visual @keyhive
  Scenario: Keyhive BeeKEM walkthrough advances steps with path emphasis
    Given I navigate to "https://litflow.dev/examples/keyhive-beekem-paths/index.html"
    When I wait 1 second and click the Next step button
    Then the BeeKEM tree highlights the active direct path and copath nodes while dimming unrelated nodes, and the right-hand step description updates cleanly without overlapping the canvas

  @visual @keyhive
  Scenario: Keyhive inspector switches between BeeKEM and Keyline views cleanly
    Given I navigate to "https://litflow.dev/examples/keyhive-inspector/index.html"
    When I wait 1 second and click the Keyline tab button
    Then the canvas displays the Keyline authority graph with the Transient Hover Preview and Pinned Click Trace panels visible on the right and no clipped controls

  @visual @gemini
  Scenario: Gemini workflow opens the Pluggable Runner Contract snippets drawer cleanly
    Given I navigate to "https://litflow.dev/examples/gemini-workflow/index.html"
    When I wait 1 second and click the snippets toggle button
    Then the "Gemini AI Workflow" header, graph canvas, and right-side "Pluggable Runner Contract" drawer showing the "@google/genai", "Genkit JS Flow", and "Go GenAI SDK Endpoint" code blocks are all visibly legible without overlapping
