import type { RoomSettings } from "@repo/shared/contract";
import { THEMES, themeLabels } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import {
  eligibleThemes,
  pickSeed,
  pickTheme,
  poolExhausted,
  type RoomTheme,
  themeForTurn,
  toThemeRef,
} from "./themes";

function fixtureTheme(id: string, classes: string[], prompt = `Prompt for ${id}`): RoomTheme {
  return { id, prompt, classes };
}

describe("themes", () => {
  it("toThemeRef converts Theme to ThemeRef", () => {
    const t = fixtureTheme("t1", ["a", "b", "c", "d", "e"]);
    const ref = toThemeRef(t);
    expect(ref).toEqual({
      id: "t1",
      prompt: "Prompt for t1",
      classes: ["a", "b", "c", "d", "e"],
    });
  });

  it("pickSeed produces an integer from 0 to 2^31 - 1", () => {
    expect(pickSeed(() => 0)).toBe(0);
    expect(pickSeed(() => 0.5)).toBe(1073741824);
    expect(pickSeed(() => 0.9999999999)).toBe(2147483647);
  });

  it("eligibleThemes drops themes under 8 classes at 3 players and keeps them at 2", () => {
    const t7 = fixtureTheme("t7", ["1", "2", "3", "4", "5", "6", "7"]);
    const t8 = fixtureTheme("t8", ["1", "2", "3", "4", "5", "6", "7", "8"]);
    const list = [t7, t8];

    expect(eligibleThemes(list, 3)).toEqual([t8]);
    expect(eligibleThemes(list, 2)).toEqual([t7, t8]);
  });

  it("pickTheme is a pure function of seed and turnNo", () => {
    const t1 = fixtureTheme("t1", ["a", "b", "c", "d", "e", "f", "g", "h"]);
    const t2 = fixtureTheme("t2", ["i", "j", "k", "l", "m", "n", "o", "p"]);
    const eligible = [t1, t2];

    const first = pickTheme({
      seed: 12345,
      turnNo: 1,
      eligible,
      previousId: null,
      tombstones: [],
    });
    for (let i = 0; i < 50; i++) {
      const result = pickTheme({
        seed: 12345,
        turnNo: 1,
        eligible,
        previousId: null,
        tombstones: [],
      });
      expect(result?.id).toBe(first?.id);
    }
  });

  it("never repeats the previous theme when more than one is eligible", () => {
    const t1 = fixtureTheme("t1", ["a", "b", "c", "d", "e", "f", "g", "h"]);
    const t2 = fixtureTheme("t2", ["i", "j", "k", "l", "m", "n", "o", "p"]);
    const eligible = [t1, t2];

    for (let turnNo = 1; turnNo <= 20; turnNo++) {
      const chosen = pickTheme({
        seed: 9999,
        turnNo,
        eligible,
        previousId: "t1",
        tombstones: [],
      });
      expect(chosen?.id).toBe("t2");
    }
  });

  it("skips a theme whose classes are all tombstoned", () => {
    const t1 = fixtureTheme("t1", ["c1", "c2"]);
    const t2 = fixtureTheme("t2", ["c3", "c4"]);
    const eligible = [t1, t2];

    const chosen = pickTheme({
      seed: 42,
      turnNo: 1,
      eligible,
      previousId: null,
      tombstones: ["c1", "c2"],
    });
    expect(chosen?.id).toBe("t2");
  });

  it("returns null when every eligible theme is fully tombstoned", () => {
    const t1 = fixtureTheme("t1", ["c1", "c2"]);
    const t2 = fixtureTheme("t2", ["c3", "c4"]);
    const eligible = [t1, t2];
    const tombstones = ["c1", "c2", "c3", "c4"];

    expect(poolExhausted(eligible, tombstones)).toBe(true);
    const chosen = pickTheme({
      seed: 42,
      turnNo: 1,
      eligible,
      previousId: null,
      tombstones,
    });
    expect(chosen).toBeNull();
  });

  it("a fixed theme is used until exhausted, then themeForTurn draws from the rotating pool", () => {
    const fixed = fixtureTheme("fixed", ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"]);
    const rot = fixtureTheme("rot", ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"]);
    const themes = [fixed, rot];
    const settings: RoomSettings = {
      category: { mode: "fixed", themeId: "fixed" },
      startFuseS: 15,
      fuseShrinkS: 1,
      lives: 2,
      regainLifeAt: null,
      maxPoints: null,
      visibility: "public",
      maxPlayers: 8,
    };

    // Not exhausted yet:
    const active = themeForTurn({
      settings,
      seed: 123,
      turnNo: 1,
      themes,
      playerCount: 3,
      previousId: null,
      tombstones: ["f1", "f2"],
    });
    expect(active?.id).toBe("fixed");

    // Once all fixed classes are tombstoned, it draws from the rotating pool:
    const exhaustedFixed = themeForTurn({
      settings,
      seed: 123,
      turnNo: 2,
      themes,
      playerCount: 3,
      previousId: "fixed",
      tombstones: ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"],
    });
    expect(exhaustedFixed?.id).toBe("rot");
  });

  it("a label tombstoned under one theme counts under another", () => {
    const t1 = fixtureTheme("t1", ["shared", "unique1"]);
    const t2 = fixtureTheme("t2", ["shared", "unique2"]);
    const eligible = [t1, t2];

    // If "shared" and "unique1" are tombstoned, t1 is fully exhausted.
    // t2 still has "unique2".
    const chosen = pickTheme({
      seed: 7,
      turnNo: 1,
      eligible,
      previousId: null,
      tombstones: ["shared", "unique1"],
    });
    expect(chosen?.id).toBe("t2");

    // If "unique2" is also tombstoned, both are exhausted because "shared" counted against both.
    expect(poolExhausted(eligible, ["shared", "unique1", "unique2"])).toBe(true);
  });

  it("the real catalogue keeps spk-storm, spk-witch and spk-trick eligible at 8 players", () => {
    const eligible = eligibleThemes(
      THEMES.map((t) => ({ id: t.id, prompt: t.prompt, classes: themeLabels(t) })),
      8,
    );
    const ids = new Set(eligible.map((t) => t.id));
    expect(ids.has("spk-storm")).toBe(true);
    expect(ids.has("spk-witch")).toBe(true);
    expect(ids.has("spk-trick")).toBe(true);
  });

  it("pickTheme uses no Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    const t1 = fixtureTheme("t1", ["a", "b", "c", "d", "e", "f", "g", "h"]);
    const t2 = fixtureTheme("t2", ["i", "j", "k", "l", "m", "n", "o", "p"]);
    pickTheme({
      seed: 42,
      turnNo: 1,
      eligible: [t1, t2],
      previousId: null,
      tombstones: [],
    });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
