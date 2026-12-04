import type { Flags } from "@repo/shared/contract";
import { env } from "~/shared/config/env";
import { consoleFlags } from "./console-flags";
import { createEdgeFlagCache } from "./edge-config";
import { type FlagWithSource, readFlags, readFlagsWithSource } from "./flag";

export { consoleFlags, setConsoleFlag } from "./console-flags";

/** Optional flag store, read only when `EDGE_CONFIG` is set. */
const edgeFlags = createEdgeFlagCache({ connection: env.EDGE_CONFIG });

const flagInput = async () => {
  const [edge, setInConsole] = await Promise.all([edgeFlags.read(), consoleFlags.read()]);
  return {
    override: env.FEATURE_FLAGS_OVERRIDE,
    production: env.NODE_ENV === "production",
    edge,
    console: setInConsole,
  };
};

/** The kill switches for this request. */
export async function currentFlags(): Promise<Flags> {
  return readFlags(await flagInput());
}

/** Each registered flag with its current value, safe default, and value source. */
export async function currentFlagsWithSource(): Promise<FlagWithSource[]> {
  return readFlagsWithSource(await flagInput());
}

/** Whether the cosmetics shop is open, read through the same source as the routers. */
export const isShopOpen = async (): Promise<boolean> => (await currentFlags()).cosmetics_shop;
