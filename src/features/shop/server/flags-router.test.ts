import { routeContract } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";

const flagEnv = vi.hoisted(() => ({
  FEATURE_FLAGS_OVERRIDE: undefined as string | undefined,
  NODE_ENV: "production" as string,
}));
vi.mock("~/shared/config/env", async (importOriginal) => {
  const original = await importOriginal<typeof import("~/shared/config/env")>();
  return {
    env: new Proxy(original.env, {
      get: (target, key) =>
        key in flagEnv ? flagEnv[key as keyof typeof flagEnv] : Reflect.get(target, key),
    }),
  };
});
vi.mock("~/server/auth/players", () => ({ ensurePlayer: async () => {} }));

import { callerAs } from "~/server/api/test-session";
import { flagsRouter } from "./flags-router";

const call = () => callerAs(null, flagsRouter).get();

describe("flags.get", () => {
  it("answers a caller with no session with both flags off in production by default", async () => {
    flagEnv.FEATURE_FLAGS_OVERRIDE = undefined;
    flagEnv.NODE_ENV = "production";
    await expect(call()).resolves.toEqual({ cosmetics_shop: false, sponsor_page: false });
  });

  it("answers both flags off outside production when nothing is set", async () => {
    flagEnv.FEATURE_FLAGS_OVERRIDE = undefined;
    flagEnv.NODE_ENV = "development";
    await expect(call()).resolves.toEqual({ cosmetics_shop: false, sponsor_page: false });
  });

  it("reads each flag from the override", async () => {
    flagEnv.FEATURE_FLAGS_OVERRIDE = '{"cosmetics_shop":true,"sponsor_page":false}';
    flagEnv.NODE_ENV = "production";
    await expect(call()).resolves.toEqual({ cosmetics_shop: true, sponsor_page: false });
  });

  it("returns exactly the contract shape", async () => {
    flagEnv.FEATURE_FLAGS_OVERRIDE = '{"sponsor_page":true,"extra":true}';
    flagEnv.NODE_ENV = "development";
    const flags = await call();
    expect(routeContract["flags.get"].output.parse(flags)).toEqual({
      cosmetics_shop: false,
      sponsor_page: true,
    });
  });
});
