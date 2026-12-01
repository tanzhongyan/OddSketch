import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { powerUpUses } from "~/server/db/schema";
import { assistedOn, powerUpsByRound } from "./index";

const use = (playerId: string, extra: Partial<typeof powerUpUses.$inferInsert>) =>
  db.insert(powerUpUses).values({
    playerId,
    powerUpId: "hint",
    mode: "ranked",
    useDay: "2026-12-01",
    date: "2026-12-01",
    round: 1,
    paidWith: "points",
    idempotencyKey: randomUUID(),
    ...extra,
  });

describe("Dug with help reads", () => {
  it("lists the power-up of each ranked round of the date", async () => {
    const id = randomUUID();
    await use(id, { round: 2, powerUpId: "peek" });
    await use(id, { round: 5 });
    await use(id, { date: "2026-12-02", useDay: "2026-12-02", round: 1 });
    expect(await powerUpsByRound(db, id, "2026-12-01")).toEqual(
      new Map([
        [2, "peek"],
        [5, "hint"],
      ]),
    );
    expect(await assistedOn(db, id, "2026-12-01")).toBe(true);
  });

  it("ignores practice and room uses, other players and voided uses", async () => {
    const id = randomUUID();
    await use(id, { mode: "practice", date: null, round: null });
    await use(id, { mode: "room", date: null, round: null, roomCode: "ABCD", turnId: "t" });
    await use(randomUUID(), { round: 3 });
    const key = randomUUID();
    await use(id, { round: 4, idempotencyKey: key });
    await db
      .update(powerUpUses)
      .set({ voidedAt: new Date() })
      .where(and(eq(powerUpUses.playerId, id), eq(powerUpUses.idempotencyKey, key)));
    expect(await assistedOn(db, id, "2026-12-01")).toBe(false);
  });
});
