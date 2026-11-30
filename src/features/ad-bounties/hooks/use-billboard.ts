"use client";

import { useQuery } from "@tanstack/react-query";
import { errorCode } from "../lib/requests-port";
import type { BillboardResult } from "../types";
import { useRequestsPort } from "./use-requests-port";

const billboardKey = (campaignId?: string) =>
  ["requests", "billboard", campaignId ?? "all"] as const;

/** The billboard, or one Request when `campaignId` is given. A missing Request is not retried. */
export function useBillboard(campaignId?: string) {
  const port = useRequestsPort();
  return useQuery<BillboardResult>({
    queryKey: billboardKey(campaignId),
    queryFn: () => port.billboard(campaignId === undefined ? {} : { campaignId }),
    retry: (count, error) => errorCode(error) !== "NOT_FOUND" && count < 2,
  });
}
