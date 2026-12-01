import { z } from "zod";
import { drawingSchema } from "../drawing";
import { cosmeticIdSchema, dateSchema, themeIdSchema, timestampSchema, userIdSchema } from "../ids";
import { uuidSchema } from "./common";
import { ROUNDS_PER_RUN } from "./daily";
import {
  MAX_SLOTS,
  referenceImageUploadSchema,
  requestDescriptionSchema,
  requestStatusSchema,
} from "./requests";

/** The gate probe. A caller who is not an admin at AAL2 gets NOT_FOUND, the same as an unknown route. */
export const ADMIN_ROLES = ["staff", "super_admin"] as const;
export const adminWhoamiSchema = z.strictObject({ role: z.enum(ADMIN_ROLES) });

export const adminAdInputSchema = z.strictObject({ adId: uuidSchema });

export const advanceCampaignInputSchema = z.strictObject({
  campaignId: uuidSchema,
  expectedStatus: requestStatusSchema.optional(),
});
export const advanceCampaignOutputSchema = z.strictObject({
  campaignId: uuidSchema,
  status: requestStatusSchema,
});

export const seedCampaignInputSchema = z
  .strictObject({
    description: requestDescriptionSchema,
    /** Null for a team-made Request. Then `link` must be null. */
    requesterName: z.string().trim().min(1).max(60).nullable(),
    link: z.url({ protocol: /^https$/ }).nullable(),
    rewardCosmeticId: cosmeticIdSchema,
    referenceImage: referenceImageUploadSchema.nullable(),
    startsAt: timestampSchema,
    endsAt: timestampSchema,
    votingEndsAt: timestampSchema,
    slots: z.number().int().min(1).max(MAX_SLOTS),
  })
  .refine((data) => data.requesterName !== null || data.link === null, {
    message: "A Request with no requester name has no link",
    path: ["link"],
  })
  .refine((data) => Date.parse(data.endsAt) > Date.parse(data.startsAt), {
    message: "endsAt must be after startsAt",
    path: ["endsAt"],
  })
  .refine((data) => Date.parse(data.votingEndsAt) > Date.parse(data.endsAt), {
    message: "votingEndsAt must be after endsAt",
    path: ["votingEndsAt"],
  });
export const seedCampaignOutputSchema = z.strictObject({ campaignId: uuidSchema });

export const reportQueueSchema = z.array(
  z.strictObject({
    adId: uuidSchema,
    reports: z.number().int().min(0),
    state: z.enum(["pending", "approved", "rejected", "hidden"]),
    strokes: drawingSchema,
  }),
);

export const themeFailRatesInputSchema = z.strictObject({ from: dateSchema, to: dateSchema });
export const themeFailRatesSchema = z.array(
  z.strictObject({
    themeId: themeIdSchema,
    rounds: z.number().int().min(0),
    failRate: z.number().min(0).max(1),
  }),
);

/** Widest schedule view: 30 days back to 90 days ahead. */
export const SCHEDULE_RANGE_MAX_DAYS = 121;
const DAY_MS = 86_400_000;

export const adminScheduleInputSchema = z
  .strictObject({ from: dateSchema, to: dateSchema })
  .refine((range) => range.to >= range.from, {
    message: "The end date is before the start date",
    path: ["to"],
  })
  .refine(
    (range) => (Date.parse(range.to) - Date.parse(range.from)) / DAY_MS < SCHEDULE_RANGE_MAX_DAYS,
    { message: `At most ${SCHEDULE_RANGE_MAX_DAYS} days`, path: ["to"] },
  );

const dayThemesSchema = z
  .array(themeIdSchema)
  .length(ROUNDS_PER_RUN)
  .refine((ids) => new Set(ids).size === ids.length, { message: "Themes must differ" });

/** One date of the Daily schedule as the console shows it. */
export const scheduleDaySchema = z.strictObject({
  date: dateSchema,
  /** The 7 themes in round order. */
  themeIds: dayThemesSchema,
  source: z.enum(["rotation", "override"]),
  /** True once any round of the date is stored; such a date cannot be overridden. */
  played: z.boolean(),
  /** Who set the override and when, from the audit log. Absent for the rotation. */
  override: z.strictObject({ by: userIdSchema, at: timestampSchema }).optional(),
});
export const adminScheduleOutputSchema = z.array(scheduleDaySchema);

export const adminDailyOverrideInputSchema = z.strictObject({
  date: dateSchema,
  themeIds: dayThemesSchema,
});
export const adminDailyClearOverrideInputSchema = z.strictObject({ date: dateSchema });

export type ScheduleDay = z.infer<typeof scheduleDaySchema>;
export type AdminWhoami = z.infer<typeof adminWhoamiSchema>;
export type SeedCampaignInput = z.infer<typeof seedCampaignInputSchema>;
export type ReportQueue = z.infer<typeof reportQueueSchema>;
