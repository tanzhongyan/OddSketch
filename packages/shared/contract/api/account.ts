import { z } from "zod";

/** The guest's Supabase access token, sent once when a guest signs in to an existing player. */
export const mergeGuestInputSchema = z.strictObject({ guestToken: z.string().min(1).max(4096) });

/** `merged` is false when the guest was already merged or no longer exists. */
export const mergeGuestOutputSchema = z.strictObject({
  merged: z.boolean(),
  points: z.number().int().min(0),
  items: z.number().int().min(0),
});

export type MergeGuestOutput = z.infer<typeof mergeGuestOutputSchema>;
