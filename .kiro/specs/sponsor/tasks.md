# Plan: sponsor items in USD, pick one per price

One worker: the same worker as shop-rarity and shop-and-profile, after both are committed (shares `item-copy.ts` and the shop sponsor cards). Tests first (run red), then code. `make test-unit`, lint, typecheck; DB tests written, not run. Lock scratch/oddsketch-gate.lock only for git add/commit and the migration-folder write. Check at 320px, 700px and 1180px.

Reconciled against shipped code on 2026-12-04: usd tiers in `products.ts`, seven SVGs in `public/cosmetics/`, commits f49954a, 11308a9, b627de0 and 4189e75. Leftover SGD appears only as currency literals in payment and admin test fixtures.

- [x] 1. Copy requirements.md and design.md into `.kiro/specs/sponsor/`.
- [x] 2. Tests first: tier ids `usd-2/usd-4/usd-10`; products 200/400/1000 USD; bonus 200/500/1500; each tier's item list; checkout refuses an item outside the tier or already owned; paid order grants the picked item; refund revokes it; old orders with no `cosmetic_id` fall back to the tier's first item.
- [x] 3. Migration (under the lock): `orders.cosmetic_id varchar(64)` nullable; rename `cosmetics.sponsor_tier` and `orders.product_key` SGD -> USD; insert the 7 new cosmetics. Update `schema.ts`. DB tests for it.
- [x] 4. Contract, `products.ts`, `sponsor-tiers.ts`, checkout router and provider metadata, `entitlement.ts`.
- [x] 5. Seven SVGs in `public/cosmetics/` in the house style (64x64, wobble filter, outline #2a1f3a): gold-leaf-crayon, cobweb-corner, bat-trail, sir-coinsworth, chesty, count-boo, reaper-scoop. Use the conductor's drafts as the starting point (see the chat widgets; the worker gets the SVG text in its brief).
- [x] 6. Sponsor page `tier-card.tsx`: item tiles with rarity border, picked ring, Owned state, "Start USD 4: Count Boo", 2 per row on phones.
- [x] 7. Sweep every remaining SGD in app code, tests, stories, fixtures, e2e (`sponsor.spec.ts`, `shop-profile.spec.ts`), admin revenue and users, receipts, `GAME_DESIGN.md`. Leave old migrations and archived specs alone.
- [x] 8. Stories and checks, then commit with explicit paths.

## Conductor

- Full review (payments and DB). Batch end: full pre-push gate.

## Review fixes (conductor, 2026-12-03)

- Also add the 7 items to the client catalogue `src/features/cosmetics/catalogue.ts` (`CATALOGUE_SEED`), matching the migration rows; keep any seed-vs-catalogue test green.
- Reaper Scoop is a tool: add it to dig-juice's `BREAK_QUIRKS` ("the pumpkin knob rolls away") and to `moveStyleOf` as `pick` (files from dig-juice task 1 and 3; they are committed by then). Dig-juice's test "every tool has a quirk" must stay green.
- `packages/shared/contract/fixtures/routes.ts` is also edited by password-login; this plan runs after it.
- This plan's migration is 0002. Cosmetics-in-play's migration waits for this commit and becomes 0003.
