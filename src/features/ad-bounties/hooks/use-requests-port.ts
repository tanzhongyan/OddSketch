"use client";

import { useState } from "react";
import { createFixtureRequestsPort } from "../lib/fixture-port";
import type { RequestsPort } from "../lib/requests-port";

/**
 * The port every Request screen reads. It is the fixture port today, created once per mounted
 * screen so vote state is not shared across requests; the tRPC-backed port replaces it here
 * and nowhere else.
 */
export function useRequestsPort(): RequestsPort {
  const [port] = useState(createFixtureRequestsPort);
  return port;
}
