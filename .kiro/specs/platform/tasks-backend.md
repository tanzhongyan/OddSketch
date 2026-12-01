# Backend tasks: platform changes from the contract

Owner: Weishen. Order across specs: `.kiro/specs/fe-be-contract/tasks-backend.md`.

- [x] P1. (BE) `shop` limit class
  - Files: `src/server/api/rate-limit.ts`, `src/server/api/limits.test.ts`
  - Produces: `limits.shop` at 20 an hour per user, listed in the "limit values match the spec" case
  - Proof: `bun run test:unit src/server/api/limits.test.ts`
  - _Requirements: 5.1, 5.3_

- [x] P2. (BE) App codes in the error formatter
  - Files: `src/server/api/trpc.ts`, `src/server/api/limits.test.ts`
  - Produces: the tRPC error formatter copies `data.appCode` and `data.retryAfterSeconds` from the error cause; one "error formatter" case for each field
  - Proof: `bun run test:unit src/server/api/limits.test.ts -t "error formatter"`
  - _Requirements: 5.4_

- [ ] P3. (BE) Admin levels and the gate probe
  - Files: as admin-access backend task 4, which builds this ticket
  - Produces: `adminProcedure` answers `NOT_FOUND` with no message hint to every non-admin caller and to any caller below AAL2. `admin.whoami` sits on the separate `gate` middleware, not on `adminProcedure`. It answers a Listed_User below AAL2 with `{ step: "verify" }`, so the TOTP step-up can start. An admin gets `{ step: "ready", role }`, and everyone else gets `NOT_FOUND` (admin-access design "Procedures", fe-be-contract design "Admin gate")
  - Proof: `bun run test src/server/api/admin-gate.db.test.ts`
  - _Requirements: 3.1, 3.3, 3.6_

- [ ] P4. (BE) ISO timestamps at the router boundary
  - Files: `src/features/daily-dig/schemas/daily.ts`, `src/features/ad-bounties/schemas/ad-bounties.ts`, `packages/shared/contract/api/api.test.ts`
  - Produces: `nextPromptAt`, `startsAt`, `endsAt` and `votingEndsAt` use `timestampSchema` (K12); no router output uses `z.date()`; a contract case parses an ISO string and rejects a `Date`
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 4.2_

The match result route and `WORKER_SECRET` belong to the room work (ghost-rooms task 10, fe-be-contract task 26). The deploy tasks are 24 to 31 of `tasks.md`.

Gates: `make verify` while working, `make check` before merging.
