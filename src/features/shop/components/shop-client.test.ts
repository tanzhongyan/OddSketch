import { describe, expect, it } from "vitest";
import type { Cosmetic } from "../ports";
import { cosmeticEntry, type ShopEntry } from "../view-model";
import { openingEntry, splitSponsor } from "./shop-client";

const cosmetic = (id: string, kind: Cosmetic["kind"], name: string): Cosmetic => ({
  id,
  kind,
  name,
  description: "",
  image: `/cosmetics/${id}.svg`,
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
});

const spoon = cosmeticEntry(cosmetic("big-spoon", "tool", "Big Spoon"));
const spade = cosmeticEntry(cosmetic("wobble-spade", "tool", "Wobble Spade"));
const quill = cosmeticEntry(cosmetic("quill-pen", "pen", "Quill Pen"));

describe("openingEntry", () => {
  it("opens on the equipped tool when nothing is tapped", () => {
    expect(openingEntry([spoon, spade], { tool: "wobble-spade" })).toBe(spade);
  });

  it("opens on the equipped pen while the Pens filter is on", () => {
    const pens: ShopEntry[] = [quill];
    expect(openingEntry(pens, { pen: "quill-pen", tool: "wobble-spade" })).toBe(quill);
  });

  it("prefers the equipped tool over an equipped character", () => {
    const blobby = cosmeticEntry(cosmetic("blobby", "character", "Blobby"));
    expect(openingEntry([blobby, spade], { character: "blobby", tool: "wobble-spade" })).toBe(
      spade,
    );
  });

  it("falls back to the first shown card when the equipped item is not shown", () => {
    expect(openingEntry([spoon], { tool: "wobble-spade" })).toBe(spoon);
  });

  it("falls back to the first shown card when nothing is equipped", () => {
    expect(openingEntry([spoon, spade], {})).toBe(spoon);
  });

  it("returns nothing when no card is shown", () => {
    expect(openingEntry([], { tool: "wobble-spade" })).toBeUndefined();
  });
});

describe("splitSponsor", () => {
  const sponsored = (id: string): ShopEntry =>
    cosmeticEntry({ ...cosmetic(id, "tool", id), obtain: "sponsor", sponsorTier: "usd-2" });

  it("keeps sponsor items in their own list, in their existing order", () => {
    const bat = sponsored("bat-trail");
    const cobweb = sponsored("cobweb-corner");
    const { sponsor, rest } = splitSponsor([spoon, bat, spade, cobweb, quill]);
    expect(sponsor).toEqual([bat, cobweb]);
    expect(rest).toEqual([spoon, spade, quill]);
  });

  it("never puts a regular item in the sponsor list", () => {
    const { sponsor } = splitSponsor([spoon, spade, quill]);
    expect(sponsor).toEqual([]);
  });
});
