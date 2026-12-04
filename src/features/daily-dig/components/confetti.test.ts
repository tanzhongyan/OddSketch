import { describe, expect, it } from "vitest";
import { confettiFor } from "./confetti";

const SEED = "2026-12-10";
const SPREAD = 300;

describe("confettiFor", () => {
  it("throws main-wave bits in all four quadrants, so the burst is a full circle", () => {
    const main = confettiFor(SEED, 100, { spreadPx: SPREAD, big: false }).filter(
      (b) => b.wave === "main",
    );
    const quadrants = new Set(main.map((b) => `${b.dx >= 0 ? "r" : "l"}${b.dy >= 0 ? "d" : "u"}`));
    expect(quadrants.size).toBe(4);
  });

  it("makes the main wave the asked count and adds a second wave of 25 to 35 bits", () => {
    const bits = confettiFor(SEED, 80, { spreadPx: SPREAD, big: false });
    expect(bits.filter((b) => b.wave === "main")).toHaveLength(80);
    const second = bits.filter((b) => b.wave === "second").length;
    expect(second).toBeGreaterThanOrEqual(25);
    expect(second).toBeLessThanOrEqual(35);
  });

  it("fires no cannons on a normal day", () => {
    const bits = confettiFor(SEED, 80, { spreadPx: SPREAD, big: false });
    expect(bits.filter((b) => b.wave.startsWith("cannon"))).toHaveLength(0);
  });

  it("fires two cannons of 30 to 40 bits each on a big day", () => {
    const bits = confettiFor(SEED, 80, { spreadPx: SPREAD, big: true });
    for (const wave of ["cannon-left", "cannon-right"] as const) {
      const n = bits.filter((b) => b.wave === wave).length;
      expect(n).toBeGreaterThanOrEqual(30);
      expect(n).toBeLessThanOrEqual(40);
    }
  });

  it("draws squares of 10 to 16 px and strips of 3 to 4 px by 10 to 16 px", () => {
    const bits = confettiFor(SEED, 200, { spreadPx: SPREAD, big: true });
    const strips = bits.filter((b) => b.strip);
    const squares = bits.filter((b) => !b.strip);
    expect(strips.length).toBeGreaterThan(0);
    expect(squares.length).toBeGreaterThan(0);
    for (const b of strips) {
      expect(b.widthPx).toBeGreaterThanOrEqual(3);
      expect(b.widthPx).toBeLessThanOrEqual(4);
      expect(b.heightPx).toBeGreaterThanOrEqual(10);
      expect(b.heightPx).toBeLessThanOrEqual(16);
    }
    for (const b of squares) {
      expect(b.widthPx).toBe(b.heightPx);
      expect(b.widthPx).toBeGreaterThanOrEqual(10);
      expect(b.widthPx).toBeLessThanOrEqual(16);
    }
  });

  it("starts main bits in 0 to 120 ms and second bits in 150 to 270 ms", () => {
    const bits = confettiFor(SEED, 100, { spreadPx: SPREAD, big: false });
    for (const b of bits.filter((x) => x.wave === "main")) {
      expect(b.delayMs).toBeGreaterThanOrEqual(0);
      expect(b.delayMs).toBeLessThanOrEqual(120);
    }
    for (const b of bits.filter((x) => x.wave === "second")) {
      expect(b.delayMs).toBeGreaterThanOrEqual(150);
      expect(b.delayMs).toBeLessThanOrEqual(270);
    }
  });

  it("gives the same bits for the same seed and options", () => {
    const opts = { spreadPx: SPREAD, big: true };
    expect(confettiFor(SEED, 60, opts)).toEqual(confettiFor(SEED, 60, opts));
  });
});
