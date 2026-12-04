import { randomUUID } from "node:crypto";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { adminAllowlist } from "~/server/db/schema";
import { inRequestScope } from "./request-scope";
import { appRouter } from "./root";

export { inRequestScope };

import { createCallerFactory } from "./trpc";

type AppCaller = ReturnType<typeof appRouter.createCaller>;
type RouterArg = Parameters<typeof createCallerFactory>[0];
type RouterWithCaller = { createCaller: (...args: never[]) => unknown };

/**
 * Build a tRPC caller for a given session without going through request headers.
 * Test-only: production code resolves identity in `createTRPCContext`. A signed-in caller gets its own
 * address, because signed-in callers with no address share one "unknown" rate-limit bucket.
 */
export function callerAs(session: SessionUser | null): AppCaller;
export function callerAs<R extends RouterWithCaller>(
  session: SessionUser | null,
  router: R,
): ReturnType<R["createCaller"]>;
export function callerAs(session: SessionUser | null, router: RouterArg = appRouter) {
  const ctx = {
    db,
    session,
    ownerId: session?.id ?? null,
    requestId: "test",
    headers: new Headers(session ? { "x-real-ip": randomUUID() } : {}),
  };
  return inRequestScope(createCallerFactory(router)(ctx));
}

/** A linked session at AAL2 with a TOTP verification `ageMs` ago. Test-only. */
export function aal2Session(id: string, ageMs = 60_000): SessionUser {
  return { id, linked: true, provider: "google", aal: "aal2", totpAt: Date.now() - ageMs };
}

/** Adds an allowlist row so `id` is Staff. Test-only. */
export async function grantStaffForTest(id: string): Promise<void> {
  await db.insert(adminAllowlist).values({ userId: id, grantedBy: id }).onConflictDoNothing();
}
