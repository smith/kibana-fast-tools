# kibana-fast-tools

Fast out-of-band type checking and linting for Kibana using native tooling. Runs from a sibling directory — **zero modifications to the Kibana repo**.

## Benchmarks (M1 Max, APM plugin)

| Check | Kibana built-in | Fast tool | Speedup |
|-------|----------------|-----------|---------|
| Type check (APM plugin) | `tsc -b` 91s | `tsgo` 18s | **~5x** |
| Lint (entire repo, 83k files) | `eslint` >60s+ | `oxlint` 6.4s | **>10x** |
| Lint (observability, 8.9k files) | — | `oxlint` 530ms | — |
| Lint + format (single package) | — | `biome` 396ms | — |

## Setup

```bash
cd ~/Code
git clone <this-repo> kibana-fast-tools  # or it's already here
cd kibana-fast-tools
npm install
```

Expects `~/Code/kibana` to exist. Override with `KIBANA_ROOT=/path/to/kibana`.

## Tools

### `kbn-tsgo` — TypeScript 7 native type checker (Go)

```bash
# Type check a single package/plugin
bin/kbn-tsgo --project x-pack/solutions/observability/plugins/apm/tsconfig.json

# Type check a core package
bin/kbn-tsgo --project src/core/packages/http/server-internal/tsconfig.json
```

Generates tsgo-compatible tsconfigs on the fly (removes `baseUrl`, converts paths to absolute). Generated configs live in `./generated/` and don't touch Kibana.

**Known noise**: tsgo (TS7) has intentional behavioral changes from TS 5.x. Expect some errors from:
- Third-party `.d.ts` using `module` instead of `namespace` (TS1540)
- Missing `jest` types in non-test files that import test utilities
- `esModuleInterop` differences

Despite this, it catches real type errors instantly and is ideal for fast feedback during development.

### `kbn-oxlint` — Rust-based linter (OXC)

```bash
# Lint entire repo
bin/kbn-oxlint

# Lint a specific directory
bin/kbn-oxlint x-pack/solutions/observability/
bin/kbn-oxlint src/core/packages/http/server-internal/
```

Uses the oxlint config from PR #252569 (Kibana Vite modernization POC). Covers React, JSX-a11y, unicorn, and standard rules.

### `kbn-biome` — Rust-based linter + formatter (Biome)

```bash
# Check (lint + format) a directory
bin/kbn-biome check src/core/packages/http/server-internal/

# Lint only
bin/kbn-biome lint x-pack/solutions/observability/

# Format check only
bin/kbn-biome format src/core/
```

Runs with Biome's default config. Useful for catching formatting issues and additional lint rules not covered by oxlint.

## Architecture

```
kibana-fast-tools/
├── bin/
│   ├── kbn-tsgo       # wrapper: generates tsgo configs, runs tsgo
│   ├── kbn-oxlint     # wrapper: runs oxlint with Kibana-tuned config
│   └── kbn-biome      # wrapper: runs biome against Kibana source
├── generate-tsgo-config.mjs   # converts Kibana tsconfigs for tsgo compatibility
├── oxlintrc.json              # oxlint config (from PR #252569)
├── generated/                 # auto-generated tsgo-compatible tsconfigs (gitignored)
└── node_modules/              # tsgo, oxlint, biome binaries
```

All tools read from Kibana source directly. Nothing is copied or modified in the Kibana repo.
