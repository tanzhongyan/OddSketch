import type { PowerUpVoidBody } from "@repo/shared/contract";
import { and, eq, isNull } from "drizzle-orm";
import { earnPoints } from "~/features/points";
import type { Db } from "~/server/db";
import { powerUpLedger, powerUpUses } from "~/server/db/schema";

/**
 * Voids the room use with this nonce once and refunds how it was paid: points come back with
 * reason `powerup_refund`, a held unit comes back as a `+1` row, a free grant needs nothing.
 */
export async function voidPowerUpUse(
  db: Db,
  body: PowerUpVoidBody,
): Promise<{ refunded: boolean }> {
  return db.transaction(async (tx) => {
    const [use] = await tx
      .update(powerUpUses)
      .set({ voidedAt: new Date() })
      .where(and(eq(powerUpUses.nonce, body.nonce), isNull(powerUpUses.voidedAt)))
      .returning();
    if (!use) return { refunded: false };
    if (use.paidWith === "points" && use.pointsCost > 0) {
      await earnPoints(tx, {
        playerId: use.playerId,
        amount: use.pointsCost,
        reason: "powerup_refund",
        refKey: body.nonce,
      });
    }
    if (use.paidWith === "held") {
      await tx.insert(powerUpLedger).values({
        playerId: use.playerId,
        powerUpId: use.powerUpId,
        delta: 1,
        reason: "refund",
        refKey: body.nonce,
      });
    }
    return { refunded: true };
  });
}
