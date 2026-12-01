import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { inventory, players } from "~/server/db/schema";

const migration = readFileSync(
  path.resolve(import.meta.dirname, "../../../drizzle/0006_cosmetics.sql"),
  "utf8",
);
const [guard = ""] = migration.split("--> statement-breakpoint");

class Rollback extends Error {}

/** Runs the 0006 guard over an inventory holding only the given owners, then rolls back. */
async function guardWith(owners: { isSeed: boolean }[]): Promise<"passed" | "aborted"> {
  let outcome: "passed" | "aborted" = "passed";
  await db
    .transaction(async (tx) => {
      await tx.delete(inventory);
      for (const owner of owners) {
        const id = randomUUID();
        await tx.insert(players).values({ id, handle: "Guard", isSeed: owner.isSeed });
        await tx
          .insert(inventory)
          .values({ playerId: id, cosmeticId: "blobby", source: "starter" });
      }
      await tx.execute(sql.raw(guard)).catch(() => {
        outcome = "aborted";
      });
      throw new Rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error;
    });
  return outcome;
}

describe("migration 0006 inventory guard", () => {
  it("starts the migration", () => {
    expect(guard).toContain("RAISE EXCEPTION");
  });

  it("passes on an empty inventory or one held only by seed players", async () => {
    await expect(guardWith([])).resolves.toBe("passed");
    await expect(guardWith([{ isSeed: true }])).resolves.toBe("passed");
  });

  it("aborts when a player who is not a seed player owns a row", async () => {
    await expect(guardWith([{ isSeed: true }, { isSeed: false }])).resolves.toBe("aborted");
  });
});
