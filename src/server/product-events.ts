import type { ClientAnalyticsEvent } from "@repo/shared/analytics";
import type { Db } from "~/server/db";
import { productEvents } from "~/server/db/schema";

const STORED_EVENTS = new Set<ClientAnalyticsEvent>([
  "activated",
  "share_copied",
  "impression",
  "house_card_shown",
]);

/**
 * Stores one first-party `product_events` row for the four Overview events regardless of PostHog.
 * At most one `activated` row is stored per player via the partial unique index.
 */
export async function recordProductEvent(
  db: Db,
  input: {
    event: ClientAnalyticsEvent;
    playerId: string | null;
    slot: string | null;
  },
): Promise<boolean> {
  if (!STORED_EVENTS.has(input.event)) return false;
  const rows = await db
    .insert(productEvents)
    .values({
      name: input.event,
      playerId: input.playerId,
      slot: input.slot ? input.slot.slice(0, 64) : null,
    })
    .onConflictDoNothing()
    .returning({ id: productEvents.id });
  return rows.length > 0;
}
