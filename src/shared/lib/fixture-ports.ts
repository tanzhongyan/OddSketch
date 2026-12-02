import { env, isEnvTrue } from "~/shared/config/env";

/**
 * Set by `NEXT_PUBLIC_FIXTURE_PORTS=1 make dev` for the e2e runs on fakes (fe-be-contract 13.2).
 * The production check is repeated here because with SKIP_ENV_VALIDATION the env value is the raw string.
 */
export const FIXTURE_PORTS: boolean =
  isEnvTrue(env.NEXT_PUBLIC_FIXTURE_PORTS) &&
  // shortcut: NODE_ENV is a server variable, so reading it in the browser throws. There the env.js
  // transform already forces the flag off in production; revisit if validation can be skipped in a production browser.
  (typeof window !== "undefined" || env.NODE_ENV !== "production");
