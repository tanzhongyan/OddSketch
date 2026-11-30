import { z } from "zod";
import { cosmeticIdSchema } from "../ids";
import { pointsBalanceSchema } from "./points";

export const COSMETIC_KINDS = ["tool", "character", "pen", "frame"] as const;
export const cosmeticKindSchema = z.enum(COSMETIC_KINDS);
export type CosmeticKind = z.infer<typeof cosmeticKindSchema>;

export const COSMETIC_RARITIES = ["common", "rare", "epic", "legendary"] as const;

export const cosmeticSchema = z.strictObject({
  id: cosmeticIdSchema,
  kind: cosmeticKindSchema,
  name: z.string().min(1).max(40),
  /** Path under `public/cosmetics/`. */
  image: z.string().min(1),
  rarity: z.enum(COSMETIC_RARITIES),
  /** Null for a sponsor exclusive or a Request reward: not for sale with points. */
  pricePoints: z.number().int().min(0).nullable(),
  sponsorTier: z.string().nullable(),
  /** Null is unlimited. */
  stock: z.number().int().min(0).nullable(),
});

export const INVENTORY_SOURCES = ["starter", "shop", "sponsor", "campaign"] as const;

export const inventoryItemSchema = z.strictObject({
  cosmeticId: cosmeticIdSchema,
  source: z.enum(INVENTORY_SOURCES),
  equipped: z.boolean(),
  revoked: z.boolean(),
});

/** One cosmetic id per kind. Every player has all four from the first visit. */
export const equippedSchema = z.strictObject({
  tool: cosmeticIdSchema,
  character: cosmeticIdSchema,
  pen: cosmeticIdSchema,
  frame: cosmeticIdSchema,
});

export const cosmeticsListOutputSchema = z.strictObject({
  catalogue: z.array(cosmeticSchema),
  inventory: z.array(inventoryItemSchema),
  balance: pointsBalanceSchema.shape.balance,
});

export const cosmeticsBuyInputSchema = z.strictObject({
  cosmeticId: cosmeticIdSchema,
  /** Client-made uuid. A repeat with the same key returns the first result and charges once. */
  idempotencyKey: z.uuid(),
});
export const cosmeticsBuyOutputSchema = z.strictObject({
  balance: z.number().int().min(0),
  item: inventoryItemSchema,
});

export const cosmeticsEquipInputSchema = z.strictObject({ cosmeticId: cosmeticIdSchema });
export const cosmeticsEquipOutputSchema = z.strictObject({ equipped: equippedSchema });

export type Cosmetic = z.infer<typeof cosmeticSchema>;
export type InventoryItem = z.infer<typeof inventoryItemSchema>;
export type Equipped = z.infer<typeof equippedSchema>;
export type CosmeticsListOutput = z.infer<typeof cosmeticsListOutputSchema>;
