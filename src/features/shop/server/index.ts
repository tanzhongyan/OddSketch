import type { Flags } from "@repo/shared/contract";
import { env } from "~/shared/config/env";
import { type FlagWithSource, readFlags, readFlagsWithSource } from "./flag";

/** The kill switches for this request. */
export function currentFlags(): Flags {
  return readFlags({
    override: env.FEATURE_FLAGS_OVERRIDE,
    production: env.NODE_ENV === "production",
  });
}

/** Each registered flag with its current value, safe default, and value source. */
export function currentFlagsWithSource(): FlagWithSource[] {
  return readFlagsWithSource({
    override: env.FEATURE_FLAGS_OVERRIDE,
    production: env.NODE_ENV === "production",
  });
}
