import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const loadEnv = async (overrides: Record<string, string | undefined>) => {
  vi.resetModules();
  // Unit runs may have no DATABASE_URL exported; the env schema only needs a well-formed one.
  vi.stubEnv("DATABASE_URL", "postgresql://postgres:password@localhost:5432/unit_test_unused");
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      vi.stubEnv(key, "");
    } else {
      vi.stubEnv(key, value);
    }
  }
  return import("./env");
};

const envSource = readFileSync(path.resolve(import.meta.dirname, "env.js"), "utf8");

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";

const PREVIEW_REQUIRED: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  SUPER_ADMIN_USER_IDS: ID_A,
  ADMIN_SESSION_SECRET: "a".repeat(32),
  WORKER_URL: "https://rooms.example.com",
  WORKER_SECRET: "w".repeat(32),
  POWERUP_PROOF_SECRET: "p".repeat(32),
  NEXT_PUBLIC_ROOMS_URL: "wss://rooms.example.com",
  OPENAI_API_KEY: "sk-test-openai",
  STRIPE_SECRET_KEY: "sk_test_123",
  STRIPE_WEBHOOK_SECRET: "whsec_test_123",
  CRON_SECRET: "c".repeat(32),
};

const PRODUCTION_REQUIRED: Record<string, string> = {
  ...PREVIEW_REQUIRED,
  NEXT_PUBLIC_SITE_URL: "https://a.example",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
};

describe("preview and production boot guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(Object.keys(PREVIEW_REQUIRED))(
    "throws naming %s in VERCEL_ENV=preview when unset",
    async (missingKey) => {
      await expect(
        loadEnv({
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
          NEXT_BUILDING: "",
          ...PREVIEW_REQUIRED,
          [missingKey]: undefined,
        }),
      ).rejects.toThrow(new RegExp(missingKey));
    },
  );

  it.each(Object.keys(PRODUCTION_REQUIRED))(
    "throws naming %s in VERCEL_ENV=production when unset",
    async (missingKey) => {
      await expect(
        loadEnv({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          NEXT_BUILDING: "",
          ...PRODUCTION_REQUIRED,
          [missingKey]: undefined,
        }),
      ).rejects.toThrow(new RegExp(missingKey));
    },
  );

  it("boots in VERCEL_ENV=preview without NEXT_PUBLIC_SITE_URL", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        NEXT_BUILDING: "",
        ...PREVIEW_REQUIRED,
        NEXT_PUBLIC_SITE_URL: undefined,
      }),
    ).resolves.toBeDefined();
  });

  it("requires NEXT_PUBLIC_SITE_URL in VERCEL_ENV=production even when Vercel host is set", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_BUILDING: "",
        ...PREVIEW_REQUIRED,
        NEXT_PUBLIC_SITE_URL: undefined,
        NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "b.example",
      }),
    ).rejects.toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it("boots in VERCEL_ENV=production when every required variable is set", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_BUILDING: "",
        ...PRODUCTION_REQUIRED,
      }),
    ).resolves.toBeDefined();
  });

  it("refuses a test-environment Adyen key in production, and accepts a live one", async () => {
    const base = {
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      NEXT_BUILDING: "",
      ...PRODUCTION_REQUIRED,
      PAYMENT_PROVIDER: "adyen",
      ADYEN_API_KEY: "AQE-key",
      ADYEN_MERCHANT_ACCOUNT: "OddSketchECOM",
      ADYEN_HMAC_KEY: "ab".repeat(32),
    };
    await expect(loadEnv({ ...base, ADYEN_ENVIRONMENT: "test" })).rejects.toThrow(
      /ADYEN_ENVIRONMENT/,
    );
    await expect(
      loadEnv({ ...base, ADYEN_ENVIRONMENT: "live", ADYEN_LIVE_URL_PREFIX: "abc123-company" }),
    ).resolves.toBeDefined();
    await expect(
      loadEnv({ ...base, ADYEN_ENVIRONMENT: "test", VERCEL_ENV: "preview" }),
    ).resolves.toBeDefined();
  });

  it("does not throw in development or test when optional variables are unset", async () => {
    const cleared = Object.fromEntries(
      Object.keys(PRODUCTION_REQUIRED).map((key) => [key, undefined]),
    );
    await expect(loadEnv({ NODE_ENV: "development", ...cleared })).resolves.toBeDefined();
    await expect(loadEnv({ NODE_ENV: "test", ...cleared })).resolves.toBeDefined();
  });

  it("does not throw during next build in preview or production", async () => {
    const cleared = Object.fromEntries(
      Object.keys(PRODUCTION_REQUIRED).map((key) => [key, undefined]),
    );
    await expect(
      loadEnv({ NODE_ENV: "production", VERCEL_ENV: "preview", NEXT_BUILDING: "1", ...cleared }),
    ).resolves.toBeDefined();
    await expect(
      loadEnv({ NODE_ENV: "production", VERCEL_ENV: "production", NEXT_BUILDING: "1", ...cleared }),
    ).resolves.toBeDefined();
  });

  it("ignores SKIP_ENV_VALIDATION under NODE_ENV=production", async () => {
    const cleared = Object.fromEntries(
      Object.keys(PRODUCTION_REQUIRED).map((key) => [key, undefined]),
    );
    await expect(
      loadEnv({
        NODE_ENV: "production",
        VERCEL_ENV: undefined,
        NEXT_BUILDING: "",
        SKIP_ENV_VALIDATION: "1",
        ...cleared,
      }),
    ).rejects.toThrow(/must be set in production/);
  });

  it("never lists SUPABASE_SERVICE_ROLE_KEY under client", () => {
    const clientBlock = envSource.match(/client:\s*\{([\s\S]*?)\n {2}\},/);
    expect(clientBlock).not.toBeNull();
    expect(clientBlock?.[1]).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("env.js no longer mentions TRUST_IDENTITY_HEADER", () => {
    expect(envSource).not.toContain("TRUST_IDENTITY_HEADER");
  });
});

describe("super-admin list", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("trims, drops empty entries and duplicates", async () => {
    const { env } = await loadEnv({ SUPER_ADMIN_USER_IDS: ` ${ID_A}, ,${ID_B},${ID_A} ` });
    expect(env.SUPER_ADMIN_USER_IDS).toEqual([ID_A, ID_B]);
  });

  it("is empty when unset", async () => {
    const { env } = await loadEnv({ SUPER_ADMIN_USER_IDS: undefined });
    expect(env.SUPER_ADMIN_USER_IDS).toEqual([]);
  });

  it("fails boot naming the variable on an entry that is not a UUID", async () => {
    await expect(loadEnv({ SUPER_ADMIN_USER_IDS: `${ID_A},root-user` })).rejects.toThrow(
      /SUPER_ADMIN_USER_IDS/,
    );
  });

  it("env.js has no ADMIN_USER_IDS entry", () => {
    expect(envSource).not.toMatch(/\bADMIN_USER_IDS\b/);
  });
});

describe("secret length and client exposure", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["ADMIN_SESSION_SECRET", "WORKER_SECRET", "POWERUP_PROOF_SECRET"])(
    "rejects %s shorter than 32 characters and keeps it server-only",
    async (secretKey) => {
      await expect(loadEnv({ [secretKey]: "short" })).rejects.toThrow(new RegExp(secretKey));
      const clientBlock = envSource.match(/client:\s*\{([\s\S]*?)\n {2}\},/);
      expect(clientBlock?.[1]).not.toContain(secretKey);
    },
  );
});

describe("NEXT_PUBLIC_CONTACT_EMAIL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts a valid email, allows unset, and rejects a malformed value", async () => {
    const { env: valid } = await loadEnv({ NEXT_PUBLIC_CONTACT_EMAIL: "support@example.com" });
    expect(valid.NEXT_PUBLIC_CONTACT_EMAIL).toBe("support@example.com");

    const { env: unset } = await loadEnv({ NEXT_PUBLIC_CONTACT_EMAIL: undefined });
    expect(unset.NEXT_PUBLIC_CONTACT_EMAIL).toBeUndefined();

    await expect(loadEnv({ NEXT_PUBLIC_CONTACT_EMAIL: "not-an-email" })).rejects.toThrow(
      /NEXT_PUBLIC_CONTACT_EMAIL/,
    );
  });
});
