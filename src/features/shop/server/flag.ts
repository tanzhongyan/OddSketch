import { FLAG_NAMES, FLAG_REGISTRY, type FlagName, type Flags } from "@repo/shared/contract";

export type FlagSource = "global_config" | "env_override" | "default";

export interface FlagWithSource {
  name: FlagName;
  value: boolean;
  safeDefault: boolean;
  source: FlagSource;
}

export interface FlagInput {
  override: string | undefined;
  /** Kept so callers compile; a flag with no value is off in every environment. */
  production?: boolean;
  /** Values read from the flag store, when one is connected. The override wins over them. */
  edge?: Record<string, unknown>;
}

/**
 * Resolves every flag with its safe default and value source. The `FEATURE_FLAGS_OVERRIDE` JSON
 * wins, then the flag store; a missing or unreadable value is off (`default`).
 */
export function readFlagsWithSource(input: FlagInput): FlagWithSource[] {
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
    const stored = input.edge?.[name];
    const source: FlagSource =
      typeof raw === "boolean"
        ? "env_override"
        : typeof stored === "boolean"
          ? "global_config"
          : "default";
    return {
      name,
      value: typeof raw === "boolean" ? raw : typeof stored === "boolean" ? stored : false,
      safeDefault: FLAG_REGISTRY[name].safeDefault,
      source,
    };
  });
}

/** The kill switches. A missing or unreadable value is off everywhere. */
export function readFlags(input: FlagInput): Flags {
  const flags = {} as Flags;
  for (const row of readFlagsWithSource(input)) {
    flags[row.name] = row.value;
  }
  return flags;
}

export function isShopEnabled(input: FlagInput): boolean {
  return readFlags(input).cosmetics_shop;
}

/** A `?flag=off` query closes the shop outside production, so e2e can test the closed page. */
export function shopFlagFromQuery(query: string | string[] | undefined, production: boolean) {
  return !production && query === "off" ? false : null;
}
