import { describe, expect, it, vi } from "vitest";
import type { SessionUser } from "./index";
import { createReadyCache, forgetReady } from "./ready-cache";

const session = (id: string, linked = false, provider: string | null = null): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked,
  provider,
});
const db = {} as never;

describe("createReadyCache", () => {
  it("runs the check once per player inside the TTL, then again after it", async () => {
    let clock = 0;
    const ensure = vi.fn(async () => "ready" as const);
    const check = createReadyCache(ensure, { ttlMs: 1_000, now: () => clock });
    await check(db, session("a"));
    await check(db, session("a"));
    expect(ensure).toHaveBeenCalledTimes(1);
    clock = 1_001;
    await check(db, session("a"));
    expect(ensure).toHaveBeenCalledTimes(2);
  });

  it("keys on the player, so another player or a newly linked session is checked", async () => {
    const ensure = vi.fn(async () => "ready" as const);
    const check = createReadyCache(ensure, { ttlMs: 1_000, now: () => 0 });
    await check(db, session("a"));
    await check(db, session("b"));
    await check(db, session("a", true, "google"));
    expect(ensure).toHaveBeenCalledTimes(3);
  });

  it("never caches a merged guest or a failed check", async () => {
    const ensure = vi
      .fn<() => Promise<"ready" | "merged">>()
      .mockResolvedValueOnce("merged")
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue("ready");
    const check = createReadyCache(ensure, { ttlMs: 1_000, now: () => 0 });
    expect(await check(db, session("a"))).toBe("merged");
    await expect(check(db, session("a"))).rejects.toThrow("down");
    expect(await check(db, session("a"))).toBe("ready");
    expect(ensure).toHaveBeenCalledTimes(3);
  });

  it("stays bounded", async () => {
    const ensure = vi.fn(async () => "ready" as const);
    const check = createReadyCache(ensure, { ttlMs: 1_000, now: () => 0, maxEntries: 2 });
    await check(db, session("a"));
    await check(db, session("b"));
    await check(db, session("c"));
    await check(db, session("a"));
    expect(ensure).toHaveBeenCalledTimes(4);
  });

  it("rechecks a user forgotten after a merge", async () => {
    const ensure = vi.fn(async () => "ready" as const);
    const check = createReadyCache(ensure, { ttlMs: 1_000, now: () => 0 });
    await check(db, session("a"));
    await check(db, session("b"));
    forgetReady("a");
    await check(db, session("a"));
    await check(db, session("b"));
    expect(ensure).toHaveBeenCalledTimes(3);
  });
});
