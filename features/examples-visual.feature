Feature: LitFlow Live Examples Semantic & Visual Craft Audit

  # Authoring rule (from litflow-av7 shootout):
  # Keep each Riptide scenario atomic with a single end-state Then block so
  # Layer-3 verification evaluates the exact final screenshot + AXTree cleanly.
  # Target URLs default to live https://litflow.dev; swap to http://localhost:5173
  # when auditing uncommitted local changes.

  @visual @layout
  Scenario: Auto-layout arranges 7 nodes left-to-right cleanly
    Given I navigate to "https://litflow.dev/examples/auto-layout/index.html"
    When I wait 1 second for automatic layout to settle
    Then all 7 nodes ("Start", "Process A", "Process B", "Process C", "Process D", "Process E", "End") are visibly arranged left-to-right without overlapping or stacking, connected by smooth horizontal edges with right-pointing arrowheads

  @visual @layout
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

  @visual @schema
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

  @visual @overview
  Scenario: Overview showcase renders top-to-bottom flow with subflow and Gemini nodes
    Given I navigate to "https://litflow.dev/examples/overview/index.html"
    When I wait 1 second for the view to fit
    Then the left node palette, minimap, controls, "Welcome to LitFlow!", "Standard Node", purple color-picker custom node, "Subflow Group" containing "Nested 1" and "Nested 2", borderless "Gemini Prompt" and "Gemini Image" cards, and "Output" all render cleanly with top-to-bottom edge flow
