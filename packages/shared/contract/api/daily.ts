import { z } from "zod";
import { drawingSchema } from "../drawing";
import { cosmeticIdSchema, dateSchema, labelSchema, themeIdSchema, timestampSchema } from "../ids";
import { powerUpIdSchema } from "../power-ups";

/** Rounds in one ranked run. */
export const ROUNDS_PER_RUN = 7;

/** 1 Crumb, 2 Pebble, 3 Nugget, 4 Crystal, 5 Relic, 6 Moonstone. The server stores and returns the number. */
export const tierSchema = z.number().int().min(1).max(6);

/** Ids of the nine layers of the daily-dig layer table, shallowest first. */
export const LAYER_IDS = [
  "sunny-lawn",
  "wormy-soil",
  "root-tangle",
  "junk-drawer",
  "clay-cellar",
  "bone-attic",
  "gem-pocket",
  "gold-vein",
  "candy-core",
] as const;
export const layerIdSchema = z.enum(LAYER_IDS);

/** Round number in a ranked run, 1 to 7. */
export const roundSchema = z.number().int().min(1).max(ROUNDS_PER_RUN);
const metresSchema = z.number().int().min(0);

/** How a round ends: a counted answer, no answer in time, or an answer outside the theme. */
export const roundOutcomeSchema = z.enum(["confirmed", "timed_out", "off_theme"]);

export const dailyResultSchema = z.strictObject({
  date: dateSchema,
  dayNumber: z.number().int().min(1),
  round: roundSchema,
  valid: z.boolean(),
  outcome: roundOutcomeSchema,
  label: labelSchema.nullable(),
  tier: tierSchema.nullable(),
  metres: metresSchema,
  totalMetres: metresSchema,
  layer: layerIdSchema,
  streak: z.number().int().min(0),
  points: z.strictObject({
    depth: z.number().int().min(0),
    streakBonus: z.number().int().min(0),
  }),
});

export const dailyThemeSchema = z.strictObject({
  round: roundSchema,
  themeId: themeIdSchema,
  prompt: z.string().min(1),
  classes: z.array(labelSchema).min(1),
});

export const dailyTodaySchema = z.strictObject({
  date: dateSchema,
  dayNumber: z.number().int().min(1),
  themes: z.array(dailyThemeSchema).length(ROUNDS_PER_RUN),
  challenge: z.boolean(),
  /** The next 00:00 UTC. */
  nextPromptAt: timestampSchema,
  /** Stored results of the signed-in player for the date, in round order. Empty before round 1. */
  rounds: z.array(dailyResultSchema).max(ROUNDS_PER_RUN),
});

export const dailySubmitInputSchema = z.strictObject({
  date: dateSchema,
  round: roundSchema,
  drawing: drawingSchema,
  /** The label the player buried. Null when the round timed out or was skipped. */
  label: labelSchema.nullable(),
  confidence: z.number().min(0).max(1),
});

export const dailyDistributionInputSchema = z.strictObject({
  date: dateSchema,
  round: roundSchema,
});
const shareSchema = z.strictObject({
  count: z.number().int().min(0),
  percent: z.number().min(0).max(100),
});
export const dailyDistributionSchema = z.strictObject({
  date: dateSchema,
  round: roundSchema,
  themeId: themeIdSchema,
  total: z.number().int().min(0),
  top: z.array(shareSchema.extend({ label: labelSchema })).max(10),
  other: shareSchema,
});

/** A submit answer carries the round's distribution so the result screen needs no second request. */
export const dailySubmitOutputSchema = dailyResultSchema.extend({
  distribution: dailyDistributionSchema.optional(),
});

export const dailySummaryInputSchema = z.strictObject({ date: dateSchema });
export const dailySummarySchema = z.strictObject({
  date: dateSchema,
  dayNumber: z.number().int().min(1),
  rounds: z
    .array(
      z.strictObject({
        round: roundSchema,
        drawing: drawingSchema.nullable(),
        label: labelSchema.nullable(),
        tier: tierSchema.nullable(),
        metres: metresSchema,
        /** The power-up used in this round, if any. */
        powerUp: powerUpIdSchema.nullable(),
        /** The artist's frame when the round was entered; null or absent means Doodle Box. */
        frame: cosmeticIdSchema.nullish(),
        /** The pen the round was drawn with; null or absent means Plain Crayon. */
        pen: cosmeticIdSchema.nullish(),
      }),
    )
    .max(ROUNDS_PER_RUN),
  totalMetres: metresSchema,
  layer: layerIdSchema,
  streak: z.number().int().min(0),
  /** True when any round of the run used a power-up: the run shows "Dug with help". */
  assisted: z.boolean(),
  /** Share of players with less depth that day, 0 to 100, or null when fewer than 10 players ran. */
  beatPercent: z.number().min(0).max(100).nullable(),
});

export const dailyHistoryInputSchema = z.strictObject({
  limit: z.number().int().min(1).max(100).default(30),
});
export const dailyHistorySchema = z.array(
  z.strictObject({
    date: dateSchema,
    totalMetres: metresSchema,
    layer: layerIdSchema,
    roundsPlayed: z.number().int().min(0).max(ROUNDS_PER_RUN),
    assisted: z.boolean(),
  }),
);

export type DailyResult = z.infer<typeof dailyResultSchema>;
export type DailyToday = z.infer<typeof dailyTodaySchema>;
export type DailySubmitInput = z.infer<typeof dailySubmitInputSchema>;
export type DailyDistribution = z.infer<typeof dailyDistributionSchema>;
export type DailySummary = z.infer<typeof dailySummarySchema>;
export type DailyHistory = z.infer<typeof dailyHistorySchema>;
