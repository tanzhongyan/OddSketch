import { type FEEDBACK_KINDS, routeContract } from "@repo/shared/contract";
import { desc, eq } from "drizzle-orm";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { feedback } from "~/server/db/schema";

type Kind = (typeof FEEDBACK_KINDS)[number];

export const feedbackRouter = createTRPCRouter({
  submit: protectedProcedure
    .use(limits.write)
    .input(routeContract["feedback.submit"].input)
    .output(routeContract["feedback.submit"].output)
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .insert(feedback)
        .values({
          ownerId: ctx.ownerId,
          kind: input.kind,
          score: input.kind === "rating" ? input.score : null,
          body: input.body,
          page: input.page,
        })
        .returning();
      return { success: true as const, id: row?.id ?? 0 };
    }),

  listMine: protectedProcedure
    .use(limits.read)
    .output(routeContract["feedback.listMine"].output)
    .query(async ({ ctx }) => {
      const rows = await ctx.db.query.feedback.findMany({
        where: eq(feedback.ownerId, ctx.ownerId),
        orderBy: [desc(feedback.createdAt)],
        limit: 100,
      });
      return rows.map((row) => ({
        id: row.id,
        ownerId: row.ownerId,
        kind: row.kind as Kind,
        score: row.score,
        body: row.body,
        page: row.page,
        createdAt: row.createdAt.toISOString(),
      }));
    }),
});
