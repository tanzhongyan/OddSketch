"use client";

import { useMemo } from "react";
import { useTRPCClient } from "~/trpc/react";
import type { RequestsPort } from "../lib/requests-port";
import { createTrpcRequestsPort } from "../lib/trpc-port";

/**
 * The port every Request screen reads: the tRPC-backed port over the `ads`, `votes` and `admin`
 * routes. Stories answer the same routes from the contract fixtures through the mock link.
 */
export function useRequestsPort(): RequestsPort {
  const client = useTRPCClient();
  return useMemo(() => createTrpcRequestsPort(client), [client]);
}
