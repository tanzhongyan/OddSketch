import { afterEach, describe, expect, it, vi } from "vitest";

let base: string | null = null;

vi.mock("../realtime/endpoint", () => ({ roomsBaseUrl: () => base }));
vi.mock("~/features/auth", () => ({
  ensureGuestSession: async () => {},
  getAccessToken: () => "tok",
  getSupabaseBrowserClient: () => ({}),
}));

const { browserRoomDirectory, openRoomChannel, roomExists } = await import("./browser-channels");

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

describe("roomExists", () => {
  const lookupClient = (answer: () => Promise<unknown>) => {
    const query = vi.fn(answer);
    return { client: { rooms: { lookup: { query } } }, query };
  };

  it("asks rooms.lookup on the app's own origin for the real Worker, never the Worker itself", async () => {
    base = "wss://rooms.example.com";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { client, query } = lookupClient(async () => ({ code: "ABCD" }));
    expect(await roomExists("ABCD", client)).toBe(true);
    expect(query).toHaveBeenCalledWith({ code: "ABCD" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("says no for room_not_found or a malformed code, and yes when it cannot tell", async () => {
    base = "wss://rooms.example.com";
    const failing = (data: unknown) => lookupClient(() => Promise.reject({ data })).client;
    expect(await roomExists("ZZZZ", failing({ appCode: "room_not_found" }))).toBe(false);
    expect(await roomExists("abc1", failing({ code: "BAD_REQUEST" }))).toBe(false);
    expect(await roomExists("ABCD", failing({ code: "INTERNAL_SERVER_ERROR" }))).toBe(true);
  });

  it("asks the mock room server directly", async () => {
    base = "ws://localhost:8788";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    const { client, query } = lookupClient(async () => ({}));
    expect(await roomExists("ZZZZ", client)).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
});

describe("openRoomChannel", () => {
  it("opens the room socket with the token and the player's handle in the query", async () => {
    base = "wss://rooms.example.com";
    const urls: string[] = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        constructor(url: string) {
          urls.push(url);
        }
        close() {}
      },
    );
    const channel = openRoomChannel("ABCD", () => "Moody Teapot 4821");
    await vi.waitFor(() => expect(urls).toHaveLength(1));
    expect(urls[0]).toBe(
      "wss://rooms.example.com/rooms/ABCD?token=tok&handle=Moody%20Teapot%204821",
    );
    channel?.close();
  });
});
