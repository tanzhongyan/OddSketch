import { describe, expect, it } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH, LIMITS, PALETTE, PEN_SIZES, REPLAY } from "./constants";

const entry = (i: number) => {
  const e = PALETTE[i];
  if (!e) throw new Error(`no palette entry ${i}`);
  return e;
};

const parseHex = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const luminance = ([r, g, b]: readonly [number, number, number]): number => {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

describe("constants", () => {
  it("has a 320x240 canvas", () => {
    expect(CANVAS_WIDTH).toBe(320);
    expect(CANVAS_HEIGHT).toBe(240);
  });

  it("has 16 palette entries with paper first and the spec's paper and ink hex", () => {
    expect(PALETTE).toHaveLength(16);
    // ast-grep-ignore: no-raw-hex
    expect(entry(0)).toMatchObject({ hex: "#f4ead2" });
    // ast-grep-ignore: no-raw-hex
    expect(entry(1)).toMatchObject({ hex: "#1d1b2e" });
  });

  it("derives rgb from hex and keeps names unique and non-empty", () => {
    for (const entry of PALETTE) {
      expect(entry.rgb).toEqual(parseHex(entry.hex));
      expect(entry.name.length).toBeGreaterThan(0);
    }
    expect(new Set(PALETTE.map((p) => p.name)).size).toBe(16);
  });

  it("gives every pen 1..15 a WCAG contrast of at least 3 against paper", () => {
    const paper = luminance(entry(0).rgb);
    for (let i = 1; i <= 15; i++) {
      const pen = luminance(entry(i).rgb);
      const ratio = (Math.max(paper, pen) + 0.05) / (Math.min(paper, pen) + 0.05);
      expect(ratio).toBeGreaterThanOrEqual(3);
    }
  });

  it("has no theme-dependent field on a palette entry", () => {
    expect(Object.keys(entry(3)).sort()).toEqual(["hex", "name", "rgb"]);
  });

  it("pins the limits, sizes and replay bounds", () => {
    expect(LIMITS).toEqual({
      maxPointsPerStroke: 2000,
      maxStrokes: 200,
      maxBytes: 131072,
      maxT: 600000,
      maxBatchPoints: 100,
    });
    expect(PEN_SIZES).toEqual({ thin: 2, thick: 5 });
    expect(REPLAY).toEqual({ minMs: 2000, maxMs: 3000 });
  });
});
