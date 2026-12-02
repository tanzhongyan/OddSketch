import { eq } from "drizzle-orm";
import { db } from "~/server/db";
import { players } from "~/server/db/schema";

/** Looks up an admin viewer's display handle for the console header. */
export async function getAdminHandle(userId: string): Promise<string> {
  const [row] = await db
    .select({ handle: players.handle })
    .from(players)
    .where(eq(players.id, userId));
  return row?.handle ?? `Admin ${userId.slice(0, 8)}`;
}
