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
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {getImportMap} from "./scripts/importmap.mjs";

const root = path.resolve("docs/_site/examples");
const importMap = `    <script type="importmap">${JSON.stringify({imports: getImportMap()})}</script>`;

function rewriteImports(code) {
  return code
    .replace(/(["\x27])\.\.\/\.\.\/\.\.\/src\/index\.ts\1/g, "$1../../../public/litflow.js$1")
    .replace(/(["\x27])\.\.\/\.\.\/src\/index\.ts\1/g, "$1../../public/litflow.js$1")
    .replace(/(["\x27])\.\.\/src\/index\.ts\1/g, "$1../public/litflow.js$1")
    .replace(/(["\x27])\.\.\/\.\.\/src\/lit-handle(?:\.(?:ts|js))?\1/g, "$1../../public/litflow.js$1")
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
      if (!html.includes("type=\"importmap\"")) {
        html = html.replace("<head>", "<head>\n" + importMap);
      }
      fs.writeFileSync(full, html);
    }
  }
}

walk(root);
'

echo "✅ Examples synced, transpiled, and patched for docs site."
