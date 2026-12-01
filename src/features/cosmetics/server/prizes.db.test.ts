import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { inventory, players, pointsLedger } from "~/server/db/schema";
import { seedCatalogue } from "./catalogue-seed";
import { grantRequestPrizes } from "./service";

const newPlayers = async (count: number) => {
  const ids = Array.from({ length: count }, () => randomUUID());
  await db.insert(players).values(ids.map((id) => ({ id, handle: "Winner" })));
  return ids;
};

beforeAll(async () => {
  await seedCatalogue(db);
});

describe("grantRequestPrizes", () => {
  it("gives the top 3 their prize with source campaign and charges nothing", async () => {
    const ids = await newPlayers(4);
    const winners = ids.map((playerId) => ({ playerId, cosmeticId: "espresso-auger" }));
    const result = await db.transaction((tx) => grantRequestPrizes(tx, randomUUID(), winners));
    expect(result).toEqual({ granted: 3 });
    const rows = await db.select().from(inventory).where(inArray(inventory.playerId, ids));
    expect(rows.map((row) => row.playerId).sort()).toEqual(ids.slice(0, 3).sort());
    expect(rows.every((row) => row.source === "campaign")).toBe(true);
    const ledger = await db.select().from(pointsLedger).where(inArray(pointsLedger.playerId, ids));
    expect(ledger).toHaveLength(0);
  });

  it("a repeat grants nothing new", async () => {
    const [playerId = ""] = await newPlayers(1);
    const winners = [{ playerId, cosmeticId: "spoke-pick" }];
    await db.transaction((tx) => grantRequestPrizes(tx, randomUUID(), winners));
    await expect(
      db.transaction((tx) => grantRequestPrizes(tx, randomUUID(), winners)),
    ).resolves.toEqual({ granted: 0 });
    expect(await db.select().from(inventory).where(eq(inventory.playerId, playerId))).toHaveLength(
      1,
    );
  });

  it("refuses a prize that is not a Request item", async () => {
    const [playerId = ""] = await newPlayers(1);
    await expect(
      db.transaction((tx) =>
        grantRequestPrizes(tx, randomUUID(), [{ playerId, cosmeticId: "big-spoon" }]),
      ),
    ).rejects.toThrow(/not a Request prize/);
  });
});
