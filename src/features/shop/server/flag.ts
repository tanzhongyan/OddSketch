/**
 * The `cosmetics_shop` kill switch, read from the `FEATURE_FLAGS_OVERRIDE` JSON until the flag
 * reader of the `feature-flags` spec exists (task F8 swaps this for `isFeatureEnabled`).
 * A missing or unreadable value follows the safe default: off in production, on elsewhere so
 * fixture work needs no setup.
 */
export function isShopEnabled(input: {
  override: string | undefined;
  production: boolean;
}): boolean {
  const fallback = !input.production;
  if (!input.override) return fallback;
  try {
    const parsed: unknown = JSON.parse(input.override);
    if (parsed && typeof parsed === "object" && "cosmetics_shop" in parsed) {
      const value = (parsed as Record<string, unknown>).cosmetics_shop;
      if (typeof value === "boolean") return value;
    }
  } catch {
    // An unreadable override falls back to the safe default.
  }
  return fallback;
}

/** A `?flag=off` query closes the shop outside production, so e2e can test the closed page. */
export function shopFlagFromQuery(query: string | string[] | undefined, production: boolean) {
  return !production && query === "off" ? false : null;
}
