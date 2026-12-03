"use client";

import { useQuery } from "@tanstack/react-query";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { useTRPCClient } from "~/trpc/react";
import type { DigTool } from "./dig-scene";
import { digToolFor } from "./dig-tools";

/**
 * The tool the viewer has equipped, for the Daily Dig shaft. While loading, on error, or for a
 * guest, the Wobble Spade shows. Shares the `["profile", "me"]` cache with the shop.
 */
export function useEquippedTool(): DigTool {
  const client = useTRPCClient();
  const { data } = useQuery({
    queryKey: ["profile", "me"],
    queryFn: () => client.profile.me.query(undefined),
    retry: 1,
    staleTime: 60_000,
    enabled: !FIXTURE_PORTS,
  });
  return digToolFor(data?.equipped.tool);
}
