import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { connect, initRoom, roomSettings, tokenFor, USERS } from "./test-support";

describe("worker", () => {
  it("answers the health check with no state read", async () => {
    const response = await exports.default.fetch("http://rooms.test/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("answers 404 for an unknown path", async () => {
    expect((await exports.default.fetch("http://rooms.test/nope")).status).toBe(404);
  });
});

describe("room code probing", () => {
  const probe = async (token: string, code: string, ip?: string) =>
    (
      await exports.default.fetch(`http://rooms.test/rooms/${code}?token=${token}`, {
        headers: ip ? { "cf-connecting-ip": ip } : {},
      })
    ).status;

  it("answers 429 once a user has missed 10 room codes within a minute", async () => {
    const token = await tokenFor("99999999-9999-4999-8999-999999999999");
    for (let i = 0; i < 10; i++) expect(await probe(token, "ZZZA")).toBe(404);
    expect(await probe(token, "ZZZA")).toBe(429);
    const other = await tokenFor("88888888-8888-4888-8888-888888888888");
    expect(await probe(other, "ZZZA")).toBe(404);
  });

  it("shares the miss budget between two user ids on one client IP", async () => {
    const first = await tokenFor("77777777-7777-4777-8777-777777777777");
    const second = await tokenFor("66666666-6666-4666-8666-666666666666");
    for (let i = 0; i < 10; i++) expect(await probe(first, "ZZZB", "203.0.113.7")).toBe(404);
    expect(await probe(second, "ZZZB", "203.0.113.7")).toBe(429);
    expect(await probe(second, "ZZZB", "203.0.113.8")).toBe(404);
  });
});

describe("player handles", () => {
  it.each([
    ["a profane handle", "big shit"],
    ["an over-long handle", "x".repeat(41)],
    ["an empty handle", "  "],
  ])("replaces %s with a Ghost name", async (_name, handle) => {
    await initRoom("HNDL", USERS.a, roomSettings());
    await connect("HNDL", USERS.a, handle);
    const good = await connect("HNDL", USERS.b, "Pat");
    const presence = await good.waitFor("presence", (m) => m.players.length === 2);
    const ghost = `Ghost ${USERS.a.slice(0, 4).toUpperCase()}`;
    expect(presence.players.map((p) => p.handle).sort()).toEqual([ghost, "Pat"].sort());
  });

  it("keeps a clean handle of 40 characters", async () => {
    await initRoom("HNDM", USERS.a, roomSettings());
    const handle = "y".repeat(40);
    const a = await connect("HNDM", USERS.a, handle);
    expect((await a.waitFor("presence")).players[0]?.handle).toBe(handle);
  });

  it("strips control characters and spaces around the query handle", async () => {
    await initRoom("HNDN", USERS.a, roomSettings());
    const a = await connect("HNDN", USERS.a, "  Moody\u0007 Teapot ");
    expect((await a.waitFor("presence")).players[0]?.handle).toBe("Moody Teapot");
  });

  it("shows a lobby rename to everyone in the room", async () => {
    await initRoom("HNDP", USERS.a, roomSettings());
    const a = await connect("HNDP", USERS.a, "Ada");
    const b = await connect("HNDP", USERS.b, "Pat");
    await a.waitFor("presence", (m) => m.players.length === 2);
    b.send({ type: "rename", handle: "Pat the Great" });
    const seen = await a.waitFor("presence", (m) =>
      m.players.some((p) => p.handle === "Pat the Great"),
    );
    expect(seen.players.find((p) => p.id === USERS.b)?.handle).toBe("Pat the Great");
  });
});
