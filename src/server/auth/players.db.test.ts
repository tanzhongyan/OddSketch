import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seedCatalogue } from "~/features/cosmetics/server";
import { db } from "~/server/db";
import { cosmetics, inventory, playerEquipped, players, pointsLedger } from "~/server/db/schema";
import type { SessionUser } from "./index";
import { ensurePlayer } from "./players";

const created: string[] = [];

afterEach(async () => {
  if (created.length > 0) {
    await db.delete(players).where(inArray(players.id, created));
  }
  created.length = 0;
});

const guest = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: false,
  provider: null,
});

const linked = (id: string, provider: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider,
});

const newId = () => {
  const id = randomUUID();
  created.push(id);
  return id;
};

const pointsOf = async (playerId: string) => {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
    .from(pointsLedger)
    .where(eq(pointsLedger.playerId, playerId));
  return row?.total ?? 0;
};

describe("ensurePlayer", () => {
  it("creates the row once with a handle and null provider", async () => {
    const id = newId();
    await ensurePlayer(db, guest(id));
    await ensurePlayer(db, guest(id));

    const rows = await db.select().from(players).where(eq(players.id, id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.handle).toMatch(/^\S.*\S$/);
    expect(rows[0]?.linkedProvider).toBeNull();
    expect(rows[0]?.character).toBe("ghost");
  });

  it("fills linked_provider once for a linked session and leaves it after", async () => {
    const id = newId();
    await ensurePlayer(db, linked(id, "google"));
    await ensurePlayer(db, linked(id, "github"));

    const [row] = await db.select().from(players).where(eq(players.id, id));
    expect(row?.linkedProvider).toBe("google");
  });

  it("a guest who links keeps the same id and the same points balance", async () => {
    const id = newId();
    await ensurePlayer(db, guest(id));
    await db.insert(pointsLedger).values({ playerId: id, delta: 5, reason: "daily" });
    expect(await pointsOf(id)).toBe(5);

    await ensurePlayer(db, linked(id, "google"));

    const rows = await db.select().from(players).where(eq(players.id, id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.linkedProvider).toBe("google");
    expect(await pointsOf(id)).toBe(5);
  });

  it("a later call grants a starter item the player is missing", async () => {
    const id = newId();
    await ensurePlayer(db, guest(id));
    await db.delete(playerEquipped).where(eq(playerEquipped.playerId, id));
    await db.delete(inventory).where(eq(inventory.playerId, id));

    await ensurePlayer(db, guest(id));

    const owned = await db.select().from(inventory).where(eq(inventory.playerId, id));
    expect(owned).toHaveLength(4);
    const equipped = await db.select().from(playerEquipped).where(eq(playerEquipped.playerId, id));
    expect(equipped).toHaveLength(4);
  });

  it("performs no writes on hot reads for an already-initialized player", async () => {
    await seedCatalogue(db);
    const id = newId();
    expect(await ensurePlayer(db, linked(id, "google"))).toBe("ready");

    const insertSpy = vi.spyOn(db, "insert");
    const updateSpy = vi.spyOn(db, "update");
    const executeSpy = vi.spyOn(db, "execute");
    try {
      expect(await ensurePlayer(db, linked(id, "google"))).toBe("ready");
      expect(insertSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
      expect(executeSpy).not.toHaveBeenCalled();
    } finally {
      insertSpy.mockRestore();
      updateSpy.mockRestore();
      executeSpy.mockRestore();
    }
  });

  it("handles concurrent first-time creation safely without failing", async () => {
    await seedCatalogue(db);
    const id = newId();
    const results = await Promise.all([
      ensurePlayer(db, guest(id)),
      ensurePlayer(db, linked(id, "discord")),
      ensurePlayer(db, guest(id)),
    ]);
    expect(results).toEqual(["ready", "ready", "ready"]);
    const [row] = await db.select().from(players).where(eq(players.id, id));
    expect(row?.linkedProvider).toBe("discord");
    const owned = await db.select().from(inventory).where(eq(inventory.playerId, id));
    expect(owned).toHaveLength(4);
  });

  it("returns merged and performs no writes for a merged guest", async () => {
    const targetId = newId();
    const guestId = newId();
    await ensurePlayer(db, linked(targetId, "google"));
    await db.insert(players).values({
      id: guestId,
      handle: "Merged Guest",
      mergedInto: targetId,
      mergedAt: new Date(),
    });

    const insertSpy = vi.spyOn(db, "insert");
    const updateSpy = vi.spyOn(db, "update");
    const executeSpy = vi.spyOn(db, "execute");
    try {
      expect(await ensurePlayer(db, guest(guestId))).toBe("merged");
      expect(insertSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
      expect(executeSpy).not.toHaveBeenCalled();
    } finally {
      insertSpy.mockRestore();
      updateSpy.mockRestore();
      executeSpy.mockRestore();
    }
  });
});

describe("ensurePlayer starter set", () => {
  it("owns and equips the four starters once the catalogue is seeded, and a second call adds nothing", async () => {
    await seedCatalogue(db);
    const id = newId();
    await ensurePlayer(db, guest(id));
    await ensurePlayer(db, guest(id));
    const owned = await db.select().from(inventory).where(eq(inventory.playerId, id));
    expect(owned.map((row) => row.cosmeticId).sort()).toEqual([
      "blobby",
      "doodle-box",
      "plain-crayon",
      "wobble-spade",
    ]);
    expect(owned.every((row) => row.source === "starter")).toBe(true);
    const equipped = await db.select().from(playerEquipped).where(eq(playerEquipped.playerId, id));
    expect(Object.fromEntries(equipped.map((row) => [row.kind, row.cosmeticId]))).toEqual({
      tool: "wobble-spade",
      character: "blobby",
      pen: "plain-crayon",
      frame: "doodle-box",
    });
  });

  it("seedCatalogue inserts only missing ids and never overwrites a row", async () => {
    await seedCatalogue(db);
    await db.update(cosmetics).set({ name: "Staff Spoon" }).where(eq(cosmetics.id, "big-spoon"));
    try {
      await expect(seedCatalogue(db)).resolves.toEqual({ inserted: 0 });
      const [row] = await db.select().from(cosmetics).where(eq(cosmetics.id, "big-spoon"));
      expect(row?.name).toBe("Staff Spoon");
    } finally {
      await db.update(cosmetics).set({ name: "Big Spoon" }).where(eq(cosmetics.id, "big-spoon"));
    }
  });
});
