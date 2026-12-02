import { describe, expect, it } from "vitest";
import { LAYERS } from "../layers";
import {
  dateSchema,
  distributionInputSchema,
  distributionSchema,
  failRatesInputSchema,
  failRatesSchema,
  historyInputSchema,
  historySchema,
  labelSchema,
  resultSchema,
  roundSchema,
  submitInputSchema,
  summaryInputSchema,
  summarySchema,
  todaySchema,
} from "./daily";

describe("daily schemas", () => {
  const ok = { date: "2026-12-01", round: 3, drawing: [], label: "cat", confidence: 0.9 };

  it("accepts a valid submit input, with a null label and an empty drawing", () => {
    expect(submitInputSchema.safeParse(ok).success).toBe(true);
    expect(submitInputSchema.safeParse({ ...ok, label: null, confidence: 0 }).success).toBe(true);
  });

  it("has no outcome field: an unknown key is rejected, never kept", () => {
    const parsed = submitInputSchema.safeParse({ ...ok, outcome: "confirmed" });
    expect(parsed.success).toBe(false);
  });

  it.each([0, 8, 1.5, -1, Number.NaN])("rejects round %d", (round) => {
    expect(submitInputSchema.safeParse({ ...ok, round }).success).toBe(false);
    expect(roundSchema.safeParse(round).success).toBe(false);
  });

  it.each(["", "x".repeat(65)])("rejects label %j", (label) => {
    expect(submitInputSchema.safeParse({ ...ok, label }).success).toBe(false);
  });

  it.each([-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects confidence %s",
    (confidence) => {
      expect(submitInputSchema.safeParse({ ...ok, confidence }).success).toBe(false);
    },
  );

  it.each(["2026-12-1", "2026-02-30", "tomorrow", ""])("rejects date %j", (date) => {
    expect(submitInputSchema.safeParse({ ...ok, date }).success).toBe(false);
  });

  it("rejects an oversized drawing through canvas-engine's schema (201 strokes)", () => {
    const stroke = {
      color: 0,
      size: 2 as const,
      points: [[0, 0, 0] as [number, number, number]],
    };
    const oversized = Array.from({ length: 201 }, () => stroke);
    expect(submitInputSchema.safeParse({ ...ok, drawing: oversized }).success).toBe(false);
  });

  it("distributionInputSchema needs a date and a round of 1 to 7", () => {
    expect(distributionInputSchema.safeParse({ date: "2026-12-01", round: 1 }).success).toBe(true);
    expect(distributionInputSchema.safeParse({ date: "2026-12-01", round: 7 }).success).toBe(true);
    expect(distributionInputSchema.safeParse({ date: "2026-12-01", round: 0 }).success).toBe(false);
    expect(distributionInputSchema.safeParse({ date: "2026-12-01", round: 8 }).success).toBe(false);
    expect(distributionInputSchema.safeParse({ date: "2026-12-01" }).success).toBe(false);
  });

  it("historyInputSchema accepts 1 and 100, rejects 0 and 101, and defaults to 30", () => {
    expect(historyInputSchema.safeParse({ limit: 1 }).success).toBe(true);
    expect(historyInputSchema.safeParse({ limit: 100 }).success).toBe(true);
    expect(historyInputSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(historyInputSchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(historyInputSchema.parse({})).toEqual({ limit: 30 });
  });

  it("failRatesInputSchema rejects from after to", () => {
    expect(failRatesInputSchema.safeParse({ from: "2026-12-01", to: "2026-12-01" }).success).toBe(
      true,
    );
    expect(failRatesInputSchema.safeParse({ from: "2026-12-01", to: "2026-12-10" }).success).toBe(
      true,
    );
    expect(failRatesInputSchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success).toBe(
      false,
    );
  });

  it("failRatesSchema validates theme and class fail-rate rows", () => {
    const sample = [
      {
        themeId: "ani-pets",
        rounds: 10,
        failRounds: 2,
        nullLabelRounds: 1,
        classes: [{ label: "cat", rounds: 5, confirmedRounds: 5 }],
      },
    ];
    expect(failRatesSchema.safeParse(sample).success).toBe(true);
  });

  it("resultSchema accepts every layer id and a null tier, and rejects an unknown layer or a tier of 7", () => {
    const baseResult = {
      date: "2026-12-01",
      dayNumber: 1,
      round: 1,
      valid: true,
      outcome: "confirmed",
      label: "cat",
      tier: 3,
      metres: 15,
      totalMetres: 15,
      layer: "wormy-soil",
      streak: 2,
      points: { depth: 15, streakBonus: 0 },
    };
    for (const { id } of LAYERS) {
      expect(resultSchema.safeParse({ ...baseResult, layer: id }).success).toBe(true);
    }
    expect(
      resultSchema.safeParse({ ...baseResult, valid: false, tier: null, metres: 0 }).success,
    ).toBe(true);
    expect(resultSchema.safeParse({ ...baseResult, layer: "unknown" }).success).toBe(false);
    expect(resultSchema.safeParse({ ...baseResult, tier: 7 }).success).toBe(false);
    expect(resultSchema.safeParse({ ...baseResult, tier: 0 }).success).toBe(false);
  });

  it("todaySchema needs exactly 7 themes and carries no tier field in a theme", () => {
    const themes = Array.from({ length: 7 }, (_, i) => ({
      round: i + 1,
      themeId: `theme-${i + 1}`,
      prompt: `Prompt ${i + 1}`,
      classes: ["moon", "star"],
    }));
    const today = {
      date: "2026-12-01",
      dayNumber: 1,
      themes,
      challenge: false,
      nextPromptAt: "2026-12-02T00:00:00.000Z",
      rounds: [],
    };
    expect(todaySchema.safeParse(today).success).toBe(true);
    expect(todaySchema.safeParse({ ...today, themes: themes.slice(0, 6) }).success).toBe(false);
    expect(
      todaySchema.safeParse({
        ...today,
        themes: [{ ...themes[0], tier: 1 }, ...themes.slice(1)],
      }).success,
    ).toBe(false);
    expect(
      todaySchema.safeParse({ ...today, nextPromptAt: new Date("2026-12-02T00:00:00Z") }).success,
    ).toBe(false);
  });

  it("distributionSchema validates 7-round distribution payloads", () => {
    const dist = {
      date: "2026-12-01",
      round: 2,
      themeId: "ani-pets",
      total: 10,
      top: [{ label: "cat", count: 7, percent: 70 }],
      other: { count: 3, percent: 30 },
    };
    expect(distributionSchema.safeParse(dist).success).toBe(true);
  });

  it("summarySchema allows a null drawing and a null powerUp, and requires assisted", () => {
    const rounds = Array.from({ length: 7 }, (_, i) => ({
      round: i + 1,
      drawing: i === 0 ? [] : null,
      label: i === 0 ? "cat" : null,
      tier: i === 0 ? 1 : null,
      metres: i === 0 ? 4 : 0,
      powerUp: i === 0 ? "hint" : null,
    }));
    const summary = {
      date: "2026-12-01",
      dayNumber: 1,
      rounds,
      totalMetres: 4,
      layer: "sunny-lawn",
      streak: 1,
      assisted: true,
      beatPercent: null,
    };
    expect(summaryInputSchema.safeParse({ date: "2026-12-01" }).success).toBe(true);
    expect(summarySchema.safeParse(summary).success).toBe(true);
    const { assisted: _omitted, ...withoutAssisted } = summary;
    expect(summarySchema.safeParse(withoutAssisted).success).toBe(false);
  });

  it("historySchema requires assisted on every row", () => {
    const row = {
      date: "2026-12-01",
      totalMetres: 42,
      layer: "root-tangle",
      roundsPlayed: 7,
      assisted: false,
    };
    expect(historySchema.safeParse([row]).success).toBe(true);
    const { assisted: _omitted, ...withoutAssisted } = row;
    expect(historySchema.safeParse([withoutAssisted]).success).toBe(false);
  });

  it("dateSchema and labelSchema accept valid values", () => {
    expect(dateSchema.safeParse("2026-12-01").success).toBe(true);
    expect(labelSchema.safeParse("cat").success).toBe(true);
  });
});
