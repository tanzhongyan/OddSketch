import type { Flags } from "@repo/shared/contract";
import { env } from "~/shared/config/env";
import { createEdgeFlagCache } from "./edge-config";
import { type FlagWithSource, readFlags, readFlagsWithSource } from "./flag";

/** Optional flag store, read only when `EDGE_CONFIG` is set. */
const edgeFlags = createEdgeFlagCache({ connection: env.EDGE_CONFIG });

/** The kill switches for this request. */
export function currentFlags(): Flags {
  return readFlags({
    override: env.FEATURE_FLAGS_OVERRIDE,
    production: env.NODE_ENV === "production",
    edge: edgeFlags.read(),
  });
}

/** Each registered flag with its current value, safe default, and value source. */
export function currentFlagsWithSource(): FlagWithSource[] {
  return readFlagsWithSource({
    override: env.FEATURE_FLAGS_OVERRIDE,
    production: env.NODE_ENV === "production",
    edge: edgeFlags.read(),
  });
}

/** Whether the cosmetics shop is open, read through the same source as the routers. */
export const isShopOpen = (): boolean => currentFlags().cosmetics_shop;
