import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "./analytics";

describe("track (client analytics)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("posts a client-allowed event as JSON to /api/analytics and reports tracked on ok", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      track({ event: "cta_clicked", properties: { place: "hero", count: 2 } }),
    ).resolves.toEqual({ tracked: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/analytics");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      event: "cta_clicked",
      properties: { place: "hero", count: 2 },
    });
  });

  it("reports tracked false when the server answers with an error status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response("nope", { status: 429 })),
    );
    await expect(track({ event: "impression" })).resolves.toEqual({ tracked: false });
  });

  it("reports tracked false instead of throwing when the network request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(track({ event: "impression" })).resolves.toEqual({ tracked: false });
  });

  it("sends nothing for a server-only event", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const forged = { event: "vote" } as unknown as Parameters<typeof track>[0];
    await expect(track(forged)).resolves.toEqual({ tracked: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends nothing when a property value is longer than 500 characters", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      track({ event: "feature_used", properties: { note: "x".repeat(501) } }),
    ).resolves.toEqual({ tracked: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends nothing when there are more than 20 properties", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const properties = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`k${i}`, i]));
    await expect(track({ event: "feature_used", properties })).resolves.toEqual({
      tracked: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
