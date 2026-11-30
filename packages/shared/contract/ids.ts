import { z } from "zod";

/** Private room code: four capital letters. */
export const roomCodeSchema = z.string().regex(/^[A-Z]{4}$/);

/** Supabase Auth user id. */
export const userIdSchema = z.uuid();

export const themeIdSchema = z.string().min(1).max(64);

/** Raw model class label, for example "hot_dog" or "The Eiffel Tower". */
export const labelSchema = z.string().min(1).max(64);

/** Calendar date as `YYYY-MM-DD`. */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
    },
    { message: "Invalid calendar date" },
  );

export const cosmeticIdSchema = z.string().min(1).max(64);

export type RoomCode = z.infer<typeof roomCodeSchema>;
export type UserId = z.infer<typeof userIdSchema>;
export type ThemeId = z.infer<typeof themeIdSchema>;
export type Label = z.infer<typeof labelSchema>;
export type CosmeticId = z.infer<typeof cosmeticIdSchema>;

/** UTC instant as an ISO 8601 string. Every timestamp on the wire is one of these, never a Date. */
export const timestampSchema = z.iso.datetime();
export type Timestamp = z.infer<typeof timestampSchema>;
