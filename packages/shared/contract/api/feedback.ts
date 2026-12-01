import { z } from "zod";
import { timestampSchema } from "../ids";

export const FEEDBACK_KINDS = ["bug", "idea", "praise", "rating"] as const;
export const FEEDBACK_NOTE_KINDS = ["bug", "idea", "praise"] as const;
/** A rating is 1 to 3 faces: sad, neutral, happy. */
export const RATING_MAX = 3;

const noteSchema = z.strictObject({
  kind: z.enum(FEEDBACK_NOTE_KINDS),
  body: z.string().min(1).max(2000),
  page: z.string().max(512),
});
const ratingSchema = z.strictObject({
  kind: z.literal("rating"),
  score: z.number().int().min(1).max(RATING_MAX),
  /** Optional comment; may be empty. */
  body: z.string().max(2000),
  page: z.string().max(512),
});
export const submitFeedbackSchema = z.discriminatedUnion("kind", [noteSchema, ratingSchema]);

export const feedbackSubmitResultSchema = z.strictObject({
  success: z.literal(true),
  id: z.number().int(),
});

export const feedbackItemSchema = z.strictObject({
  id: z.number().int(),
  ownerId: z.string(),
  kind: z.enum(FEEDBACK_KINDS),
  score: z.number().int().nullable(),
  body: z.string(),
  page: z.string(),
  createdAt: timestampSchema,
});

export type SubmitFeedback = z.infer<typeof submitFeedbackSchema>;
