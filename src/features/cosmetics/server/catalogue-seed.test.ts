import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));

import { catalogueRowSchema, STARTER_SET } from "../rules";
import { CATALOGUE_SEED } from "./catalogue-seed";

const publicDir = path.resolve(import.meta.dirname, "../../../../public");

/** Seed items whose art the shop frontend has not drawn yet. Each art drop removes its ids. */
const ART_PENDING = new Set([
  "duck-scoop",
  "map-trowel",
  "moon-rock-pick",
  "sock-puppet",
  "peekaboo-owl",
  "lantern-lou",
  "rainbow-smear",
  "hourglass-pencil",
  "comet-crayon",
  "crust-frame",
  "keyhole-frame",
  "party-streamers",
  "playtester-ribbon",
]);

describe("catalogue seed", () => {
  it("holds the 46 items with unique ids", () => {
    expect(CATALOGUE_SEED).toHaveLength(46);
    expect(new Set(CATALOGUE_SEED.map((item) => item.id)).size).toBe(46);
  });

  it("counts 15 tools, 12 characters, 9 pens and 10 frames", () => {
    const count = (kind: string) => CATALOGUE_SEED.filter((item) => item.kind === kind).length;
    expect([count("tool"), count("character"), count("pen"), count("frame")]).toEqual([
      15, 12, 9, 10,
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
      "sgd-5",
      "sgd-15",
      "sgd-50",
    ]);
  });

  it("every seed image exists under public/cosmetics/, except the art still pending", () => {
    for (const item of CATALOGUE_SEED) {
      const exists = existsSync(path.join(publicDir, item.image));
      expect(exists, item.image).toBe(!ART_PENDING.has(item.id));
    }
  });
});
