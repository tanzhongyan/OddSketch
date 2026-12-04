import { FLAG_NAMES, FLAG_REGISTRY, type FlagName, type Flags } from "@repo/shared/contract";

export type FlagSource = "global_config" | "env_override" | "console" | "default";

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
  /** Values a Super_Admin set in the console. They win over the flag store. */
  console?: Record<string, unknown>;
}

/**
 * Resolves every flag with its safe default and value source. The `FEATURE_FLAGS_OVERRIDE` JSON
 * wins, then the console, then the flag store; a missing or unreadable value takes the flag's
 * safe default (`default`).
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
    const safeDefault = FLAG_REGISTRY[name].safeDefault;
    const layers: [FlagSource, unknown][] = [
      ["env_override", values[name]],
      ["console", input.console?.[name]],
      ["global_config", input.edge?.[name]],
    ];
    const hit = layers.find(
      (layer): layer is [FlagSource, boolean] => typeof layer[1] === "boolean",
    );
    return {
      name,
      value: hit ? hit[1] : safeDefault,
      safeDefault,
      source: hit ? hit[0] : "default",
    };
  });
}

/** The kill switches. A missing or unreadable value takes the flag's safe default. */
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
