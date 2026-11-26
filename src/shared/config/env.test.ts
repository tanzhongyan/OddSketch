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
