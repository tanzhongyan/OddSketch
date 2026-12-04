import { TIER_METRES, type Tier } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { buildShareCard, FAIL_SQUARE, TIER_SQUARE } from "./share";

const r = (tier: Tier | null) => ({ tier, metres: tier ? TIER_METRES[tier] : 0 });

describe("share squares", () => {
  it("every tier has its square, Relic 🟧 and Moonstone 🟪", () => {
    expect(TIER_SQUARE).toEqual({
      1: "🟫",
      2: "⬜",
      3: "🟨",
      4: "🟦",
      5: "🟧",
      6: "🟪",
    });
    expect(FAIL_SQUARE).toBe("⬛");
  });
});

describe("buildShareCard", () => {
  const base = {
    dayNumber: 14,
    date: "2026-12-17",
    rounds: [r(5), r(5), r(5), r(5), r(6), r(6), r(null)],
    variant: "light" as const,
    url: "https://oddsketch.example",
  };

  it("title, date, reached line and url for a Gold Vein run", () => {
    // 45 * 4 + 70 * 2 = 320 m -> Gold Vein
    const card = buildShareCard(base);
    expect(card.title).toBe("OddSketch Daily Dig #14");
    expect(card.date).toBe("2026-12-17");
    expect(card.totalMetres).toBe(320);
    expect(card.layerName).toBe("Gold Vein");
    expect(card.reached).toBe("Reached Gold Vein");
    expect(card.url).toBe("https://oddsketch.example");
  });

  it("depthMetres is cumulative and a fail round keeps the previous depth", () => {
    const card = buildShareCard({
      ...base,
      rounds: [r(1), r(null), r(2)],
    });
    expect(card.rounds).toEqual([
      { tier: 1, metres: 4, depthMetres: 4 },
      { tier: null, metres: 0, depthMetres: 4 },
      { tier: 2, metres: 8, depthMetres: 12 },
    ]);
    expect(card.totalMetres).toBe(12);
  });

  it("a total of 0 m reaches Sunny Lawn", () => {
    const card = buildShareCard({
      ...base,
      rounds: Array.from({ length: 7 }, () => r(null)),
    });
    expect(card.totalMetres).toBe(0);
    expect(card.layerName).toBe("Sunny Lawn");
    expect(card.reached).toBe("Reached Sunny Lawn");
  });

  it("accountName is absent unless passed, and present when passed", () => {
    expect("accountName" in buildShareCard(base)).toBe(false);
    expect(buildShareCard({ ...base, accountName: "Dana" }).accountName).toBe("Dana");
  });

  it("variant is copied through", () => {
    expect(buildShareCard({ ...base, variant: "light" }).variant).toBe("light");
    expect(buildShareCard({ ...base, variant: "dark" }).variant).toBe("dark");
  });

  it("a run that carries a label, theme id or prompt never leaks it into the card", () => {
    const dirtyRounds = [
      { ...r(3), label: "secret_cat", themeId: "ani-pets", prompt: "Furry friends" },
    ];
    const card = buildShareCard({
      ...base,
      rounds: dirtyRounds,
      extraPrompt: "Should not appear",
    } as never);
    const json = JSON.stringify(card);
    expect(json).not.toContain("secret_cat");
    expect(json).not.toContain("ani-pets");
    expect(json).not.toContain("Furry friends");
    expect(json).not.toContain("Should not appear");
  });
});
