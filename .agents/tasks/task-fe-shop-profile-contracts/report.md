# Report: shop, profile, home hill and backend contracts

## Done

- `/shop` and `/profile` pages on fixture ports, Shop and Profile nav tabs, crayon-hill home, e2e specs (FEAT-001 to FEAT-004).
- Contract package: 28 routes in `routeContract`, error table, internal match-result body, fixtures.
- Backend handoff for Weishen: `.kiro/specs/fe-be-contract/tasks-backend.md` (B1 to B11), `port-swap.md`, and the `tasks-backend.md` files of sponsor-and-cosmetics, ad-bounties and platform. Frontend plans for shop, profile and home are in the specs.
- FEAT-005:
  - `/dev/s1` benchmark (404 in production): `src/features/doodle-recognition/benchmark.ts` (+ test), `components/s1-benchmark.tsx`, `src/app/dev/s1/page.tsx`. It reads doodle PNGs, runs the public recogniser, and reports top-1/top-3 hits, model bytes, median and p95 ms, a pass-bar verdict, and a JSON download.
  - "Spike S1 procedure" in `DEVELOPMENT.md`.
  - `make build` passes. No `registerBackend`, `loadLayersModel` or `WEBGL_VERSION` in the first-load chunks of any route (home, `/shop`, `/profile`, `/daily`, `/rooms`, `/board`, `/admin`, `/dev/s1`). Uncompressed first-load JS: home and static pages about 0.71 MB, `/shop` 0.75, `/profile` 0.76, `/daily` 0.82, `/rooms` 0.86 MB.
  - `make check` exits 0. Fixes needed: unused barrel exports in home-hill, profile and shop (knip), and a 30 s timeout on `drawing.property.test.ts` (it hit the 5 s default under the parallel full run, 1.6 s alone).
  - fe-be-contract task 18, TRACKER row and `.kiro/log.md` updated.

## Blocked on Weishen or the owner

- Confirm defaults K1 to K3 and K11 to K14 (applied as defaults, not settled).
- Contract tasks 3, 4 and 7 remainder (room settings and state, WebSocket unions, scripted match and fake channel).
- Backend tasks B1 to B11 in `tasks-backend.md`.
- F8: tRPC adapters for the shop, profile and the three ports (`port-swap.md`).
- Swap the flag reader from the override to Vercel Global Config.
- `admin.whoami` procedure.
- Model licensing review for the vendored DoodleNet (`public/models/doodlenet/NOTICE`).
- S1 real-device run (needs about 200 team doodles and a mid-range phone); T1b stays Open until then.
- Site URL confirmation. The `NEXT_PUBLIC_SITE_URL` edit in `.env.example` is left unstaged because a hook blocks staging that file.
