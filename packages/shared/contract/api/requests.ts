import { z } from "zod";
import { drawingSchema } from "../drawing";
import { cosmeticIdSchema, timestampSchema } from "../ids";
import { uuidSchema } from "./common";

/** Doodle Request limits (decision S58; ad-bounties 12.1 to 12.4). */
export const REQUEST_DESCRIPTION_MAX_CHARS = 140;
export const REFERENCE_ALT_MAX_CHARS = 140;
export const REFERENCE_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
/** 256 KiB, checked on the decoded bytes. */
export const REFERENCE_IMAGE_MAX_BYTES = 262_144;
export const REFERENCE_IMAGE_MAX_SIDE_PX = 1024;
/** Base64 is 4 characters per 3 bytes. */
export const REFERENCE_IMAGE_MAX_BASE64_CHARS = Math.ceil(REFERENCE_IMAGE_MAX_BYTES / 3) * 4;

/** Fewest counted duels a drawing needs before its rank shows. */
export const VOTE_MIN_DUELS = 10;
/** A voter with this many votes, all on one side, has none of them counted. */
export const ONE_SIDED_MIN_VOTES = 10;
export const PRIZE_PLACES_MAX = 3;
export const REQUEST_ENTRY_POINTS_DEFAULT = 50;
export const REQUEST_ENTRY_POINTS_MAX = 200;
export const REQUEST_PLACE_POINTS_MAX = 500;

/** Entry points for every approved drawing, and a cosmetic with optional points per place 1 to n. */
export const requestPrizesSchema = z
  .strictObject({
    entryPoints: z.number().int().min(0).max(REQUEST_ENTRY_POINTS_MAX),
    places: z
      .array(
        z.strictObject({
          place: z.number().int().min(1).max(PRIZE_PLACES_MAX),
          cosmeticId: cosmeticIdSchema,
          points: z.number().int().min(1).max(REQUEST_PLACE_POINTS_MAX).nullable(),
        }),
      )
      .min(1)
      .max(PRIZE_PLACES_MAX),
  })
  .refine((prizes) => prizes.places.every((entry, index) => entry.place === index + 1), {
    message: "Places run 1 to n in order, with no gaps",
    path: ["places"],
  });

export const MAX_AD_DURATION_MS = 35_000;
export const MAX_SLOTS = 12;
export const MAX_SKIP_KEYS = 20;
const skipKeyRegex = /^[0-9a-f-]{36}:[0-9a-f-]{36}$/;

/** Plain text, one line, no control characters. The server trims before it counts code points. */
export const requestDescriptionSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => [...value].length <= REQUEST_DESCRIPTION_MAX_CHARS, {
    message: `At most ${REQUEST_DESCRIPTION_MAX_CHARS} characters`,
  })
  .refine((value) => !/[\p{Cc}\u2028\u2029]/u.test(value), {
    message: "No control characters or line breaks",
  });

/** What a list or duel returns: a served picture, never bytes. `url` is a path on the app's own domain. */
export const referenceImageSchema = z.strictObject({
  url: z.string().regex(/^\/(?![/\\])[^\s\\]*$/),
  alt: z.string().min(1).max(REFERENCE_ALT_MAX_CHARS),
});

/** What staff send when they create a Request with a picture. */
export const referenceImageUploadSchema = z.strictObject({
  base64: z.string().min(1).max(REFERENCE_IMAGE_MAX_BASE64_CHARS),
  alt: z.string().trim().min(1).max(REFERENCE_ALT_MAX_CHARS),
});

export const REQUEST_STATUSES = ["draft", "live", "voting", "closed", "pinned"] as const;
export const requestStatusSchema = z.enum(REQUEST_STATUSES);

const linkSchema = z.url({ protocol: /^https$/ });

/** A Doodle Request. The wire keeps the field name `campaignId` elsewhere; this object's key is `id`. */
export const requestSchema = z.strictObject({
  id: uuidSchema,
  description: requestDescriptionSchema,
  referenceImage: referenceImageSchema.nullable(),
  /** Null for a team-made Request. Then `requesterLink` is null too. */
  requesterName: z.string().min(1).max(60).nullable(),
  requesterLink: linkSchema.nullable(),
  prizes: requestPrizesSchema,
  status: z.enum(["live", "voting", "pinned"]),
  drawEndsAt: timestampSchema,
  voteEndsAt: timestampSchema,
  slots: z.number().int().min(1).max(MAX_SLOTS),
});

export const pinnedDrawingSchema = z.strictObject({
  id: uuidSchema,
  campaignId: uuidSchema,
  rank: z.number().int().min(1),
  /** The prize place won, or null for a pinned drawing below the prize places. */
  place: z.number().int().min(1).max(PRIZE_PLACES_MAX).nullable(),
  strokes: drawingSchema,
  requesterName: z.string().nullable(),
  requesterLink: linkSchema.nullable(),
  artistHandle: z.string(),
  artistCharacter: cosmeticIdSchema,
  /** The artist's frame when the drawing was entered; null or absent means Doodle Box. */
  frame: cosmeticIdSchema.nullish(),
});

export const adsListInputSchema = z.strictObject({ campaignId: uuidSchema.optional() }).optional();
export const adsListOutputSchema = z.strictObject({
  requests: z.array(requestSchema),
  pinned: z.array(pinnedDrawingSchema),
});

export const adsSubmitInputSchema = z.strictObject({
  campaignId: uuidSchema,
  strokes: drawingSchema
    .refine((strokes) => strokes.length > 0, { message: "A drawing must have a stroke" })
    .refine(
      (strokes) => {
        const last = strokes.at(-1)?.points.at(-1);
        return last !== undefined && last[2] <= MAX_AD_DURATION_MS;
      },
      { message: `A drawing lasts at most ${MAX_AD_DURATION_MS} ms` },
    ),
});
export const adsSubmitOutputSchema = z.strictObject({
  adId: uuidSchema,
  moderationState: z.enum(["approved", "pending", "rejected"]),
});

export const adsReportInputSchema = z.strictObject({ adId: uuidSchema });

export const votesDuelInputSchema = z.strictObject({
  campaignId: uuidSchema,
  skip: z.array(z.string().regex(skipKeyRegex)).max(MAX_SKIP_KEYS).optional(),
});
const duelDrawingSchema = z.strictObject({
  adId: uuidSchema,
  strokes: drawingSchema,
  /** The artist's frame when the drawing was entered; null or absent means Doodle Box. */
  frame: cosmeticIdSchema.nullish(),
});
export const duelSchema = z.discriminatedUnion("done", [
  z.strictObject({ done: z.literal(true) }),
  z.strictObject({
    done: z.literal(false),
    campaignId: uuidSchema,
    left: duelDrawingSchema,
    right: duelDrawingSchema,
    description: requestDescriptionSchema,
    referenceImage: referenceImageSchema.nullable(),
    requesterName: z.string().nullable(),
  }),
]);

export const votesCastInputSchema = z
  .strictObject({ campaignId: uuidSchema, winnerId: uuidSchema, loserId: uuidSchema })
  .refine((data) => data.winnerId !== data.loserId, {
    message: "winnerId and loserId must differ",
    path: ["loserId"],
  });

/** One counted view of a drawing in an ad slot. `counted` is false for a repeat view inside the hour. */
export const adsViewInputSchema = z.strictObject({
  slotId: z.string().min(1).max(64),
  adEntryId: uuidSchema,
});
export const adsViewOutputSchema = z.strictObject({ counted: z.boolean() });

export type RequestPrizes = z.infer<typeof requestPrizesSchema>;
export type ReferenceImage = z.infer<typeof referenceImageSchema>;
export type DoodleRequest = z.infer<typeof requestSchema>;
export type PinnedDrawing = z.infer<typeof pinnedDrawingSchema>;
export type AdsListOutput = z.infer<typeof adsListOutputSchema>;
export type Duel = z.infer<typeof duelSchema>;
