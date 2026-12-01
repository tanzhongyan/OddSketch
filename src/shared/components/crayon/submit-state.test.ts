import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { guessText, submitState } from "./submit-state";

const guessArb = fc.record({
  label: fc.string(),
  confidence: fc.oneof(fc.double({ min: 0, max: 1, noNaN: true }), fc.double()),
});

describe("submitState", () => {
  it("is empty on an empty canvas, whatever the guess", () => {
    expect(submitState({ canvasEmpty: true, guess: { label: "pizza", confidence: 0.9 } })).toEqual({
      kind: "empty",
    });
    expect(submitState({ canvasEmpty: true, guess: null })).toEqual({ kind: "empty" });
  });

  it("is pending with strokes and no guess yet", () => {
    expect(submitState({ canvasEmpty: false, guess: null })).toEqual({ kind: "pending" });
  });

  it("is ready for a tiny confidence and carries the exact guess", () => {
    const guess = { label: "hot_dog", confidence: 0.001 };
    const state = submitState({ canvasEmpty: false, guess });
    expect(state).toEqual({ kind: "ready", guess });
    expect(state.kind === "ready" && state.guess).toBe(guess);
  });

  it("is total and follows the table for every input (P9)", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.option(guessArb), (canvasEmpty, guess) => {
        const state = submitState({ canvasEmpty, guess });
        const expected = canvasEmpty ? "empty" : guess === null ? "pending" : "ready";
        expect(state.kind).toBe(expected);
        if (state.kind === "ready") expect(state.guess).toBe(guess);
      }),
    );
  });

  it("never reads the confidence (P9)", () => {
    fc.assert(
      fc.property(fc.boolean(), guessArb, fc.double(), (canvasEmpty, guess, other) => {
        const a = submitState({ canvasEmpty, guess });
        const b = submitState({ canvasEmpty, guess: { ...guess, confidence: other } });
        expect(b.kind).toBe(a.kind);
      }),
    );
  });
});

describe("guessText", () => {
  it("turns underscores into spaces", () => {
    expect(guessText("hot_dog")).toBe("hot dog");
    expect(guessText("the_great_wall_of_china")).toBe("the great wall of china");
    expect(guessText("pizza")).toBe("pizza");
  });
});
