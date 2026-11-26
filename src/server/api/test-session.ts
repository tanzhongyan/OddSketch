import type { AnyRouter } from "@trpc/server";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { appRouter } from "./root";
import { createCallerFactory } from "./trpc";

/**
 * Build a tRPC caller for a given session without going through request headers.
 * Test-only: production code resolves identity in `createTRPCContext`.
 */
export function callerAs<R extends AnyRouter = typeof appRouter>(
  session: SessionUser | null,
  router?: R,
) {
  const ctx = {
    db,
    session,
    ownerId: session?.id ?? null,
    requestId: "test",
    headers: new Headers(),
  };
  return createCallerFactory(router ?? (appRouter as unknown as R))(ctx);
}
