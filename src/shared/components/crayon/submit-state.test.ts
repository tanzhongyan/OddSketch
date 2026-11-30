import { CONFIRM_CONFIDENCE_MIN } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { guessText, submitState } from "./submit-state";

const guesses = fc.option(
  fc.record({
    label: fc.string(),
    confidence: fc.oneof(
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.constant(CONFIRM_CONFIDENCE_MIN),
      fc.double(),
    ),
  }),
);

describe("submitState", () => {
  it("is empty on an empty canvas, whatever the guess", () => {
    expect(submitState({ canvasEmpty: true, guess: { label: "pizza", confidence: 0.9 } })).toEqual({
      kind: "empty",
    });
    expect(submitState({ canvasEmpty: true, guess: null })).toEqual({ kind: "empty" });
  });

  it("is low with strokes and no guess or a guess below the minimum", () => {
    expect(submitState({ canvasEmpty: false, guess: null })).toEqual({ kind: "low" });
    expect(
      submitState({
        canvasEmpty: false,
        guess: { label: "pizza", confidence: CONFIRM_CONFIDENCE_MIN - 0.01 },
      }),
    ).toEqual({ kind: "low" });
  });

  it("is ready at the minimum and carries the exact guess", () => {
    const guess = { label: "hot_dog", confidence: CONFIRM_CONFIDENCE_MIN };
    const state = submitState({ canvasEmpty: false, guess });
    expect(state).toEqual({ kind: "ready", guess });
    expect(state.kind === "ready" && state.guess).toBe(guess);
  });

  it("is ready exactly when the canvas has strokes and the confidence reaches the minimum (P4)", () => {
    fc.assert(
      fc.property(fc.boolean(), guesses, (canvasEmpty, guess) => {
        const state = submitState({ canvasEmpty, guess });
        const ready = !canvasEmpty && guess !== null && guess.confidence >= CONFIRM_CONFIDENCE_MIN;
        expect(state.kind === "ready").toBe(ready);
        if (state.kind === "ready") expect(state.guess.label).toBe(guess?.label);
        if (canvasEmpty) expect(state.kind).toBe("empty");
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
