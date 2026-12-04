import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { currentFlags } from "./index";

const contract = routeContract["flags.get"];

export const flagsRouter = createTRPCRouter({
  get: publicProcedure
    .use(limits.read)
    .output(contract.output)
    .query(async () => currentFlags()),
});
