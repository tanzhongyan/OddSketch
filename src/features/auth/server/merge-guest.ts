import type { MergeGuestOutput } from "@repo/shared/contract";
import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import { balanceOf, earnPoints, spendPoints } from "~/features/points";
import { appError } from "~/server/api/app-error";
import { isGeneratedHandle } from "~/server/auth/players";
import { forgetReady } from "~/server/auth/ready-cache";
import { verifyAccessToken } from "~/server/auth/verify";
import type { Db } from "~/server/db";
import { adEntries, dailySubmissions, inventory, players } from "~/server/db/schema";

const GUEST_TOKEN_INVALID = "guest_token_invalid";
const NOTHING_MERGED: MergeGuestOutput = { merged: false, points: 0, items: 0 };

/**
 * Moves a guest's points, owned cosmetics, campaign entries, daily rounds (on dates the player
 * has no round for) and chosen name (when the player has none) to the caller's player in one
 * transaction, then deletes the anonymous Supabase user. Idempotent: a second call moves nothing
 * and retries the delete, in case the first one failed.
 */
export async function mergeGuest(
  db: Db,
  input: { playerId: string; guestToken: string },
  deleteGuestUser: (guestId: string) => Promise<void>,
): Promise<MergeGuestOutput> {
  const claims = await verifyAccessToken(input.guestToken);
  if (!claims?.sub || claims.is_anonymous !== true || claims.sub === input.playerId) {
    throw appError(GUEST_TOKEN_INVALID, "That guest session cannot be merged");
  }
  const guestId = claims.sub;
  const [low, high] =
    guestId < input.playerId ? [guestId, input.playerId] : [input.playerId, guestId];

  const outcome = await db.transaction(async (tx) => {
    await tx
      .select({ id: players.id })
      .from(players)
      .where(inArray(players.id, [low, high]))
      .orderBy(players.id)
      .for("update");

    const [guest] = await tx
      .select({ mergedInto: players.mergedInto, handle: players.handle })
      .from(players)
      .where(eq(players.id, guestId));
    if (!guest) return { result: NOTHING_MERGED, deleteGuest: false };
    if (guest.mergedInto !== null) return { result: NOTHING_MERGED, deleteGuest: true };

    const balance = await balanceOf(tx, guestId);
    const refKey = `merge:${guestId}`;
    if (balance > 0) {
      await spendPoints(tx, { playerId: guestId, cost: balance, reason: "guest_merge", refKey });
      await earnPoints(tx, {
        playerId: input.playerId,
        amount: balance,
        reason: "guest_merge",
        refKey,
      });
    }

    const ownedByPlayer = tx
      .select({ cosmeticId: inventory.cosmeticId })
      .from(inventory)
      .where(eq(inventory.playerId, input.playerId));
    const moved = await tx
      .update(inventory)
      .set({ playerId: input.playerId })
      .where(
        and(
          eq(inventory.playerId, guestId),
          ne(inventory.source, "starter"),
          notInArray(inventory.cosmeticId, ownedByPlayer),
        ),
      )
      .returning({ id: inventory.id });

    const campaignsEnteredByPlayer = tx
      .select({ campaignId: adEntries.campaignId })
      .from(adEntries)
      .where(eq(adEntries.playerId, input.playerId));
    await tx
      .update(adEntries)
      .set({ playerId: input.playerId })
      .where(
        and(
          eq(adEntries.playerId, guestId),
          notInArray(adEntries.campaignId, campaignsEnteredByPlayer),
        ),
      );

    const datesPlayedByPlayer = tx
      .select({ date: dailySubmissions.date })
      .from(dailySubmissions)
      .where(eq(dailySubmissions.playerId, input.playerId));
    await tx
      .update(dailySubmissions)
      .set({ playerId: input.playerId })
      .where(
        and(
          eq(dailySubmissions.playerId, guestId),
          notInArray(dailySubmissions.date, datesPlayedByPlayer),
        ),
      );

    await tx
      .update(players)
      .set({ mergedInto: input.playerId, mergedAt: new Date() })
      .where(eq(players.id, guestId));

    if (!isGeneratedHandle(guest.handle)) {
      const [target] = await tx
        .select({ handle: players.handle })
        .from(players)
        .where(eq(players.id, input.playerId));
      if (target && isGeneratedHandle(target.handle)) {
        await tx
          .update(players)
          .set({ handle: guest.handle })
          .where(eq(players.id, input.playerId));
      }
    }

    return { result: { merged: true, points: balance, items: moved.length }, deleteGuest: true };
  });

  if (outcome.deleteGuest) {
    forgetReady(guestId);
    await deleteGuestUser(guestId);
  }
  return outcome.result;
}
