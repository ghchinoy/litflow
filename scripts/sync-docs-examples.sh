#!/usr/bin/env bash
set -euo pipefail

# Ensure we are in the project root
mkdir -p docs/_site/examples

# Copy shared example stylesheet if present
if [ -f examples/shared-ui.css ]; then
  cp examples/shared-ui.css docs/_site/examples/shared-ui.css
fi

# Copy example subdirectories only, preserving Eleventy's rendered docs/_site/examples/index.html
for dir in examples/*/; do
  name="$(basename "$dir")"
  rm -rf "docs/_site/examples/$name"
  cp -r "$dir" "docs/_site/examples/$name"
done

# Transpile example .ts files to .js and rewrite imports + importmaps portably via Node
node -e '
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = path.resolve("docs/_site/examples");
const telemetryFile = path.resolve("docs/_site/public/telemetry.js");
const telemetryEndpoint = (process.env.LITFLOW_TELEMETRY_ENDPOINT || "")
  .trim()
  .replace(/&/g, "&amp;")
  .replace(/"/g, "&quot;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;");
const importMap = `    <script type="importmap">{ "imports": { "lit": "https://esm.sh/lit@3.3.3", "lit/": "https://esm.sh/lit@3.3.3/", "@lit-labs/signals": "https://esm.sh/@lit-labs/signals@0.3.0?external=lit", "@xyflow/system": "https://esm.sh/@xyflow/system@1.0.2", "d3-drag": "https://esm.sh/d3-drag@3.0.1", "d3-force": "https://esm.sh/d3-force@3.0.1", "d3-hierarchy": "https://esm.sh/d3-hierarchy@3.1.3", "d3-interpolate": "https://esm.sh/d3-interpolate@3.0.2", "d3-selection": "https://esm.sh/d3-selection@3.0.1", "d3-zoom": "https://esm.sh/d3-zoom@3.0.1" } }</script>`;

function buildTelemetryTag(htmlPath) {
  const relPath = path.relative(path.dirname(htmlPath), telemetryFile).split(path.sep).join("/");
  return `    <script type="module" src="${relPath}" data-telemetry-endpoint="${telemetryEndpoint}"></script>`;
}

function rewriteImports(code) {
  return code
    .replace(/(["\x27])((?:\.\.\/)+)src\/index\.ts\1/g, "$1$2public/litflow.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/all(?:\.(?:ts|js))?\1/g, "$1$2public/all.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/lit-handle(?:\.(?:ts|js))?\1/g, "$1$2public/litflow.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/lit-sidebar(?:\.(?:ts|js))?\1/g, "$1$2public/sidebar.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/lit-node-toolbar(?:\.(?:ts|js))?\1/g, "$1$2public/node-toolbar.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/lit-schema-node(?:\.(?:ts|js))?\1/g, "$1$2public/nodes/schema.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/nodes\/gemini(?:\.(?:ts|js))?\1/g, "$1$2public/nodes/gemini.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/lit-chiclet(?:\.(?:ts|js))?\1/g, "$1$2public/chiclet.js$1")
    .replace(/(["\x27])((?:\.\.\/)+)src\/lit-edge(?:\.(?:ts|js))?\1/g, "$1$2public/edge.js$1")
    .replace(/(from\s+|import\s+)(["\x27])(\.\.?\/[^"\x27]+)\.ts\2/g, "$1$2$3.js$2");
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith(".ts")) {
      const source = fs.readFileSync(full, "utf8");
      const transpiled = ts.transpileModule(source, {
        fileName: full,
        compilerOptions: {
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext,
          experimentalDecorators: true,
          useDefineForClassFields: false,
        },
      });
      const jsPath = full.replace(/\.ts$/, ".js");
      fs.writeFileSync(jsPath, rewriteImports(transpiled.outputText));
      fs.unlinkSync(full);
    } else if (entry.name.endsWith(".html") && full !== path.join(root, "index.html")) {
      let html = fs.readFileSync(full, "utf8");
      html = rewriteImports(html);
      const injections = [];
      if (!html.includes("type=\"importmap\"")) {
        injections.push(importMap);
      }
      if (!html.includes("data-telemetry-endpoint")) {
        injections.push(buildTelemetryTag(full));
      }
      if (injections.length > 0) {
        html = html.replace(/<head[^>]*>/i, (match) => match + "\n" + injections.join("\n"));
      }
      fs.writeFileSync(full, html);
    }
  }
}

walk(root);
'

echo "✅ Examples synced, transpiled, and patched for docs site."
