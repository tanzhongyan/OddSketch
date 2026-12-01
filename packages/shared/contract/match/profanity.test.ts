import { describe, expect, it } from "vitest";
import { filterText } from "./profanity";

describe("filterText", () => {
  it("masks listed words and simple leetspeak with same-length asterisks", () => {
    expect(filterText("what the fuck")).toBe("what the ****");
    expect(filterText("SH1T happens")).toBe("**** happens");
  });

  it("leaves clean words, words that merely contain a listed word, and answer labels alone", () => {
    expect(filterText("a classic cat, a bass, a hat")).toBe("a classic cat, a bass, a hat");
    expect(filterText("is it a snail?")).toBe("is it a snail?");
  });
});
