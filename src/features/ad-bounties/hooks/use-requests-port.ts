"use client";

import { useMemo, useState } from "react";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { useTRPCClient } from "~/trpc/react";
import { createFixtureRequestsPort } from "../lib/fixture-port";
import type { RequestsPort } from "../lib/requests-port";
import { createTrpcRequestsPort } from "../lib/trpc-port";

/**
 * The port every Request screen reads: the tRPC-backed port over the `ads`, `votes` and `admin`
 * routes. Stories answer the same routes from the contract fixtures through the mock link, and the
 * e2e runs on fakes (`NEXT_PUBLIC_FIXTURE_PORTS=1`, never in production) use the fixture port.
 */
export function useRequestsPort(): RequestsPort {
  const client = useTRPCClient();
  const [fixture] = useState(() => (FIXTURE_PORTS ? createFixtureRequestsPort() : null));
  return useMemo(() => fixture ?? createTrpcRequestsPort(client), [fixture, client]);
}
