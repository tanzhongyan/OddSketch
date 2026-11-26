import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure, protectedProcedure } from "~/server/api/trpc";
import { isUniqueViolation } from "~/server/db/errors";
import { inventory } from "~/server/db/schema";
import { catalog } from "./catalog";
import { balanceOf, spendPoints } from "./ledger";

export const pointsRouter = createTRPCRouter({
  balance: protectedProcedure.use(limits.read).query(async ({ ctx }) => {
    return { balance: await balanceOf(ctx.db, ctx.ownerId) };
  }),

  spend: linkedProcedure
    .use(limits.write)
    .input(z.object({ item: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const entry = Object.hasOwn(catalog, input.item) ? catalog[input.item] : undefined;
      if (!entry) throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown item" });
      try {
        return await ctx.db.transaction(async (tx) => {
          const result = await spendPoints(tx, {
            playerId: ctx.ownerId,
            cost: entry.price,
            reason: "shop_purchase",
          });
          if (!result.ok) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Not enough points" });
          }
          await tx.insert(inventory).values({ playerId: ctx.ownerId, item: input.item });
          return { balance: result.balance };
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TRPCError({ code: "CONFLICT", message: "Already owned" });
        }
        throw error;
      }
    }),
});
