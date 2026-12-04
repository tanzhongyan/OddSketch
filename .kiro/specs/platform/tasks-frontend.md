# Implementation Plan: Platform (frontend)

**Goal:** Connect the browser to the platform backend: sign every visitor in as a guest on first load and send their access token with every tRPC request.

**Architecture:** The backend plan delivers plain modules (`src/features/auth/`, `src/trpc/headers.ts`). This plan only wires them into the one React file that owns the tRPC client, `src/trpc/react.tsx`. The platform spec has no screens, so there is no visual work here.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client (`@trpc/client`, `@trpc/tanstack-react-query`), `@supabase/supabase-js` through the backend's `~/features/auth`.

**Spec:** `.kiro/specs/platform/requirements.md` and `design.md`. Backend plan: `.kiro/specs/platform/tasks.md` (Weishen, `@weishenl`). This file is Zhong Yan's (`@tanzhongyan`).

## Screens in this spec

None. Requirements non-goal: "Any UI. The 'Save your bones' modal belongs to the UI work; this spec provides the functions it calls." Task F1 is the only frontend task and changes no visible output.

## Contract from backend

Everything below exists once the named backend task is done. Frontend code imports only these and never calls Supabase or `~/server/**` directly.

| Name                                                                     | Where                               | Input -> output                                                                                                                                                                              | Backend task                                                                                  |
| ------------------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `ensureGuestSession`                                                     | `~/features/auth`                   | `() => Promise<{ ok: true } \| { ok: false; message: string }>`; reuses an existing session, never loops, concurrent calls share one sign-in                                                 | 14                                                                                            |
| `linkProvider`                                                           | `~/features/auth`                   | `(provider: "google"                                                                                                                                                                         | "google") => Promise<{ ok: true } \| { ok: false; message: string }>`; keeps the same user id | 14  |
| `getAccessToken`                                                         | `~/features/auth`                   | `() => Promise<string \| null>`; current token, new one after refresh                                                                                                                        | 14                                                                                            |
| `getSupabaseBrowserClient`                                               | `~/features/auth`                   | `() => SupabaseClient`; used inside `~/features/auth` only; screens call the other functions                                                                                                 | 14                                                                                            |
| `buildTrpcHeaders`                                                       | `~/trpc/headers`                    | `(getToken: () => Promise<string \| null>) => Promise<Headers>`; sets `x-trpc-source` and, with a token, `Authorization: Bearer`                                                             | 14                                                                                            |
| `points.balance`                                                         | tRPC query, protected, class `read` | `void -> { balance: number }`; guests can read                                                                                                                                               | 12                                                                                            |
| `RouterInputs`, `RouterOutputs`                                          | `~/trpc/react`                      | inferred from `AppRouter`; already in the repo (`src/trpc/react.tsx`), they pick up new routes once task 13 registers them                                                                   | none (exists)                                                                                 |
| Pillar route stubs (`daily.*`, `rooms.*`, `ads.*`, `votes.*`, `admin.*`) | tRPC                                | answer `NOT_IMPLEMENTED` until the owning spec builds the body; guard and limit errors (`UNAUTHORIZED`, `FORBIDDEN`, `TOO_MANY_REQUESTS` with `data.retryAfterSeconds`, task 9) already work | 13                                                                                            |

## Global Constraints

- Verification is `make typecheck`, `make lint`, `make anti-slop` and, for visible components, Storybook stories. No Playwright and no `*.test.tsx` (no jsdom in this repo).
- `"use client"` files never import `~/server/**` or `server-only` (AGENTS.md); call the backend through `~/trpc/react`.
- Use tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/ui/`. No visual choices are made in this plan.
- `src/features/auth/index.ts` is created by backend task 14 with the pure exports. A frontend task would add UI exports only under a `// UI exports` comment; F1 adds none.
- Commits: Conventional Commits, no AI trailers, explicit paths only.

## Review Focus

- React strict mode runs the bootstrap effect twice in development: one anonymous user must result (backend task 14 pins the shared in-flight sign-in; this plan keeps the effect free of its own retry).
- A token that refreshes mid-session: the next request carries the new token, because the header is built per request, not once at client creation.

## Tasks

- [x] F1. Wire guest sign-in and the bearer header into the tRPC provider
  - Files: modify `src/trpc/react.tsx`
  - Consumes: `ensureGuestSession`, `getAccessToken` from `~/features/auth`; `buildTrpcHeaders` from `~/trpc/headers` (all backend task 14)
  - Produces: `TRPCReactProvider` with the same props and exports as today. Its `httpBatchStreamLink` `headers` option becomes `() => buildTrpcHeaders(getAccessToken)` (the link accepts an async function), and the provider runs `ensureGuestSession()` once in a `useEffect` with an empty dependency list. The returned `{ ok: false }` is ignored: public pages stay usable and the function never retries (2.5).
  - Step 1: write the failing check: `git grep -n "buildTrpcHeaders" src/trpc/react.tsx`; expected no match
  - Step 2: edit `react.tsx` as above; keep `"use client"` and the `loggerLink`
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`; expected PASS (the `"use client"` boundary rule holds: `~/features/auth` imports no server code)
  - Step 4: run `git grep -n "buildTrpcHeaders" src/trpc/react.tsx`; expected one match
  - Step 5: manual check, not automated: with `supabase start`, `.env` filled from `supabase status`, and `make dev`, load `/` in a fresh browser profile; expect exactly one anonymous user in Studio after a reload, and `Authorization: Bearer ...` on `/api/trpc` requests in the browser's network panel (2.1, 2.4)
  - Step 6: commit `feat(trpc): sign in as guest on load and send the bearer token`
  - _Requirements: 2.1, 2.4_

## Not in this spec: app-shell, Zhong Yan's call

These shared screens are not specified here and get no task in this plan: home hub, top bar, profile, shop, link-account modal (it calls `linkProvider`; the "Save your bones" copy is UI work), and the 404 and 500 pages. The admin queue `/admin` is not app-shell: ad-bounties owns it (`.kiro/specs/ad-bounties/tasks-frontend.md` F6), since it only moderates ads. Each needs its own spec or an app-shell spec before it gets a plan.
