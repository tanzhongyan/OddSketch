"use client";

import { createFixtureRequestsPort } from "../lib/fixture-port";
import type { RequestsPort } from "../lib/requests-port";

let sharedPort: RequestsPort | undefined;

/**
 * The port every Request screen reads. It is the fixture port today, one per tab so a vote on
 * one screen is remembered on the next; the tRPC-backed port replaces it here and nowhere else.
 */
export function useRequestsPort(): RequestsPort {
  sharedPort ??= createFixtureRequestsPort();
  return sharedPort;
}
