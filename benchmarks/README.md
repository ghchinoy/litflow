# LitFlow Benchmarks & Stitch Loop Baselines

This directory tracks reproducible browser performance, bundle-size, security, correctness, and WCAG 2.2 accessibility benchmarks for LitFlow across Stitch Loop iterations and releases.

## Running Benchmarks

```bash
# Run benchmark and print JSON results to stdout
pnpm run benchmark

# Save timestamped results and compare against a previous baseline
pnpm run benchmark -- --out benchmarks/results/$(date +%Y-%m-%d)-snapshot.json --compare benchmarks/results/2026-12-31-v0.10.0-after.json
```

> Make sure `pnpm run build` has been run before benchmarking so `distMetrics` reflects the latest `dist/litflow.js` output.

## Archived Snapshots

- `results/2026-12-31-v0.9.0-before.json` — Clean pre-`litflow-ft8` baseline (`070887e`).
- `results/2026-12-31-v0.10.0-after.json` — Post-`litflow-ft8` hardening baseline (`v0.10.0`).
