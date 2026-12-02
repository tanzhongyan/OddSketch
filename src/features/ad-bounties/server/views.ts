import { and, eq } from "drizzle-orm";
import type { Db } from "~/server/db";
import { adEntries, adImpressions, campaigns } from "~/server/db/schema";
import { AD_SLOTS } from "~/shared/components/ad-slot-rules";

const HOUR_MS = 3_600_000;

/**
 * Counts one view of a pinned drawing in a real slot. A viewer counts once per slot, drawing and
 * hour (the unique row). An unknown slot or a drawing that is not pinned and approved in a pinned
 * Request is ignored: `counted` is false and nothing is stored.
 */
export async function recordAdView(
  db: Db,
  input: { slotId: string; adEntryId: string },
  viewerKey: string,
  now: Date,
): Promise<{ counted: boolean }> {
  if (!Object.hasOwn(AD_SLOTS, input.slotId)) return { counted: false };

  const [pinned] = await db
    .select({ id: adEntries.id })
    .from(adEntries)
    .innerJoin(campaigns, eq(campaigns.id, adEntries.campaignId))
    .where(
      and(
        eq(adEntries.id, input.adEntryId),
        eq(adEntries.pinned, true),
        eq(adEntries.moderationState, "approved"),
        eq(campaigns.status, "pinned"),
      ),
    );
  if (!pinned) return { counted: false };

  const inserted = await db
    .insert(adImpressions)
    .values({
      slotId: input.slotId,
      adEntryId: input.adEntryId,
      viewerKey,
      hourBucket: new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS),
    })
    .onConflictDoNothing()
    .returning({ id: adImpressions.id });
  return { counted: inserted.length > 0 };
}
