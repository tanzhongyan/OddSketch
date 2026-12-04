import { describe, expect, it, vi } from "vitest";
import { PALETTE } from "../constants";
import { rasterizeStrokes } from "../raster";
import { makeFakeDrawing } from "../testing/fake-drawing";
import type { Stroke } from "../types";
import { MARKS_PER_STROKE, penMarks } from "./pen-effects";

const EFFECT_PENS = [
  "crumbs",
  "rainbow-smear",
  "wobble-worm",
  "hourglass-pencil",
  "confetti-pop",
  "comet-crayon",
  "glow-snail",
  "moonbeam-chalk",
  "gold-leaf-crayon",
  "bat-trail",
] as const;

function longStroke(points: number, color = 4): Stroke {
  const pts: Stroke["points"] = [];
  for (let i = 0; i < points; i++) pts.push([10 + (i % 300), 20 + (i % 200), i]);
  return { color: color as Stroke["color"], size: 2, points: pts };
}

describe("penMarks", () => {
  it("gives no marks for the starter pen or an unknown id", () => {
    const strokes = makeFakeDrawing(3);
    expect(penMarks("plain-crayon", strokes)).toEqual([]);
    expect(penMarks("no-such-pen", strokes)).toEqual([]);
  });

  it("gives marks for every effect pen on a short drawing", () => {
    const strokes = makeFakeDrawing(3);
    for (const pen of EFFECT_PENS) {
      expect(penMarks(pen, strokes).length, pen).toBeGreaterThan(0);
    }
  });

  it("gives the same marks for the same strokes every time", () => {
    const strokes = [longStroke(200), longStroke(50, 9)];
    for (const pen of EFFECT_PENS) {
      expect(penMarks(pen, strokes), pen).toEqual(penMarks(pen, strokes));
    }
  });

  it("adds at most MARKS_PER_STROKE marks for one stroke, however long it is", () => {
    const strokes = [longStroke(3000)];
    for (const pen of EFFECT_PENS) {
      expect(penMarks(pen, strokes).length, pen).toBeLessThanOrEqual(MARKS_PER_STROKE);
    }
  });

  it("gives no marks for an eraser stroke (colour 0)", () => {
    const strokes = [longStroke(40, 0)];
    for (const pen of EFFECT_PENS) {
      expect(penMarks(pen, strokes), pen).toEqual([]);
    }
  });

  it("never changes the strokes or the base raster the Ghost's guess reads", () => {
    const strokes = makeFakeDrawing(5);
    const copy = structuredClone(strokes);
    const before = rasterizeStrokes(strokes);
    for (const pen of EFFECT_PENS) penMarks(pen, strokes);
    expect(strokes).toEqual(copy);
    expect(rasterizeStrokes(strokes)).toEqual(before);
  });
});

const hexOf = (name: string): string => PALETTE.find((s) => s.name === name)?.hex ?? "";
/** The rainbow colour for mark k: palette 1 to 15, cycling. */
const rainbowAt = (k: number): string => PALETTE[(k % (PALETTE.length - 1)) + 1]?.hex ?? "";

function line(count: number, color = 4, size = 2): Stroke {
  return {
    color: color as Stroke["color"],
    size: size as Stroke["size"],
    points: Array.from({ length: count }, (_, i) => [10 + i * 4, 50, i] as const),
  } as Stroke;
}

describe("penMarks effect values", () => {
  it("crumbs: gold specks just below each anchor, spread across the stroke width", () => {
    const stroke = line(3, 4, 2);
    const marks = penMarks("crumbs", [stroke]);
    expect(marks).toHaveLength(3);
    marks.forEach((mark, k) => {
      const [x, y] = stroke.points[k] ?? [0, 0];
      expect(mark.colour).toBe(hexOf("Gold"));
      expect(mark.r).toBe(1.2);
      expect(mark.alpha).toBe(1);
      expect(Math.abs(mark.x - x)).toBeLessThanOrEqual(3);
      expect(mark.y).toBeGreaterThanOrEqual(y + 2);
      expect(mark.y).toBeLessThan(y + 8);
    });
  });

  it("rainbow-smear: one mark per anchor on the anchor, cycling the pens", () => {
    const stroke = line(20, 4, 3);
    const marks = penMarks("rainbow-smear", [stroke]);
    expect(marks).toHaveLength(20);
    expect(marks[0]).toEqual({ x: 10, y: 50, r: 3, colour: rainbowAt(0), alpha: 0.7 });
    expect(marks[15]?.colour).toBe(PALETTE[1]?.hex);
    expect(marks[19]?.colour).toBe(rainbowAt(19));
  });

  it("wobble-worm: a sine wave of the stroke colour, wider than the stroke", () => {
    const stroke = line(3, 4, 2);
    const marks = penMarks("wobble-worm", [stroke]);
    expect(marks[0]).toEqual({ x: 10, y: 50, r: 4, colour: hexOf("Red"), alpha: 0.8 });
    expect(marks[1]?.y).toBeCloseTo(50 + Math.sin(1) * 3, 10);
    expect(marks[2]?.y).toBeCloseTo(50 + Math.sin(2) * 3, 10);
  });

  it("wobble-worm: a colour index outside the palette gives an empty colour, not a wrong one", () => {
    const stroke = { color: 99, size: 2, points: [[10, 50, 0]] } as unknown as Stroke;
    const marks = penMarks("wobble-worm", [stroke]);
    expect(marks).toHaveLength(1);
    expect(marks[0]?.colour).toBe("");
  });

  it("hourglass-pencil: tiny gold specks dropping 4 to 18 px under the anchor", () => {
    const stroke = line(2, 4, 2);
    const marks = penMarks("hourglass-pencil", [stroke]);
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark.colour).toBe(hexOf("Gold"));
      expect(mark.r).toBe(1);
      expect(mark.alpha).toBe(0.9);
      expect(mark.y).toBeGreaterThanOrEqual(54);
      expect(mark.y).toBeLessThan(68);
    }
  });

  it("confetti-pop: 20 specks 4 to 12 px around the last point, cycling the pens", () => {
    const stroke: Stroke = {
      color: 4,
      size: 2,
      points: [
        [0, 0, 0],
        [100, 100, 1],
      ],
    } as Stroke;
    const marks = penMarks("confetti-pop", [stroke]);
    expect(marks).toHaveLength(20);
    marks.forEach((mark, k) => {
      const distance = Math.hypot(mark.x - 100, mark.y - 100);
      expect(distance).toBeGreaterThanOrEqual(4);
      expect(distance).toBeLessThan(12);
      expect(mark.r).toBe(1.5);
      expect(mark.alpha).toBe(1);
      expect(mark.colour).toBe(rainbowAt(k));
    });
  });

  it("comet-crayon: a gold head on the last point, then up to six fading tail marks", () => {
    const points = Array.from({ length: 10 }, (_, i) => [i * 10, i, i] as const);
    const stroke = { color: 4, size: 2, points } as unknown as Stroke;
    const marks = penMarks("comet-crayon", [stroke]);
    expect(marks).toHaveLength(7);
    expect(marks[0]).toEqual({ x: 90, y: 9, r: 2, colour: hexOf("Gold"), alpha: 1 });
    expect(marks[1]).toEqual({ x: 80, y: 8, r: 2, colour: hexOf("Gold"), alpha: 0.8 });
    expect(marks[6]?.x).toBe(30);
    expect(marks[6]?.y).toBe(3);
    expect(marks[6]?.r).toBeCloseTo(1, 10);
    expect(marks[6]?.alpha).toBeCloseTo(0.3, 10);
  });

  it("comet-crayon: a single-point stroke gives only the head", () => {
    const marks = penMarks("comet-crayon", [line(1)]);
    expect(marks).toEqual([{ x: 10, y: 50, r: 2, colour: hexOf("Gold"), alpha: 1 }]);
  });

  it("glow-snail: a lime head with one pale halo per anchor, capped at 39 halos", () => {
    const stroke = line(100, 4, 2);
    const marks = penMarks("glow-snail", [stroke]);
    const end = stroke.points[99] ?? [0, 0];
    expect(marks[0]).toEqual({
      x: end[0],
      y: end[1],
      r: 3,
      colour: hexOf("Lime"),
      alpha: 1,
    });
    const halos = marks.slice(1);
    expect(halos).toHaveLength(34);
    expect(halos[0]).toEqual({ x: 10, y: 50, r: 5, colour: hexOf("Lime"), alpha: 0.2 });
  });

  it("moonbeam-chalk: a purple halo and a mist speck for each of up to 20 anchors", () => {
    const stroke = line(50, 4, 2);
    const marks = penMarks("moonbeam-chalk", [stroke]);
    expect(marks).toHaveLength(34);
    expect(marks[0]).toEqual({ x: 10, y: 50, r: 4, colour: hexOf("Purple"), alpha: 0.25 });
    const speck = marks[1];
    expect(speck?.colour).toBe(hexOf("Mist"));
    expect(speck?.r).toBe(1.5);
    expect(speck?.alpha).toBe(0.9);
    expect(Math.abs((speck?.x ?? 0) - 10)).toBeLessThanOrEqual(7);
    expect(Math.abs((speck?.y ?? 0) - 50)).toBeLessThanOrEqual(7);
  });

  it("gold-leaf-crayon: gold flecks scattered within one stroke width of the anchor", () => {
    const stroke = line(3, 4, 2);
    const marks = penMarks("gold-leaf-crayon", [stroke]);
    expect(marks).toHaveLength(3);
    marks.forEach((mark, k) => {
      const [x, y] = stroke.points[k] ?? [0, 0];
      expect(mark.colour).toBe(hexOf("Gold"));
      expect(mark.r).toBe(1);
      expect(mark.alpha).toBe(0.9);
      expect(Math.abs(mark.x - x)).toBeLessThanOrEqual(2);
      expect(Math.abs(mark.y - y)).toBeLessThanOrEqual(2);
    });
  });

  it("bat-trail: two ink wings 2 px either side above each anchor", () => {
    const marks = penMarks("bat-trail", [line(1)]);
    expect(marks).toEqual([
      { x: 8, y: 48, r: 1, colour: hexOf("Ink"), alpha: 0.8 },
      { x: 12, y: 48, r: 1, colour: hexOf("Ink"), alpha: 0.8 },
    ]);
  });

  it("concatenates the marks of several strokes in stroke order", () => {
    const marks = penMarks("bat-trail", [line(2), line(1)]);
    expect(marks).toHaveLength(6);
    expect(marks[4]?.x).toBe(8);
    expect(marks[5]?.x).toBe(12);
  });

  it("gives each stroke its own specks, so two equal strokes differ", () => {
    const stroke = line(3);
    const marks = penMarks("crumbs", [stroke, stroke]);
    expect(marks.slice(0, 3)).not.toEqual(marks.slice(3));
  });

  it("gives no marks for a stroke with no points", () => {
    expect(penMarks("crumbs", [{ color: 4, size: 2, points: [] } as unknown as Stroke])).toEqual(
      [],
    );
  });

  it("gives no marks for a pen id that is only an Object prototype key", () => {
    expect(penMarks("toString", [line(3)])).toEqual([]);
  });
});

describe("penMarks with a palette missing a name", () => {
  it("gives an empty colour, so the canvas skips the mark, when a palette name is missing", async () => {
    vi.resetModules();
    vi.doMock("../constants", async (importOriginal) => {
      const actual = await importOriginal<typeof import("../constants")>();
      return { ...actual, PALETTE: actual.PALETTE.filter((s) => s.name !== "Gold") };
    });
    try {
      const fresh = await import("./pen-effects");
      const marks = fresh.penMarks("comet-crayon", [line(3)]);
      expect(marks.length).toBeGreaterThan(0);
      expect(marks.every((mark) => mark.colour === "")).toBe(true);
    } finally {
      vi.doUnmock("../constants");
      vi.resetModules();
    }
  });
});
