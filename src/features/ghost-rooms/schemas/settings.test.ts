import { describe, expect, it } from "vitest";
import { defaultSettings, roomCodeSchema, roomSettingsSchema, SETTING_LIMITS } from "./settings";

describe("roomSettingsSchema", () => {
  it("accepts the defaults", () => {
    expect(roomSettingsSchema.parse(defaultSettings())).toEqual(defaultSettings());
  });

  it("defaults to rotating, 15 s fuse, 1 s shrink, 2 lives, regain at 300, no max, public, 8 players", () => {
    expect(defaultSettings()).toEqual({
      category: { mode: "rotating" },
      startFuseS: 15,
      fuseShrinkS: 1,
      lives: 2,
      regainLifeAt: 300,
      maxPoints: null,
      visibility: "public",
      maxPlayers: 8,
    });
  });

  it.each([
    { startFuseS: 7 },
    { startFuseS: 31 },
    { fuseShrinkS: 4 },
    { lives: 0 },
    { lives: 6 },
    { regainLifeAt: 99 },
    { regainLifeAt: 1001 },
    { maxPoints: 499 },
    { maxPoints: 5001 },
    { maxPlayers: 1 },
    { maxPlayers: 9 },
    { visibility: "hidden" },
  ])("rejects %j", (bad) => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(), ...bad }).success).toBe(false);
  });

  it.each([
    { startFuseS: 8 },
    { startFuseS: 30 },
    { fuseShrinkS: 0 },
    { fuseShrinkS: 3 },
    { lives: 1 },
    { lives: 5 },
    { regainLifeAt: null },
    { regainLifeAt: 100 },
    { regainLifeAt: 1000 },
    { maxPoints: null },
    { maxPoints: 500 },
    { maxPoints: 5000 },
    { maxPlayers: 2 },
    { maxPlayers: 8 },
  ])("accepts the range edge %j", (edge) => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(), ...edge }).success).toBe(true);
  });

  it("rejects extra keys", () => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(), extra: 1 }).success).toBe(false);
  });
});

describe("roomCodeSchema", () => {
  it("accepts four upper-case letters only", () => {
    expect(roomCodeSchema.safeParse("ABCD").success).toBe(true);
    expect(roomCodeSchema.safeParse("abcd").success).toBe(false);
    expect(roomCodeSchema.safeParse("ABC").success).toBe(false);
  });
});

describe("SETTING_LIMITS", () => {
  it("matches the schema bounds", () => {
    for (const [key, { min, max }] of Object.entries(SETTING_LIMITS)) {
      const base = { ...defaultSettings(), [key]: min };
      expect(roomSettingsSchema.safeParse(base).success, `${key} min`).toBe(true);
      expect(
        roomSettingsSchema.safeParse({ ...base, [key]: min - 1 }).success,
        `${key} min-1`,
      ).toBe(false);
      expect(roomSettingsSchema.safeParse({ ...base, [key]: max }).success, `${key} max`).toBe(
        true,
      );
      expect(
        roomSettingsSchema.safeParse({ ...base, [key]: max + 1 }).success,
        `${key} max+1`,
      ).toBe(false);
    }
  });
});
