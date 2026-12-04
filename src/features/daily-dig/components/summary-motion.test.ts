import { describe, expect, it } from "vitest";
import { sampleRun } from "../run/fixtures";
import {
  cardPopScale,
  confettiCount,
  crownDropPx,
  SUMMARY_SHAKE_PX,
  shakeOffsetPx,
  slamScale,
} from "./summary-motion";

describe("slamScale", () => {
  it("starts at 1.6 and settles at 1 by 250 ms", () => {
    expect(slamScale(0)).toBeCloseTo(1.6);
    expect(slamScale(250)).toBe(1);
    expect(slamScale(400)).toBe(1);
  });
});

describe("shakeOffsetPx", () => {
  it("stays within 8 px and is still after 300 ms", () => {
    for (let t = 0; t < 300; t += 5) {
      expect(Math.abs(shakeOffsetPx(t))).toBeLessThanOrEqual(SUMMARY_SHAKE_PX);
    }
    expect(shakeOffsetPx(300)).toBe(0);
    expect(shakeOffsetPx(-10)).toBe(0);
  });
});

describe("cardPopScale", () => {
  it("goes 0, then 1.25 at 150 ms, then 1 by 300 ms", () => {
    expect(cardPopScale(0)).toBe(0);
    expect(cardPopScale(150)).toBeCloseTo(1.25);
    expect(cardPopScale(300)).toBe(1);
    expect(cardPopScale(1000)).toBe(1);
  });
});

describe("crownDropPx", () => {
  it("drops 28 px above its place and lands on 0", () => {
    expect(crownDropPx(0)).toBeCloseTo(-28);
    expect(crownDropPx(300)).toBeCloseTo(0);
  });

  it("overshoots its place once on the way down (the bounce), then stays settled", () => {
    const values = Array.from({ length: 31 }, (_, i) => crownDropPx(i * 10));
    expect(Math.max(...values)).toBeGreaterThan(0);
    expect(values.filter((v, i) => i > 0 && v > 0 && (values[i - 1] ?? 0) <= 0)).toHaveLength(1);
    expect(values[values.length - 1]).toBeCloseTo(0);
  });
});

describe("confettiCount", () => {
  const normal = sampleRun(["crumb", null, null, null, null, null, null]).summary;

  it("is 0 on a day with no metres", () => {
    expect(confettiCount(sampleRun(Array(7).fill(null)).summary)).toBe(0);
  });

  it("is between 70 and 100 on a normal day", () => {
    const n = confettiCount(normal);
    expect(n).toBeGreaterThanOrEqual(70);
    expect(n).toBeLessThanOrEqual(100);
  });

  it("doubles on a day with a moonstone round, capped at 200", () => {
    const moon = sampleRun(["moonstone", null, null, null, null, null, null]).summary;
    expect(confettiCount(moon)).toBe(Math.min(200, confettiCount(normal) * 2));
    expect(confettiCount(moon)).toBeLessThanOrEqual(200);
  });

  it("doubles when the visitor is deeper than 90% of diggers", () => {
    expect(confettiCount({ ...normal, beatPercent: 90 })).toBe(confettiCount(normal) * 2);
  });
});
