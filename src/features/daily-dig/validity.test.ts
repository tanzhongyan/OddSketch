import { describe, expect, it } from "vitest";
import { answerFromGuesses, isValidAnswer, VALID_CONFIDENCE_MIN } from "./validity";

describe("validity", () => {
  const classes = ["cat", "dog"];

  it("valid at exactly the threshold", () => {
    expect(isValidAnswer({ label: "cat", confidence: VALID_CONFIDENCE_MIN }, classes)).toBe(true);
  });

  it("invalid just under the threshold", () => {
    expect(isValidAnswer({ label: "cat", confidence: VALID_CONFIDENCE_MIN - 0.001 }, classes)).toBe(
      false,
    );
  });

  it("invalid when the label is outside the class list", () => {
    expect(isValidAnswer({ label: "pig", confidence: 0.99 }, classes)).toBe(false);
  });

  it("a missing label is invalid", () => {
    expect(isValidAnswer({ label: null, confidence: 0.99 }, classes)).toBe(false);
  });

  it("label match is exact, not case-folded", () => {
    expect(isValidAnswer({ label: "Cat", confidence: 0.9 }, classes)).toBe(false);
  });

  it("answerFromGuesses takes the first guess", () => {
    expect(
      answerFromGuesses([
        { label: "cat", confidence: 0.7 },
        { label: "dog", confidence: 0.2 },
      ]),
    ).toEqual({ label: "cat", confidence: 0.7 });
  });

  it.each([[[]], [null], [undefined]])("answerFromGuesses(%j) is the empty answer", (g) => {
    expect(answerFromGuesses(g)).toEqual({ label: null, confidence: 0 });
  });
});
