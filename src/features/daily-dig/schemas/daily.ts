import {
  dailyDistributionInputSchema,
  dailyDistributionSchema,
  dailyHistoryInputSchema,
  dailyHistorySchema,
  dailyResultSchema,
  dailySubmitInputSchema,
  dailySummaryInputSchema,
  dailySummarySchema,
  dailyTodaySchema,
  dateSchema,
  labelSchema,
  layerIdSchema,
  roundSchema,
  themeIdSchema,
  tierSchema,
} from "@repo/shared/contract";
import { z } from "zod";

export {
  dailyDistributionInputSchema as distributionInputSchema,
  dailyDistributionSchema as distributionSchema,
  dailyHistoryInputSchema as historyInputSchema,
  dailyHistorySchema as historySchema,
  dailyResultSchema as resultSchema,
  dailySubmitInputSchema as submitInputSchema,
  dailySummaryInputSchema as summaryInputSchema,
  dailySummarySchema as summarySchema,
  dailyTodaySchema as todaySchema,
  dateSchema,
  labelSchema,
  layerIdSchema,
  roundSchema,
  tierSchema,
};

export const failRatesInputSchema = z
  .strictObject({
    from: dateSchema,
    to: dateSchema,
  })
  .refine((r) => r.from <= r.to, {
    message: "from must be on or before to",
    path: ["to"],
  });

export const failRatesSchema = z.array(
  z.strictObject({
    themeId: themeIdSchema,
    rounds: z.number().int().min(0),
    failRounds: z.number().int().min(0),
    nullLabelRounds: z.number().int().min(0),
    classes: z.array(
      z.strictObject({
        label: labelSchema,
        rounds: z.number().int().min(0),
        confirmedRounds: z.number().int().min(0),
      }),
    ),
  }),
);

export type DateSchema = z.infer<typeof dateSchema>;
export type LabelSchema = z.infer<typeof labelSchema>;
export type SubmitInput = z.infer<typeof dailySubmitInputSchema>;
export type Result = z.infer<typeof dailyResultSchema>;
export type Today = z.infer<typeof dailyTodaySchema>;
export type DistributionInput = z.infer<typeof dailyDistributionInputSchema>;
export type Distribution = z.infer<typeof dailyDistributionSchema>;
export type SummaryInput = z.infer<typeof dailySummaryInputSchema>;
export type Summary = z.infer<typeof dailySummarySchema>;
export type HistoryInput = z.infer<typeof dailyHistoryInputSchema>;
export type HistoryItem = z.infer<typeof dailyHistorySchema>[number];
export type HistorySchema = z.infer<typeof dailyHistorySchema>;
export type FailRatesInput = z.infer<typeof failRatesInputSchema>;
export type ThemeFailRate = z.infer<typeof failRatesSchema>[number];
