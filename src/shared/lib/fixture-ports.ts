import { env, isEnvTrue } from "~/shared/config/env";

/**
 * Set by `NEXT_PUBLIC_FIXTURE_PORTS=1 make dev` for the e2e runs on fakes (fe-be-contract 13.2).
 * The production check is repeated here because with SKIP_ENV_VALIDATION the env value is the raw string.
 */
export const FIXTURE_PORTS: boolean =
  isEnvTrue(env.NEXT_PUBLIC_FIXTURE_PORTS) && env.NODE_ENV !== "production";
