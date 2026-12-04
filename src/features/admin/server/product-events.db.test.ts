import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({
  getServerSession: async (headers: Headers) => {
    const id = headers.get("x-test-session-id");
    return id ? { id, linked: true, provider: "google", aal: "aal1", totpAt: null } : null;
  },
}));

import { POST } from "~/app/api/analytics/route";
import { resetAnalyticsRateLimit } from "~/server/api/analytics-rate-limit";
import { db } from "~/server/db";
import { productEvents } from "~/server/db/schema";

const createdPlayerIds: string[] = [];
const createdSlots: string[] = [];

afterEach(async () => {
  await resetAnalyticsRateLimit();
  for (const id of createdPlayerIds.splice(0)) {
    await db.delete(productEvents).where(eq(productEvents.playerId, id));
  }
  for (const slot of createdSlots.splice(0)) {
    await db.delete(productEvents).where(eq(productEvents.slot, slot));
  }
});

const post = (body: unknown, sessionId?: string) =>
  POST(
    new Request("http://localhost/api/analytics", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionId ? { "x-test-session-id": sessionId } : {}),
      },
      body: JSON.stringify(body),
    }),
  );

describe("first-party product_events intake via /api/analytics", () => {
  it("stores activated once per player and stores share_copied, impression, house_card_shown without PostHog", async () => {
    const playerId = randomUUID();
    const slot = `slot-${randomUUID().slice(0, 8)}`;
    createdPlayerIds.push(playerId);
    createdSlots.push(slot);

    // Send activated twice -> stored once (13.3)
    expect((await post({ event: "activated" }, playerId)).status).toBe(200);
    expect((await post({ event: "activated" }, playerId)).status).toBe(200);

    // Send share_copied, impression, house_card_shown (13.2, 13.5)
    expect((await post({ event: "share_copied" }, playerId)).status).toBe(200);
    expect((await post({ event: "impression", properties: { slot } })).status).toBe(200);
    expect((await post({ event: "house_card_shown", properties: { slot } })).status).toBe(200);
    // Non-product event should not be inserted
    expect((await post({ event: "cta_clicked" }, playerId)).status).toBe(200);

    const playerRows = await db
      .select()
      .from(productEvents)
      .where(eq(productEvents.playerId, playerId));
    expect(playerRows.filter((r) => r.name === "activated")).toHaveLength(1);
    expect(playerRows.filter((r) => r.name === "share_copied")).toHaveLength(1);
    expect(playerRows.filter((r) => r.name === "cta_clicked")).toHaveLength(0);

    const slotRows = await db.select().from(productEvents).where(eq(productEvents.slot, slot));
    expect(slotRows.map((r) => r.name).sort()).toEqual(["house_card_shown", "impression"]);
  });
});
