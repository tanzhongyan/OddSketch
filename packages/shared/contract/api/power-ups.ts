import { z } from "zod";
import { dateSchema, roomCodeSchema } from "../ids";
import { POWER_UP_MODES, POWERUP_PROOF_MAX_CHARS, powerUpIdSchema } from "../power-ups";
import { turnIdSchema } from "../room-state";
import { roundSchema } from "./daily";

const count = z.number().int().min(0);

export const powerUpOfferSchema = z.strictObject({
  id: powerUpIdSchema,
  name: z.string().min(1),
  effect: z.string().min(1),
  modes: z.array(z.enum(POWER_UP_MODES)),
  pricePoints: count,
  held: count,
  freeToday: count,
});

/** Where a power-up is used. A ranked use names the round; a room use names the turn. */
export const powerUpContextSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("ranked"), date: dateSchema, round: roundSchema }),
  z.strictObject({ mode: z.literal("practice") }),
  z.strictObject({ mode: z.literal("room"), roomCode: roomCodeSchema, turnId: turnIdSchema }),
]);

export const powerUpsListOutputSchema = z.strictObject({
  powerUps: z.array(powerUpOfferSchema),
  balance: count,
  /** Uses left today across every mode, free grants included. */
  usesLeftToday: count,
});

export const powerUpsBuyInputSchema = z.strictObject({
  powerUpId: powerUpIdSchema,
  idempotencyKey: z.uuid(),
});
export const powerUpsBuyOutputSchema = z.strictObject({ balance: count, held: count });

export const powerUpsUseInputSchema = z.strictObject({
  powerUpId: powerUpIdSchema,
  context: powerUpContextSchema,
  idempotencyKey: z.uuid(),
});
export const powerUpsUseOutputSchema = z.strictObject({
  balance: count,
  held: count,
  paidWith: z.enum(["free", "held", "points"]),
  /** The Purchase_Proof for a room use; null for the Daily and practice. */
  proof: z.string().min(1).max(POWERUP_PROOF_MAX_CHARS).nullable(),
});

export type PowerUpOffer = z.infer<typeof powerUpOfferSchema>;
export type PowerUpContext = z.infer<typeof powerUpContextSchema>;
export type PowerUpsListOutput = z.infer<typeof powerUpsListOutputSchema>;
export type PowerUpsUseOutput = z.infer<typeof powerUpsUseOutputSchema>;
