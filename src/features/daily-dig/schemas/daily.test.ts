import { describe, expect, it } from "vitest";
import {
  dateSchema,
  distributionInputSchema,
  distributionSchema,
  historyInputSchema,
  historySchema,
  labelRarityInputSchema,
  labelRaritySchema,
  labelSchema,
  resultSchema,
  submitInputSchema,
  todaySchema,
} from "./daily";

describe("daily schemas", () => {
  const ok = { date: "2026-12-01", drawing: [], label: "cat", confidence: 0.9 };

  it("accepts a valid submit input, with a null label and an empty drawing", () => {
    expect(submitInputSchema.safeParse(ok).success).toBe(true);
    expect(submitInputSchema.safeParse({ ...ok, label: null, confidence: 0 }).success).toBe(true);
  });

  it.each(["", "a b", "x".repeat(65), "naïve", "cat;drop"])("rejects label %j", (label) => {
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
    const oversized = Array(201).fill(stroke);
    expect(submitInputSchema.safeParse({ ...ok, drawing: oversized }).success).toBe(false);
  });

  it("historyInputSchema accepts 1 and 100, rejects 0 and 101", () => {
    expect(historyInputSchema.safeParse({ limit: 1 }).success).toBe(true);
    expect(historyInputSchema.safeParse({ limit: 100 }).success).toBe(true);
    expect(historyInputSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(historyInputSchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(historyInputSchema.safeParse({}).success).toBe(true);
  });

  it("labelRarityInputSchema accepts 1 to 8 labels, rejects 0 and 9", () => {
    expect(labelRarityInputSchema.safeParse({ labels: ["cat"] }).success).toBe(true);
    expect(labelRarityInputSchema.safeParse({ labels: Array(8).fill("cat") }).success).toBe(true);
    expect(labelRarityInputSchema.safeParse({ labels: [] }).success).toBe(false);
    expect(labelRarityInputSchema.safeParse({ labels: Array(9).fill("cat") }).success).toBe(false);
  });

  it("resultSchema accepts every StratumId and rejects an unknown one", () => {
    const baseResult = {
      date: "2026-12-01",
      dayNumber: 1,
      valid: true,
      label: "cat",
      depth: 100,
      stratum: "catacombs",
      sharePercent: 3.5,
      streak: 2,
      points: { depth: 100, streakBonus: 0 },
    };
    for (const stratum of ["lawn", "topsoil", "grave-row", "catacombs", "fossil", "core", "fog"]) {
      expect(resultSchema.safeParse({ ...baseResult, stratum }).success).toBe(true);
    }
    expect(resultSchema.safeParse({ ...baseResult, stratum: "unknown" }).success).toBe(false);
  });

  it("dateSchema accepts a valid date", () => {
    expect(dateSchema.safeParse("2026-12-01").success).toBe(true);
  });

  it("labelSchema accepts a valid label", () => {
    expect(labelSchema.safeParse("cat").success).toBe(true);
  });

  it("todaySchema validates full today payload", () => {
    const today = {
      date: "2026-12-01",
      dayNumber: 1,
      themeId: "spk-storm",
      prompt: "Stormy night",
      classes: ["moon", "star"],
      challenge: false,
      nextPromptAt: "2026-12-02T00:00:00.000Z",
      played: null,
    };
    expect(todaySchema.safeParse(today).success).toBe(true);
    expect(
      todaySchema.safeParse({ ...today, nextPromptAt: new Date("2026-12-02T00:00:00Z") }).success,
    ).toBe(false);
  });

  it("distributionSchema and labelRaritySchema validate payloads", () => {
    const dist = {
      date: "2026-12-01",
      total: 10,
      top: [{ label: "cat", count: 7 }],
      other: 3,
    };
    expect(distributionSchema.safeParse(dist).success).toBe(true);
    expect(distributionInputSchema.safeParse({ date: "2026-12-01" }).success).toBe(true);

    const rarity = { cat: 0.7, dog: null };
    expect(labelRaritySchema.safeParse(rarity).success).toBe(true);
  });

  it("historySchema validates an array of history items", () => {
    const history = [
      {
        date: "2026-12-01",
        label: "cat",
        depth: 100,
        stratum: "catacombs" as const,
      },
    ];
    expect(historySchema.safeParse(history).success).toBe(true);
  });
});
