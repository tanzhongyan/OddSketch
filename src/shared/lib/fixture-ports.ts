import { env } from "~/shared/config/env";

/** True when the screens should read their in-memory fixture ports: never in production. */
export function fixturePortsOn(flags: { NODE_ENV?: string; NEXT_PUBLIC_FIXTURE_PORTS?: boolean }) {
  return flags.NODE_ENV !== "production" && flags.NEXT_PUBLIC_FIXTURE_PORTS === true;
}

/** Set by `NEXT_PUBLIC_FIXTURE_PORTS=1 make dev` for the e2e runs on fakes (fe-be-contract 13.2). */
export const FIXTURE_PORTS = fixturePortsOn(env);
