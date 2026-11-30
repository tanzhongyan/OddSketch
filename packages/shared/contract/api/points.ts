import { z } from "zod";

export const pointsBalanceSchema = z.strictObject({ balance: z.number().int().min(0) });
export type PointsBalance = z.infer<typeof pointsBalanceSchema>;
