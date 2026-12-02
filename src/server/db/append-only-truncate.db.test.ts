import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { adminAudit, pointsLedger, powerUpLedger } from "~/server/db/schema";

// TRUNCATE skips row-level triggers, so an Append_Only_Ledger needs its own statement-level
// trigger. Every test inserts one row under a fresh random key and checks that row survives.
describe("append-only ledgers refuse TRUNCATE", () => {
  it("points_ledger rejects truncate and keeps its rows", async () => {
    const playerId = randomUUID();
    await db.insert(pointsLedger).values({ playerId, delta: 3, reason: "daily" });
    await expect(db.execute(sql`truncate table points_ledger`)).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/points_ledger/) },
    });
    const kept = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, playerId));
    expect(kept).toHaveLength(1);
  });

  it("admin_audit rejects truncate and keeps its rows", async () => {
    const requestId = randomUUID();
    await db.insert(adminAudit).values({ action: "access.denied", result: "denied", requestId });
    await expect(db.execute(sql`truncate table admin_audit`)).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/admin_audit is append-only/) },
    });
    const kept = await db.select().from(adminAudit).where(eq(adminAudit.requestId, requestId));
    expect(kept).toHaveLength(1);
  });

  it("power_up_ledger rejects truncate and keeps its rows", async () => {
    const playerId = randomUUID();
    await db.insert(powerUpLedger).values({
      playerId,
      powerUpId: "skip",
      delta: -1,
      reason: "use",
      refKey: randomUUID(),
    });
    await expect(db.execute(sql`truncate table power_up_ledger`)).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/power_up_ledger/) },
    });
    const kept = await db.select().from(powerUpLedger).where(eq(powerUpLedger.playerId, playerId));
    expect(kept).toHaveLength(1);
  });
});
