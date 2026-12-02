import { describe, expect, it, vi } from "vitest";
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

  it("reads nothing and never fetches when no connection string is set", () => {
    const fetcher = vi.fn();
    const cache = createEdgeFlagCache({ connection: undefined, fetcher, now: () => 0 });
    expect(cache.read()).toEqual({});
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("is empty on the first read, then holds the store values for 60 seconds", async () => {
    let clock = 0;
    const fetcher = vi.fn(async () => json({ cosmetics_shop: true }));
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: () => clock });
    expect(cache.read()).toEqual({});
    await cache.refreshing();
    clock = 59_000;
    expect(cache.read()).toEqual({ cosmetics_shop: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    clock = 61_000;
    cache.read();
    await cache.refreshing();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("keeps the last good values when a refresh fails, and turns nothing on", async () => {
    let clock = 0;
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ sponsor_page: true }))
      .mockRejectedValueOnce(new Error("offline"));
    const cache = createEdgeFlagCache({ connection: CONNECTION, fetcher, now: () => clock });
    cache.read();
    await cache.refreshing();
    clock = 61_000;
    cache.read();
    await cache.refreshing();
    expect(cache.read()).toEqual({ sponsor_page: true });
  });

  it("treats a failed first read or a non-object body as no values", async () => {
    const bad = createEdgeFlagCache({
      connection: CONNECTION,
      fetcher: async () => json({}, false),
      now: () => 0,
    });
    bad.read();
    await bad.refreshing();
    expect(bad.read()).toEqual({});
    const array = createEdgeFlagCache({
      connection: CONNECTION,
      fetcher: async () => json([1]),
      now: () => 0,
    });
    array.read();
    await array.refreshing();
    expect(array.read()).toEqual({});
  });
});

describe("createEdgeFlagCache timeout", () => {
  it("passes an abort signal and clears inFlight when the fetch hangs", async () => {
    const CONN = "https://edge-config.vercel.com/ecfg_abc123?token=tok_1";
    let clock = 0;
    const fetcher = vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const cache = createEdgeFlagCache({ connection: CONN, fetcher, now: () => clock });
    cache.read();
    await cache.refreshing();
    clock = 61_000;
    cache.read();
    await cache.refreshing();
    expect(fetcher).toHaveBeenCalledTimes(2);
  }, 10_000);
});
