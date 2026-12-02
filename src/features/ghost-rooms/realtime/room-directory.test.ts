import { describe, expect, it } from "vitest";
import { makeSettings } from "../testing/room-fixtures";
import {
  createHttpRoomDirectory,
  PublicRoomsFullError,
  RoomRateLimitedError,
} from "./room-directory";

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  (async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;

describe("createHttpRoomDirectory", () => {
  it("posts the settings to the http origin and returns the code", async () => {
    let seen: { url: string; init: RequestInit | undefined } | null = null;
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ code: "ABCD" }), { status: 200 });
    }) as unknown as typeof fetch;
    const dir = createHttpRoomDirectory("ws://localhost:8787/", fetchFn, async () => "tok");
    await expect(dir.create(makeSettings())).resolves.toEqual({ code: "ABCD" });
    const call = seen as unknown as { url: string; init: RequestInit };
    expect(call.url).toBe("http://localhost:8787/rooms");
    expect((call.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("turns 429 into a rate limit error with the retry time", async () => {
    const dir = createHttpRoomDirectory("wss://x", reply(429, {}, { "retry-after": "42" }));
    const error = await dir.create(makeSettings()).catch((e) => e);
    expect(error).toBeInstanceOf(RoomRateLimitedError);
    expect(error.retryAfterSeconds).toBe(42);
  });

  it("turns 409 public_rooms_full into PublicRoomsFullError", async () => {
    const dir = createHttpRoomDirectory("wss://x", reply(409, { code: "public_rooms_full" }));
    await expect(dir.create(makeSettings())).rejects.toBeInstanceOf(PublicRoomsFullError);
  });

  it("rejects a malformed code", async () => {
    const dir = createHttpRoomDirectory("ws://x", reply(200, { code: "abc" }));
    await expect(dir.create(makeSettings())).rejects.toThrow("could not be created");
  });
});
