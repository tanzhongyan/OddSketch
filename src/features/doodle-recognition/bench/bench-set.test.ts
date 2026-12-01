import { MODEL_LABELS } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { type BenchEntry, parseBenchSet, serialiseBenchSet } from "./bench-set";

const cat: BenchEntry = {
  label: "cat",
  strokes: [
    {
      color: 1,
      size: 2,
      points: [
        [10, 10, 0],
        [40, 30, 16],
      ],
    },
  ],
};
const house: BenchEntry = {
  label: "house",
  strokes: [{ color: 4, size: 5, points: [[100, 100, 0]] }],
};

describe("parseBenchSet", () => {
  it("reads back what serialiseBenchSet writes", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            label: fc.constantFrom(...MODEL_LABELS),
            strokes: fc.nat().map((seed) => makeFakeDrawing(seed)),
          }),
        ),
        (entries) => {
          expect(parseBenchSet(serialiseBenchSet(entries))).toEqual({ ok: true, entries });
        },
      ),
    );
  });

  it("accepts an empty set", () => {
    expect(parseBenchSet("[]")).toEqual({ ok: true, entries: [] });
  });

  it("names the first entry with an unknown label", () => {
    const text = JSON.stringify([
      cat,
      { ...house, label: "gargoyle" },
      { ...cat, label: "wraith" },
    ]);
    const result = parseBenchSet(text);
    expect(result).toMatchObject({ ok: false, index: 1 });
    expect(!result.ok && result.error).toContain('"gargoyle"');
  });

  it.each([
    [
      "a point off the canvas",
      { label: "cat", strokes: [{ color: 1, size: 2, points: [[320, 0, 0]] }] },
    ],
    ["a bad pen size", { label: "cat", strokes: [{ color: 1, size: 3, points: [[1, 1, 0]] }] }],
    ["an empty stroke", { label: "cat", strokes: [{ color: 1, size: 2, points: [] }] }],
    [
      "time going back",
      {
        label: "cat",
        strokes: [
          {
            color: 1,
            size: 2,
            points: [
              [1, 1, 9],
              [2, 2, 3],
            ],
          },
        ],
      },
    ],
    ["no strokes field", { label: "cat" }],
    ["an extra field", { ...cat, note: "hi" }],
  ])("rejects an entry with %s", (_, bad) => {
    expect(parseBenchSet(JSON.stringify([house, bad]))).toMatchObject({ ok: false, index: 1 });
  });

  it.each([
    ["not JSON", "{"],
    ["not a list", '{"label":"cat"}'],
  ])("rejects a file that is %s", (_, text) => {
    expect(parseBenchSet(text)).toMatchObject({ ok: false });
  });
});
