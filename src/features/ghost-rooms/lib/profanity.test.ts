import { describe, expect, it } from "vitest";
import { filterText, PROFANITY_WORDS, prepareChat } from "./profanity";

describe("profanity filter", () => {
  it("filterText masks a listed word in any case", () => {
    expect(filterText("fuck")).toBe("****");
    expect(filterText("FUCK")).toBe("****");
    expect(filterText("fUcK")).toBe("****");
    expect(filterText("SHIT")).toBe("****");
    expect(filterText("bItCh")).toBe("*****");
  });

  it("filterText leaves a clean sentence unchanged", () => {
    const clean = "Hello world! This is a completely clean and friendly sentence.";
    expect(filterText(clean)).toBe(clean);
  });

  it("masks inside a sentence but not inside a longer innocent word", () => {
    // The Scunthorpe case: "Scunthorpe" contains "cunt"
    expect(filterText("Welcome to Scunthorpe!")).toBe("Welcome to Scunthorpe!");
    // Innocent words containing substrings: "classic", "associate" containing "ass"
    expect(filterText("This is a classic masterpiece, associate.")).toBe(
      "This is a classic masterpiece, associate.",
    );
    // Inside a sentence:
    expect(filterText("That was a fucking great guess!")).toBe("That was a ******* great guess!");
    expect(filterText("Hey cunt, what the shit are you doing?")).toBe(
      "Hey ****, what the **** are you doing?",
    );
  });

  it("masks common leetspeak digits", () => {
    expect(filterText("sh1t happens")).toBe("**** happens");
    expect(filterText("what a b1tch")).toBe("what a *****");
    expect(filterText("nice a55")).toBe("nice ***");
    expect(filterText("suck my d1ck")).toBe("suck my ****");
    expect(filterText("c0ck")).toBe("****");
    expect(filterText("you b4st4rd")).toBe("you *******");
    expect(filterText("you 8itch")).toBe("you *****");
  });

  it("word list is under 50 entries", () => {
    expect(PROFANITY_WORDS.length).toBeLessThan(50);
    expect(PROFANITY_WORDS.length).toBeGreaterThan(0);
  });
});

describe("prepareChat", () => {
  it("prepareChat cuts 141 characters to 140 and returns null for whitespace", () => {
    expect(prepareChat("")).toBeNull();
    expect(prepareChat("   ")).toBeNull();
    expect(prepareChat("\t\n  \r\n")).toBeNull();

    const str140 = "a".repeat(140);
    expect(prepareChat(str140)).toBe(str140);

    const str141 = "a".repeat(141);
    const prepared = prepareChat(str141);
    expect(prepared).toHaveLength(140);
    expect(prepared).toBe("a".repeat(140));

    expect(prepareChat("   hello world   ")).toBe("hello world");
  });
});
