import {
  ADMIN_PAGE_SIZE,
  type AdminFeedbackRow,
  type FEEDBACK_KINDS,
  routeContract,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import { feedback, players } from "~/server/db/schema";
import { decodeCursor, encodeCursor } from "./cursor";

const consoleRoute = adminProcedure.use(limits.admin);
const feedbackCursorSchema = z.strictObject({ id: z.number().int() });

type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

function toFeedbackRow(row: {
  id: number;
  ownerId: string;
  senderHandle: string | null;
  senderProvider: string | null;
  kind: string;
  score: number | null;
  body: string;
  page: string;
  createdAt: Date;
  handledAt: Date | null;
  handledBy: string | null;
}): AdminFeedbackRow {
  return {
    id: row.id,
    ownerId: row.ownerId,
    senderHandle: row.senderHandle,
    senderLinked: row.senderProvider !== null,
    kind: row.kind as FeedbackKind,
    score: row.score,
    body: row.body,
    page: row.page,
    createdAt: row.createdAt.toISOString(),
    handledAt: row.handledAt ? row.handledAt.toISOString() : null,
    handledBy: row.handledBy,
  };
}

/** Staff feedback triage routes. Player `feedback` router exposes no staff route. */
export const adminFeedbackRoutes = {
  list: consoleRoute
    .input(routeContract["admin.feedback.list"].input)
    .output(routeContract["admin.feedback.list"].output)
    .query(async ({ ctx, input }) => {
      const after = input.cursor ? decodeCursor(input.cursor, feedbackCursorSchema) : null;
      const conditions = [
        gte(feedback.createdAt, sql`((${input.from})::date)::timestamp at time zone 'UTC'`),
        lt(feedback.createdAt, sql`(((${input.to})::date + 1))::timestamp at time zone 'UTC'`),
      ];

      if (input.kind) conditions.push(eq(feedback.kind, input.kind));
      if (input.page) conditions.push(eq(feedback.page, input.page));
      if (input.handled === true) conditions.push(isNotNull(feedback.handledAt));
      if (input.handled === false) conditions.push(isNull(feedback.handledAt));
      if (input.q) {
        const escaped = input.q.replace(/[\\%_]/g, "\\$&").toLowerCase();
        conditions.push(sql`lower(${feedback.body}) like ${`%${escaped}%`} escape '\\'`);
      }
      if (after) conditions.push(lt(feedback.id, after.id));

      const rows = await ctx.db
        .select({
          id: feedback.id,
          ownerId: feedback.ownerId,
          senderHandle: players.handle,
          senderProvider: players.linkedProvider,
          kind: feedback.kind,
          score: feedback.score,
          body: feedback.body,
          page: feedback.page,
          createdAt: feedback.createdAt,
          handledAt: feedback.handledAt,
          handledBy: feedback.handledBy,
        })
        .from(feedback)
        .leftJoin(players, sql`${players.id}::text = ${feedback.ownerId}`)
        .where(and(...conditions))
        .orderBy(desc(feedback.id))
        .limit(ADMIN_PAGE_SIZE + 1);

      const hasMore = rows.length > ADMIN_PAGE_SIZE;
      const pageRows = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
      const last = pageRows.at(-1);
      return {
        items: pageRows.map(toFeedbackRow),
        nextCursor: hasMore && last ? encodeCursor({ id: last.id }) : null,
      };
    }),

  counts: consoleRoute
    .input(routeContract["admin.feedback.counts"].input)
    .output(routeContract["admin.feedback.counts"].output)
    .query(async ({ ctx, input }) => {
      const [byDay, byPage] = await Promise.all([
        ctx.db.execute<{ date: string; count: number }>(sql`
          select
            to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as date,
            count(*)::int as count
          from feedback
          where created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by 1
          order by 1 asc
        `),
        ctx.db.execute<{ page: string; count: number }>(sql`
          select
            page,
            count(*)::int as count
          from feedback
          where created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by page
          order by count desc, page asc
        `),
      ]);
      return {
        byDay: [...byDay].map((r) => ({ date: r.date, count: r.count })),
        byPage: [...byPage].map((r) => ({ page: r.page, count: r.count })),
      };
    }),

  mark: consoleRoute
    .input(routeContract["admin.feedback.mark"].input)
    .output(routeContract["admin.feedback.mark"].output)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      const updated = await ctx.db.transaction(async (tx) => {
        const [before] = await tx
          .select()
          .from(feedback)
          .where(eq(feedback.id, input.id))
          .for("update");
        if (!before) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Feedback item not found" });
        }

        const [after] = await tx
          .update(feedback)
          .set({
            handledAt: input.handled ? now : null,
            handledBy: input.handled ? ctx.ownerId : null,
          })
          .where(eq(feedback.id, input.id))
          .returning();
        if (!after) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        await recordAudit(tx, {
          actorId: ctx.ownerId,
          actorRole: ctx.adminRole,
          action: "feedback.mark",
          targetType: "feedback",
          targetId: String(input.id),
          detail: {
            before: { handled: before.handledAt !== null },
            after: { handled: input.handled },
          },
          result: "ok",
          requestId: ctx.requestId,
        });
        return after;
      });

      const [sender] = await ctx.db
        .select({ handle: players.handle, linkedProvider: players.linkedProvider })
        .from(players)
        .where(sql`${players.id}::text = ${updated.ownerId}`);

      return toFeedbackRow({
        ...updated,
        senderHandle: sender?.handle ?? null,
        senderProvider: sender?.linkedProvider ?? null,
      });
    }),
};
