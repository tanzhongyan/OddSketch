import { z } from "zod";
import { drawingSchema } from "~/features/canvas-engine";
import { isValidDateString } from "../schedule";

export const stratumIdSchema = z.enum([
  "lawn",
  "topsoil",
  "grave-row",
  "catacombs",
  "fossil",
  "core",
  "fog",
]);

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format")
  .refine(isValidDateString, "Invalid calendar date");

export const labelSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid label");

export const submitInputSchema = z.object({
  date: dateSchema,
  drawing: drawingSchema,
  label: labelSchema.nullable(),
  confidence: z.number().min(0).max(1),
});

export const resultSchema = z.object({
  date: dateSchema,
  dayNumber: z.number().int().min(1),
  valid: z.boolean(),
  label: labelSchema.nullable(),
  depth: z.number().int().min(0).max(1000),
  stratum: stratumIdSchema,
  sharePercent: z.number().min(0).max(100),
  streak: z.number().int().min(0),
  points: z.object({
    depth: z.number().int().min(0),
    streakBonus: z.number().int().min(0),
  }),
});

export const todaySchema = z.object({
  date: dateSchema,
  dayNumber: z.number().int().min(1),
  themeId: z.string(),
  prompt: z.string(),
  classes: z.array(z.string()),
  challenge: z.boolean(),
  nextPromptAt: z.date(),
  played: resultSchema.nullable(),
});

export const distributionInputSchema = z.object({
  date: dateSchema,
});

export const distributionSchema = z.object({
  date: dateSchema,
  total: z.number().int().min(0),
  top: z.array(
    z.object({
      label: labelSchema,
      count: z.number().int().min(0),
    }),
  ),
  other: z.number().int().min(0),
});

export const historyInputSchema = z.object({
  limit: z.number().int().min(1).max(100).optional(),
});

export const historySchema = z.array(
  z.object({
    date: dateSchema,
    label: labelSchema.nullable(),
    depth: z.number().int().min(0).max(1000),
    stratum: stratumIdSchema,
  }),
);

export const labelRarityInputSchema = z.object({
  labels: z.array(labelSchema).min(1).max(8),
});

export const labelRaritySchema = z.record(labelSchema, z.number().nullable());

export type DateSchema = z.infer<typeof dateSchema>;
export type LabelSchema = z.infer<typeof labelSchema>;
export type StratumIdSchema = z.infer<typeof stratumIdSchema>;
export type SubmitInput = z.infer<typeof submitInputSchema>;
export type SubmitInputSchema = SubmitInput;
export type Result = z.infer<typeof resultSchema>;
export type ResultSchema = Result;
export type Today = z.infer<typeof todaySchema>;
export type TodaySchema = Today;
export type DistributionInput = z.infer<typeof distributionInputSchema>;
export type DistributionInputSchema = DistributionInput;
export type Distribution = z.infer<typeof distributionSchema>;
export type DistributionSchema = Distribution;
export type HistoryInput = z.infer<typeof historyInputSchema>;
export type HistoryInputSchema = HistoryInput;
export type HistoryItem = z.infer<typeof historySchema>[number];
export type HistorySchema = z.infer<typeof historySchema>;
export type LabelRarityInput = z.infer<typeof labelRarityInputSchema>;
export type LabelRarityInputSchema = LabelRarityInput;
export type LabelRarity = z.infer<typeof labelRaritySchema>;
export type LabelRaritySchema = LabelRarity;
