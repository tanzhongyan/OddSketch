import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fromNextTheme, type ThemeChoice, themeChoices, toNextTheme } from "./theme-choice";

describe("theme choice", () => {
  it("maps Auto to the next-themes system value", () => {
    expect(toNextTheme("auto")).toBe("system");
    expect(toNextTheme("light")).toBe("light");
    expect(toNextTheme("dark")).toBe("dark");
  });

  it("maps system and a missing value back to Auto", () => {
    expect(fromNextTheme("system")).toBe("auto");
    expect(fromNextTheme(undefined)).toBe("auto");
  });

  it("round-trips every choice", () => {
    fc.assert(
      fc.property(fc.constantFrom<ThemeChoice>(...themeChoices), (choice) => {
        expect(fromNextTheme(toNextTheme(choice))).toBe(choice);
      }),
    );
  });

  it("turns any unknown stored value into Auto", () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => s !== "light" && s !== "dark"),
        (value) => {
          expect(fromNextTheme(value)).toBe("auto");
        },
      ),
    );
  });
});
