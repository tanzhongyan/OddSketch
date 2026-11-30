# Backend tasks: sponsor-and-cosmetics

Owner: Weishen. Shapes: `packages/shared/contract/api/cosmetics.ts`, `points.ts`, `profile.ts`. Order of work across specs: `.kiro/specs/fe-be-contract/tasks-backend.md` (this file is its B9 in detail).

- [ ] S1. Schema: `cosmetics` table (id, kind, name, image, rarity, price_points, sponsor_tier, stock, seasonal window) and `inventory` columns `cosmetic_id`, `source`, `order_id`, `revoked_at`, `suspended_at`, unique `(player_id, cosmetic_id)`; RLS on, no public policy. Files: `src/server/db/schema.ts`, then `make db-generate`. Proof: `make db-check`.
- [ ] S2. Seed script for the catalogue of `docs/design/cosmetics.md` (starter set, shop items, three sponsor exclusives, three Request rewards, three seasonal items). Files: `scripts/seed-cosmetics.ts` (new; add to `scripts/repo-policy.json` only if a new folder is needed). Proof: a db test counts the rows and checks that every id is unique.
- [ ] S3. Starter set: `ensurePlayer` inserts four `starter` rows, equipped. Proof: db test for a new player.
- [ ] S4. `points.balance`, `cosmetics.list`, `cosmetics.equip`, `profile.me` routers filtered by `ctx.ownerId`. Files: `src/features/points/server/router.ts`, `src/features/cosmetics/server/router.ts`, profile router, `src/server/api/root.ts`. Proof: tenant isolation tests (R7.2).
- [ ] S5. `cosmetics.buy` in one transaction: balance, stock, ledger row `shop_purchase`, stock decrement, inventory row; idempotency key; error codes via `appError`. Proof: db tests for `insufficient_points`, `sold_out`, `already_owned`, `link_required`, a repeated key, and a concurrent double buy (balance never negative, property of R4.7).
- [ ] S6. Earn registry and daily cap (R4): `DAILY_POINTS_CAP`, every credit names a registered source. Proof: property test of ledger sum.
- [ ] S7. `profile.me` wins and matches from `match_results` for linked players; zero for a guest.
- [ ] S8. Entitlement hook for sponsor orders and Request winners (R5, R6); owned in `payments-provider-port` tasks.

Proof for the group: `make test`, then `bun run test:unit packages/shared/contract` to confirm outputs still match the fixtures.
