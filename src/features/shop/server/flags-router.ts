import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { env } from "~/shared/config/env";
import { readFlags } from "./flag";

const contract = routeContract["flags.get"];

export const flagsRouter = createTRPCRouter({
  get: publicProcedure
    .use(limits.read)
    .output(contract.output)
    .query(() =>
      readFlags({
        override: env.FEATURE_FLAGS_OVERRIDE,
        production: env.NODE_ENV === "production",
      }),
    ),
});
