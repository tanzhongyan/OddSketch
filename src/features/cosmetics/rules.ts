import {
  type Cosmetic,
  type CosmeticKind,
  cosmeticRuleIssues,
  cosmeticSchema,
} from "@repo/shared/contract";

/** Owned and equipped by every player from the first visit. Never sold. */
export const STARTER_SET: Readonly<Record<CosmeticKind, string>> = {
  tool: "wobble-spade",
  character: "blobby",
  pen: "plain-crayon",
  frame: "doodle-box",
};

/** Item ids: a lower-case slug of at most 64 characters. */
const COSMETIC_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/** A catalogue row as the contract shows it, with a slug id. */
export const catalogueRowSchema = cosmeticSchema.refine((row) => COSMETIC_ID_PATTERN.test(row.id), {
  message: "The id is a lower-case slug of at most 64 characters",
  path: ["id"],
});

export type SaleState = "on_sale" | "retired" | "not_for_sale" | "ended" | "sold_out";

type SaleFields = Pick<Cosmetic, "stock" | "endsAt"> & { obtain: string; retiredAt?: unknown };

/** Whether an item can be bought for points on the UTC date `today` (YYYY-MM-DD). */
export function saleState(item: SaleFields, today: string): SaleState {
  if (item.retiredAt) return "retired";
  if (item.obtain !== "points") return "not_for_sale";
  if (item.endsAt !== null && item.endsAt < today) return "ended";
  if (item.stock === 0) return "sold_out";
  return "on_sale";
}

export type CatalogueWriteResult = { ok: true } | { ok: false; issues: string[] };

/**
 * The rules a staff write keeps: the contract field rules, a slug id that never changes,
 * and no change of kind or obtain once anyone owns the item.
 */
export function validateCatalogueWrite(
  before: Cosmetic | null,
  after: Cosmetic,
  ownerCount: number,
): CatalogueWriteResult {
  const issues = cosmeticRuleIssues(after).map((issue) => `${issue.path}: ${issue.message}`);
  const parsed = catalogueRowSchema.safeParse(after);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const line = `${issue.path.join(".")}: ${issue.message}`;
      if (!issues.includes(line)) issues.push(line);
    }
  }
  if (before && before.id !== after.id) issues.push("id: An item id never changes");
  if (before && ownerCount > 0) {
    if (before.kind !== after.kind) issues.push("kind: Players own this item");
    if (before.obtain !== after.obtain) issues.push("obtain: Players own this item");
  }
  return issues.length === 0 ? { ok: true } : { ok: false, issues };
}
