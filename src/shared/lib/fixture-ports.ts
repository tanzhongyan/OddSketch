import { env } from "~/shared/config/env";

/** Set by `NEXT_PUBLIC_FIXTURE_PORTS=1 make dev` for the e2e runs on fakes (fe-be-contract 13.2). */
export const FIXTURE_PORTS: boolean = env.NEXT_PUBLIC_FIXTURE_PORTS;
