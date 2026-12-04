import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEdgeFlagCache, parseEdgeConfig } from "./edge-config";

const CONNECTION = "https://edge-config.vercel.com/ecfg_abc123?token=tok_1";

describe("parseEdgeConfig", () => {
  it("reads the items URL and token from a connection string", () => {
    expect(parseEdgeConfig(CONNECTION)).toEqual({
      url: "https://edge-config.vercel.com/ecfg_abc123/items",
      token: "tok_1",
    });
  });

  it.each([undefined, "", "not a url", "https://edge-config.vercel.com/ecfg_abc123"])(
    "returns null for %s",
    (value) => {
      expect(parseEdgeConfig(value)).toBeNull();
    },
  );
});

describe("createEdgeFlagCache", () => {
  const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;
  const slow = (ms: number, body: unknown) => async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    return json(body);
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads nothing and never fetches when no connection string is set", async () => {
    const fetcher = vi.fn();
    const cache = createEdgeFlagCache({ connection: undefined, fetcher });
    expect(await cache.read()).toEqual({});
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("awaits the fetch on a cold read, then serves cached values for 60 seconds", async () => {
    const fetcher = vi.fn(async () => json({ cosmetics_shop: true }));
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: Date.now });
    expect(await cache.read()).toEqual({ cosmetics_shop: true });
    vi.advanceTimersByTime(59_000);
    expect(await cache.read()).toEqual({ cosmetics_shop: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("gives up after 500 ms on a slow cold fetch, then picks the value up later", async () => {
    const fetcher = vi.fn(slow(1_000, { cosmetics_shop: true }));
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: Date.now });
    const first = cache.read();
    await vi.advanceTimersByTimeAsync(500);
    expect(await first).toEqual({});
    await vi.advanceTimersByTimeAsync(600);
    expect(await cache.read()).toEqual({ cosmetics_shop: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("returns no values on a failed fetch and retries after 5 seconds", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(json({ sponsor_page: true }));
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: Date.now });
    expect(await cache.read()).toEqual({});
    vi.advanceTimersByTime(4_000);
    expect(await cache.read()).toEqual({});
    expect(fetcher).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_500);
    expect(await cache.read()).toEqual({ sponsor_page: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("treats a non-ok or non-object response as a failed fetch", async () => {
    for (const fetcher of [async () => json({}, false), async () => json([1])]) {
      const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: Date.now });
      expect(await cache.read()).toEqual({});
    }
  });

  it("serves the last good values at once while a stale refresh runs, and when it fails", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ cosmetics_shop: true }))
      .mockImplementationOnce(slow(3_000, { cosmetics_shop: false }))
      .mockRejectedValueOnce(new Error("offline"));
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: Date.now });
    await cache.read();
    vi.advanceTimersByTime(61_000);
    expect(await cache.read()).toEqual({ cosmetics_shop: true });
    await vi.advanceTimersByTimeAsync(3_100);
    expect(await cache.read()).toEqual({ cosmetics_shop: false });
    vi.advanceTimersByTime(61_000);
    expect(await cache.read()).toEqual({ cosmetics_shop: false });
    await cache.refreshing();
    expect(await cache.read()).toEqual({ cosmetics_shop: false });
  });

  it("aborts a hung fetch and clears the in-flight refresh", async () => {
    const fetcher = vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: Date.now });
    const first = cache.read();
    await vi.advanceTimersByTimeAsync(2_100);
    expect(await first).toEqual({});
    await cache.refreshing();
    vi.advanceTimersByTime(6_000);
    const second = cache.read();
    await vi.advanceTimersByTimeAsync(2_100);
    await second;
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
