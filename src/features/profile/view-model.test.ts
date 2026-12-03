import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOGUE, type InventoryItem } from "~/features/shop";
import {
  historyRows,
  layerLabel,
  ownedByKind,
  providerLabel,
  shortDate,
  statsOf,
  weekOf,
} from "./view-model";

const history = [
  { date: "2026-11-18", totalMetres: 180, layer: "clay-cellar", roundsPlayed: 7, assisted: true },
  { date: "2026-11-20", totalMetres: 96, layer: "wormy-soil", roundsPlayed: 5, assisted: false },
  { date: "2026-11-19", totalMetres: 0, layer: "sunny-lawn", roundsPlayed: 0, assisted: false },
] as const;

describe("profile view model", () => {
  it("adds up the depth, counts days played, finds the best day and keeps wins and matches", () => {
    expect(statsOf([...history], { wins: 3, matches: 9 })).toEqual({
      daysPlayed: 2,
      totalDepth: 276,
      bestDepth: 180,
      wins: 3,
      matches: 9,
    });
  });

  it("gives zeros for no history", () => {
    expect(statsOf([], { wins: 0, matches: 0 })).toEqual({
      daysPlayed: 0,
      totalDepth: 0,
      bestDepth: 0,
      wins: 0,
      matches: 0,
    });
  });

  it("lists played days oldest first, scaled to the deepest, coloured by layer", () => {
    const input = [...history];
    expect(weekOf(input)).toEqual([
      {
        date: "2026-11-18",
        day: "Wed",
        metres: 180,
        layer: "clay-cellar",
        stratum: 5,
        heightPercent: 100,
        assisted: true,
      },
      {
        date: "2026-11-20",
        day: "Fri",
        metres: 96,
        layer: "wormy-soil",
        stratum: 2,
        heightPercent: 53,
        assisted: false,
      },
    ]);
    expect(input[0]?.date).toBe("2026-11-18");
  });

  it("keeps only the latest seven played days", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      date: `2026-11-${String(i + 10).padStart(2, "0")}`,
      totalMetres: 10 + i,
      layer: "sunny-lawn" as const,
      roundsPlayed: 7,
      assisted: false,
    }));
    const week = weekOf(many);
    expect(week).toHaveLength(7);
    expect(week[0]?.date).toBe("2026-11-13");
    expect(week[6]?.date).toBe("2026-11-19");
  });

  it("lists daily history rows newest first with assisted flag", () => {
    expect(historyRows([...history])).toEqual([
      {
        date: "2026-11-20",
        dateLabel: "20 Nov",
        metres: 96,
        layerLabel: "Wormy Soil",
        assisted: false,
      },
      {
        date: "2026-11-18",
        dateLabel: "18 Nov",
        metres: 180,
        layerLabel: "Clay Cellar",
        assisted: true,
      },
    ]);
  });

  it("groups owned cosmetics by kind in shop sort order with state and starter flag", () => {
    const inventory: InventoryItem[] = [
      {
        cosmeticId: "wobble-spade",
        source: "starter",
        equipped: true,
        revoked: false,
        suspended: false,
      },
      {
        cosmeticId: "toast-ghost",
        source: "shop",
        equipped: false,
        revoked: false,
        suspended: false,
      },
      {
        cosmeticId: "blobby",
        source: "starter",
        equipped: true,
        revoked: false,
        suspended: false,
      },
      {
        cosmeticId: "sticker-sheet",
        source: "shop",
        equipped: false,
        revoked: true,
        suspended: false,
      },
      {
        cosmeticId: "gold-sticker-pack",
        source: "sponsor",
        equipped: false,
        revoked: false,
        suspended: true,
      },
    ];
    const groups = ownedByKind(inventory, FIXTURE_CATALOGUE, {
      tool: "wobble-spade",
      character: "blobby",
    });
    expect(groups.map((group) => group.kind)).toEqual(["tool", "character", "frame"]);
    expect(groups[0]?.items[0]).toMatchObject({
      item: { id: "wobble-spade" },
      state: "equipped",
      starter: true,
    });
    expect(groups[1]?.items.map((entry) => [entry.item.id, entry.state])).toEqual([
      ["toast-ghost", "owned"],
      ["blobby", "equipped"],
    ]);
    expect(groups[2]?.items.map((entry) => [entry.item.id, entry.state])).toEqual([
      ["sticker-sheet", "revoked"],
      ["gold-sticker-pack", "suspended"],
    ]);
  });

  it("formats layers and dates", () => {
    expect(layerLabel("clay-cellar")).toBe("Clay Cellar");
    expect(shortDate("2026-11-20")).toBe("20 Nov");
  });
});

describe("providerLabel", () => {
  it("names the sign-in provider a player used", () => {
    expect(providerLabel("google")).toBe("Google");
    expect(providerLabel("email")).toBe("email");
    expect(providerLabel(null)).toBe("");
  });
});
