import { z } from "zod";
import { timestampSchema } from "../ids";

export const FEEDBACK_KINDS = ["bug", "idea", "praise", "nps"] as const;

export const submitFeedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  score: z.number().int().min(0).max(10).optional(),
  body: z.string().min(1).max(2000),
  page: z.string().max(512),
});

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
