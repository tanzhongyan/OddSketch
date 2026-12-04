import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// env is parsed once when its module loads, so each case stubs the variable,
// reloads the modules, and restores the environment afterwards.
async function roomsBaseUrlWith(value: string) {
  vi.stubEnv("NEXT_PUBLIC_ROOMS_URL", value);
  vi.resetModules();
  const { roomsBaseUrl } = await import("./endpoint");
  return roomsBaseUrl();
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("roomsBaseUrl", () => {
  it("is null when the deployment has no rooms Worker configured", async () => {
    expect(await roomsBaseUrlWith("")).toBeNull();
  });

  it("returns a wss URL unchanged when it has no trailing slash", async () => {
    expect(await roomsBaseUrlWith("wss://rooms.example.com")).toBe("wss://rooms.example.com");
  });

  it("drops exactly one trailing slash", async () => {
    expect(await roomsBaseUrlWith("wss://rooms.example.com/")).toBe("wss://rooms.example.com");
  });

  it("keeps a port and a path, so the local mock on 8788 is not altered", async () => {
    expect(await roomsBaseUrlWith("ws://localhost:8788")).toBe("ws://localhost:8788");
    expect(await roomsBaseUrlWith("ws://localhost:8788/rooms/")).toBe("ws://localhost:8788/rooms");
  });

  it("refuses a URL that is not ws or wss at env validation", async () => {
    await expect(roomsBaseUrlWith("https://rooms.example.com")).rejects.toThrow();
  });
});
