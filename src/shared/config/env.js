import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/**
 * Split a comma list into trimmed, distinct, non-empty entries.
 * @param {unknown} value
 * @returns {string[]}
 */
export const splitIdList = (value) =>
  Array.isArray(value)
    ? value
    : [
        ...new Set(
          String(value ?? "")
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean),
        ),
      ];

/**
 * `SKIP_ENV_VALIDATION` is for tooling (Storybook, knip, `next build`) only. It is ignored on a
 * production server: VERCEL_ENV=production, or NODE_ENV=production outside the browser. The one
 * exception is `next build` (NEXT_BUILDING=1), which runs with NODE_ENV=production but is never
 * a running server; VERCEL_ENV=production still wins over it.
 * shortcut: the browser bundle of `build-storybook` runs with NODE_ENV=production and must keep skipping, so the NODE_ENV check is server-only.
 */
const skipValidation =
  !!process.env.SKIP_ENV_VALIDATION &&
  process.env.VERCEL_ENV !== "production" &&
  !(
    process.env.NODE_ENV === "production" &&
    typeof window === "undefined" &&
    process.env.NEXT_BUILDING !== "1"
  );

export const env = createEnv({
  /**
   * Server-side variables. Reading one that fails validation stops the build and the server.
   */
  server: {
    DATABASE_URL: z.string().url(),
    /** Direct (non-pooled) URL for migrations; falls back to DATABASE_URL. */
    DATABASE_DIRECT_URL: z.string().url().optional(),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    /** Set by Vercel; the dev guard reads it. Unset anywhere else. */
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
    /** Comma-separated Supabase user ids of the super-admins. Read through `splitIdList`. */
    SUPER_ADMIN_USER_IDS: z
      .string()
      .optional()
      .transform(splitIdList)
      .pipe(z.array(z.uuid({ error: "SUPER_ADMIN_USER_IDS entries must be UUIDs" }))),
    /** Signs the admin console cookie. Required in production and preview. */
    ADMIN_SESSION_SECRET: z.string().min(32).optional(),
    /** Shared secret of server-to-server calls between the app and the rooms Worker. */
    WORKER_SECRET: z.string().min(32).optional(),
    /** Signs power-up Purchase_Proofs. The Worker holds the same value as a secret binding. */
    POWERUP_PROOF_SECRET: z.string().min(32).optional(),
    /** Override PostgreSQL prepared statement behaviour. Defaults to false for pooler URLs. */
    DB_PREPARE_STATEMENTS: z.stringbool().optional(),
    /** Maximum connections in the Postgres pool per server process. */
    DB_MAX_CONNECTIONS: z.coerce.number().int().min(1).max(100).optional(),
    /** Resend API key. Unset means console email in local development only. */
    RESEND_API_KEY: z.string().min(1).optional(),
    /** Sender address for transactional mail; required when RESEND_API_KEY is set. */
    EMAIL_FROM: z.string().min(1).optional(),
    /** PostHog Cloud project key. Unset disables server analytics. */
    POSTHOG_API_KEY: z.string().min(1).optional(),
    POSTHOG_HOST: z.string().url().optional(),
    /** Optional Sentry DSN for server error reporting in instrumentation and tRPC onError. */
    SENTRY_DSN: z.string().url().optional(),
    /** Bearer secret guarding /api/cron/*. Unset means crons run in local development only. */
    CRON_SECRET: z.string().min(1).optional(),
    /** Active payment provider adapter key (`src/server/payments/port/registry.ts`). */
    PAYMENT_PROVIDER: z.enum(["stripe", "adyen"]).default("stripe"),
    /** Adyen API key. With the merchant account and HMAC key it enables the Adyen order provider when PAYMENT_PROVIDER=adyen. */
    ADYEN_API_KEY: z.string().min(1).optional(),
    /** Adyen merchant account code. */
    ADYEN_MERCHANT_ACCOUNT: z.string().min(1).optional(),
    /** Adyen webhook HMAC key from the customer area, as hex. */
    ADYEN_HMAC_KEY: z.string().min(1).optional(),
    /** Adyen environment. `test` is refused in production. */
    ADYEN_ENVIRONMENT: z.enum(["test", "live"]).default("test"),
    /** Adyen live URL prefix (the `<prefix>-checkout-live` host). Required when ADYEN_ENVIRONMENT=live. */
    ADYEN_LIVE_URL_PREFIX: z.string().min(1).optional(),
    /** Stripe webhook signing secret per environment. Unset means the webhook answers 503. */
    STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
    /** Stripe secret or restricted API key (sk_ or rk_). Unset disables checkout and portal calls. */
    STRIPE_SECRET_KEY: z
      .string()
      .regex(/^(sk|rk)_/)
      .optional(),
    /** Supabase service role key. Bypasses row level security, so it stays server-only. */
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    /** JSON object of feature flag values, read while no flag store is connected (`feature-flags` spec). */
    FEATURE_FLAGS_OVERRIDE: z.string().min(1).optional(),
    /** Vercel Edge Config connection string for the optional flag store (`feature-flags` spec). */
    EDGE_CONFIG: z.string().min(1).optional(),
    /** HTTP base of the realtime Worker the server calls (`http://127.0.0.1:8787` locally). */
    WORKER_URL: z.string().url().optional(),
    /** Google Search Console HTML tag token. Set, every page carries the verification meta tag. */
    GOOGLE_SITE_VERIFICATION: z
      .string()
      .regex(/^[\w-]{10,100}$/)
      .optional(),
  },

  /**
   * Client-side variables. Prefix each with `NEXT_PUBLIC_`.
   */
  client: {
    /** Canonical site URL; wins over the Vercel host (`resolveSiteUrl` in site.ts). */
    NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
    /** Set by Vercel: the production host with no scheme, for example `example.vercel.app`. */
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: z
      .string()
      .regex(/^[a-z0-9.-]+(:\d+)?$/i)
      .optional(),
    /** Optional contact address for legal and refund pages; defaults to privacy@/support@ on the site host. */
    NEXT_PUBLIC_CONTACT_EMAIL: z.email().optional(),
    /** Optional PostHog browser key; enables client AnalyticsProvider when set. */
    NEXT_PUBLIC_POSTHOG_KEY: z.string().min(1).optional(),
    NEXT_PUBLIC_POSTHOG_HOST: z.string().url().optional(),
    /** Enables privacy-masked PostHog session replay when NEXT_PUBLIC_POSTHOG_KEY is set. */
    NEXT_PUBLIC_POSTHOG_REPLAY: z.stringbool().default(false),
    /** Enables PostHog click heatmaps when NEXT_PUBLIC_POSTHOG_KEY is set. */
    NEXT_PUBLIC_POSTHOG_HEATMAPS: z.stringbool().default(false),
    /** Reads the in-memory fixture ports for e2e runs on fakes. Always false in production. */
    NEXT_PUBLIC_FIXTURE_PORTS: z
      .stringbool()
      .default(false)
      .transform((on) => on && process.env.NODE_ENV !== "production"),
    /** Supabase API URL (local CLI default: http://127.0.0.1:54321). */
    NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
    /** Supabase anon (publishable) key; safe in the browser because RLS guards the data. */
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
    /** Base address of the realtime Worker, `ws://` or `wss://` (local mock: ws://localhost:8788). */
    NEXT_PUBLIC_ROOMS_URL: z
      .string()
      .regex(/^wss?:\/\//)
      .optional(),
  },

  /**
   * Next.js edge runtimes and client bundles cannot destructure `process.env`, so list each
   * variable here.
   */
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_DIRECT_URL: process.env.DATABASE_DIRECT_URL,
    NODE_ENV: process.env.NODE_ENV,
    VERCEL_ENV: process.env.VERCEL_ENV,
    SUPER_ADMIN_USER_IDS: process.env.SUPER_ADMIN_USER_IDS,
    ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
    POWERUP_PROOF_SECRET: process.env.POWERUP_PROOF_SECRET,
    WORKER_SECRET: process.env.WORKER_SECRET,
    DB_PREPARE_STATEMENTS: process.env.DB_PREPARE_STATEMENTS,
    DB_MAX_CONNECTIONS: process.env.DB_MAX_CONNECTIONS,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    POSTHOG_API_KEY: process.env.POSTHOG_API_KEY,
    POSTHOG_HOST: process.env.POSTHOG_HOST,
    SENTRY_DSN: process.env.SENTRY_DSN,
    CRON_SECRET: process.env.CRON_SECRET,
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
    ADYEN_API_KEY: process.env.ADYEN_API_KEY,
    ADYEN_MERCHANT_ACCOUNT: process.env.ADYEN_MERCHANT_ACCOUNT,
    ADYEN_HMAC_KEY: process.env.ADYEN_HMAC_KEY,
    ADYEN_ENVIRONMENT: process.env.ADYEN_ENVIRONMENT,
    ADYEN_LIVE_URL_PREFIX: process.env.ADYEN_LIVE_URL_PREFIX,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    FEATURE_FLAGS_OVERRIDE: process.env.FEATURE_FLAGS_OVERRIDE,
    EDGE_CONFIG: process.env.EDGE_CONFIG,
    WORKER_URL: process.env.WORKER_URL,
    GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL:
      process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_POSTHOG_REPLAY: process.env.NEXT_PUBLIC_POSTHOG_REPLAY,
    NEXT_PUBLIC_POSTHOG_HEATMAPS: process.env.NEXT_PUBLIC_POSTHOG_HEATMAPS,
    NEXT_PUBLIC_FIXTURE_PORTS: process.env.NEXT_PUBLIC_FIXTURE_PORTS,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_ROOMS_URL: process.env.NEXT_PUBLIC_ROOMS_URL,
  },
  /**
   * Set `SKIP_ENV_VALIDATION` to skip validation in tooling such as Storybook or knip.
   * Ignored in production (see `skipValidation` above).
   */
  skipValidation,
  /**
   * Treat empty strings as undefined, so `SOME_VAR=''` fails a required variable.
   */
  emptyStringAsUndefined: true,
  /**
   * Name every failing variable in the boot error.
   * @param {readonly { path?: readonly (PropertyKey | { key: PropertyKey })[]; message: string }[]} issues
   * @returns {never}
   */
  onValidationError: (issues) => {
    const names = issues.map((issue) => {
      const path = (issue.path ?? []).map((segment) =>
        String(typeof segment === "object" ? segment.key : segment),
      );
      return `${path.join(".") || "?"}: ${issue.message}`;
    });
    throw new Error(`Invalid environment variables: ${names.join("; ")}`);
  },
});

/**
 * Interpret a boolean env flag safely even when SKIP_ENV_VALIDATION leaves raw strings.
 * @param {unknown} value
 * @returns {boolean}
 */
export const isEnvTrue = (value) => value === true || value === "true";

/**
 * Fail closed at boot on the server: preview and production require every "Req" variable
 * of the environment matrix, production also requires `NEXT_PUBLIC_SITE_URL`, and mail
 * needs a sender when it is on.
 */
if (typeof window === "undefined" && !skipValidation) {
  const isBuilding = process.env.NEXT_BUILDING === "1";
  const isPreview = !isBuilding && env.VERCEL_ENV === "preview";
  const isProduction =
    !isBuilding &&
    (env.VERCEL_ENV === "production" ||
      (env.NODE_ENV === "production" && env.VERCEL_ENV !== "preview"));

  if (isPreview || isProduction) {
    /** @type {readonly [string, unknown][]} */
    const required = [
      ["NEXT_PUBLIC_SUPABASE_URL", env.NEXT_PUBLIC_SUPABASE_URL],
      ["NEXT_PUBLIC_SUPABASE_ANON_KEY", env.NEXT_PUBLIC_SUPABASE_ANON_KEY],
      ["SUPER_ADMIN_USER_IDS", env.SUPER_ADMIN_USER_IDS.length > 0],
      ["ADMIN_SESSION_SECRET", env.ADMIN_SESSION_SECRET],
      ["WORKER_URL", env.WORKER_URL],
      ["WORKER_SECRET", env.WORKER_SECRET],
      ["POWERUP_PROOF_SECRET", env.POWERUP_PROOF_SECRET],
      ["NEXT_PUBLIC_ROOMS_URL", env.NEXT_PUBLIC_ROOMS_URL],
      ["STRIPE_SECRET_KEY", env.STRIPE_SECRET_KEY],
      ["STRIPE_WEBHOOK_SECRET", env.STRIPE_WEBHOOK_SECRET],
      ["CRON_SECRET", env.CRON_SECRET],
    ];
    for (const [name, present] of required) {
      if (!present) {
        throw new Error(`${name} must be set in production and preview environments.`);
      }
    }
  }
  if (isProduction && !env.NEXT_PUBLIC_SITE_URL) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be set in production environments.");
  }
  if (isProduction && !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must be set in production environments.");
  }
  if (isProduction && env.ADYEN_API_KEY && env.ADYEN_ENVIRONMENT !== "live") {
    throw new Error("ADYEN_ENVIRONMENT must be live when ADYEN_API_KEY is set in production.");
  }
  if (env.ADYEN_API_KEY && env.ADYEN_ENVIRONMENT === "live" && !env.ADYEN_LIVE_URL_PREFIX) {
    throw new Error("ADYEN_LIVE_URL_PREFIX is required when ADYEN_ENVIRONMENT is live.");
  }
  if (env.RESEND_API_KEY && !env.EMAIL_FROM) {
    throw new Error("EMAIL_FROM is required when RESEND_API_KEY is set.");
  }
}
