import { z } from "zod";
import { themeIdSchema } from "./ids";

/** Ranges and defaults of the host settings. The settings form and the Room object read only these. */
export const SETTING_LIMITS = {
  maxPlayers: { min: 2, max: 8, default: 8 },
  startingLives: { min: 1, max: 5, default: 2 },
  maxLives: { min: 1, max: 5, default: 3 },
  fuseSeconds: { min: 8, max: 60, default: 30 },
  fuseShrinkSeconds: { min: 0, max: 3, default: 1 },
  healPoints: { min: 100, max: 1000, default: 300 },
  maxPoints: { min: 500, max: 5000 },
} as const;

/** Most theme ids in one room's category pool; keeps a `settings` message under its size cap. */
export const CATEGORY_POOL_MAX = 64;

const intIn = (limit: { min: number; max: number }) =>
  z.number().int().min(limit.min).max(limit.max);

export const roomSettingsSchema = z
  .strictObject({
    visibility: z.enum(["public", "private"]).default("public"),
    maxPlayers: intIn(SETTING_LIMITS.maxPlayers).default(SETTING_LIMITS.maxPlayers.default),
    startingLives: intIn(SETTING_LIMITS.startingLives).default(
      SETTING_LIMITS.startingLives.default,
    ),
    maxLives: intIn(SETTING_LIMITS.maxLives).default(SETTING_LIMITS.maxLives.default),
    fuseSeconds: intIn(SETTING_LIMITS.fuseSeconds).default(SETTING_LIMITS.fuseSeconds.default),
    fuseShrinkSeconds: intIn(SETTING_LIMITS.fuseShrinkSeconds).default(
      SETTING_LIMITS.fuseShrinkSeconds.default,
    ),
    /** Null turns healing off. */
    healPoints: intIn(SETTING_LIMITS.healPoints)
      .nullable()
      .default(SETTING_LIMITS.healPoints.default),
    /** Null means no points cap. */
    maxPoints: intIn(SETTING_LIMITS.maxPoints).nullable().default(null),
    /** Theme ids of the prompt data the match deals from, distinct. */
    categoryPool: z
      .array(themeIdSchema)
      .min(1)
      .max(CATEGORY_POOL_MAX)
      .refine((ids) => new Set(ids).size === ids.length, { message: "Duplicate theme id" }),
    chatEnabled: z.boolean().default(true),
  })
  .refine((settings) => settings.maxLives >= settings.startingLives, {
    path: ["maxLives"],
    message: "maxLives is below startingLives",
  });

export type RoomSettings = z.infer<typeof roomSettingsSchema>;

/** Defaults for a new room dealing from `categoryPool`. */
export function defaultSettings(categoryPool: readonly string[]): RoomSettings {
  return roomSettingsSchema.parse({ categoryPool: [...categoryPool] });
}
