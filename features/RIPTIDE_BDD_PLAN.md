# Experiment Plan: Riptide BDD / Gherkin Coverage Across LitFlow Guides, Tutorials & Examples (`litflow-7yd.4`)

## 1. Current Baseline (Verified at `v0.18.0`)

- **Playwright CI gate (`tests/e2e/`)**: 62 deterministic tests running in ~20s on every PR (zero console/page/HTTP errors, Shadow DOM geometry invariants, axe-core checks, interactive regressions).
- **Riptide Gherkin suite (`features/examples-visual.feature`)**: 8 scenarios covering 7 examples (`auto-layout`, `org-chart`, `designer/resizer`, `schema-node`, `edge-markers`, `multiple-handles`, `overview`), verified parseable via `riptide_test(dry_run: true)` (`model: "gemini-helium"`, `thinking_level: "LOW"`, `max_turns: 10`).
- **Coverage gap**:
  - **20 of 27** manifest examples have **no** Riptide visual/semantic scenario (including `gemini-workflow`, `keyhive-beekem-paths`, `keyhive-inspector`, `authority-multigraph`, `causal-encryption`, `floating-edges`, `layout-adapters`, `theming`, `validation`, `designer`, `subflows`, `subgraph-isolation`, `dynamic-layout`, `marquee-selection`, `drag-and-drop`, `dynamic-interactivity`, `custom-nodes`, `custom-edges`, `static-display`, `basic`).
  - **0 of 8** tutorials/guides/explanation pages (`docs/src/tutorials/`, `docs/src/guides/`, `docs/src/explanation/`) have Riptide end-to-end reading + live-embed walkthrough scenarios.
  - **No `features/suite.json`** manifest exists yet to group tag profiles, viewport sizes (`1280×800`, `320×800`), or model/turn budgets.

## 2. Target Architecture & Directory Layout

Keep Riptide **complementary** to Playwright (never duplicating exact DOM attribute assertions that CI already runs for free in <25s):

```text
features/
├── README.md                          # Authoring rules & hybrid Playwright/Riptide split
├── RIPTIDE_BDD_PLAN.md                # This experiment plan
├── suite.json                         # Riptide test manifest (profiles, viewports, budgets)
├── examples-visual.feature            # Semantic visual craft across all 27 live examples
├── examples-a11y-mobile.feature       # Perceptual keyboard, focus-ring, contrast & 320px checks
├── guides-tutorials.feature           # Walkthroughs of docs/ guides & tutorials + embedded canvases
└── experiments.feature                # Exploratory feature checks (culling, floating edges, Keyhive)
```

### Authoring Rules
1. **One atomic end-state per `Scenario:`** — Layer-3 verification inspects the final screenshot + Accessibility Tree. Split pre-action and post-action states into separate scenarios.
2. **Test perceptual craft, not unit assertions** — Ask whether arrowheads are visually distinct, dark-mode contrast looks legible, nested groups don't crowd labels, and code blocks scroll cleanly without clipping.
3. **Target URLs default to `https://litflow.dev`** (with `suite.json` override or local `--base` when auditing uncommitted changes against `http://localhost:5173`).

### Tag Taxonomy
| Tag | Purpose | Typical Cadence |
|---|---|---|
| `@smoke` | Fast 5–6 scenario sanity check across core renders | Post-release |
| `@visual` | Perceptual layout, edge routing, arrowhead, and label craft | Weekly / post-release |
| `@a11y` | Visible focus rings, skip links, readable non-color status cues | Post-a11y release |
| `@mobile` | `320×800` reflow, readable canvas height, unwrapped toolbars | Post-UI change |
| `@guides` / `@tutorials` | Embedded LitFlow canvases + snippet accuracy on `litflow.dev` | Post-docs change |
| `@experiment` | Opt-in & speculative features (viewport culling, Keyhive, adapters) | Before promoting feature to core |

## 3. Phased Rollout Plan

### Phase 1 — Manifest + High-Value Missing Examples + Baseline Archive (1–2h)
- Add `features/suite.json` configuring `@smoke` and full visual scenarios with `max_turns: 8–12`, `thinking_level: "LOW"`, Layer-1 CDP invariants + custom `litflow_mounted_with_nodes` predicate, and `format: "markdown"`.
- Expand `features/examples-visual.feature` to cover the highest-signal uncovered examples first: `designer`, `theming` (light + dark), `validation`, `floating-edges`, `layout-adapters`, `authority-multigraph`, `causal-encryption`, `keyhive-beekem-paths`, `keyhive-inspector`, and `gemini-workflow`.
- Run `riptide_test(target="features/suite.json", dry_run=true)` to confirm clean matrix expansion.
- **Archive Baseline Records (`features/baselines/`):** Save the initial Before verdict report (`features/baselines/<YYYY-MM-DD>-<version>-<tag>-before.{md,json}`) before applying fixes, then re-run and archive the After record (`...-after.{md,json}`) to prove every visual/UX fix flipped `FAIL → PASS` without regressions.

### Phase 2 — Guides & Tutorials Walkthroughs (1–2h)
- Create `features/guides-tutorials.feature` covering:
  - `tutorials/getting-started/` and `tutorials/static-docs/` (prose clarity, embedded canvases render without clipping, links resolve).
  - `guides/layouts/`, `guides/custom-nodes/`, `guides/drag-and-drop/`, `guides/breadboard/`, `guides/v0.5-features/` (verify live demos match guide instructions and updated `v0.16`–`v0.18` APIs).
  - `explanation/lit-vs-react/` (confirm clean layout + navigation).
- Cross-check any mismatches directly against `litflow-7yd.1` (*docs/README/examples parity*).

### Phase 3 — Experiment & Release-Candidate Scenarios (1h)
- Create `features/experiments.feature` covering:
  - **Opt-in viewport culling (`v0.18.0`)**: panning/zooming a large graph keeps visible nodes crisp with no blank gaps or popped edges.
  - **Keyboard-only edge reconnection (`v0.16.1`)**: visual focus ring clarity and reconnect confirmation state on `24×24px` anchors.
  - **Portaled toolbar keyboard handoff (`v0.16.1`)**: Tab into toolbar keeps the toolbar unclipped inside the viewport.
  - **Gemini workflow runner (`gemini-workflow`)**: snippet drawer open at both desktop (`1280×800`) and narrow mobile (`320×800`).

### Phase 4 — Cadence & Triage Workflow (Ongoing)
- Run `riptide_test(target="features/", tags="@smoke", invariants=true)` post-release and full `@visual or @guides or @tutorials` during `litflow-yt3` periodic reviews.
- Log real visual/UX defects as `bd` bugs (or feed into Stitch Loop); convert any recurring deterministic regression into a fast Playwright spec in `tests/e2e/`.
- Keep `sessions/` artifacts gitignored (`.gitignore` already excludes `sessions/` and `.audit-screenshots/`).

## 4. Expected Outcomes & Success Criteria

### Quantitative Outcomes
| Dimension | Current Baseline | Expected Outcome (Post-Phase 3) |
|---|---|---|
| Example coverage in Riptide Gherkin | 7 / 27 examples (26%) | **>= 20 / 27 examples** directly audited (100% of interactive/visual showcases; remaining trivial variants covered by Playwright) |
| Docs/guide/tutorial coverage | 0 / 8 pages (0%) | **8 / 8 pages** covered by at least 1 embedded-canvas + link walkthrough scenario |
| Smoke-profile execution time | Unconfigured | **< 5 minutes** for `@smoke` subset via `riptide_test` (`LOW` thinking level) |
| False-positive rate on healthy `litflow.dev` | Unmeasured | **< 10%** flaky/ambiguous verdicts (enforced by atomic single-end-state `Then` clauses) |
| Defect yield vs. Playwright CI | Anecdotal (`litflow-av7`) | **>= 2 real visual/UX/docs-drift findings** surfaced per full audit cycle that DOM-only Playwright tests miss (e.g., clipped labels, ambiguous arrowheads, stale tutorial screenshots, awkward mobile wrapping) |

### Qualitative Outcomes
1. **Catch visual & prose drift early**: Detect mismatches between `docs/src/` tutorial copy and live `v0.16`–`v0.18` component behavior before users hit them.
2. **Clear CI vs. audit separation**: PRs stay fast and zero-cost on Playwright (`~20s`), while Riptide handles high-signal semantic audits post-release with saved Markdown/JSON verdict reports.
3. **Reusable Gherkin spec for Stitch Loop & `riptide`**: Each failing `.feature` scenario becomes an unambiguous, reproducible brief for either a local fix or a Stitch Loop PR, and produces real-world feedback on `riptide_test` ergonomics (matrix reporting, `dry_run`, Layer-3 reliability) for `~/projects/riptide`.

### Go / No-Go Criteria After Phase 1
- **Expand to Phases 2–3** if Phase 1 achieves `>= 85%` clean verdicts on known-good `litflow.dev` pages with zero parser/driver errors and surfaces at least 1 actionable visual/UX improvement.
- **Trim or refine authoring style** if false-positive rate exceeds `20%`—tighten wording on ambiguous `Then` clauses or split compound checks into smaller atomic scenarios before adding more files.

## 5. Non-Goals & Risks

- **Non-goal**: Running Riptide on every GitHub Actions PR (too slow and non-deterministic vs. Playwright).
- **Non-goal**: Replacing `axe-core` or exact Shadow DOM coordinate assertions already covered by `tests/e2e/`.
- **Risk**: `riptide` scenario flakiness from animations or slow fonts → mitigate with explicit settle waits (`1s` after layout/fitView) and atomic end-state assertions.
- **Risk**: Drift between `litflow.dev` and `main` when testing unreleased features → test local builds via `http://localhost:5173` before release and `https://litflow.dev` post-deploy.
