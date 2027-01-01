#!/bin/bash

# scripts/sync-breadboard.sh
# Usage: ./scripts/sync-breadboard.sh <path-to-breadboard-repo>

set -e

BREADBOARD_PATH=$1

if [ -z "$BREADBOARD_PATH" ]; then
  echo "Error: Please provide the path to the breadboard repository."
  echo "Usage: ./scripts/sync-breadboard.sh ../breadboard"
  exit 1
fi

if [ ! -d "$BREADBOARD_PATH/packages/visual-editor/src/engine" ]; then
  echo "Error: Could not find packages/visual-editor/src/engine in $BREADBOARD_PATH"
  exit 1
fi

DEST_DIR="src/breadboard/engine"

echo "🧹 Cleaning destination: $DEST_DIR"
rm -rf $DEST_DIR
mkdir -p $DEST_DIR

echo "📦 Copying Engine Source..."

# Copy Engine directories
# We need: runtime/harness, runtime/static, runtime/run, runtime/traversal, file-system
# We copy the whole 'engine' folder structure to maintain imports
cp -r "$BREADBOARD_PATH/packages/visual-editor/src/engine"/* "$DEST_DIR/"

# Also copy data directory (needed by harness)
DATA_DIR="src/breadboard/data"
rm -rf "$DATA_DIR"
mkdir -p "$DATA_DIR"
cp -r "$BREADBOARD_PATH/packages/visual-editor/src/data"/* "$DATA_DIR/"

echo "🛡️  Adding @ts-nocheck to vendored files..."
find "$DEST_DIR" "$DATA_DIR" -name "*.ts" -exec sed -i '1i// @ts-nocheck' {} +

echo "🔧 Patching Imports..."
# Since we copied the whole structure, relative imports inside 'engine' should still work!
# e.g. import { ... } from '../static/orchestrator.js' inside runtime/harness/plan-runner.ts

# However, imports that go OUTSIDE engine (../../) need checking.
# Breadboard code imports from '@breadboard-ai/types' which we have installed.
# But it might import from '../../utils/...' or other internal paths.

# Check for internal imports
grep -r "\.\./\.\./" "$DEST_DIR" || echo "No deep relative imports found (Good)."

echo "🩹 Patching private identifiers and decorators..."
PLAN_RUNNER="$DEST_DIR/runtime/harness/plan-runner.ts"
if [ -f "$PLAN_RUNNER" ]; then
  # 1. Add Signal import
  sed -i 's|import { asyncGen, err, ok, timestamp } from "@breadboard-ai/utils";|import { asyncGen, err, ok, timestamp } from "@breadboard-ai/utils";\nimport { Signal } from "signal-polyfill";|' "$PLAN_RUNNER"
  
  # 2. Replace private accessor _orchestrator with manual signal
  # This is a bit complex for sed, so we might need perl or just a simple replace if the lines match exactly
  # Note: The previous patch changed #orchestrator to _orchestrator already
  sed -i 's|@signal|/* @signal */|g' "$PLAN_RUNNER"
  sed -i 's|accessor #orchestrator: Orchestrator;|#orchestratorState = new Signal.State<Orchestrator>(null!);\n  get #orchestrator(): Orchestrator { return this.#orchestratorState.get(); }\n  set #orchestrator(value: Orchestrator) { this.#orchestratorState.set(value); }|' "$PLAN_RUNNER"
  sed -i 's|accessor breakpoints =|breakpoints =|' "$PLAN_RUNNER"
  
  echo "   Patched $PLAN_RUNNER"
fi

FS_INDEX="$DEST_DIR/file-system/index.ts"
if [ -f "$FS_INDEX" ]; then
  node -e '
    const fs = require("fs");
    const file = process.argv[1];
    let src = fs.readFileSync(file, "utf8");
    src = src.replace(
      "      const sourcePath = Path.create(source);\n      if (!ok(sourcePath)) {\n        return sourcePath;\n      }",
      "      const sourcePath = Path.create(source);\n      if (!ok(sourcePath)) {\n        return sourcePath;\n      }\n      if (move && !sourcePath.writable) {\n        return err(`Source \"${source}\" is not writable and cannot be moved`);\n      }",
    );
    src = src.replace(
      "        destinationMap.set(path, new SimpleFile(sourceContents.data));\n        return this.#local.delete(this.#graphUrl, source, false);",
      "        destinationMap.set(path, new SimpleFile([...sourceContents.data]));\n        if (move) {\n          return this.#local.delete(this.#graphUrl, source, false);\n        }\n        return;",
    );
    fs.writeFileSync(file, src);
  ' "$FS_INDEX"
  echo "   Patched $FS_INDEX"
fi

echo "✂️  Pruning unreachable vendored modules..."
node --input-type=module -e '
  import fs from "node:fs";
  import path from "node:path";
  import ts from "typescript";

  const cwd = process.cwd();
  const vendoredDirs = process.argv.slice(1).map((d) => path.resolve(cwd, d));

  const configPath = ts.findConfigFile(cwd, ts.sys.fileExists, "tsconfig.json");
  if (!configPath) {
    throw new Error("Could not find tsconfig.json");
  }
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, cwd);

  function collectFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) collectFiles(full, out);
      else out.push(full);
    }
    return out;
  }

  const entrypoints = [
    "src/index.ts",
    "src/theme.ts",
    "src/breadboard/runner.ts",
    "src/breadboard/lit-flow-runner.ts",
  ].map((f) => path.resolve(cwd, f));

  const testFiles = collectFiles(path.resolve(cwd, "src")).filter((f) =>
    f.endsWith(".test.ts"),
  );

  const program = ts.createProgram({
    rootNames: [...entrypoints, ...testFiles],
    options: parsed.options,
  });

  const reachable = new Set();
  for (const sf of program.getSourceFiles()) {
    if (!sf.isDeclarationFile) {
      reachable.add(path.resolve(sf.fileName));
    }
  }

  let kept = 0;
  let removed = 0;
  for (const dir of vendoredDirs) {
    for (const file of collectFiles(dir)) {
      if (reachable.has(path.resolve(file))) {
        kept++;
      } else {
        fs.unlinkSync(file);
        removed++;
      }
    }
  }

  function removeEmptyDirs(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        removeEmptyDirs(path.join(dir, entry.name));
      }
    }
    if (fs.readdirSync(dir).length === 0) {
      fs.rmdirSync(dir);
    }
  }

  for (const dir of vendoredDirs) {
    removeEmptyDirs(dir);
  }

  console.log(`   Kept ${kept} reachable vendored modules, pruned ${removed} unreachable files.`);
' "$DEST_DIR" "$DATA_DIR"

echo "✅ Sync Complete."
echo "   Engine located at: $DEST_DIR"
echo "   Please run 'pnpm test' to verify integration."
