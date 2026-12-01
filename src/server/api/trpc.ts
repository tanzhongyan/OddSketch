import { initTRPC, type TRPCDefaultErrorShape, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError, z } from "zod";
import { getServerSession, isAdmin } from "~/server/auth";
import { ensurePlayer } from "~/server/auth/players";
import { db } from "~/server/db";
import { logRequest, requestIdFrom } from "~/server/log";
import { env } from "~/shared/config/env";
import { AppErrorCause, appError } from "./app-error";

export const createTRPCContext = async (opts: { headers: Headers }) => {
  const session = await getServerSession(opts.headers);
  return {
    db,
    session,
    ownerId: session?.id ?? null,
    requestId: requestIdFrom(opts.headers),
    ...opts,
  };
};

/** Cause of a TOO_MANY_REQUESTS refusal. The error formatter copies its seconds to the client. */
export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super("Too many requests");
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function errorFormatter({
  shape,
  error,
  ctx,
}: {
  shape: TRPCDefaultErrorShape;
  error: TRPCError;
  ctx?: { requestId: string };
}) {
  const leaksInternals = error.code === "INTERNAL_SERVER_ERROR" && env.NODE_ENV === "production";
  return {
    ...shape,
    message: leaksInternals ? "Internal server error" : shape.message,
    data: {
      ...shape.data,
      requestId: ctx?.requestId ?? null,
      zodError: error.cause instanceof ZodError ? z.flattenError(error.cause) : null,
      appCode: error.cause instanceof AppErrorCause ? error.cause.appCode : null,
      retryAfterSeconds:
        error.cause instanceof RateLimitError ? error.cause.retryAfterSeconds : null,
    },
  };
}

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter,
});

const timingMiddleware = t.middleware(async ({ ctx, path, type, next }) => {
  const started = Date.now();
  const result = await next();
  if (env.NODE_ENV !== "test") {
    logRequest({
      requestId: ctx.requestId,
      event: "trpc",
      path,
      type,
      durationMs: Date.now() - started,
      ok: result.ok,
    });
  }
  return result;
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;
export const middleware = t.middleware;

/** @public Template API: use for procedures that need no identity. */
export const publicProcedure = t.procedure.use(timingMiddleware);

/** Rejects callers without an identity, creates their player row, and narrows `ctx.session`. */
export const protectedProcedure = publicProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required" });
  }
  await ensurePlayer(ctx.db, ctx.session);
  return next({ ctx: { session: ctx.session, ownerId: ctx.session.id } });
});

/** Rejects guests. Guests may play and earn; linked actions need a linked account. */
export const linkedProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!ctx.session.linked) {
    throw appError("link_required", "Link your account to do this");
  }
  return next({ ctx });
});

/** Rejects linked callers without the `admin` role. Guests get the link message first. */
export const adminProcedure = linkedProcedure.use(({ ctx, next }) => {
  if (!isAdmin(ctx.session)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
  }
  return next({ ctx });
});
