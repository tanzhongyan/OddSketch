import { describe, expect, it } from "vitest";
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
