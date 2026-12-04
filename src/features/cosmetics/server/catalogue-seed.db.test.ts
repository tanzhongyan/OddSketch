import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { cosmetics } from "~/server/db/schema";
import { CATALOGUE_SEED } from "../catalogue";
import { seedCatalogue } from "./catalogue-seed";

const extraIds: string[] = [];

afterAll(async () => {
  if (extraIds.length > 0) await db.delete(cosmetics).where(inArray(cosmetics.id, extraIds));
});

const tierOf = async (id: string) =>
  (await db.select({ tier: cosmetics.sponsorTier }).from(cosmetics).where(eq(cosmetics.id, id)))[0]
    ?.tier;

describe("seedCatalogue", () => {
  it("moves a seed sponsor item left on an old SGD tier to its USD tier", async () => {
    await seedCatalogue(db);
    const goldie = CATALOGUE_SEED.find((item) => item.id === "goldie");
    expect(goldie?.sponsorTier).toBe("usd-4");
    await db.update(cosmetics).set({ sponsorTier: "sgd-15" }).where(eq(cosmetics.id, "goldie"));
    await seedCatalogue(db);
    expect(await tierOf("goldie")).toBe("usd-4");
  });

  it("keeps a staff edit to anything but an SGD sponsor tier", async () => {
    await seedCatalogue(db);
    const [before] = await db.select().from(cosmetics).where(eq(cosmetics.id, "big-spoon"));
    await db
      .update(cosmetics)
      .set({ description: "Staff wrote this" })
      .where(eq(cosmetics.id, "big-spoon"));
    await seedCatalogue(db);
    const [after] = await db.select().from(cosmetics).where(eq(cosmetics.id, "big-spoon"));
    expect(after?.description).toBe("Staff wrote this");
    await db
      .update(cosmetics)
      .set({ description: before?.description ?? "" })
      .where(eq(cosmetics.id, "big-spoon"));
  });

  it("leaves a staff-made item that is not in the seed alone", async () => {
    const id = `staff-${randomUUID().slice(0, 8)}`;
    extraIds.push(id);
    await db.insert(cosmetics).values({
      id,
      kind: "frame",
      name: "Staff Frame",
      description: "",
      image: "/cosmetics/doodle-box.svg",
      rarity: "unobtainable",
      obtain: "sponsor",
      pricePoints: null,
      sponsorTier: "sgd-5",
    });
    await seedCatalogue(db);
    expect(await tierOf(id)).toBe("sgd-5");
  });
});
