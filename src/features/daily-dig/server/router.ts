import { routeContract } from "@repo/shared/contract";
import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import {
  distributionInputSchema,
  historyInputSchema,
  labelRarityInputSchema,
  resultSchema,
  submitInputSchema,
} from "../schemas/daily";
import { getDistribution, getHistory, getToday, labelRarity, submitDaily } from "./service";

export const dailyRouter = createTRPCRouter({
  today: protectedProcedure.use(limits.read).query(async ({ ctx }) => {
    return await getToday(ctx.db, new Date(), ctx.session.id);
  }),

  submit: protectedProcedure
    .use(limits.dailySubmit)
    .input(submitInputSchema)
    .output(resultSchema)
    .mutation(async ({ ctx, input }) => {
      return await submitDaily(ctx.db, new Date(), ctx.session.id, input);
    }),

  distribution: protectedProcedure
    .use(limits.read)
    .input(distributionInputSchema)
    .query(async ({ ctx, input }) => {
      return await getDistribution(ctx.db, new Date(), ctx.session.id, input.date);
    }),

  history: protectedProcedure
    .use(limits.read)
    .input(historyInputSchema.default({}))
    .query(async ({ ctx, input }) => {
      return await getHistory(ctx.db, ctx.session.id, input.limit ?? 30);
    }),

  summary: protectedProcedure
    .use(limits.read)
    .input(routeContract["daily.summary"].input)
    .output(routeContract["daily.summary"].output)
    .query(() => notImplemented("daily-dig")),

  labelRarity: protectedProcedure
    .use(limits.read)
    .input(labelRarityInputSchema)
    .query(async ({ ctx, input }) => {
      return await labelRarity(ctx.db, input.labels);
    }),
});
