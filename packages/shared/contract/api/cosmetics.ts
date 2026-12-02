import { z } from "zod";
import { cosmeticIdSchema, dateSchema } from "../ids";
import { powerUpIdSchema } from "../power-ups";
import { pointsBalanceSchema } from "./points";

export const COSMETIC_KINDS = ["tool", "character", "pen", "frame"] as const;
export const cosmeticKindSchema = z.enum(COSMETIC_KINDS);
export type CosmeticKind = z.infer<typeof cosmeticKindSchema>;

export const COSMETIC_RARITIES = ["common", "rare", "epic", "limited", "unobtainable"] as const;
export const cosmeticRaritySchema = z.enum(COSMETIC_RARITIES);
export type CosmeticRarity = z.infer<typeof cosmeticRaritySchema>;

/** How a player gets a cosmetic. */
export const COSMETIC_OBTAIN = ["starter", "points", "sponsor", "request", "event"] as const;
export const cosmeticObtainSchema = z.enum(COSMETIC_OBTAIN);
export type CosmeticObtain = z.infer<typeof cosmeticObtainSchema>;

/** Obtain values that are never sold for points, so their rarity is `unobtainable`. */
export const UNOBTAINABLE_OBTAIN: readonly CosmeticObtain[] = ["sponsor", "request", "event"];

type CosmeticFields = {
  rarity: CosmeticRarity;
  obtain: CosmeticObtain;
  pricePoints: number | null;
  sponsorTier: string | null;
  stock: number | null;
  endsAt: string | null;
};

/** The field rules every catalogue row keeps. Returns the broken rules by field. */
export function cosmeticRuleIssues(item: CosmeticFields): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if ((item.pricePoints !== null) !== (item.obtain === "points")) {
    issues.push({ path: "pricePoints", message: "A price is set exactly when obtain is points" });
  }
  const limited = item.rarity === "limited";
  if ((item.stock !== null) !== limited) {
    issues.push({ path: "stock", message: "Stock is set exactly when rarity is limited" });
  }
  if ((item.endsAt !== null) !== limited) {
    issues.push({ path: "endsAt", message: "An end date is set exactly when rarity is limited" });
  }
  if ((item.sponsorTier !== null) !== (item.obtain === "sponsor")) {
    issues.push({
      path: "sponsorTier",
      message: "A sponsor tier is set exactly when obtain is sponsor",
    });
  }
  if ((item.rarity === "unobtainable") !== UNOBTAINABLE_OBTAIN.includes(item.obtain)) {
    issues.push({
      path: "rarity",
      message: "Rarity is unobtainable exactly when obtain is sponsor, request or event",
    });
  }
  return issues;
}

export const cosmeticSchema = z
  .strictObject({
    id: cosmeticIdSchema,
    kind: cosmeticKindSchema,
    name: z.string().min(1).max(40),
    /** One line for the shop card. */
    description: z.string().max(80),
    /** Path under `public/cosmetics/` or `/api/item-art/`. */
    image: z
      .string()
      .min(1)
      .max(200)
      .refine(
        (v) =>
          (v.startsWith("/cosmetics/") || v.startsWith("/api/item-art/")) &&
          !v.includes("..") &&
          !/[\s\\]/.test(v),
        { message: "Image must be a path under /cosmetics/ or /api/item-art/" },
      ),
    rarity: cosmeticRaritySchema,
    obtain: cosmeticObtainSchema,
    /** Set exactly when `obtain` is `points`. */
    pricePoints: z.number().int().min(1).nullable(),
    /** Set exactly when `obtain` is `sponsor`. */
    sponsorTier: z.string().nullable(),
    /** Units left; set exactly when `rarity` is `limited`. */
    stock: z.number().int().min(0).nullable(),
    /** Last UTC day of sale; set exactly when `rarity` is `limited`. */
    endsAt: dateSchema.nullable(),
    /** The power-up the owner gets free once each UTC day. */
    grantsPowerUp: powerUpIdSchema.nullable(),
  })
  .superRefine((item, ctx) => {
    for (const issue of cosmeticRuleIssues(item)) {
      ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
    }
  });

export const INVENTORY_SOURCES = ["starter", "shop", "sponsor", "campaign", "event"] as const;

export const inventoryItemSchema = z.strictObject({
  cosmeticId: cosmeticIdSchema,
  source: z.enum(INVENTORY_SOURCES),
  equipped: z.boolean(),
  revoked: z.boolean(),
  /** True while a dispute on its sponsor payment is open. */
  suspended: z.boolean(),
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
