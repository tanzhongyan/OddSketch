import { routeContract } from "@repo/shared/contract";
import { invalidateBoard } from "~/features/ad-bounties/server";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure } from "~/server/api/trpc";
import { deleteAuthUser } from "~/server/auth/supabase-admin";
import { logError } from "~/server/log";
import { mergeGuest } from "./merge-guest";

export const accountRouter = createTRPCRouter({
  mergeGuest: linkedProcedure
    .use(limits.write)
    .input(routeContract["account.mergeGuest"].input)
    .output(routeContract["account.mergeGuest"].output)
    .mutation(async ({ ctx, input }) => {
      const merged = await mergeGuest(
        ctx.db,
        { playerId: ctx.ownerId, guestToken: input.guestToken },
        async (guestId) => {
          try {
            await deleteAuthUser(guestId);
          } catch (error) {
            logError({
              requestId: ctx.requestId,
              event: "account.merge_guest_delete_failed",
              error: error instanceof Error ? error.message : "guest delete failed",
            });
          }
        },
      );
      invalidateBoard();
      return merged;
    }),
});
