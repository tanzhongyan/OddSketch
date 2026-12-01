import { FLAG_NAMES, FLAG_REGISTRY, type FlagName, type Flags } from "@repo/shared/contract";

export type FlagSource = "global_config" | "env_override" | "default";

export interface FlagWithSource {
  name: FlagName;
  value: boolean;
  safeDefault: boolean;
  source: FlagSource;
}

/**
 * Resolves every flag with its safe default and value source (`env_override` or `default`).
 */
export function readFlagsWithSource(input: {
  override: string | undefined;
  production: boolean;
}): FlagWithSource[] {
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
  return FLAG_NAMES.map((name) => {
    const raw = values[name];
    const fromOverride = typeof raw === "boolean";
    return {
      name,
      value: fromOverride ? raw : fallback,
      safeDefault: FLAG_REGISTRY[name].safeDefault,
      source: fromOverride ? "env_override" : "default",
    };
  });
}

/**
 * The kill switches, read from the `FEATURE_FLAGS_OVERRIDE` JSON until the flag reader of the
 * `feature-flags` spec exists (task F8 swaps this for `isFeatureEnabled`). A missing or unreadable
 * value follows the fallback: off in production, on elsewhere so fixture work needs no setup.
 */
export function readFlags(input: { override: string | undefined; production: boolean }): Flags {
  const flags = {} as Flags;
  for (const row of readFlagsWithSource(input)) {
    flags[row.name] = row.value;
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
