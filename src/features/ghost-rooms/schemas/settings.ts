import { z } from "zod";

export type RoomCode = string; // /^[A-Z]{4}$/
export type UserId = string; // Supabase user id
export type ThemeId = string;
export type Label = string; // raw DoodleNet class label, e.g. "hot_dog"

export const roomCodeSchema = z.string().regex(/^[A-Z]{4}$/);

const range = {
  startFuseS: [8, 30],
  fuseShrinkS: [0, 3],
  lives: [1, 5],
  regainLifeAt: [100, 1000],
  maxPoints: [500, 5000],
  maxPlayers: [2, 8],
} as const;

/** Numeric ranges of R1.2, for the frontend form. */
export const SETTING_LIMITS = {
  startFuseS: { min: range.startFuseS[0], max: range.startFuseS[1] },
  fuseShrinkS: { min: range.fuseShrinkS[0], max: range.fuseShrinkS[1] },
  lives: { min: range.lives[0], max: range.lives[1] },
  regainLifeAt: { min: range.regainLifeAt[0], max: range.regainLifeAt[1] },
  maxPoints: { min: range.maxPoints[0], max: range.maxPoints[1] },
  maxPlayers: { min: range.maxPlayers[0], max: range.maxPlayers[1] },
} as const;

const int = (key: keyof typeof range) => z.number().int().min(range[key][0]).max(range[key][1]);

export const roomSettingsSchema = z.strictObject({
  category: z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("fixed"), themeId: z.string().min(1) }),
    z.strictObject({ mode: z.literal("rotating") }),
  ]),
  startFuseS: int("startFuseS"),
  fuseShrinkS: int("fuseShrinkS"),
  lives: int("lives"),
  regainLifeAt: int("regainLifeAt").nullable(),
  maxPoints: int("maxPoints").nullable(),
  visibility: z.enum(["public", "private"]),
  maxPlayers: int("maxPlayers"),
});

export type RoomSettings = z.infer<typeof roomSettingsSchema>;

export function defaultSettings(): RoomSettings {
  return {
    category: { mode: "rotating" },
    startFuseS: 15,
    fuseShrinkS: 1,
    lives: 2,
    regainLifeAt: 300,
    maxPoints: null,
    visibility: "public",
    maxPlayers: 8,
  };
}
