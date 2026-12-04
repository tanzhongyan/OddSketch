import { z } from "zod";
import { userIdSchema } from "../ids";
import { filterText } from "../match/profanity";
import { equippedSchema } from "./cosmetics";

export const profileSchema = z.strictObject({
  id: userIdSchema,
  handle: z.string().min(1).max(40),
  /** The last four hex digits of the id while another player shares the handle, else null. */
  tag: z
    .string()
    .regex(/^[0-9a-f]{4}$/)
    .nullable(),
  linked: z.boolean(),
  provider: z.enum(["google", "email"]).nullable(),
  equipped: equippedSchema,
  /** Room wins and matches. Zero for a guest: guest matches are not stored. */
  wins: z.number().int().min(0),
  matches: z.number().int().min(0),
});
export type Profile = z.infer<typeof profileSchema>;

export const DISPLAY_NAME_MIN = 3;
export const DISPLAY_NAME_MAX = 20;
/** Name changes a player may make per UTC day. */
export const DISPLAY_NAME_CHANGES_PER_DAY = 3;

const NAME_CHARACTERS = /^[\p{L}\p{N} _-]+$/u;

export type DisplayNameCheck =
  | { ok: true; name: string }
  | { ok: false; reason: "length" | "characters" | "blocked" };

/**
 * A display name trimmed, with inner runs of spaces made one, then checked: 3 to 20 characters of
 * letters, numbers, spaces, `_` and `-`, and no word the chat profanity filter masks.
 */
export function checkDisplayName(raw: string): DisplayNameCheck {
  const name = raw.trim().replace(/ {2,}/g, " ");
  const length = [...name].length;
  if (length < DISPLAY_NAME_MIN || length > DISPLAY_NAME_MAX)
    return { ok: false, reason: "length" };
  if (!NAME_CHARACTERS.test(name)) return { ok: false, reason: "characters" };
  const spaced = name.replace(/[_-]/g, " ");
  if (filterText(spaced) !== spaced) return { ok: false, reason: "blocked" };
  return { ok: true, name };
}

/** The raw name; the server runs `checkDisplayName` so a bad one answers `name_invalid`. */
export const profileRenameInputSchema = z.strictObject({ name: z.string().max(64) });
export const profileRenameOutputSchema = z.strictObject({ handle: z.string().min(1).max(40) });
export type ProfileRenameInput = z.infer<typeof profileRenameInputSchema>;
export type ProfileRenameOutput = z.infer<typeof profileRenameOutputSchema>;
