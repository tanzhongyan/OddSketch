import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { appRouter } from "./root";
import { createCallerFactory } from "./trpc";

type AppCaller = ReturnType<typeof appRouter.createCaller>;
type RouterArg = Parameters<typeof createCallerFactory>[0];
type RouterWithCaller = { createCaller: (...args: never[]) => unknown };

/**
 * Build a tRPC caller for a given session without going through request headers.
 * Test-only: production code resolves identity in `createTRPCContext`.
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
    headers: new Headers(),
  };
  return createCallerFactory(router)(ctx);
}
