import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { getDistribution, getHistory, getSummary, getToday, submitDaily } from "./service";

export const dailyRouter = createTRPCRouter({
  today: protectedProcedure
    .use(limits.read)
    .output(routeContract["daily.today"].output)
    .query(async ({ ctx }) => {
      return await getToday(ctx.db, new Date(), ctx.session.id);
    }),

  submit: protectedProcedure
    .use(limits.dailySubmit)
    .input(routeContract["daily.submit"].input)
    .output(routeContract["daily.submit"].output)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      const result = await submitDaily(ctx.db, now, ctx.session.id, input);
      // The result screen shows what others drew next; a failed read leaves the client to ask itself.
      const distribution = await getDistribution(
        ctx.db,
        now,
        ctx.session.id,
        result.date,
        result.round,
      ).catch(() => undefined);
      return distribution ? { ...result, distribution } : result;
    }),

  distribution: protectedProcedure
    .use(limits.read)
    .input(routeContract["daily.distribution"].input)
    .output(routeContract["daily.distribution"].output)
    .query(async ({ ctx, input }) => {
      return await getDistribution(ctx.db, new Date(), ctx.session.id, input.date, input.round);
    }),

  summary: protectedProcedure
    .use(limits.read)
    .input(routeContract["daily.summary"].input)
    .output(routeContract["daily.summary"].output)
    .query(async ({ ctx, input }) => {
      return await getSummary(ctx.db, new Date(), ctx.session.id, input.date);
    }),

  history: protectedProcedure
    .use(limits.read)
    .input(routeContract["daily.history"].input)
    .output(routeContract["daily.history"].output)
    .query(async ({ ctx, input }) => {
      return await getHistory(ctx.db, ctx.session.id, input.limit);
    }),
});
