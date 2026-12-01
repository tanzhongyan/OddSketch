import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerFromGuesses, isValidAnswer, outcomeOf } from "./validity";

describe("validity", () => {
  const classes = ["cat", "dog"];

  it("a label in the list is valid at any confidence", () => {
    expect(isValidAnswer("cat", classes)).toBe(true);
    expect(outcomeOf("cat", classes)).toBe("confirmed");
  });

  it("a label outside the list is invalid", () => {
    expect(isValidAnswer("pig", classes)).toBe(false);
    expect(outcomeOf("pig", classes)).toBe("off_theme");
  });

  it("a missing label is invalid and timed out", () => {
    expect(isValidAnswer(null, classes)).toBe(false);
    expect(outcomeOf(null, classes)).toBe("timed_out");
  });

  it("label match is exact, not case-folded", () => {
    expect(isValidAnswer("Cat", classes)).toBe(false);
  });

  it("answerFromGuesses takes the first guess, even at a tiny confidence", () => {
    expect(
      answerFromGuesses([
        { label: "cat", confidence: 0.01 },
        { label: "dog", confidence: 0.005 },
      ]),
    ).toEqual({ label: "cat", confidence: 0.01 });
  });

  it.each([[[]], [null], [undefined]])("answerFromGuesses(%j) is the empty answer", (g) => {
    expect(answerFromGuesses(g)).toEqual({ label: null, confidence: 0 });
  });

  it("holds no confidence check", () => {
    const source = readFileSync(new URL("./validity.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/confidence\s*>=/);
  });
});
