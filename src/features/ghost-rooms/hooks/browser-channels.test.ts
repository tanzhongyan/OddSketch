import { afterEach, describe, expect, it, vi } from "vitest";

let base: string | null = null;

vi.mock("../realtime/endpoint", () => ({ roomsBaseUrl: () => base }));
vi.mock("~/features/auth", () => ({
  ensureGuestSession: async () => {},
  getAccessToken: () => "tok",
  getSupabaseBrowserClient: () => ({}),
}));

const { browserRoomDirectory } = await import("./browser-channels");

/** Which adapter a base URL gets: the tRPC client is called, or the mock server over fetch. */
async function adapterFor(url: string | null): Promise<"none" | "trpc" | "http"> {
  base = url;
  let used: "trpc" | "http" | null = null;
  const fetchSpy = vi.fn(async () => {
    used = "http";
    return new Response(JSON.stringify({ code: "ABCD" }), { status: 201 });
  });
  vi.stubGlobal("fetch", fetchSpy);
  const client = {
    rooms: {
      create: {
        mutate: async () => {
          used = "trpc";
          return { code: "ABCD" };
        },
      },
    },
  };
  const directory = browserRoomDirectory(client);
  if (!directory) return "none";
  await directory.create({} as never).catch(() => {});
  return used ?? "none";
}

afterEach(() => vi.unstubAllGlobals());

describe("browserRoomDirectory", () => {
  it.each([
    ["the real Worker port 8787", "ws://127.0.0.1:8787", "trpc"],
    ["the mock room server port 8788", "ws://localhost:8788", "http"],
    ["a deployed Worker", "wss://rooms.example.com", "trpc"],
    ["no Worker address", null, "none"],
  ] as const)("for %s", async (_name, url, expected) => {
    expect(await adapterFor(url)).toBe(expected);
  });
});
