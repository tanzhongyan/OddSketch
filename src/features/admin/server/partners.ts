import {
  ADMIN_PAGE_SIZE,
  type PartnerApplication,
  type PartnerStatus,
  type PartnerTiming,
  routeContract,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import { partnerApplications } from "~/server/db/schema";
import { decodeCursor, encodeCursor } from "./cursor";

const consoleRoute = adminProcedure.use(limits.admin);
const partnerCursorSchema = z.strictObject({ createdAt: z.iso.datetime(), id: z.uuid() });

type PartnerRow = typeof partnerApplications.$inferSelect;

function toPartnerApplication(row: PartnerRow): PartnerApplication {
  return {
    id: row.id,
    brand: row.brand,
    contactName: row.contactName,
    email: row.email,
    website: row.website,
    idea: row.idea,
    timing: row.timing as PartnerTiming,
    status: row.status as PartnerStatus,
    adminNote: row.adminNote,
    handledBy: row.handledBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Cursors carry JavaScript milliseconds, so paging orders by the same precision. */
const createdMs = sql`date_trunc('milliseconds', ${partnerApplications.createdAt})`;

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&").toLowerCase()}%`;

/** Staff review of brand applications from `/partner`. */
export const adminPartnerRoutes = {
  list: consoleRoute
    .input(routeContract["admin.partners.list"].input)
    .output(routeContract["admin.partners.list"].output)
    .query(async ({ ctx, input }) => {
      const after = input.cursor ? decodeCursor(input.cursor, partnerCursorSchema) : null;
      const conditions = [];
      if (input.status) conditions.push(eq(partnerApplications.status, input.status));
      if (input.q) {
        const pattern = likePattern(input.q);
        conditions.push(
          or(
            sql`lower(${partnerApplications.brand}) like ${pattern} escape '\\'`,
            sql`lower(${partnerApplications.email}) like ${pattern} escape '\\'`,
          ),
        );
      }
      if (after) {
        conditions.push(
          sql`(${createdMs}, ${partnerApplications.id}) < (${after.createdAt}::timestamptz, ${after.id}::uuid)`,
        );
      }

      const [rows, [counted]] = await Promise.all([
        ctx.db
          .select()
          .from(partnerApplications)
          .where(and(...conditions))
          .orderBy(desc(createdMs), desc(partnerApplications.id))
          .limit(ADMIN_PAGE_SIZE + 1),
        ctx.db
          .select({ count: sql<number>`count(*)::int` })
          .from(partnerApplications)
          .where(eq(partnerApplications.status, "new")),
      ]);

      const hasMore = rows.length > ADMIN_PAGE_SIZE;
      const pageRows = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
      const last = pageRows.at(-1);
      return {
        items: pageRows.map(toPartnerApplication),
        nextCursor:
          hasMore && last
            ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
            : null,
        newCount: counted?.count ?? 0,
      };
    }),

  update: consoleRoute
    .input(routeContract["admin.partners.update"].input)
    .output(routeContract["admin.partners.update"].output)
    .mutation(async ({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const [before] = await tx
          .select()
          .from(partnerApplications)
          .where(eq(partnerApplications.id, input.id))
          .for("update");
        if (!before) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Application not found" });
        }

        const note = input.note === undefined ? before.adminNote : input.note || null;
        const status = input.status ?? (before.status as PartnerStatus);
        const [after] = await tx
          .update(partnerApplications)
          .set({ status, adminNote: note, handledBy: ctx.ownerId, updatedAt: new Date() })
          .where(eq(partnerApplications.id, input.id))
          .returning();
        if (!after) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "partner.update",
          targetType: "partner",
          targetId: input.id,
          detail: {
            before: { status: before.status },
            after: { status },
            noteChanged: note !== before.adminNote,
          },
          result: "ok",
          requestId: ctx.requestId,
        });
        return toPartnerApplication(after);
      }),
    ),
};
