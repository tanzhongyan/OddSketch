# Implementation Plan: power-ups (backend)

**Goal:** Build the power-up contract, tables, routes, void route, proof signing and the committed peek doodles.

**Architecture:** The contract holds ids, constants and the proof functions, so the app, the Worker and tests share one implementation. `src/features/power-ups/server/` holds one service with the buy, use and void transactions over the points ledger and the power-up ledger. The Room Durable Object verifies proofs with the contract functions (room-realtime-do).

**Tech Stack:** TypeScript strict, zod 4, Drizzle, tRPC 11, Web Crypto HMAC, Vitest, `fast-check`, Bun.

**Spec:** `.kiro/specs/power-ups/requirements.md` and `design.md`. Owner: Weishen (`@weishenl`) for B1 to B6 and B8; Zhong Yan (`@tanzhongyan`) for B7.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- The contract change (B1) merges as its own pull request before any ticket that uses it.
- Every query and mutation filters by `ctx.ownerId`. Money-like values are integers.
- Never log a proof, a nonce with its user, or `POWERUP_PROOF_SECRET`.

## Dependencies

| Task | Needs                                                   |
| ---- | ------------------------------------------------------- |
| B1   | fe-be-contract task 1                                   |
| B2   | B1, sponsor-and-cosmetics S1 (`grants_power_up` column) |
| B3   | B2                                                      |
| B4   | B3, fe-be-contract route registration of `powerups.*`   |
| B5   | B3                                                      |
| B6   | B3                                                      |
| B7   | daily-dig prompt data of about 120 themes               |
| B8   | none                                                    |

## Tasks

- [x] B1. (Both) Contract module for power-ups
  - Files: create `packages/shared/contract/power-ups.ts`, `power-ups.test.ts`, `power-ups.property.test.ts`, `api/power-ups.ts`; export them from `packages/shared/contract/index.ts`
  - Produces: `POWER_UP_IDS`, `powerUpIdSchema`, `POWER_UP_MODES`, `POWER_UP_DEFS`, `POWER_UP_SEED_PRICES`, `POWER_UP_PRICE_FLOOR`, `EXTRA_TIME_MS`, `PEEK_DOODLES_PER_CLASS`, `POWERUP_PROOF_TTL_MS`, `POWERUP_PROOF_SKEW_MS`, `POWERUP_PROOF_MAX_CHARS`, `proofClaimsSchema`, `encodeClaims`, `decodeProof`, `signProof`, `verifyProof`, `POWER_UP_REJECT_REASONS`, `powerUpVoidBodySchema`, and the route schemas of the design with `usesLeftToday` on the list output; the never-profitable property over the prompt data with the seed prices and the economy constants. fe-be-contract registers the routes, the five app codes and the room messages
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 1.1, 1.2, 1.3, 7.1, 7.3, 7.7, 7.8, 12.4, 12.6, 12.7_
  - Done (fe-be-contract 19.2): also `createProofKey(secret)` (the Web Crypto key both sides build), `newProofNonce`, `POWER_UP_VOID_REASONS` and `powerUpVoidResponseSchema`; `fixtures/purchase-proof.ts` holds the shared token. The never-profitable test checks the seed prices against `POWER_UP_PRICE_FLOOR` and the best room credit; it moves onto every class of the prompt data when daily-dig task 1 lands, and `POWER_UP_PRICE_FLOOR` then reads `TIER_METRES[6]`.

- [x] B2. (BE) Tables, trigger and seed
  - Files: `src/server/db/schema.ts` (`power_ups`, `power_up_ledger`, `power_up_uses`), a custom migration for the append-only trigger on `power_up_ledger`, `scripts/seed.ts` (three `power_ups` rows from `POWER_UP_SEED_PRICES`: 150, 100 and 50), `src/features/points/server/ledger.ts` (`LEDGER_REASONS` gains `powerup_purchase` and `powerup_refund`, platform spec); then `make db-generate`
  - Produces: the tables and indexes of the design, RLS on with no public policy, and a trigger that rejects update and delete on `power_up_ledger`
  - Proof: `make db-check`
  - _Requirements: 1.2, 1.4, 2.6, 11.3_

- [x] B3. (BE) Service: buy, use and free grants
  - Files: create `src/features/power-ups/server/service.ts`, `server/service.db.test.ts`
  - Produces: `buyPowerUp`, `usePowerUp`, `freeGrantsOf`, `heldOf`, `dailyUsesOf`, each in one transaction with the player row locked; payment order free, held, points; errors `insufficient_points`, `power_up_not_allowed`, `power_up_limit`, `power_up_daily_limit`, `held_limit`, `round_closed`; idempotent by key; room uses store a nonce and `issued_at` and return a signed proof through `server/proof.ts`
  - Proof: `bun run test src/features/power-ups/server/service.db.test.ts`
  - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.7, 2.9, 2.10, 3.2, 3.3, 3.4, 3.5, 3.6, 4.1 to 4.13, 12.1, 12.2, 12.3, 12.8_

- [x] B4. (BE) Router
  - Files: create `src/features/power-ups/server/router.ts`, `server/router.db.test.ts`; add `powerups` to `src/server/api/root.ts`
  - Produces: `powerups.list` (protected, `read`) with `usesLeftToday`, `powerups.buy` and `powerups.use` (linked, `shop`), each with `.input` and `.output` from `routeContract`; `link_required` for a guest
  - Proof: `bun run test src/features/power-ups/server/router.db.test.ts`
  - _Requirements: 1.5, 1.6, 1.7, 2.3, 2.8, 4.5, 11.1, 11.2_

- [ ] B5. (BE) Void route
  - Files: create `src/app/api/internal/powerups/void/route.ts`, `src/features/power-ups/server/void.ts`, `server/void.db.test.ts`
  - Produces: `POST /api/internal/powerups/void`, which checks `WORKER_SECRET` in constant time, parses with `parseJsonBody`, sets `voided_at` once per nonce and refunds by payment kind with reason `powerup_refund` or a `+1` power-up ledger row
  - Proof: `bun run test src/features/power-ups/server/void.db.test.ts`
  - _Requirements: 6.5, 6.6, 12.5_

- [ ] B6. (BE) "Dug with help" mark reads
  - Files: `src/features/power-ups/server/service.ts`, `server/marks.db.test.ts`, `src/features/power-ups/index.ts`
  - Produces: `assistedOn(tx, playerId, date)` and `powerUpsByRound(tx, playerId, date)` exported from `~/features/power-ups`; daily-dig's service calls them to fill `assisted` and `rounds[].powerUp`
  - Proof: `bun run test src/features/power-ups/server/marks.db.test.ts`
  - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [ ] B7. (Data) Peek doodle selection and files
  - Files: create `scripts/select-peek-doodles.ts`, `scripts/select-peek-doodles.test.ts`, `scripts/peek-skip.json`, `public/peek/<class-slug>.json` for every class in the prompt data
  - Produces: the pure `pickPeekDoodles(lines, className, skip)`; six recognised doodles per class as simplified strokes; a contact sheet the team reviews before the files are committed
  - Proof: `bun run test:unit scripts/select-peek-doodles.test.ts`
  - _Requirements: 8.3, 8.4, 8.6, 8.7_

- [x] B8. (BE) Proof secret and signing adapter
  - Files: `src/shared/config/env.js` (`POWERUP_PROOF_SECRET`, server-only, at least 32 characters), `.env.example`, create `src/features/power-ups/server/proof.ts`, `server/proof.test.ts`
  - Produces: `proofKey(secret)` over Web Crypto HMAC-SHA256 and `issueProof(claims)`; the platform env matrix lists the variable, and the Worker gets the same value as a secret binding
  - Proof: `bun run test:unit src/features/power-ups/server/proof.test.ts`
  - _Requirements: 7.2, 7.9_

## Handled in other specs

- The Room Durable Object's proof check, nonce store, fuse reset and void call with retries: room-realtime-do.
- The round reducer events for pause, resume and restart: daily-dig.
- The admin screen for prices and the `enabled` switch, which refuses a `peek` or `hint` price at or below `POWER_UP_PRICE_FLOOR`: admin-console.
