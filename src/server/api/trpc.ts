import type { AdminRole } from "@repo/shared/contract";
import { initTRPC, type TRPCDefaultErrorShape, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError, z } from "zod";
import { getServerSession, type SessionUser } from "~/server/auth";
import { resolveAdminAccess } from "~/server/auth/admin";
import { recordAudit } from "~/server/auth/audit";
import { isPlayerBanned } from "~/server/auth/bans";
import { ensurePlayer } from "~/server/auth/players";
import { createReadyCache } from "~/server/auth/ready-cache";
import { db } from "~/server/db";
import { logError, logRequest, requestIdFrom } from "~/server/log";
import { env } from "~/shared/config/env";
import { AppErrorCause, appError } from "./app-error";
import { createMemoryRateLimiter } from "./memory-limiter";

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

const ensureReady = createReadyCache(ensurePlayer);

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;
export const middleware = t.middleware;

/** @public Template API: use for procedures that need no identity. */
export const publicProcedure = t.procedure.use(timingMiddleware);

/** Rejects callers without an identity, creates their player row, blocks banned mutations, and narrows `ctx.session`. */
export const protectedProcedure = publicProcedure.use(async ({ ctx, type, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required" });
  }
  if ((await ensureReady(ctx.db, ctx.session)) === "merged") {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "This guest session has been merged" });
  }
  if (type === "mutation" && (await isPlayerBanned(ctx.db, ctx.session.id))) {
    throw appError("banned", "Your account is banned");
  }
  return next({ ctx: { session: ctx.session, ownerId: ctx.session.id } });
});

/** Rejects guests. Guests may play and earn; linked actions need a linked account. */
export const linkedProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!ctx.session.linked) {
    throw appError("link_required", "Link your account to do this");
  }
  return next({ ctx });
});

type AdminLevel = "admin" | "superAdmin" | "gate";

/**
 * Admin calls per signed-in user a minute that may reach the database. Above `limits.admin`, so a
 * busy admin sees that limit first; past it a call is refused before any read or write.
 */
const ADMIN_PROBES_PER_MINUTE = 120;
const adminProbes = createMemoryRateLimiter({ limit: ADMIN_PROBES_PER_MINUTE, windowMs: 60_000 });

type RefusalReason = "not_listed" | "rate_limited" | "step_up" | "not_super_admin";

/** Logs a refused admin call, audits it for a listed user, then answers as for an unknown route. */
async function refuseAdmin(
  ctx: { db: typeof db; requestId: string; session: SessionUser | null },
  path: string,
  reason: RefusalReason,
): Promise<never> {
  const userId = ctx.session?.id ?? null;
  logError({ requestId: ctx.requestId, event: "admin.denied", path, userId, error: reason });
  if (userId && (reason === "step_up" || reason === "not_super_admin")) {
    try {
      await recordAudit(ctx.db, {
        actorId: userId,
        actorRole: null,
        action: "access.denied",
        targetType: "route",
        targetId: path,
        detail: { reason },
        result: "denied",
        requestId: ctx.requestId,
      });
    } catch (error) {
      logError({
        requestId: ctx.requestId,
        event: "admin.audit_failed",
        path,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  throw new TRPCError({ code: "NOT_FOUND", message: `No procedure found on path "${path}"` });
}

const adminGate = (level: AdminLevel) =>
  t.middleware(async ({ ctx, path, next }) => {
    if (ctx.session && !adminProbes.check(ctx.session.id).allowed) {
      return refuseAdmin(ctx, path, "rate_limited");
    }
    const access = await resolveAdminAccess(ctx.db, ctx.session, Date.now());
    if (!ctx.session || !access) return refuseAdmin(ctx, path, "not_listed");
    if (level !== "gate" && access.step !== "ready") return refuseAdmin(ctx, path, "step_up");
    if (level === "superAdmin" && access.role !== "super_admin") {
      return refuseAdmin(ctx, path, "not_super_admin");
    }
    return next({
      ctx: {
        session: ctx.session,
        ownerId: ctx.session.id,
        adminRole: access.role satisfies AdminRole,
        adminStep: access.step,
      },
    });
  });

/** Staff or Super_Admin at AAL2 inside the admin session. Everyone else gets NOT_FOUND. */
export const adminProcedure = publicProcedure.use(adminGate("admin"));

/** Super_Admin at AAL2 inside the admin session. Everyone else, Staff included, gets NOT_FOUND. */
export const superAdminProcedure = publicProcedure.use(adminGate("superAdmin"));

/** `admin.whoami` only: a Listed_User at any step. Everyone else gets NOT_FOUND. */
export const adminGateProcedure = publicProcedure.use(adminGate("gate"));
