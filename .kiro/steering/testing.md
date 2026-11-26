---
inclusion: fileMatch
fileMatchPattern: ["**/*.test.ts", "**/*.test.tsx", "**/*.db.test.ts", "e2e/**"]
---

# Testing

Which suite is which (projects are defined in `vitest.config.ts`):

- `*.test.ts` and `*.test.tsx`: Vitest unit project, no database. Run with `make test-unit`.
- `*.db.test.ts`: Vitest db project against a real Postgres, so it needs `DATABASE_URL` and a migrated database. `make test` runs both projects with coverage.
- `e2e/`: Playwright specs (`*.spec.ts`). `make e2e` runs the smoke suite.

Property-based tests:

- When a Kiro spec states a property ("for every X, Y holds"), write it as a property-based test, not a few hand-picked examples.
- The product's PBT targets are the Property-based tests row of the Kiro usage plan in `docs/product/hackathon-plan.md`. Read them there.
- No property-based testing library is installed yet. Adding one is a new direct dependency, so follow the dependency rule in `AGENTS.md`.
