import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  changeThemeWithFade,
  fromNextTheme,
  type ThemeChoice,
  themeChoices,
  toNextTheme,
} from "./theme-choice";

function stubBrowser({
  hasViewTransition,
  reduceMotion,
}: {
  hasViewTransition: boolean;
  reduceMotion: boolean;
}) {
  const startViewTransition = vi.fn((callback: () => void) => callback());
  vi.stubGlobal("document", hasViewTransition ? { startViewTransition } : {});
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({
      matches: reduceMotion && query === "(prefers-reduced-motion: reduce)",
    }),
  });
  return startViewTransition;
}

describe("theme fade", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("wraps the change in startViewTransition when motion is allowed", () => {
    const startViewTransition = stubBrowser({ hasViewTransition: true, reduceMotion: false });
    const change = vi.fn();
    changeThemeWithFade(change);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("switches at once under reduced motion", () => {
    const startViewTransition = stubBrowser({ hasViewTransition: true, reduceMotion: true });
    const change = vi.fn();
    changeThemeWithFade(change);
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("switches at once when the View Transitions API is missing", () => {
    stubBrowser({ hasViewTransition: false, reduceMotion: false });
    const change = vi.fn();
    changeThemeWithFade(change);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("runs the theme change inside the view transition callback", () => {
    const callbacks: Array<() => void> = [];
    vi.stubGlobal("document", {
      startViewTransition: (callback: () => void) => callbacks.push(callback),
    });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const change = vi.fn();
    changeThemeWithFade(change);
    expect(change).not.toHaveBeenCalled();
    callbacks[0]?.();
    expect(change).toHaveBeenCalledTimes(1);
  });
});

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
