import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  CATEGORY_POOL_MAX,
  defaultSettings,
  roomCodeSchema,
  roomSettingsSchema,
  SETTING_LIMITS,
} from "./index";

const POOL = ["spk-witch", "spk-storm"];

describe("roomSettingsSchema", () => {
  it("fills every omitted field but the pool with its default", () => {
    expect(roomSettingsSchema.parse({ categoryPool: POOL })).toEqual({
      visibility: "public",
      maxPlayers: 8,
      startingLives: 2,
      maxLives: 3,
      fuseSeconds: 30,
      fuseShrinkSeconds: 1,
      healPoints: 300,
      maxPoints: null,
      categoryPool: POOL,
      chatEnabled: true,
    });
    expect(defaultSettings(POOL)).toEqual(roomSettingsSchema.parse({ categoryPool: POOL }));
  });

  it.each([
    { fuseSeconds: 7 },
    { fuseSeconds: 61 },
    { fuseShrinkSeconds: 4 },
    { startingLives: 0 },
    { maxLives: 6 },
    { healPoints: 99 },
    { healPoints: 1001 },
    { maxPoints: 499 },
    { maxPoints: 5001 },
    { maxPlayers: 1 },
    { maxPlayers: 9 },
    { visibility: "hidden" },
    { startingLives: 4, maxLives: 3 },
    { categoryPool: [] },
    { categoryPool: ["a", "a"] },
    { categoryPool: Array.from({ length: CATEGORY_POOL_MAX + 1 }, (_, i) => `t${i}`) },
    { chatEnabled: "yes" },
    { fuseSeconds: 15.5 },
  ])("rejects %j", (bad) => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(POOL), ...bad }).success).toBe(false);
  });

  it.each([{ healPoints: null }, { maxPoints: null }, { startingLives: 5, maxLives: 5 }])(
    "accepts %j",
    (edge) => {
      expect(roomSettingsSchema.safeParse({ ...defaultSettings(POOL), ...edge }).success).toBe(
        true,
      );
    },
  );

  it("rejects extra keys, null, arrays and strings", () => {
    expect(roomSettingsSchema.safeParse({ ...defaultSettings(POOL), extra: 1 }).success).toBe(
      false,
    );
    for (const value of [null, [], "settings"]) {
      expect(roomSettingsSchema.safeParse(value).success).toBe(false);
    }
  });

  it("survives a JSON round trip for any valid settings", () => {
    const settings = fc
      .record({
        startingLives: fc.integer({ min: 1, max: 5 }),
        extraLives: fc.integer({ min: 0, max: 4 }),
        fuseSeconds: fc.integer({ min: 8, max: 60 }),
        fuseShrinkSeconds: fc.integer({ min: 0, max: 3 }),
        healPoints: fc.option(fc.integer({ min: 100, max: 1000 })),
        maxPoints: fc.option(fc.integer({ min: 500, max: 5000 })),
        maxPlayers: fc.integer({ min: 2, max: 8 }),
        chatEnabled: fc.boolean(),
        visibility: fc.constantFrom("public", "private"),
        categoryPool: fc.uniqueArray(fc.string({ minLength: 1, maxLength: 12 }), {
          minLength: 1,
          maxLength: 8,
        }),
      })
      .map(({ extraLives, ...rest }) => ({
        ...rest,
        maxLives: Math.min(5, rest.startingLives + extraLives),
      }));
    fc.assert(
      fc.property(settings, (value) => {
        const parsed = roomSettingsSchema.parse(value);
        expect(roomSettingsSchema.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
      }),
    );
  });
});

describe("roomSettingsSchema edges", () => {
  const base = { ...defaultSettings(POOL), startingLives: 1, maxLives: 5 };
  it.each([
    ["startingLives", 1, 5],
    ["maxLives", 1, 5],
    ["fuseSeconds", 8, 60],
    ["fuseShrinkSeconds", 0, 3],
    ["healPoints", 100, 1000],
    ["maxPoints", 500, 5000],
    ["maxPlayers", 2, 8],
  ] as const)("%s accepts %i and %i and nothing past them", (key, min, max) => {
    const at = (value: number) => {
      const settings = { ...base, [key]: value };
      if (key === "startingLives") settings.maxLives = Math.max(value, 1);
      return roomSettingsSchema.safeParse(settings).success;
    };
    expect(at(min)).toBe(true);
    expect(at(max)).toBe(true);
    expect(at(min - 1)).toBe(false);
    expect(at(max + 1)).toBe(false);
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
      const base = { ...defaultSettings(POOL), startingLives: 1, maxLives: 5, [key]: min };
      const at = (value: number) => roomSettingsSchema.safeParse({ ...base, [key]: value }).success;
      expect(at(min), `${key} min`).toBe(true);
      expect(at(min - 1), `${key} min-1`).toBe(false);
      expect(at(max), `${key} max`).toBe(true);
      expect(at(max + 1), `${key} max+1`).toBe(false);
    }
  });
});
