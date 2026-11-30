import { z } from "zod";
import { userIdSchema } from "../ids";
import { equippedSchema } from "./cosmetics";

export const profileSchema = z.strictObject({
  id: userIdSchema,
  handle: z.string().min(1).max(40),
  linked: z.boolean(),
  provider: z.enum(["google", "discord"]).nullable(),
  equipped: equippedSchema,
  /** Room wins and matches. Zero for a guest: guest matches are not stored. */
  wins: z.number().int().min(0),
  matches: z.number().int().min(0),
});
export type Profile = z.infer<typeof profileSchema>;
