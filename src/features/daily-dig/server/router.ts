import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";

export const dailyRouter = createTRPCRouter({
  today: protectedProcedure.use(limits.read).query(() => notImplemented("daily-dig")),
  submit: protectedProcedure.use(limits.dailySubmit).mutation(() => notImplemented("daily-dig")),
  distribution: protectedProcedure.use(limits.read).query(() => notImplemented("daily-dig")),
  history: protectedProcedure.use(limits.read).query(() => notImplemented("daily-dig")),
  labelRarity: protectedProcedure
    .use(limits.read)
    .query((): number | null => notImplemented("daily-dig")),
});
