import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { pointsLedger } from "~/server/db/schema";

// Ledger rows cannot be deleted once the trigger exists, so every test inserts under a fresh
// random player id. The ledger has no foreign key to players, so no player row is needed.
describe("points_ledger is append-only", () => {
  it("rejects update", async () => {
    const playerId = randomUUID();
    const [row] = await db
      .insert(pointsLedger)
      .values({ playerId, delta: 3, reason: "daily" })
      .returning();
    if (!row) throw new Error("ledger insert returned no row");
    await expect(
      db.update(pointsLedger).set({ delta: 4 }).where(eq(pointsLedger.id, row.id)),
    ).rejects.toMatchObject({ cause: { message: expect.stringMatching(/append-only/) } });
  });

  it("rejects delete", async () => {
    const playerId = randomUUID();
    const [row] = await db
      .insert(pointsLedger)
      .values({ playerId, delta: 3, reason: "daily" })
      .returning();
    if (!row) throw new Error("ledger insert returned no row");
    await expect(db.delete(pointsLedger).where(eq(pointsLedger.id, row.id))).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/append-only/) },
    });
  });

  it("still allows insert", async () => {
    const playerId = randomUUID();
    await expect(
      db.insert(pointsLedger).values({ playerId, delta: 3, reason: "daily" }),
    ).resolves.toBeDefined();
  });
});
