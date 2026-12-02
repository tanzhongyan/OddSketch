import {
  type AdminItem,
  COSMETIC_KINDS,
  COSMETIC_OBTAIN,
  COSMETIC_RARITIES,
  type CosmeticKind,
  type CosmeticObtain,
  type CosmeticRarity,
  ITEM_ART_MAX_BYTES,
  ITEM_ART_MAX_SIDE_PX,
  ITEM_STATES,
  type ItemInput,
  type ItemState,
  POWER_UP_IDS,
  POWER_UP_PRICE_FLOOR,
  type PowerUpId,
  SPONSOR_TIER_IDS,
} from "@repo/shared/contract";

export const SHOP_KINDS = COSMETIC_KINDS;
export const SHOP_RARITIES = COSMETIC_RARITIES;
export const SHOP_OBTAIN = COSMETIC_OBTAIN;
export const SHOP_STATES = ITEM_STATES;
export const SHOP_POWER_UPS = POWER_UP_IDS;
export const SHOP_SPONSOR_TIERS = SPONSOR_TIER_IDS;

export interface ItemFormValues {
  id: string;
  name: string;
  kind: CosmeticKind;
  rarity: CosmeticRarity;
  obtain: CosmeticObtain;
  pricePoints: string;
  sponsorTier: string;
  stock: string;
  endsAt: string;
  grantsPowerUp: PowerUpId | "none";
  description: string;
  image: string;
}

export type ItemFieldErrors = Partial<
  Record<
    | "id"
    | "name"
    | "kind"
    | "rarity"
    | "obtain"
    | "pricePoints"
    | "sponsorTier"
    | "stock"
    | "endsAt"
    | "grantsPowerUp"
    | "description"
    | "image"
    | "form",
    string
  >
>;

export function defaultItemFormValues(): ItemFormValues {
  return {
    id: "",
    name: "",
    kind: "tool",
    rarity: "common",
    obtain: "points",
    pricePoints: "300",
    sponsorTier: "",
    stock: "",
    endsAt: "",
    grantsPowerUp: "none",
    description: "",
    image: "/cosmetics/big-spoon.svg",
  };
}

export function adminItemToFormValues(item: AdminItem): ItemFormValues {
  return {
    id: item.id,
    name: item.name,
    kind: item.kind,
    rarity: item.rarity,
    obtain: item.obtain,
    pricePoints: item.pricePoints === null ? "" : String(item.pricePoints),
    sponsorTier: item.sponsorTier ?? "",
    stock: item.stock === null ? "" : String(item.stock),
    endsAt: item.endsAt ?? "",
    grantsPowerUp: item.grantsPowerUp ?? "none",
    description: item.description,
    image: item.image,
  };
}

/** Pure: converts form strings into `ItemInput` for preview or submission. */
export function buildItemInput(
  values: ItemFormValues,
  isSuperAdmin: boolean,
  existingSponsor?: { obtain: CosmeticObtain; sponsorTier: string | null },
): { ok: true; data: ItemInput } | { ok: false; errors: ItemFieldErrors } {
  const errors: ItemFieldErrors = {};
  const id = values.id.trim();
  if (!/^[a-z0-9-]{1,64}$/.test(id)) {
    errors.id = "Use a lower-case slug (a-z, 0-9, dashes), max 64 characters.";
  }
  const name = values.name.trim();
  if (!name || name.length > 40) {
    errors.name = "Name must be 1 to 40 characters.";
  }
  const description = values.description.trim();
  if (description.length > 80) {
    errors.description = "Description can be at most 80 characters.";
  }
  const image = values.image.trim();
  if (!image) {
    errors.image = "Provide an image path or upload PNG/WebP art.";
  }

  let pricePoints: number | null = null;
  if (values.obtain === "points") {
    const parsed = Number(values.pricePoints);
    if (!Number.isInteger(parsed) || parsed < 1) {
      errors.pricePoints = "Points price must be a whole number of at least 1.";
    } else {
      pricePoints = parsed;
    }
  }

  let stock: number | null = null;
  let endsAt: string | null = null;
  if (values.rarity === "limited") {
    const parsedStock = Number(values.stock);
    if (values.stock.trim() === "" || !Number.isInteger(parsedStock) || parsedStock < 0) {
      errors.stock = "Limited items need a whole-number stock (0 or more).";
    } else {
      stock = parsedStock;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.endsAt)) {
      errors.endsAt = "Limited items need a UTC end date (YYYY-MM-DD).";
    } else {
      endsAt = values.endsAt;
    }
  }

  const preservingExistingSponsor =
    !isSuperAdmin && values.obtain === "sponsor" && existingSponsor?.obtain === "sponsor";
  const sponsorTier =
    values.obtain === "sponsor"
      ? isSuperAdmin
        ? values.sponsorTier.trim() || null
        : preservingExistingSponsor
          ? existingSponsor.sponsorTier
          : null
      : null;
  if (values.obtain === "sponsor") {
    if (!isSuperAdmin && !preservingExistingSponsor) {
      errors.sponsorTier = "Only a super-admin can set a sponsor tier.";
    } else if (isSuperAdmin && !sponsorTier) {
      errors.sponsorTier = "Pick a sponsor tier.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      id,
      name,
      kind: values.kind,
      rarity: values.rarity,
      obtain: values.obtain,
      pricePoints,
      sponsorTier,
      stock,
      endsAt,
      grantsPowerUp: values.grantsPowerUp === "none" ? null : values.grantsPowerUp,
      description,
      image,
    },
  };
}

/** Pure: parses server `"field: message; field2: message2"` errors back onto form fields. */
export function parseItemServerErrors(message: string): ItemFieldErrors {
  const out: ItemFieldErrors = {};
  const parts = message.split(";").map((s) => s.trim());
  let matchedAny = false;
  const known = new Set([
    "id",
    "name",
    "kind",
    "rarity",
    "obtain",
    "pricePoints",
    "sponsorTier",
    "stock",
    "endsAt",
    "grantsPowerUp",
    "description",
    "image",
  ]);
  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon > 0) {
      const key = part.slice(0, colon).trim();
      const val = part.slice(colon + 1).trim();
      if (known.has(key)) {
        out[key as keyof ItemFieldErrors] = val;
        matchedAny = true;
      }
    }
  }
  if (!matchedAny) {
    out.form = message;
  }
  return out;
}

/** Pure: validates item art file type (PNG/WebP) and size (<= 128 KiB). */
export function validateItemArtFile(file: { type: string; size: number }): string | null {
  if (file.type !== "image/png" && file.type !== "image/webp") {
    return "Item art must be a PNG or WebP image.";
  }
  if (file.size > ITEM_ART_MAX_BYTES) {
    return `Art is too large (max ${Math.round(ITEM_ART_MAX_BYTES / 1024)} KiB).`;
  }
  return null;
}

export function validateItemArtDimensions(width: number, height: number): string | null {
  if (width > ITEM_ART_MAX_SIDE_PX || height > ITEM_ART_MAX_SIDE_PX) {
    return `Art must be at most ${ITEM_ART_MAX_SIDE_PX} px per side (got ${width}×${height}).`;
  }
  return null;
}

/** Pure: validates power-up price on the client before submitting. */
export function validatePowerUpPrice(id: PowerUpId, rawPrice: string): string | null {
  const num = Number(rawPrice);
  if (!Number.isInteger(num) || num < 1 || num > 10_000) {
    return "Price must be a whole number from 1 to 10,000 points.";
  }
  if ((id === "peek" || id === "hint") && num <= POWER_UP_PRICE_FLOOR) {
    return `Price for ${id} must be above ${POWER_UP_PRICE_FLOOR} points.`;
  }
  return null;
}

export function itemStateLabel(state: ItemState): string {
  switch (state) {
    case "on_sale":
      return "On sale";
    case "sold_out":
      return "Sold out";
    case "ended":
      return "Ended";
    case "retired":
      return "Retired";
    case "not_for_sale":
      return "Not for sale";
  }
}
