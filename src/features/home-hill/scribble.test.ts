import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addStroke,
  canStart,
  grainSkips,
  rasterize,
  SCRIBBLE_FADE_START_MS,
  SCRIBBLE_LIFETIME_MS,
  SCRIBBLE_MAX_STROKES,
  type Stroke,
  strokeAlpha,
} from "./scribble";

const stroke = (lastAt: number, points: [number, number][] = [[0, 0]]): Stroke => ({
  colour: 0,
  points,
  lastAt,
});

describe("strokeAlpha", () => {
  it("is 1 before 12 s, between 0 and 1 until 14 s, and 0 after", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30_000 }), (age) => {
        const alpha = strokeAlpha(stroke(1_000), 1_000 + age, false);
        if (age <= SCRIBBLE_FADE_START_MS) expect(alpha).toBe(1);
        else if (age >= SCRIBBLE_LIFETIME_MS) expect(alpha).toBe(0);
        else {
          expect(alpha).toBeGreaterThan(0);
          expect(alpha).toBeLessThan(1);
        }
      }),
    );
  });

  it("is only ever 1 or 0 with reduced motion, and 0 from 14 s", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30_000 }), (age) => {
        const alpha = strokeAlpha(stroke(0), age, true);
        expect(alpha).toBe(age < SCRIBBLE_LIFETIME_MS ? 1 : 0);
      }),
    );
  });

  it("fades linearly: half way through the fade is half alpha", () => {
    expect(strokeAlpha(stroke(0), 13_000, false)).toBeCloseTo(0.5);
  });
});

describe("addStroke", () => {
  it("never keeps more than 60 strokes and always keeps the newest", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 120 }), (count) => {
        let strokes: Stroke[] = [];
        for (let i = 0; i < count; i++) strokes = addStroke(strokes, stroke(i));
        const newest = stroke(count);
        const next = addStroke(strokes, newest);
        expect(next.length).toBeLessThanOrEqual(SCRIBBLE_MAX_STROKES);
        expect(next.at(-1)).toBe(newest);
        expect(next.length).toBe(Math.min(count + 1, SCRIBBLE_MAX_STROKES));
        if (next.length > 1) expect(next.at(-2)?.lastAt).toBe(count - 1);
      }),
    );
  });
});

describe("grainSkips", () => {
  it("skips about 14% of crayon pixels, the same ones every time", () => {
    let skipped = 0;
    for (let x = 0; x < 200; x++) for (let y = 0; y < 200; y++) if (grainSkips(x, y)) skipped++;
    expect(skipped / 40_000).toBeGreaterThan(0.12);
    expect(skipped / 40_000).toBeLessThan(0.16);
    expect(grainSkips(17, 42)).toBe(grainSkips(17, 42));
  });
});

describe("rasterize", () => {
  it("steps one crayon pixel at a time along a segment, minus the grain", () => {
    const pixels = rasterize(
      stroke(0, [
        [10, 5],
        [40, 5],
      ]),
      0,
      0,
    );
    const xs = pixels.map(([x]) => x);
    expect(pixels.every(([, y]) => y === 5)).toBe(true);
    for (let x = 10; x < 40; x++) expect(xs.includes(x)).toBe(!grainSkips(x, 5));
  });

  it("shifts by the scroll offset and keeps the grain fixed to the page", () => {
    const s = stroke(0, [
      [10, 50],
      [10, 80],
    ]);
    const still = rasterize(s, 0, 0);
    const scrolled = rasterize(s, 0, 20);
    expect(scrolled).toEqual(still.map(([x, y]) => [x, y - 20]));
  });

  it("draws a single tap as one crayon pixel", () => {
    const at: [number, number] = [3, 4];
    expect(rasterize(stroke(0, [at]), 0, 0)).toEqual(grainSkips(3, 4) ? [] : [[3, 4]]);
  });
});

/** A tiny element tree that answers `closest` for tag names and attribute selectors. */
function node(tag: string, attrs: string[] = [], parent?: FakeNode): FakeNode {
  const self: FakeNode = {
    tag,
    attrs,
    parent,
    closest(selector: string) {
      const parts = selector.split(",").map((p) => p.trim());
      for (let n: FakeNode | undefined = self; n; n = n.parent) {
        const hit = parts.some((p) =>
          p.startsWith("[") ? n.attrs.includes(p.slice(1, -1)) : n.tag === p,
        );
        if (hit) return n;
      }
      return null;
    },
  };
  return self;
}
interface FakeNode {
  tag: string;
  attrs: string[];
  parent: FakeNode | undefined;
  closest(selector: string): FakeNode | null;
}
const asElement = (n: FakeNode) => n as unknown as Element;

describe("canStart", () => {
  const main = node("main", ["data-paper"]);
  const sky = node("div", ["data-paper"], main);

  it("starts on bare paper", () => {
    expect(canStart(asElement(sky))).toBe(true);
    expect(canStart(asElement(node("svg", [], sky)))).toBe(true);
  });

  it.each([
    ["a"],
    ["button"],
    ["input"],
    ["textarea"],
    ["select"],
    ["label"],
    ["h1"],
    ["h2"],
    ["p"],
    ["li"],
  ])("never starts on a %s or inside one", (tag) => {
    const control = node(tag, [], sky);
    expect(canStart(asElement(control))).toBe(false);
    expect(canStart(asElement(node("span", [], control)))).toBe(false);
  });

  it("never starts on a sign, a tag or anything with a role", () => {
    expect(canStart(asElement(node("div", ["data-no-scribble"], sky)))).toBe(false);
    expect(canStart(asElement(node("span", ["role"], sky)))).toBe(false);
  });

  it("never starts outside the paper", () => {
    expect(canStart(asElement(node("div")))).toBe(false);
  });
});
