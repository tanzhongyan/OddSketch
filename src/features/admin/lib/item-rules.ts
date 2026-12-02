import {
  type AdminRole,
  cosmeticRuleIssues,
  type ItemInput,
  type ItemState,
} from "@repo/shared/contract";

const COSMETIC_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export type ExistingItem = ItemInput & { retiredAt: Date | null };

export interface ItemRuleIssue {
  path: string;
  message: string;
}

export type ItemRuleResult = { ok: true } | { ok: false; issues: ItemRuleIssue[] };

/** Sale state of a catalogue row on UTC date `today` (YYYY-MM-DD). */
export function itemSaleState(
  item: { obtain: string; stock: number | null; endsAt: string | null; retiredAt: Date | null },
  today: string,
): ItemState {
  if (item.retiredAt !== null) return "retired";
  if (item.obtain !== "points") return "not_for_sale";
  if (item.endsAt !== null && item.endsAt < today) return "ended";
  if (item.stock === 0) return "sold_out";
  return "on_sale";
}

/**
 * Pure staff item validation: contract field rules, slug id, owner kind/obtain lock,
 * stock >= unitsSold (7.5), no reviving sold-out or ended limited items (7.6),
 * no un-retiring, and super-admin-only sponsor tier changes (7.11).
 */
export function checkItemChange(
  before: ExistingItem | null,
  after: ItemInput,
  unitsSold: number,
  now: Date,
  role: AdminRole,
): ItemRuleResult {
  const issues: ItemRuleIssue[] = [...cosmeticRuleIssues(after)];

  if (!COSMETIC_ID_PATTERN.test(after.id)) {
    issues.push({
      path: "id",
      message: "The id must be a lower-case slug of at most 64 characters",
    });
  }

  if (before) {
    if (before.id !== after.id) {
      issues.push({ path: "id", message: "An item id never changes" });
    }
    if (before.retiredAt !== null) {
      issues.push({ path: "id", message: "A retired item cannot be edited" });
    }
    if (unitsSold > 0) {
      if (before.kind !== after.kind) {
        issues.push({ path: "kind", message: "Players own this item" });
      }
      if (before.obtain !== after.obtain) {
        issues.push({ path: "obtain", message: "Players own this item" });
      }
    }
  }

  // Requirement 7.11: only Super_Admin may set or change a sponsor tier.
  const sponsorChanged =
    before === null
      ? after.sponsorTier !== null || after.obtain === "sponsor"
      : before.sponsorTier !== after.sponsorTier ||
        (before.obtain === "sponsor") !== (after.obtain === "sponsor");
  if (sponsorChanged && role !== "super_admin") {
    issues.push({
      path: "sponsorTier",
      message: "Only a super-admin can set or change a sponsor tier",
    });
  }

  // Requirement 7.6: a limited Item that has sold out or ended stays unobtainable (S27).
  const today = now.toISOString().slice(0, 10);
  if (before && before.rarity === "limited") {
    const wasSoldOut = before.stock === 0;
    const wasEnded = before.endsAt !== null && before.endsAt < today;
    if (wasSoldOut || wasEnded) {
      if (after.rarity !== "limited") {
        issues.push({
          path: "rarity",
          message: "A sold-out or ended limited item stays unobtainable",
        });
      }
      if (after.stock !== null && before.stock !== null && after.stock > before.stock) {
        issues.push({
          path: "stock",
          message: "Cannot increase stock on a sold-out or ended limited item",
        });
      }
      if (after.endsAt !== null && before.endsAt !== null && after.endsAt > before.endsAt) {
        issues.push({
          path: "endsAt",
          message: "Cannot extend the end date of a sold-out or ended limited item",
        });
      }
    }
  }

  // Requirement 7.5: reject lowering stock below units sold, while still allowing metadata edits
  // when stock is unchanged (for example on a sold-out or nearly sold-out limited item).
  if (
    after.stock !== null &&
    (before === null || after.stock !== before.stock) &&
    after.stock < unitsSold
  ) {
    issues.push({
      path: "stock",
      message: `Stock cannot be below ${unitsSold} sold`,
    });
  }

  return issues.length === 0 ? { ok: true } : { ok: false, issues };
}
