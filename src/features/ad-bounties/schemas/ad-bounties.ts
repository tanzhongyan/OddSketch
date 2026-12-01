import { type Drawing, drawingSchema, timestampSchema } from "@repo/shared/contract";
import { z } from "zod";
import type { CampaignStatus } from "../lib/lifecycle";

export const AD_ROUND_MS = 30_000;
export const MAX_AD_DURATION_MS = 35_000;
export const MAX_SLOTS = 12;
export const MAX_SKIP_KEYS = 20;

const skipKeyRegex = /^[0-9a-f-]{36}:[0-9a-f-]{36}$/;

const adStrokesSchema: z.ZodType<Drawing> = (drawingSchema as unknown as z.ZodType<Drawing>)
  .refine((strokes) => strokes.length > 0, {
    message: "A drawing must have at least one stroke",
  })
  .refine(
    (strokes) => {
      const lastStroke = strokes[strokes.length - 1];
      const lastPoint = lastStroke?.points[lastStroke.points.length - 1];
      return lastPoint !== undefined && lastPoint[2] <= MAX_AD_DURATION_MS;
    },
    {
      message: `Drawing duration must be at most ${MAX_AD_DURATION_MS} ms`,
    },
  );

export const submitAdInput = z.strictObject({
  campaignId: z.uuid(),
  strokes: adStrokesSchema,
});

export const reportAdInput = z.strictObject({
  adId: z.uuid(),
});

export const duelInput = z.strictObject({
  campaignId: z.uuid(),
  skip: z.array(z.string().regex(skipKeyRegex)).max(MAX_SKIP_KEYS).optional(),
});

export const castVoteInput = z
  .strictObject({
    campaignId: z.uuid(),
    winnerId: z.uuid(),
    loserId: z.uuid(),
  })
  .refine((data) => data.winnerId !== data.loserId, {
    message: "winnerId and loserId must differ",
    path: ["loserId"],
  });

export const adminAdInput = z.strictObject({
  adId: z.uuid(),
});

export const listAdsInput = z
  .strictObject({
    campaignId: z.uuid().optional(),
  })
  .optional();

const campaignStatusSchema: z.ZodType<CampaignStatus> = z.enum([
  "draft",
  "live",
  "voting",
  "closed",
  "pinned",
]);

export const advanceCampaignInput = z.strictObject({
  campaignId: z.uuid(),
  expectedStatus: campaignStatusSchema.optional(),
});

export const seedCampaignInput = z
  .strictObject({
    brand: z.string().refine((s) => s.trim().length > 0, {
      message: "Brand must not be empty or whitespace-only",
    }),
    brief: z.string().refine((s) => s.trim().length > 0, {
      message: "Brief must not be empty or whitespace-only",
    }),
    link: z.string().refine(
      (value) => {
        if (value !== value.trim()) return false;
        try {
          const url = new URL(value);
          return url.protocol === "https:";
        } catch {
          return false;
        }
      },
      {
        message: "Link must be an absolute https URL with no leading or trailing whitespace",
      },
    ),
    prize: z.string(),
    startsAt: timestampSchema,
    endsAt: timestampSchema,
    votingEndsAt: timestampSchema,
    slots: z.number().int().min(1).max(MAX_SLOTS),
  })
  .refine((data) => Date.parse(data.endsAt) > Date.parse(data.startsAt), {
    message: "endsAt must be after startsAt",
    path: ["endsAt"],
  })
  .refine((data) => Date.parse(data.votingEndsAt) > Date.parse(data.endsAt), {
    message: "votingEndsAt must be after endsAt",
    path: ["votingEndsAt"],
  });

export type SubmitAdInput = z.infer<typeof submitAdInput>;
export type SeedCampaignInput = z.infer<typeof seedCampaignInput>;
