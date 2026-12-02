import { afterEach, describe, expect, it, vi } from "vitest";

/** Loads the module with `env` returning `raw`, as t3-env does: a boolean when validated, a string when skipped. */
async function load(nodeEnv: string, raw: unknown) {
  vi.resetModules();
  vi.doMock("~/shared/config/env", () => ({
    env: { NODE_ENV: nodeEnv, NEXT_PUBLIC_FIXTURE_PORTS: raw },
    isEnvTrue: (value: unknown) => value === true || value === "true",
  }));
  return (await import("./fixture-ports")).FIXTURE_PORTS;
}

describe("FIXTURE_PORTS", () => {
  afterEach(() => {
    vi.doUnmock("~/shared/config/env");
  });

  it("never serves fixtures in production, validated or raw", async () => {
    expect(await load("production", true)).toBe(false);
    expect(await load("production", "true")).toBe(false);
    expect(await load("production", "1")).toBe(false);
  });

  it("treats raw '0' and 'false' as off", async () => {
    expect(await load("development", "0")).toBe(false);
    expect(await load("development", "false")).toBe(false);
  });

  it("is on outside production when asked for", async () => {
    expect(await load("development", true)).toBe(true);
    expect(await load("development", "true")).toBe(true);
  });
});
