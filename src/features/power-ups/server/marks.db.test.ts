import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { powerUpUses } from "~/server/db/schema";
import { assistedDates, assistedOn, powerUpsByRound } from "./index";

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

  it("assistedDates batches live ranked dates and ignores empty, non-ranked, other players and voided rows", async () => {
    const id = randomUUID();
    expect(await assistedDates(db, id, [])).toEqual(new Set());

    await use(id, { date: "2026-12-01", useDay: "2026-12-01", round: 1 });
    await use(id, { date: "2026-12-03", useDay: "2026-12-03", round: 2 });
    await use(id, {
      date: "2026-12-04",
      useDay: "2026-12-04",
      mode: "practice",
      round: null,
    });
    await use(randomUUID(), { date: "2026-12-05", useDay: "2026-12-05", round: 1 });
    const voidedKey = randomUUID();
    await use(id, {
      date: "2026-12-06",
      useDay: "2026-12-06",
      round: 1,
      idempotencyKey: voidedKey,
    });
    await db
      .update(powerUpUses)
      .set({ voidedAt: new Date() })
      .where(and(eq(powerUpUses.playerId, id), eq(powerUpUses.idempotencyKey, voidedKey)));

    expect(
      await assistedDates(db, id, [
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
        "2026-12-06",
      ]),
    ).toEqual(new Set(["2026-12-01", "2026-12-03"]));
  });
});
