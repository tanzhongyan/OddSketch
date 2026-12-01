import type { Flags } from "@repo/shared/contract";
import { env } from "~/shared/config/env";
import { readFlags } from "./flag";

/** The kill switches for this request. */
export function currentFlags(): Flags {
  return readFlags({
    override: env.FEATURE_FLAGS_OVERRIDE,
    production: env.NODE_ENV === "production",
  });
}
