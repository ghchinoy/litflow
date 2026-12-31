#!/usr/bin/env bash
set -euo pipefail

# Ensure we are in the project root
mkdir -p docs/_site/examples

# Copy examples to the docs site
cp -r examples/* docs/_site/examples/

# Portable in-place HTML patching using Node (works identically on macOS and Linux)
node -e '
const fs = require("fs");
const path = require("path");

const root = path.resolve("docs/_site/examples");
const importMap = `    <script type="importmap">{ "imports": { "lit": "https://esm.sh/lit?bundle", "lit/": "https://esm.sh/lit/", "@lit-labs/signals": "https://esm.sh/@lit-labs/signals", "@xyflow/system": "https://esm.sh/@xyflow/system", "d3-drag": "https://esm.sh/d3-drag", "d3-force": "https://esm.sh/d3-force", "d3-hierarchy": "https://esm.sh/d3-hierarchy", "d3-interpolate": "https://esm.sh/d3-interpolate", "d3-selection": "https://esm.sh/d3-selection", "d3-zoom": "https://esm.sh/d3-zoom" } }</script>`;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith(".html") && full !== path.join(root, "index.html")) {
      let html = fs.readFileSync(full, "utf8");
      html = html
        .replace(/import\s+["\x27]\.\.\/\.\.\/\.\.\/src\/index\.ts["\x27];/g, "import '\''../../../public/litflow.js'\'';")
        .replace(/import\s+["\x27]\.\.\/\.\.\/src\/index\.ts["\x27];/g, "import '\''../../public/litflow.js'\'';")
        .replace(/import\s+["\x27]\.\.\/src\/index\.ts["\x27];/g, "import '\''../public/litflow.js'\'';");
      if (!html.includes("type=\"importmap\"")) {
        html = html.replace("<head>", "<head>\n" + importMap);
      }
      fs.writeFileSync(full, html);
    }
  }
}

walk(root);
'

echo "✅ Examples synced and patched for docs site."
