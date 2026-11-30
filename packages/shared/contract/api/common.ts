import { z } from "zod";

/** Output of a mutation that returns nothing else. */
export const okSchema = z.strictObject({ ok: z.literal(true) });
export type Ok = z.infer<typeof okSchema>;

export const uuidSchema = z.uuid();
