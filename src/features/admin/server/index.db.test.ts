import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { players } from "~/server/db/schema";
import { getAdminHandle } from "./index";

const createdPlayers: string[] = [];

afterEach(async () => {
  for (const id of createdPlayers.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

describe("getAdminHandle", () => {
  it("returns the stored handle for a known player", async () => {
    const id = randomUUID();
    createdPlayers.push(id);
    await db.insert(players).values({ id, handle: "Console Owner", linkedProvider: "google" });

    await expect(getAdminHandle(id)).resolves.toBe("Console Owner");
  });

  it("falls back to 'Admin' plus the first 8 characters of the id when the player is missing", async () => {
    const id = randomUUID();

    await expect(getAdminHandle(id)).resolves.toBe(`Admin ${id.slice(0, 8)}`);
  });
});
