import { z } from "zod";
import { drawingSchema } from "../drawing";
import { cosmeticIdSchema, dateSchema, themeIdSchema, timestampSchema } from "../ids";
import { uuidSchema } from "./common";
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

export type AdminWhoami = z.infer<typeof adminWhoamiSchema>;
export type SeedCampaignInput = z.infer<typeof seedCampaignInputSchema>;
export type ReportQueue = z.infer<typeof reportQueueSchema>;
