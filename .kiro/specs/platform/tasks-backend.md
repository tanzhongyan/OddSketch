# Backend tasks: platform changes from the contract

Owner: Weishen. Order across specs: `.kiro/specs/fe-be-contract/tasks-backend.md`.

- [ ] P1. Update the route table (requirements 4.2): remove `rooms.recordMatch` and `points.spend` (K1, K2); add `rooms.lookup`, `cosmetics.list`, `cosmetics.buy`, `cosmetics.equip`, `profile.me`, `admin.whoami`. The contract `routeContract` is now the table; platform 4.2 should say so and link it.
- [ ] P2. Add the `shop` limit class (20 an hour per user) to `src/server/api/rate-limit.ts`.
- [ ] P3. Carry `data.appCode` and `data.retryAfterSeconds` in the tRPC error formatter (`src/server/api/trpc.ts`).
- [ ] P4. `adminProcedure` answers `NOT_FOUND` with no message hint for every non-admin caller and for AAL1; add `admin.whoami` on top of it.
- [ ] P5. Add the internal route `POST /api/internal/rooms/match-result` guarded by `WORKER_SECRET` in the `x-worker-secret` header (constant-time compare). Add `WORKER_SECRET` to `src/shared/config/env.js` and `DEVELOPMENT.md` if it is not there.
- [ ] P6. Timestamps in routers are ISO strings at the boundary (K12); drop `z.date()` outputs.

Proof: `make verify`, then `make check`.
