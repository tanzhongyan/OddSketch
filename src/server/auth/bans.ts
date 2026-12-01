import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "~/server/db";
import { playerBans } from "~/server/db/schema";

/** True while the player has an open (unlifted) row in `player_bans`. */
export async function isPlayerBanned(db: Db, playerId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: playerBans.id })
    .from(playerBans)
    .where(and(eq(playerBans.playerId, playerId), isNull(playerBans.liftedAt)))
    .limit(1);
  return row !== undefined;
}
