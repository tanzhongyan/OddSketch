---
inclusion: fileMatch
fileMatchPattern: "src/features/**"
---

# Feature slices

The rules that matter when editing a feature, from the Architecture & Conventions section of [AGENTS.md](../../AGENTS.md):

- Each feature is a vertical slice in `src/features/<name>/`, holding its components, schemas, server code and an `index.ts`.
- Scaffold a new feature with `make new-feature name=<kebab-case>`. Never copy `src/features/_example/` by hand.
- Import another feature only through `~/features/<name>`, never through its internal files. `src/shared/` never imports a feature. `make anti-slop` enforces both.

Everything else (env access, client and server boundaries, logging, tokens) is in `AGENTS.md` and `ARCHITECTURE.md`. Read them there; this file does not copy them.
