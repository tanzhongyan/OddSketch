import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { CATALOGUE_SEED } from "./catalogue";
import { catalogueRowSchema, STARTER_SET } from "./rules";

const publicDir = path.resolve(import.meta.dirname, "../../../public");

describe("catalogue seed", () => {
  it("holds the 53 items with unique ids", () => {
    expect(CATALOGUE_SEED).toHaveLength(53);
    expect(new Set(CATALOGUE_SEED.map((item) => item.id)).size).toBe(53);
  });

  it("counts 16 tools, 15 characters, 11 pens and 11 frames", () => {
    const count = (kind: string) => CATALOGUE_SEED.filter((item) => item.kind === kind).length;
    expect([count("tool"), count("character"), count("pen"), count("frame")]).toEqual([
      16, 15, 11, 11,
    ]);
  });

  it.each(CATALOGUE_SEED.map((item) => [item.id, item] as const))(
    "%s keeps every catalogue rule",
    (_id, item) => {
      expect(catalogueRowSchema.safeParse(item).error?.issues ?? []).toEqual([]);
    },
  );

  it("holds the starter set as starter items", () => {
    for (const id of Object.values(STARTER_SET)) {
      expect(CATALOGUE_SEED.find((item) => item.id === id)?.obtain, id).toBe("starter");
    }
  });

  it("gives the three sponsor tiers their exclusive items", () => {
    const tierOf = (id: string) => CATALOGUE_SEED.find((item) => item.id === id)?.sponsorTier;
    expect([tierOf("gold-sticker-pack"), tierOf("goldie"), tierOf("golden-spoon")]).toEqual([
      "usd-2",
      "usd-4",
      "usd-10",
    ]);
  });

  it("every seed image exists under public/cosmetics/", () => {
    for (const item of CATALOGUE_SEED) {
      const exists = existsSync(path.join(publicDir, item.image));
      expect(exists, item.image).toBe(true);
    }
  });
});
