# Implementation Plan: sponsor-and-cosmetics (backend)

**Goal:** Build the catalogue, limited stock, points redeems, the earning caps, the sponsor entitlement with bonus points, and the rules staff edits follow.

**Architecture:** Pure rules in `src/features/cosmetics/rules.ts` are shared by the server, the seed test and the shop view model. One service holds the buy, equip, staff-write and entitlement transactions over the platform points ledger.

**Tech Stack:** TypeScript strict, zod 4, Drizzle, tRPC 11, Vitest, `fast-check`.

**Spec:** `.kiro/specs/sponsor-and-cosmetics/requirements.md`, `design.md` and `catalogue.md`. Owner: Weishen (`@weishenl`). Shapes: `packages/shared/contract/api/cosmetics.ts`, `points.ts`, `profile.ts`. The order of work across specs is in `.kiro/specs/fe-be-contract/tasks-backend.md`.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- The contract change (S1) merges as its own pull request first.
- Every inventory and equip query filters by `ctx.ownerId`.

## Tasks

- [ ] S1. (Both) Contract: rarity, Obtain and new fields
  - Files: `packages/shared/contract/api/cosmetics.ts`, `packages/shared/contract/errors.ts`, `packages/shared/contract/fixtures/routes.ts`, `packages/shared/contract/api/api.test.ts`
  - Produces: the five rarities, `COSMETIC_OBTAIN`, `description`, `obtain`, `endsAt`, `grantsPowerUp`, inventory `suspended` and source `event`, the Requirement 1 refinement, app code `not_for_sale`; fixtures updated to pass the refinement
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 1.1 to 1.6, 3.4_

- [ ] S2. (BE) Tables
  - Files: `src/server/db/schema.ts` (`cosmetics`, `player_equipped`, inventory columns `cosmetic_id`, `source`, `order_id`, `revoked_at`, `suspended_at`), `src/features/points/server/ledger.ts` (`sponsor_bonus`, `sponsor_bonus_revoke`, platform spec); then `make db-generate`
  - Produces: the tables and checks of the design with RLS on and no public policy
  - Proof: `make db-check`
  - _Requirements: 1.1 to 1.6, 4.1, 10.3_

- [ ] S3. (BE) Rules and seed
  - Needs: frontend F2 (art for the new items)
  - Files: create `src/features/cosmetics/rules.ts`, `rules.test.ts`, `server/catalogue-seed.ts`, `server/catalogue-seed.test.ts`; `scripts/seed.ts` calls `seedCatalogue`
  - Produces: `saleState`, `validateCatalogueWrite`, the 46 seed rows of `catalogue.md`, insert-missing-only seeding, a test that every seed image exists under `public/cosmetics/`, starter rows and equips for a new player in `ensurePlayer`
  - Proof: `bun run test:unit src/features/cosmetics`
  - _Requirements: 1.7, 1.10, 1.11, 2.3, 8.2, 8.4, 8.8_

- [ ] S4. (BE) List, buy and equip
  - Files: create `src/features/cosmetics/server/service.ts`, `server/router.ts`, `server/service.db.test.ts`; add `cosmetics` to `src/server/api/root.ts`; delete `src/features/points/server/catalog.ts` and the `points.spend` procedure
  - Produces: `cosmetics.list`, `cosmetics.buy` and `cosmetics.equip` per the design, with the cosmetic row locked on buy and starter re-equip on revoke or suspend
  - Proof: `bun run test src/features/cosmetics/server/service.db.test.ts`
  - _Requirements: 1.12, 2.1, 2.2, 2.4, 2.5, 3.1 to 3.9, 4.1, 4.3, 4.4, 10.1, 10.2, 11.1, 11.2_

- [ ] S5. (BE) Profile route
  - Files: create `src/features/profile/server/router.ts`, `server/router.db.test.ts`; add `profile` to `src/server/api/root.ts`
  - Produces: `profile.me` with handle, link state, equipped items, and room wins and matches for linked players (zero for a guest)
  - Proof: `bun run test src/features/profile/server/router.db.test.ts`
  - _Requirements: 4.2, 10.1_

- [ ] S6. (BE) Earn registry and daily caps
  - Needs: fe-be-contract task 19.8 (the economy constants)
  - Files: `src/features/points/server/ledger.ts` (`LEDGER_REASONS` gains `ad_vote`), create `src/features/points/server/sources.ts`, `server/sources.db.test.ts`; `src/features/points/index.ts` exports `earnPlayPoints`; `src/features/daily-dig/server/service.ts` switches its `daily` and `daily_streak` credits from `earnPoints` to `earnPlayPoints`. Ghost-rooms task 10 and ad-bounties tasks 15 and 17 call `earnPlayPoints` in their own tickets
  - Produces: the Point_Source registry and Cap_Groups of the design, `earnPlayPoints` with the group caps and `DAILY_POINTS_CAP` (1000); property tests that the balance equals the sum of rows and stays at or above zero, and that a day's Play_Points never pass any cap
  - Proof: `bun run test src/features/points/server/sources.db.test.ts`
  - _Requirements: 5.1 to 5.10_

- [ ] S7. (BE) Sponsor tiers and entitlement hook
  - Files: create `src/features/cosmetics/sponsor-tiers.ts`, `server/entitlement.ts`, `server/entitlement.db.test.ts`; register the hook with the payment port (payments-provider-port)
  - Produces: `sponsor.tiers`, `sponsor.checkout` that refuses a call without `ageConfirmed: true`, and the grant, refund, dispute and partial-refund table of the design, idempotent per order
  - Proof: `bun run test src/features/cosmetics/server/entitlement.db.test.ts`
  - _Requirements: 6.1 to 6.7, 6.9, 6.13, 7.1 to 7.7, 11.3_

- [ ] S8. (BE) Staff catalogue writes
  - Files: `src/features/cosmetics/server/service.ts`, `server/staff.db.test.ts`
  - Produces: `upsertCosmetic`, `retireCosmetic` and `grantEventItem`, each with `validateCatalogueWrite` and an audit row in the same transaction; admin-console wires them to its routes
  - Proof: `bun run test src/features/cosmetics/server/staff.db.test.ts`
  - _Requirements: 8.1 to 8.7, 11.4_

- [ ] S9. (BE) Request prizes
  - Files: `src/features/cosmetics/server/service.ts`, `server/prizes.db.test.ts`
  - Produces: `grantRequestPrizes(tx, requestId, winners)` that creates `campaign` rows for the top 3 with no ledger charge; ad-bounties calls it when a Request closes
  - Proof: `bun run test src/features/cosmetics/server/prizes.db.test.ts`
  - _Requirements: 9.1, 9.2, 9.3_
