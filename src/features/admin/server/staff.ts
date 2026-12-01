import { routeContract, type StaffRow } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { asc, eq } from "drizzle-orm";
import { limits } from "~/server/api/rate-limit";
import { superAdminProcedure } from "~/server/api/trpc";
import { superAdminIds } from "~/server/auth/admin";
import { recordAudit } from "~/server/auth/audit";
import { deleteTotpFactors, getAuthUser } from "~/server/auth/supabase-admin";
import { adminAllowlist } from "~/server/db/schema";
import { logError } from "~/server/log";

const staffRoute = superAdminProcedure.use(limits.admin);

const rowOut = (row: typeof adminAllowlist.$inferSelect): StaffRow => ({
  userId: row.userId,
  grantedBy: row.grantedBy,
  grantedAt: row.grantedAt.toISOString(),
});

const refuse = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });

/** Staff management, Super_Admin only. Super-admins themselves come from env. */
export const staffRoutes = {
  list: staffRoute.output(routeContract["admin.staff.list"].output).query(async ({ ctx }) => {
    const rows = await ctx.db.select().from(adminAllowlist).orderBy(asc(adminAllowlist.grantedAt));
    return { superAdmins: superAdminIds(), staff: rows.map(rowOut) };
  }),

  grant: staffRoute
    .input(routeContract["admin.staff.grant"].input)
    .output(routeContract["admin.staff.grant"].output)
    .mutation(async ({ ctx, input }) => {
      if (superAdminIds().includes(input.userId)) throw refuse("That user is a super-admin");
      const user = await getAuthUser(input.userId);
      if (!user) throw refuse("No user has that id");
      if (user.anonymous) throw refuse("A guest cannot be staff");
      return ctx.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(adminAllowlist)
          .where(eq(adminAllowlist.userId, input.userId))
          .for("update");
        if (existing) return rowOut(existing);
        const [row] = await tx
          .insert(adminAllowlist)
          .values({ userId: input.userId, grantedBy: ctx.ownerId })
          .onConflictDoNothing()
          .returning();
        const stored =
          row ??
          (
            await tx.select().from(adminAllowlist).where(eq(adminAllowlist.userId, input.userId))
          )[0];
        if (!stored) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        if (row) {
          await recordAudit(tx, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "staff.grant",
            targetType: "user",
            targetId: input.userId,
            result: "ok",
            requestId: ctx.requestId,
          });
        }
        return rowOut(stored);
      });
    }),

  revoke: staffRoute
    .input(routeContract["admin.staff.revoke"].input)
    .output(routeContract["admin.staff.revoke"].output)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        const deleted = await tx
          .delete(adminAllowlist)
          .where(eq(adminAllowlist.userId, input.userId))
          .returning({ userId: adminAllowlist.userId });
        if (deleted.length === 0) return;
        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "staff.revoke",
          targetType: "user",
          targetId: input.userId,
          result: "ok",
          requestId: ctx.requestId,
        });
      });
      return { ok: true as const };
    }),

  resetFactor: staffRoute
    .input(routeContract["admin.staff.resetFactor"].input)
    .output(routeContract["admin.staff.resetFactor"].output)
    .mutation(async ({ ctx, input }) => {
      const [staff] = await ctx.db
        .select({ userId: adminAllowlist.userId })
        .from(adminAllowlist)
        .where(eq(adminAllowlist.userId, input.userId));
      if (!staff) throw refuse("That user is not staff");
      const audit = (result: "ok" | "error", detail: Record<string, unknown>) =>
        recordAudit(ctx.db, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "staff.reset_factor",
          targetType: "user",
          targetId: input.userId,
          detail,
          result,
          requestId: ctx.requestId,
        });
      try {
        await ctx.db
          .update(adminAllowlist)
          .set({ factorResetAt: new Date() })
          .where(eq(adminAllowlist.userId, input.userId));
        const removed = await deleteTotpFactors(input.userId);
        await audit("ok", { removed });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await audit("error", { error: message });
        logError({ requestId: ctx.requestId, event: "admin.reset_factor_failed", error: message });
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The factor reset failed" });
      }
      return { ok: true as const };
    }),
};
