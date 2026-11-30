import { drawingByteSize } from "@repo/shared/contract";
import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "./constants";
import { DrawingRecorder } from "./recorder";
import type { LimitHit } from "./types";

let now = 1000;
let rec: DrawingRecorder;

beforeEach(() => {
  now = 1000;
  rec = new DrawingRecorder(() => now);
});

const limitOf = (r: { ok: boolean } & Partial<{ limit: LimitHit }>) => (r.ok ? null : r.limit);

describe("DrawingRecorder", () => {
  it("stores t relative to the first begin on an empty drawing", () => {
    rec.begin(1, 2, 5, 5);
    now = 1040;
    rec.extend(6, 6);
    expect(rec.strokes[0]?.points).toEqual([
      [5, 5, 0],
      [6, 6, 40],
    ]);
  });

  it("keeps the drawing start after undo while strokes remain, and resets it when empty or cleared", () => {
    rec.begin(1, 2, 0, 0);
    now = 1100;
    rec.extend(10, 0);
    rec.end();
    now = 1500;
    rec.begin(2, 2, 5, 5);
    rec.end();
    expect(rec.undo()).toBe(true);
    now = 1600;
    rec.begin(3, 2, 1, 1);
    expect(rec.strokes[1]?.points[0]?.[2]).toBe(600);

    rec.end();
    rec.undo();
    rec.undo();
    now = 7000;
    rec.begin(1, 2, 0, 0);
    expect(rec.strokes[0]?.points[0]?.[2]).toBe(0);
    rec.end();
    now = 9000;
    rec.clear();
    now = 9500;
    rec.begin(1, 2, 0, 0);
    expect(rec.strokes[0]?.points[0]?.[2]).toBe(0);
  });

  it("drops a point equal to the previous x and y (added: null)", () => {
    rec.begin(1, 2, 5, 5);
    expect(rec.extend(5, 5)).toEqual({ ok: true, added: null });
    expect(rec.extend(6, 5)).toMatchObject({ ok: true, added: [6, 5, 0] });
  });

  it("records a single click as a one-point stroke", () => {
    rec.begin(4, 5, 7, 8);
    rec.end();
    expect(rec.strokes).toEqual([{ color: 4, size: 5, points: [[7, 8, 0]] }]);
  });

  it("records many extend calls in the order given", () => {
    rec.begin(1, 2, 0, 0);
    rec.extend(1, 0);
    rec.extend(2, 0);
    rec.extend(3, 0);
    expect(rec.strokes[0]?.points.map((p) => p[0])).toEqual([0, 1, 2, 3]);
  });

  it("never lets t decrease even if the clock steps back", () => {
    rec.begin(1, 2, 0, 0);
    now = 1100;
    rec.extend(1, 0);
    now = 900;
    rec.extend(2, 0);
    const ts = rec.strokes[0]?.points.map((p) => p[2]);
    expect(ts).toEqual([0, 100, 100]);
  });

  it("clamps t to 600000 when the clock runs past ten minutes", () => {
    rec.begin(1, 2, 0, 0);
    now = 1000 + 700000;
    rec.extend(1, 0);
    expect(rec.strokes[0]?.points[1]?.[2]).toBe(LIMITS.maxT);
  });

  it("undo and clear return false while a stroke is open or the drawing is empty", () => {
    expect(rec.undo()).toBe(false);
    expect(rec.clear()).toBe(false);
    rec.begin(1, 2, 0, 0);
    expect(rec.undo()).toBe(false);
    expect(rec.clear()).toBe(false);
    rec.end();
    expect(rec.undo()).toBe(true);
    expect(rec.clear()).toBe(false);
  });

  it("undo removes only the last stroke; clear empties the list", () => {
    rec.begin(1, 2, 0, 0);
    rec.end();
    rec.begin(2, 2, 1, 1);
    rec.end();
    rec.undo();
    expect(rec.strokes).toHaveLength(1);
    rec.begin(3, 2, 2, 2);
    rec.end();
    expect(rec.clear()).toBe(true);
    expect(rec.strokes).toHaveLength(0);
  });

  it("begin while open ends the previous stroke first", () => {
    rec.begin(1, 2, 0, 0);
    rec.begin(2, 2, 9, 9);
    expect(rec.strokes).toHaveLength(2);
    expect(rec.strokes[0]?.points).toEqual([[0, 0, 0]]);
  });

  it("refuses begin at 200 strokes with limit 'strokes' and accepts again after undo", () => {
    for (let i = 0; i < LIMITS.maxStrokes; i++) {
      expect(rec.begin(1, 2, 0, 0).ok).toBe(true);
      rec.end();
    }
    expect(limitOf(rec.begin(1, 2, 0, 0))).toBe("strokes");
    rec.end();
    rec.undo();
    expect(rec.begin(1, 2, 0, 0).ok).toBe(true);
  });

  it("refuses extend at 2000 points, keeps the stroke open, and keeps refusing until end()", () => {
    rec.begin(1, 2, 0, 0);
    for (let i = 1; i < LIMITS.maxPointsPerStroke; i++) {
      expect(rec.extend(i % 2 === 0 ? 0 : 319, 0).ok).toBe(true);
    }
    expect(limitOf(rec.extend(319, 5))).toBe("points");
    expect(rec.open).toBe(true);
    expect(limitOf(rec.extend(0, 5))).toBe("points");
    rec.end();
    expect(rec.open).toBe(false);
  });

  it("refuses begin and extend with limit 'size' once one more point would pass 131072 bytes, and undo makes room", () => {
    rec.begin(1, 2, 0, 0);
    let hit: LimitHit | null = null;
    for (let i = 0; i < 100000 && hit === null; i++) {
      const r = rec.extend(i % 2 === 0 ? 0 : 319, 0);
      if (!r.ok) {
        hit = r.limit;
        break;
      }
      if (i % 1999 === 1998) {
        rec.end();
        rec.begin(1, 2, i % 2 === 0 ? 0 : 319, 0);
      }
    }
    expect(hit).toBe("size");
    expect(rec.bytes).toBeLessThanOrEqual(LIMITS.maxBytes);
    expect(rec.strokes.length).toBeLessThan(LIMITS.maxStrokes);

    rec.end();
    expect(limitOf(rec.begin(1, 2, 0, 0))).toBe("size");
    rec.end();
    expect(rec.undo()).toBe(true);
    expect(rec.begin(1, 2, 0, 0).ok).toBe(true);
  });

  it("exposes bytes equal to drawingByteSize after every action", () => {
    const check = () => expect(rec.bytes).toBe(drawingByteSize(rec.strokes));
    check();
    rec.begin(1, 2, 3, 4);
    check();
    rec.extend(10, 10);
    check();
    rec.end();
    check();
    rec.begin(15, 5, 319, 239);
    rec.extend(0, 0);
    check();
    rec.undo();
    check();
    rec.clear();
    check();
  });
});
