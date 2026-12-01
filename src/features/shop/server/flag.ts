import { FLAG_NAMES, type Flags } from "@repo/shared/contract";

/**
 * The kill switches, read from the `FEATURE_FLAGS_OVERRIDE` JSON until the flag reader of the
 * `feature-flags` spec exists (task F8 swaps this for `isFeatureEnabled`). A missing or unreadable
 * value follows the fallback: off in production, on elsewhere so fixture work needs no setup.
 */
export function readFlags(input: { override: string | undefined; production: boolean }): Flags {
  const fallback = !input.production;
  let parsed: unknown = null;
  try {
    parsed = input.override ? JSON.parse(input.override) : null;
  } catch {
    // An unreadable override falls back for every flag.
  }
  const values =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  const flags = {} as Flags;
  for (const name of FLAG_NAMES) {
    const value = values[name];
    flags[name] = typeof value === "boolean" ? value : fallback;
  }
  return flags;
}

export function isShopEnabled(input: {
  override: string | undefined;
  production: boolean;
}): boolean {
  return readFlags(input).cosmetics_shop;
}

/** A `?flag=off` query closes the shop outside production, so e2e can test the closed page. */
export function shopFlagFromQuery(query: string | string[] | undefined, production: boolean) {
  return !production && query === "off" ? false : null;
}
