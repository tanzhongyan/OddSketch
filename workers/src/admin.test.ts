import { env, exports } from "cloudflare:workers";
import { adminRoomViewSchema } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { connect, initRoom, roomSettings, secretHeaders, tick, USERS } from "./test-support";

const call = (path: string, init: RequestInit = {}, secret = true) =>
  exports.default.fetch(`http://rooms.test${path}`, {
    ...init,
    headers: secret ? secretHeaders : {},
  });

describe("admin room endpoints", () => {
  it("answers 401 without the secret and 404 for an unknown room on all three", async () => {
    const kick = { method: "POST", body: JSON.stringify({ userId: USERS.b }) };
    for (const [path, init] of [
      ["/rooms/NOPE/view", {}],
      ["/rooms/NOPE/close", { method: "POST" }],
      ["/rooms/NOPE/kick", kick],
    ] as const) {
      expect((await call(path, init, false)).status, path).toBe(401);
      expect((await call(path, init)).status, path).toBe(404);
    }
  });

  it("serves a live room view that parses with adminRoomViewSchema", async () => {
    await initRoom("VIEW", USERS.a, roomSettings({ visibility: "public" }));
    await connect("VIEW", USERS.a, "Ada");
    await tick();
    const response = await call("/rooms/VIEW/view");
    expect(response.status).toBe(200);
    const view = adminRoomViewSchema.parse(await response.json());
    expect(view).toMatchObject({ code: "VIEW", hostId: USERS.a, phase: "lobby" });
    expect(view.name).not.toBeNull();
    expect(view.players).toEqual([{ id: USERS.a, handle: "Ada", hearts: 2, linked: true }]);
  });

  it("kicks a player with 4003, refuses them on rejoin and answers 404 for a stranger", async () => {
    await initRoom("KICK", USERS.a);
    await connect("KICK", USERS.a);
    const b = await connect("KICK", USERS.b);
    await tick();
    const kick = (userId: string) =>
      call("/rooms/KICK/kick", { method: "POST", body: JSON.stringify({ userId }) });
    expect((await kick(USERS.b)).status).toBe(204);
    await tick(50);
    expect(b.closedWith).toBe(4003);
    const again = await connect("KICK", USERS.b);
    await tick(50);
    expect(again.closedWith).toBe(4003);
    expect((await kick(USERS.c)).status).toBe(404);
  });

  it("closes a room: room_closed to all, sockets closed, card removed, state cleared", async () => {
    await initRoom("SHUT", USERS.a, roomSettings({ visibility: "public" }));
    const a = await connect("SHUT", USERS.a);
    await tick();
    expect((await call("/rooms/SHUT/close", { method: "POST" })).status).toBe(204);
    await tick(50);
    expect(a.last("error")?.code).toBe("room_closed");
    expect(a.closedWith).toBe(4010);
    expect((await env.LOBBY.getByName("lobby").cards()).some((c) => c.code === "SHUT")).toBe(false);
    expect(await env.ROOM.getByName("SHUT").isLive()).toBe(false);
    expect((await call("/rooms/SHUT/view")).status).toBe(404);
  });
});
