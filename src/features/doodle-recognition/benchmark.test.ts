import { describe, expect, it } from "vitest";
import { judgeBenchmark, percentile, summarizeBenchmark } from "./benchmark";

const sample = (labels: string[], ms: number) => ({
  guesses: labels.map((label) => ({ label, confidence: 0.5 })),
  ms,
});

describe("percentile", () => {
  it("uses the nearest rank", () => {
    const values = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentile(values, 0.5)).toBe(10);
    expect(percentile(values, 0.95)).toBe(19);
    expect(percentile([5], 0.95)).toBe(5);
  });

  it("returns 0 for no values and does not reorder the input", () => {
    expect(percentile([], 0.5)).toBe(0);
    const values = [3, 1, 2];
    percentile(values, 0.5);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe("summarizeBenchmark", () => {
  it("counts top-1 and top-3 hits and timings", () => {
    const summary = summarizeBenchmark("cat", [
      sample(["cat", "dog", "cow"], 10),
      sample(["dog", "cat", "cow"], 20),
      sample(["dog", "cow", "pig", "cat"], 30),
      sample([], 40),
    ]);
    expect(summary).toMatchObject({ doodles: 4, top1Hits: 1, top3Hits: 2, top3Rate: 0.5 });
    expect(summary.medianMs).toBe(20);
    expect(summary.p95Ms).toBe(40);
  });

  it("handles no samples", () => {
    expect(summarizeBenchmark("cat", []).top3Rate).toBe(0);
  });
});

describe("judgeBenchmark", () => {
  const summary = summarizeBenchmark(
    "cat",
    Array.from({ length: 200 }, () => sample(["cat"], 12)),
  );

  it("passes when every bar is met", () => {
    expect(judgeBenchmark(summary, 5_000_000)).toEqual({
      top3: true,
      size: true,
      speed: true,
      enoughDoodles: true,
    });
  });

  it("fails each bar on its own", () => {
    const slow = { ...summary, medianMs: 50, top3Rate: 0.79, doodles: 199 };
    expect(judgeBenchmark(slow, 10 * 1024 * 1024)).toEqual({
      top3: false,
      size: false,
      speed: false,
      enoughDoodles: false,
    });
  });
});
