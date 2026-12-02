# Authentication Providers

## Vercel Auth vs Customer Auth

- **Vercel Authentication (Deployment Protection)** locks staging/preview deployments so only your team can open preview URLs. It is **not** customer sign-in.
- **Customer Authentication** (email/password, magic links, Google/Apple OAuth, anonymous sessions) is handled inside the app behind [`src/server/auth/index.ts`](../../src/server/auth/index.ts).

Because every tRPC procedure reads `ctx.session` (`SessionUser`: `id`, `linked`, `provider`, `aal`, `totpAt`) from `getServerSession(headers)`, swapping auth providers only touches `src/server/auth/index.ts` plus your login route/UI.

## Option A: Better Auth (Self-Hosted in Your Postgres)

Better Auth stores users, sessions, OAuth accounts, and organizations directly in your Drizzle Postgres schema with zero third-party auth fees.

1. Install: `bun add better-auth` (give the rationale in the pull request description).
2. Add Better Auth tables to `src/server/db/schema.ts` and run `make db-generate`.
3. Mount the catch-all handler at `src/app/api/auth/<...all>/route.ts`.
4. Update `getServerSession` in `src/server/auth/index.ts`:

```ts
import { auth } from "./better-auth";
import type { SessionUser } from "./index";

export async function getServerSession(headers: Headers): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers });
  if (!session?.user) return null;
  return { id: session.user.id, linked: true, provider: null, aal: "aal1", totpAt: null };
}
```

## Option B: Supabase Auth (what this repo ships)

Supabase Auth gives anonymous guests plus Google and Discord linking. The client sends `Authorization: Bearer <access token>`; no cookies are read.

1. Dependencies are already installed: `@supabase/supabase-js`.
2. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are already declared in `src/shared/config/env.js` and `.env.example`. The app refuses to boot in production and preview without them.
3. [`src/server/auth/verify.ts`](../../src/server/auth/verify.ts) calls `supabase.auth.getClaims(token)`, which checks `exp` and the signature against the project's JWKS. [`src/server/auth/index.ts`](../../src/server/auth/index.ts) maps the claims to a `SessionUser` (`linked` is true when `is_anonymous` is false). Roles never come from claims; admin rights are resolved per call.
4. The `x-user-id` header is never read. Switch each hosted project's JWT signing keys to asymmetric so verification needs no server round trip.
