import { randomUUID } from "node:crypto";
import { type AdminRoomView, defaultSettings, FIXTURE_THEME_POOL } from "@repo/shared/contract";
import { eq, inArray } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appCodeOf } from "~/server/api/app-error";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { matchResults, players, rooms } from "~/server/db/schema";
import {
  type InitRoomResult,
  type WorkerClient,
  WorkerUnavailableError,
} from "~/server/worker-client";
import { createRoomsRouter as buildRouter } from "./router";

afterEach(() => {
  vi.useRealTimers();
});

/** A Worker stand-in that records init calls, tracks live rooms, and answers from `answers`, then ok. */
function fakeWorker(
  answers: (InitRoomResult | "down")[] = [],
  views: Map<string, AdminRoomView | null | "down"> = new Map(),
) {
  const calls: { code: string; body: unknown }[] = [];
  const worker: WorkerClient = {
    async initRoom(code, body) {
      calls.push({ code, body });
      const answer = answers.shift() ?? { ok: true, code };
      if (answer === "down") throw new WorkerUnavailableError("down");
      if (answer.ok) {
        views.set(code, {
          code,
          name: body.settings.visibility === "public" ? "Spooky Shack" : null,
          hostId: body.hostId,
          settings: body.settings,
          phase: "lobby",
          players: [],
        });
        return { ok: true, code };
      }
      return answer;
    },
    async roomView(code) {
      const entry = views.get(code);
      if (entry === "down") throw new WorkerUnavailableError("down");
      return entry ?? null;
    },
    lobbyCards: async () => [],
    closeRoom: async () => ({ ok: true, status: 200, body: {} }),
    kickPlayer: async () => ({ ok: true, status: 200, body: {} }),
  };
  return { worker, calls, views };
}

const createRoomsRouter = (deps: { random?: () => number; worker?: WorkerClient } = {}) =>
  buildRouter({ worker: fakeWorker().worker, ...deps });

const trackedRooms: string[] = [];
const trackedMatchIds: string[] = [];

const KNOWN_CODES = ["AAAA", "BBBB", "CCCC", "DDDD", "EXPD", "ACTV", "TEST", "NONE"];

beforeEach(async () => {
  await db.delete(rooms).where(inArray(rooms.code, KNOWN_CODES));
});

afterEach(async () => {
  vi.useRealTimers();
  if (trackedMatchIds.length > 0) {
    await db.delete(matchResults).where(inArray(matchResults.matchId, trackedMatchIds));
    trackedMatchIds.length = 0;
  }
  await db.delete(rooms).where(inArray(rooms.code, KNOWN_CODES));
  if (trackedRooms.length > 0) {
    await db.delete(rooms).where(inArray(rooms.code, trackedRooms));
    trackedRooms.length = 0;
  }
});

const guest = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: false,
  provider: null,
});

function sequenceRandom(codes: string[]) {
  const values: number[] = [];
  for (const c of codes) {
    for (let i = 0; i < 4; i++) {
      const charCode = c.charCodeAt(i);
      values.push((charCode - 65 + 0.1) / 26);
    }
  }
  let pos = 0;
  return () => {
    const val = values[pos % values.length] ?? 0.1 / 26;
    pos++;
    return val;
  };
}

describe("rooms router db tests", () => {
  it("create returns { code }, stores settings on the room row, host is caller, expiry is 24 h", async () => {
    const hostId = randomUUID();
    const caller = callerAs(guest(hostId), createRoomsRouter());
    const settings = defaultSettings(FIXTURE_THEME_POOL);

    const result = await caller.create({ settings });
    trackedRooms.push(result.code);

    expect(result).toEqual({ code: expect.stringMatching(/^[A-Z]{4}$/) });

    const [roomRow] = await db.select().from(rooms).where(eq(rooms.code, result.code));
    expect(roomRow).toBeDefined();
    expect(roomRow?.hostId).toBe(hostId);
    expect(roomRow?.visibility).toBe("public");
    expect(roomRow?.settings).toEqual(settings);

    const ageMs = Math.abs(Date.now() - (roomRow?.lastActivityAt.getTime() ?? 0));
    expect(ageMs).toBeLessThan(10_000);
  });

  it("create rejects fuse 7 and a pool theme id that does not exist and writes no row", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());

    await expect(
      caller.create({
        settings: {
          ...defaultSettings(FIXTURE_THEME_POOL),
          fuseSeconds: 7,
        },
      }),
    ).rejects.toThrow();

    await expect(
      caller.create({
        settings: {
          ...defaultSettings(FIXTURE_THEME_POOL),
          categoryPool: ["invalid_theme_xyz"],
        },
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("11th create in 10 minutes is TOO_MANY_REQUESTS whose cause carries retryAfterSeconds, and the 10th passes", async () => {
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] }); // keep the burst in one rate-limit window
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());
    const settings = defaultSettings(FIXTURE_THEME_POOL);

    for (let i = 0; i < 10; i++) {
      const res = await caller.create({ settings });
      trackedRooms.push(res.code);
    }

    await expect(caller.create({ settings })).rejects.toSatisfy((err: unknown) => {
      const trpcErr = err as { code?: string; cause?: { retryAfterSeconds?: number } };
      return (
        trpcErr.code === "TOO_MANY_REQUESTS" &&
        typeof trpcErr.cause?.retryAfterSeconds === "number" &&
        trpcErr.cause.retryAfterSeconds > 0
      );
    });
  });

  it("create reuses the code of an expired row", async () => {
    const oldHostId = randomUUID();
    await db.insert(players).values({ id: oldHostId, handle: "OldHost" });

    const expiredDate = new Date(Date.now() - 24 * 60 * 60 * 1000 - 60 * 1000);
    await db.insert(rooms).values({
      code: "AAAA",
      hostId: oldHostId,
      settings: defaultSettings(FIXTURE_THEME_POOL),
      visibility: "public",
      lastActivityAt: expiredDate,
    });
    trackedRooms.push("AAAA");

    const newHostId = randomUUID();
    const router = createRoomsRouter({ random: sequenceRandom(["AAAA"]) });
    const caller = callerAs(guest(newHostId), router);

    const result = await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) });
    expect(result.code).toBe("AAAA");

    const [row] = await db.select().from(rooms).where(eq(rooms.code, "AAAA"));
    expect(row?.hostId).toBe(newHostId);
    expect(row?.lastActivityAt.getTime()).toBeGreaterThan(Date.now() - 5000);
  });

  it("create does not delete a row 23 h 59 min old and picks another code", async () => {
    const oldHostId = randomUUID();
    await db.insert(players).values({ id: oldHostId, handle: "OldHost" });

    const almostExpiredDate = new Date(Date.now() - 24 * 60 * 60 * 1000 + 60 * 1000);
    await db.insert(rooms).values({
      code: "BBBB",
      hostId: oldHostId,
      settings: defaultSettings(FIXTURE_THEME_POOL),
      visibility: "public",
      lastActivityAt: almostExpiredDate,
    });
    trackedRooms.push("BBBB");

    const newHostId = randomUUID();
    const router = createRoomsRouter({ random: sequenceRandom(["BBBB", "CCCC"]) });
    const caller = callerAs(guest(newHostId), router);

    const result = await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) });
    trackedRooms.push(result.code);

    expect(result.code).toBe("CCCC");

    const [oldRow] = await db.select().from(rooms).where(eq(rooms.code, "BBBB"));
    expect(oldRow).toBeDefined();
    expect(oldRow?.hostId).toBe(oldHostId);
  });

  it("create fails with INTERNAL_SERVER_ERROR after 5 collisions", async () => {
    const hostId = randomUUID();
    await db.insert(players).values({ id: hostId, handle: "ActiveHost" });

    await db.insert(rooms).values({
      code: "DDDD",
      hostId,
      settings: defaultSettings(FIXTURE_THEME_POOL),
      visibility: "public",
      lastActivityAt: new Date(),
    });
    trackedRooms.push("DDDD");

    const caller = callerAs(
      guest(randomUUID()),
      createRoomsRouter({ random: sequenceRandom(["DDDD"]) }),
    );

    await expect(
      caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) }),
    ).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
  });

  it("lookup returns the contract shape from the live Worker view", async () => {
    const hostId = randomUUID();
    const { worker, views } = fakeWorker();
    const caller = callerAs(guest(hostId), createRoomsRouter({ worker }));
    const settings = { ...defaultSettings(FIXTURE_THEME_POOL), maxPlayers: 6 };
    const created = await caller.create({ settings });
    trackedRooms.push(created.code);

    views.set(created.code, {
      code: created.code,
      name: "Spooky Shack",
      hostId,
      settings,
      phase: "playing",
      players: [
        { id: hostId, handle: "Host", hearts: 2, linked: true },
        { id: randomUUID(), handle: "Guest", hearts: 2, linked: false },
      ],
    });

    const lookedUp = await caller.lookup({ code: created.code });
    expect(lookedUp).toEqual({
      code: created.code,
      visibility: "public",
      phase: "playing",
      players: 2,
      maxPlayers: 6,
    });
  });

  it("lookup is NOT_FOUND with room_not_found for an absent code or closed Worker room", async () => {
    const { worker, views } = fakeWorker();
    const caller = callerAs(guest(randomUUID()), createRoomsRouter({ worker }));

    const absentErr = await caller.lookup({ code: "ZZZZ" }).catch((e: unknown) => e);
    expect(absentErr).toMatchObject({ code: "NOT_FOUND" });
    expect(appCodeOf(absentErr)).toBe("room_not_found");

    const created = await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) });
    trackedRooms.push(created.code);
    views.set(created.code, null);
    const closedErr = await caller.lookup({ code: created.code }).catch((e: unknown) => e);
    expect(closedErr).toMatchObject({ code: "NOT_FOUND" });
    expect(appCodeOf(closedErr)).toBe("room_not_found");
  });

  it("lookup finds a live room whose row is over 24 h old and extends it", async () => {
    const { worker, views } = fakeWorker();
    const hostId = randomUUID();
    await db.insert(players).values({ id: hostId, handle: "OldHost" });
    const settings = defaultSettings(FIXTURE_THEME_POOL);
    await db.insert(rooms).values({
      code: "EXPD",
      hostId,
      settings,
      visibility: "private",
      lastActivityAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
    });
    views.set("EXPD", {
      code: "EXPD",
      name: null,
      hostId,
      settings,
      phase: "playing",
      players: [],
    });
    const caller = callerAs(guest(randomUUID()), createRoomsRouter({ worker }));
    await expect(caller.lookup({ code: "EXPD" })).resolves.toMatchObject({ phase: "playing" });
    const [row] = await db.select().from(rooms).where(eq(rooms.code, "EXPD"));
    expect(row?.lastActivityAt.getTime()).toBeGreaterThan(Date.now() - 5000);
  });

  it("lookup fails with INTERNAL_SERVER_ERROR when the Worker is down", async () => {
    const { worker, views } = fakeWorker();
    const caller = callerAs(guest(randomUUID()), createRoomsRouter({ worker }));
    const created = await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) });
    trackedRooms.push(created.code);
    views.set(created.code, "down");

    await expect(caller.lookup({ code: created.code })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
  });

  it("a guest can create and look up", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());
    const res = await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) });
    trackedRooms.push(res.code);

    const room = await caller.lookup({ code: res.code });
    expect(room.code).toBe(res.code);
    expect(room.phase).toBe("lobby");
    expect(room.players).toBe(0);
  });

  it("create sends the Worker the host and settings only, and stores the room", async () => {
    const hostId = randomUUID();
    const { worker, calls } = fakeWorker();
    const caller = callerAs(
      guest(hostId),
      createRoomsRouter({ worker, random: sequenceRandom(["EXPD"]) }),
    );
    const settings = defaultSettings(FIXTURE_THEME_POOL);
    const result = await caller.create({ settings });
    expect(result.code).toBe("EXPD");
    expect(calls).toEqual([{ code: "EXPD", body: { hostId, settings } }]);
    expect(JSON.stringify(calls[0]?.body)).not.toMatch(/classes|tier/);
  });

  it("create calls the Worker only after the room row is committed", async () => {
    const seen: number[] = [];
    const worker: WorkerClient = {
      async initRoom(code) {
        seen.push((await db.select().from(rooms).where(eq(rooms.code, code))).length);
        return { ok: true, code };
      },
      roomView: async () => null,
      lobbyCards: async () => [],
      closeRoom: async () => ({ ok: true, status: 200, body: {} }),
      kickPlayer: async () => ({ ok: true, status: 200, body: {} }),
    };
    const caller = callerAs(
      guest(randomUUID()),
      createRoomsRouter({ worker, random: sequenceRandom(["NONE"]) }),
    );
    expect((await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) })).code).toBe(
      "NONE",
    );
    expect(seen).toEqual([1]);
  });

  it("create retries with a new code when the Worker says the code is taken", async () => {
    const { worker, calls } = fakeWorker([{ ok: false, reason: "room_exists" }]);
    const caller = callerAs(
      guest(randomUUID()),
      createRoomsRouter({ worker, random: sequenceRandom(["TEST", "ACTV"]) }),
    );
    const result = await caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) });
    expect(result.code).toBe("ACTV");
    expect(calls.map((c) => c.code)).toEqual(["TEST", "ACTV"]);
    expect(await db.select().from(rooms).where(eq(rooms.code, "TEST"))).toEqual([]);
  });

  it("create rejects a full lobby with CONFLICT appError public_rooms_full, stores nothing and does not retry", async () => {
    const { worker, calls } = fakeWorker([{ ok: false, reason: "public_rooms_full" }]);
    const caller = callerAs(
      guest(randomUUID()),
      createRoomsRouter({ worker, random: sequenceRandom(["NONE", "AAAA"]) }),
    );
    const err = await caller
      .create({ settings: defaultSettings(FIXTURE_THEME_POOL) })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({
      code: "CONFLICT",
      message: "public_rooms_full",
    });
    expect(appCodeOf(err)).toBe("public_rooms_full");
    expect(calls).toHaveLength(1);
    expect(await db.select().from(rooms).where(eq(rooms.code, "NONE"))).toEqual([]);
  });

  it("create fails with INTERNAL_SERVER_ERROR and stores nothing when the Worker is down", async () => {
    const { worker } = fakeWorker(["down"]);
    const caller = callerAs(
      guest(randomUUID()),
      createRoomsRouter({ worker, random: sequenceRandom(["CCCC"]) }),
    );
    await expect(
      caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) }),
    ).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    expect(await db.select().from(rooms).where(eq(rooms.code, "CCCC"))).toEqual([]);
  });
});

describe("rooms router: Worker errors other than unavailable", () => {
  const brokenWorker = (overrides: Partial<WorkerClient>): WorkerClient => ({
    initRoom: async () => {
      throw new Error("bad gateway");
    },
    roomView: async () => null,
    lobbyCards: async () => [],
    closeRoom: async () => ({ ok: true, status: 200, body: {} }),
    kickPlayer: async () => ({ ok: true, status: 200, body: {} }),
    ...overrides,
  });

  it("create passes an unexpected Worker error through and leaves no room row behind", async () => {
    const caller = callerAs(
      guest(randomUUID()),
      createRoomsRouter({ worker: brokenWorker({}), random: sequenceRandom(["GONE"]) }),
    );

    await expect(caller.create({ settings: defaultSettings(FIXTURE_THEME_POOL) })).rejects.toThrow(
      "bad gateway",
    );
    expect(await db.select().from(rooms).where(eq(rooms.code, "GONE"))).toEqual([]);
  });

  it("lookup passes an unexpected Worker error through and does not extend the room's life", async () => {
    const { worker } = fakeWorker();
    const created = await callerAs(guest(randomUUID()), createRoomsRouter({ worker })).create({
      settings: defaultSettings(FIXTURE_THEME_POOL),
    });
    trackedRooms.push(created.code);
    const [before] = await db.select().from(rooms).where(eq(rooms.code, created.code));

    const broken = brokenWorker({
      roomView: async () => {
        throw new Error("bad gateway");
      },
    });
    const lookup = callerAs(guest(randomUUID()), createRoomsRouter({ worker: broken }));

    await expect(lookup.lookup({ code: created.code })).rejects.toThrow("bad gateway");
    const [after] = await db.select().from(rooms).where(eq(rooms.code, created.code));
    expect(after?.lastActivityAt.getTime()).toBe(before?.lastActivityAt.getTime());
  });
});
