import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const loadEnv = async (overrides: Record<string, string | undefined>) => {
  vi.resetModules();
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

describe("Supabase boot guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws naming NEXT_PUBLIC_SUPABASE_URL in production when unset", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        NEXT_BUILDING: "",
        NEXT_PUBLIC_SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      }),
    ).rejects.toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("throws naming NEXT_PUBLIC_SUPABASE_ANON_KEY in production when unset", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        NEXT_BUILDING: "",
        NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
      }),
    ).rejects.toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  });

  it("throws in a Vercel preview deployment when a Supabase variable is unset", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "development",
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      }),
    ).rejects.toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("does not throw in development or test when both are unset", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
      }),
    ).resolves.toBeDefined();
    await expect(
      loadEnv({
        NODE_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
      }),
    ).resolves.toBeDefined();
  });

  it("does not throw during next build", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        NEXT_BUILDING: "1",
        NEXT_PUBLIC_SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
      }),
    ).resolves.toBeDefined();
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

  const idA = "11111111-1111-4111-8111-111111111111";
  const idB = "22222222-2222-4222-8222-222222222222";

  it("trims, drops empty entries and duplicates", async () => {
    const { env } = await loadEnv({ SUPER_ADMIN_USER_IDS: ` ${idA}, ,${idB},${idA} ` });
    expect(env.SUPER_ADMIN_USER_IDS).toEqual([idA, idB]);
  });

  it("is empty when unset", async () => {
    const { env } = await loadEnv({ SUPER_ADMIN_USER_IDS: undefined });
    expect(env.SUPER_ADMIN_USER_IDS).toEqual([]);
  });

  it("fails boot naming the variable on an entry that is not a UUID", async () => {
    await expect(loadEnv({ SUPER_ADMIN_USER_IDS: `${idA},root-user` })).rejects.toThrow(
      /SUPER_ADMIN_USER_IDS/,
    );
  });

  it("env.js has no ADMIN_USER_IDS entry", () => {
    expect(envSource).not.toMatch(/\bADMIN_USER_IDS\b/);
  });
});

describe("admin session secret", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const production = {
    NODE_ENV: "production",
    NEXT_BUILDING: "",
    NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    NEXT_PUBLIC_SITE_URL: "https://a.example",
  };

  it("fails boot in production when unset", async () => {
    await expect(loadEnv({ ...production, ADMIN_SESSION_SECRET: undefined })).rejects.toThrow(
      /ADMIN_SESSION_SECRET/,
    );
  });

  it("rejects a secret shorter than 32 characters", async () => {
    await expect(loadEnv({ ADMIN_SESSION_SECRET: "short" })).rejects.toThrow(
      /ADMIN_SESSION_SECRET/,
    );
  });

  it("boots in production with a 32-character secret", async () => {
    await expect(
      loadEnv({
        ...production,
        ADMIN_SESSION_SECRET: "s".repeat(32),
        POWERUP_PROOF_SECRET: "p".repeat(32),
      }),
    ).resolves.toBeDefined();
  });

  it("is server-only", () => {
    const clientBlock = envSource.match(/client:\s*\{([\s\S]*?)\n {2}\},/);
    expect(clientBlock?.[1]).not.toContain("ADMIN_SESSION_SECRET");
    expect(clientBlock?.[1]).not.toContain("SUPER_ADMIN_USER_IDS");
  });
});

describe("power-up proof secret", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails boot in production when unset", async () => {
    await expect(
      loadEnv({
        NODE_ENV: "production",
        NEXT_BUILDING: "",
        NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
        ADMIN_SESSION_SECRET: "s".repeat(32),
        POWERUP_PROOF_SECRET: undefined,
      }),
    ).rejects.toThrow(/POWERUP_PROOF_SECRET/);
  });

  it("rejects a secret shorter than 32 characters and stays server-only", async () => {
    await expect(loadEnv({ POWERUP_PROOF_SECRET: "short" })).rejects.toThrow(
      /POWERUP_PROOF_SECRET/,
    );
    const clientBlock = envSource.match(/client:\s*\{([\s\S]*?)\n {2}\},/);
    expect(clientBlock?.[1]).not.toContain("POWERUP_PROOF_SECRET");
  });
});

describe("site URL boot guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const production = {
    NODE_ENV: "production",
    NEXT_BUILDING: "",
    NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    ADMIN_SESSION_SECRET: "s".repeat(32),
    POWERUP_PROOF_SECRET: "p".repeat(32),
  };

  it("throws in production when neither site variable is set", async () => {
    await expect(
      loadEnv({
        ...production,
        NEXT_PUBLIC_SITE_URL: undefined,
        NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: undefined,
      }),
    ).rejects.toThrow("Set NEXT_PUBLIC_SITE_URL or deploy on Vercel");
  });

  it("boots in production with either site variable", async () => {
    await expect(
      loadEnv({ ...production, NEXT_PUBLIC_SITE_URL: "https://a.example" }),
    ).resolves.toBeDefined();
    await expect(
      loadEnv({ ...production, NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "b.example" }),
    ).resolves.toBeDefined();
  });

  it("does not throw during next build", async () => {
    await expect(
      loadEnv({
        ...production,
        NEXT_BUILDING: "1",
        NEXT_PUBLIC_SITE_URL: undefined,
        NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: undefined,
      }),
    ).resolves.toBeDefined();
  });
});
