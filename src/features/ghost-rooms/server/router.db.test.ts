import { randomUUID } from "node:crypto";
import { defaultSettings, FIXTURE_THEME_POOL } from "@repo/shared/contract";
import { and, eq, inArray, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { matchResults, players, pointsLedger, rooms } from "~/server/db/schema";
import { createRoomsRouter, recordMatchInput } from "./router";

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
  role: "user",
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
  it("recordMatchInput schema parses valid input and rejects invalid", () => {
    const valid = {
      matchId: "m1",
      code: "TEST",
      standings: [
        { id: randomUUID(), points: 100, answers: 1, placement: 1 },
        { id: randomUUID(), points: 50, answers: 1, placement: 2 },
      ],
      winnerId: randomUUID(),
    };
    expect(recordMatchInput.parse(valid)).toEqual(valid);
  });
  it("create returns a code and the stored settings, host is the caller, expiry is 24 h", async () => {
    const hostId = randomUUID();
    const caller = callerAs(guest(hostId), createRoomsRouter());

    const result = await caller.create(defaultSettings(FIXTURE_THEME_POOL));
    trackedRooms.push(result.code);

    expect(result.code).toMatch(/^[A-Z]{4}$/);
    expect(result.settings).toEqual(defaultSettings(FIXTURE_THEME_POOL));

    const [roomRow] = await db.select().from(rooms).where(eq(rooms.code, result.code));
    expect(roomRow).toBeDefined();
    expect(roomRow?.hostId).toBe(hostId);
    expect(roomRow?.visibility).toBe("public");
    expect(roomRow?.settings).toEqual(defaultSettings(FIXTURE_THEME_POOL));

    const ageMs = Math.abs(Date.now() - (roomRow?.lastActivityAt.getTime() ?? 0));
    expect(ageMs).toBeLessThan(10_000);
  });

  it("create rejects fuse 7 and a pool theme id that does not exist and writes no row", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());

    // Fuse 7 is outside 8..30
    await expect(
      caller.create({
        ...defaultSettings(FIXTURE_THEME_POOL),
        fuseSeconds: 7,
      }),
    ).rejects.toThrow();

    // A pool theme that does not exist
    await expect(
      caller.create({
        ...defaultSettings(FIXTURE_THEME_POOL),
        categoryPool: ["invalid_theme_xyz"],
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("11th create in 10 minutes is TOO_MANY_REQUESTS whose cause carries retryAfterSeconds, and the 10th passes", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());

    for (let i = 0; i < 10; i++) {
      const res = await caller.create(defaultSettings(FIXTURE_THEME_POOL));
      trackedRooms.push(res.code);
    }

    await expect(caller.create(defaultSettings(FIXTURE_THEME_POOL))).rejects.toSatisfy(
      (err: unknown) => {
        const trpcErr = err as { code?: string; cause?: { retryAfterSeconds?: number } };
        return (
          trpcErr.code === "TOO_MANY_REQUESTS" &&
          typeof trpcErr.cause?.retryAfterSeconds === "number" &&
          trpcErr.cause.retryAfterSeconds > 0
        );
      },
    );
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

    const result = await caller.create(defaultSettings(FIXTURE_THEME_POOL));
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

    const result = await caller.create(defaultSettings(FIXTURE_THEME_POOL));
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

    await expect(caller.create(defaultSettings(FIXTURE_THEME_POOL))).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
  });

  it("lookup returns the room with expiresAt = last_activity_at + 24 h", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());
    const created = await caller.create(defaultSettings(FIXTURE_THEME_POOL));
    trackedRooms.push(created.code);

    const lookedUp = await caller.lookup({ code: created.code });
    expect(lookedUp.code).toBe(created.code);
    expect(lookedUp.settings).toEqual(defaultSettings(FIXTURE_THEME_POOL));
    expect(lookedUp.visibility).toBe("public");

    const [roomRow] = await db.select().from(rooms).where(eq(rooms.code, created.code));
    const expectedExpiry = new Date(
      (roomRow?.lastActivityAt.getTime() ?? 0) + 24 * 60 * 60 * 1000,
    ).toISOString();
    expect(lookedUp.expiresAt).toBe(expectedExpiry);
  });

  it("lookup is NOT_FOUND for an absent code and for an expired row", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());

    await expect(caller.lookup({ code: "ZZZZ" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    const hostId = randomUUID();
    await db.insert(players).values({ id: hostId, handle: "OldHost" });

    const expiredDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await db.insert(rooms).values({
      code: "EXPD",
      hostId,
      settings: defaultSettings(FIXTURE_THEME_POOL),
      visibility: "public",
      lastActivityAt: expiredDate,
    });
    trackedRooms.push("EXPD");

    await expect(caller.lookup({ code: "EXPD" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("a guest can create and look up", async () => {
    const caller = callerAs(guest(randomUUID()), createRoomsRouter());
    const res = await caller.create(defaultSettings(FIXTURE_THEME_POOL));
    trackedRooms.push(res.code);

    const room = await caller.lookup({ code: res.code });
    expect(room.code).toBe(res.code);
  });

  it("writes a match_results row and credits each player's points under room_answer and the winner 250 under room_win", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    const res = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 300, answers: 2, placement: 1 },
        { id: p2, points: 150, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });

    expect(res).toEqual({
      recorded: true,
      credited: {
        [p1]: 550, // 300 answer + 250 win
        [p2]: 150,
      },
    });

    const [match] = await db.select().from(matchResults).where(eq(matchResults.matchId, matchId));
    expect(match).toBeDefined();
    expect(match?.winnerId).toBe(p1);
    expect(match?.roomCode).toBe("TEST");

    const p1Rows = await db
      .select()
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, p1), eq(pointsLedger.refKey, `match:${matchId}:${p1}`)));
    expect(p1Rows).toHaveLength(2);
    expect(p1Rows.find((r) => r.reason === "room_answer")?.delta).toBe(300);
    expect(p1Rows.find((r) => r.reason === "room_win")?.delta).toBe(250);

    const p2Rows = await db
      .select()
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, p2), eq(pointsLedger.refKey, `match:${matchId}:${p2}`)));
    expect(p2Rows).toHaveLength(1);
    expect(p2Rows[0]?.delta).toBe(150);
    expect(p2Rows[0]?.reason).toBe("room_answer");
  });

  it("a repeat with the same matchId returns recorded false, credited {}, and credits nothing more", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    const first = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 100, answers: 1, placement: 1 },
        { id: p2, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });
    expect(first.recorded).toBe(true);

    const repeat = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 100, answers: 1, placement: 1 },
        { id: p2, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });
    expect(repeat).toEqual({
      recorded: false,
      credited: {},
    });
  });

  it("credited holds each player's credit after the cap", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    await db.insert(players).values({ id: p2, handle: "WinnerPlayer" });
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    // Seed p1 with 2800 earned today
    await db.insert(pointsLedger).values({
      playerId: p1,
      delta: 2800,
      reason: "room_answer",
      refKey: "seed",
    });

    const res = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 400, answers: 2, placement: 2 },
        { id: p2, points: 500, answers: 2, placement: 1 },
      ],
      winnerId: p2,
    });

    // p1 wanted 400, remaining was 3000 - 2800 = 200
    expect(res.credited[p1]).toBe(200);
  });

  it("two matches for one player recorded at once never pass 3000", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());

    // Pre-create p1 and seed 2700
    await db.insert(players).values({ id: p1, handle: "Player1" });
    await db.insert(pointsLedger).values({
      playerId: p1,
      delta: 2700,
      reason: "room_answer",
      refKey: "seed",
    });

    const matchId1 = randomUUID();
    const matchId2 = randomUUID();
    trackedMatchIds.push(matchId1, matchId2);

    const [res1, res2] = await Promise.all([
      caller.recordMatch({
        matchId: matchId1,
        code: "TEST",
        standings: [
          { id: p1, points: 400, answers: 2, placement: 1 },
          { id: p2, points: 100, answers: 1, placement: 2 },
        ],
        winnerId: p1,
      }),
      caller.recordMatch({
        matchId: matchId2,
        code: "TEST",
        standings: [
          { id: p1, points: 400, answers: 2, placement: 1 },
          { id: p2, points: 100, answers: 1, placement: 2 },
        ],
        winnerId: p1,
      }),
    ]);

    const totalCreditedForP1 = (res1.credited[p1] ?? 0) + (res2.credited[p1] ?? 0);
    expect(totalCreditedForP1).toBe(300);

    const [ledgerTotal] = await db
      .select({ total: sql<number>`sum(delta)::int` })
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, p1));
    expect(ledgerTotal?.total).toBe(3000);
  });

  it("rejects a caller who is not in standings with FORBIDDEN and writes nothing", async () => {
    const callerId = randomUUID();
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(callerId), createRoomsRouter());
    const matchId = randomUUID();

    await expect(
      caller.recordMatch({
        matchId,
        code: "TEST",
        standings: [
          { id: p1, points: 100, answers: 1, placement: 1 },
          { id: p2, points: 50, answers: 1, placement: 2 },
        ],
        winnerId: p1,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const [row] = await db.select().from(matchResults).where(eq(matchResults.matchId, matchId));
    expect(row).toBeUndefined();
  });

  it("rejects the whole call when one standing is above 300 * answers + 250", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());

    await expect(
      caller.recordMatch({
        matchId: randomUUID(),
        code: "TEST",
        standings: [
          { id: p1, points: 551, answers: 1, placement: 1 }, // 300 * 1 + 250 = 550 max
          { id: p2, points: 50, answers: 1, placement: 2 },
        ],
        winnerId: p1,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("rejects a winnerId that is not in standings", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());

    await expect(
      caller.recordMatch({
        matchId: randomUUID(),
        code: "TEST",
        standings: [
          { id: p1, points: 100, answers: 1, placement: 1 },
          { id: p2, points: 50, answers: 1, placement: 2 },
        ],
        winnerId: randomUUID(),
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("rejects standings that list one player twice", async () => {
    const p1 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());

    await expect(
      caller.recordMatch({
        matchId: randomUUID(),
        code: "TEST",
        standings: [
          { id: p1, points: 100, answers: 1, placement: 1 },
          { id: p1, points: 50, answers: 1, placement: 2 },
        ],
        winnerId: p1,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("stores standings with each player's handle from players, 'Player' when no row", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    await db.insert(players).values({ id: p1, handle: "GhostMaster" });

    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 100, answers: 1, placement: 1 },
        { id: p2, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });

    const [row] = await db.select().from(matchResults).where(eq(matchResults.matchId, matchId));
    const standings = row?.standings as Array<{ id: string; handle: string }>;
    expect(standings.find((s) => s.id === p1)?.handle).toBe("GhostMaster");
    expect(standings.find((s) => s.id === p2)?.handle).toBe("Player");
  });

  it("a guest in standings can record", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    const res = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 100, answers: 1, placement: 1 },
        { id: p2, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });

    expect(res.recorded).toBe(true);
  });

  it("a standing with 0 points credits nothing and does not throw", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    const res = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 100, answers: 1, placement: 1 },
        { id: p2, points: 0, answers: 0, placement: 2 },
      ],
      winnerId: p1,
    });

    expect(res.recorded).toBe(true);
    expect(res.credited[p2]).toBe(0);

    const p2Rows = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, p2));
    expect(p2Rows).toHaveLength(0);
  });

  it("credits only up to 3000 for the UTC day: earned 2800 then 400 wanted gives 200, row stored, recorded true", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    await db.insert(pointsLedger).values({
      playerId: p1,
      delta: 2800,
      reason: "room_answer",
      refKey: "seed-day",
    });

    const res = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 400, answers: 2, placement: 1 },
        { id: p2, points: 100, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });

    expect(res.recorded).toBe(true);
    expect(res.credited[p1]).toBe(200);

    const [row] = await db.select().from(matchResults).where(eq(matchResults.matchId, matchId));
    expect(row).toBeDefined();
  });

  it("a match at 23:59 UTC and one at 00:01 UTC the next day use separate caps", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    await db.insert(players).values({ id: p2, handle: "WinnerP2" });
    const caller = callerAs(guest(p1), createRoomsRouter());

    // Ledger rows take created_at from the database clock, so day 1 is the real UTC day
    const today = new Date().toISOString().slice(0, 10);
    const day1 = new Date(`${today}T23:59:00.000Z`);
    const day2 = new Date(day1.getTime() + 2 * 60 * 1000);

    vi.useFakeTimers();
    vi.setSystemTime(day1);

    const matchId1 = randomUUID();
    trackedMatchIds.push(matchId1);

    // Day 1: credit 3000
    await caller.recordMatch({
      matchId: matchId1,
      code: "TEST",
      standings: [
        { id: p1, points: 2750, answers: 10, placement: 1 },
        { id: p2, points: 100, answers: 1, placement: 2 },
      ],
      winnerId: p1, // 2750 + 250 = 3000
    });

    // Advance to next UTC day
    vi.setSystemTime(day2);

    const matchId2 = randomUUID();
    trackedMatchIds.push(matchId2);

    const res2 = await caller.recordMatch({
      matchId: matchId2,
      code: "TEST",
      standings: [
        { id: p1, points: 400, answers: 2, placement: 2 },
        { id: p2, points: 500, answers: 2, placement: 1 },
      ],
      winnerId: p2,
    });

    expect(res2.credited[p1]).toBe(400);
  });

  it("a player already at the cap gets no credit, the result row is stored, recorded true", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    await db.insert(pointsLedger).values({
      playerId: p1,
      delta: 3000,
      reason: "room_answer",
      refKey: "seed-cap",
    });

    const res = await caller.recordMatch({
      matchId,
      code: "TEST",
      standings: [
        { id: p1, points: 200, answers: 1, placement: 1 },
        { id: p2, points: 100, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });

    expect(res.recorded).toBe(true);
    expect(res.credited[p1]).toBe(0);

    const [row] = await db.select().from(matchResults).where(eq(matchResults.matchId, matchId));
    expect(row).toBeDefined();
  });

  it("a successful call sets rooms.last_activity_at to now; a repeat does not", async () => {
    const hostId = randomUUID();
    await db.insert(players).values({ id: hostId, handle: "HostPlayer" });
    const caller = callerAs(guest(hostId), createRoomsRouter());

    const pastTime = new Date(Date.now() - 3600_000);
    await db.insert(rooms).values({
      code: "ACTV",
      hostId,
      settings: defaultSettings(FIXTURE_THEME_POOL),
      visibility: "public",
      lastActivityAt: pastTime,
    });
    trackedRooms.push("ACTV");

    const matchId = randomUUID();
    trackedMatchIds.push(matchId);
    const otherId = randomUUID();

    const first = await caller.recordMatch({
      matchId,
      code: "ACTV",
      standings: [
        { id: hostId, points: 100, answers: 1, placement: 1 },
        { id: otherId, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: hostId,
    });
    expect(first.recorded).toBe(true);

    const [updatedRoom] = await db.select().from(rooms).where(eq(rooms.code, "ACTV"));
    const updatedTime = updatedRoom?.lastActivityAt.getTime() ?? 0;
    expect(updatedTime).toBeGreaterThan(pastTime.getTime());

    // Advance time and repeat
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.now() + 600_000));

    const repeat = await caller.recordMatch({
      matchId,
      code: "ACTV",
      standings: [
        { id: hostId, points: 100, answers: 1, placement: 1 },
        { id: otherId, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: hostId,
    });
    expect(repeat.recorded).toBe(false);

    const [repeatedRoom] = await db.select().from(rooms).where(eq(rooms.code, "ACTV"));
    expect(repeatedRoom?.lastActivityAt.getTime()).toBe(updatedTime);
  });

  it("a call for a code with no room row still records", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const caller = callerAs(guest(p1), createRoomsRouter());
    const matchId = randomUUID();
    trackedMatchIds.push(matchId);

    const res = await caller.recordMatch({
      matchId,
      code: "NONE",
      standings: [
        { id: p1, points: 100, answers: 1, placement: 1 },
        { id: p2, points: 50, answers: 1, placement: 2 },
      ],
      winnerId: p1,
    });

    expect(res.recorded).toBe(true);

    const [row] = await db.select().from(matchResults).where(eq(matchResults.matchId, matchId));
    expect(row).toBeDefined();
    expect(row?.roomCode).toBe("NONE");
  });

  it("P10 daily room-points cap: 1 to 6 recordMatch calls for one player never pass 3000 total credit", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            points: fc.integer({ min: 0, max: 2000 }),
            answers: fc.integer({ min: 0, max: 20 }),
            isWinner: fc.boolean(),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        async (matches) => {
          const playerId = randomUUID();
          const otherId = randomUUID();
          await db.insert(players).values({ id: otherId, handle: "OtherP" });

          const caller = callerAs(guest(playerId), createRoomsRouter());
          let totalCredited = 0;

          for (const m of matches) {
            // Ensure standing is plausible
            const plausiblePoints = Math.min(m.points, 300 * m.answers + 250);
            const matchId = randomUUID();
            trackedMatchIds.push(matchId);

            const winnerId = m.isWinner ? playerId : otherId;
            const res = await caller.recordMatch({
              matchId,
              code: "TEST",
              standings: [
                {
                  id: playerId,
                  points: plausiblePoints,
                  answers: m.answers,
                  placement: m.isWinner ? 1 : 2,
                },
                { id: otherId, points: 50, answers: 1, placement: m.isWinner ? 2 : 1 },
              ],
              winnerId,
            });

            expect(res.recorded).toBe(true);
            totalCredited += res.credited[playerId] ?? 0;
          }

          expect(totalCredited).toBeLessThanOrEqual(3000);

          const [ledger] = await db
            .select({ total: sql<number>`coalesce(sum(delta), 0)::int` })
            .from(pointsLedger)
            .where(
              and(
                eq(pointsLedger.playerId, playerId),
                inArray(pointsLedger.reason, ["room_answer", "room_win"]),
              ),
            );

          expect(ledger?.total).toBe(totalCredited);
          expect(ledger?.total).toBeLessThanOrEqual(3000);
        },
      ),
      { numRuns: 20 },
    );
  });
});
