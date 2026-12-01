import { and, eq, ne } from "drizzle-orm";
import type { Db } from "~/server/db";
import { campaignImages, campaigns } from "~/server/db/schema";

/** The reference picture of a published Request, or null for a draft, an unknown id or no picture. */
export async function referencePicture(
  db: Db,
  campaignId: string,
): Promise<{ contentType: string; bytes: Uint8Array } | null> {
  const [row] = await db
    .select({ contentType: campaignImages.contentType, bytes: campaignImages.bytes })
    .from(campaignImages)
    .innerJoin(campaigns, eq(campaigns.id, campaignImages.campaignId))
    .where(and(eq(campaignImages.campaignId, campaignId), ne(campaigns.status, "draft")));
  return row ?? null;
}
