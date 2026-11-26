import { describe, expect, it } from "vitest";
import { assertNotProductionEnv } from "./unseed";

describe("assertNotProductionEnv", () => {
  it.each([{ NODE_ENV: "production" }, { VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }])(
    "assertNotProductionEnv refuses %o",
    (env) => {
      const expectedVar = "NODE_ENV" in env ? "NODE_ENV" : "VERCEL_ENV";
      expect(() => assertNotProductionEnv(env)).toThrow(new RegExp(expectedVar));
    },
  );

  it("allows development and test", () => {
    expect(() => assertNotProductionEnv({ NODE_ENV: "development" })).not.toThrow();
    expect(() => assertNotProductionEnv({ NODE_ENV: "test" })).not.toThrow();
    expect(() => assertNotProductionEnv({})).not.toThrow();
    expect(() =>
      assertNotProductionEnv({ NODE_ENV: "development", VERCEL_ENV: "development" }),
    ).not.toThrow();
  });
});
