import { randomUUID } from "node:crypto";
import { type MatchResultBody, ROOM_POINTS_DAILY_MAX, ROOM_WIN_BONUS } from "@repo/shared/contract";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { balanceOf } from "~/features/points";
import { db } from "~/server/db";
import { matchResults, players, rooms } from "~/server/db/schema";
import { recordMatchResult } from "./credit";

const trackedMatchIds: string[] = [];
const trackedPlayerIds: string[] = [];
const trackedRoomCodes: string[] = [];

afterEach(async () => {
  if (trackedMatchIds.length > 0) {
    await db.delete(matchResults).where(inArray(matchResults.matchId, trackedMatchIds));
    trackedMatchIds.length = 0;
  }
  if (trackedRoomCodes.length > 0) {
    await db.delete(rooms).where(inArray(rooms.code, trackedRoomCodes));
    trackedRoomCodes.length = 0;
  }
  if (trackedPlayerIds.length > 0) {
    await db.delete(players).where(inArray(players.id, trackedPlayerIds));
    trackedPlayerIds.length = 0;
  }
});

async function makePlayer(handle: string, linkedProvider: string | null = "google") {
  const id = randomUUID();
  trackedPlayerIds.push(id);
  await db.insert(players).values({ id, handle, linkedProvider });
  return id;
}

function makeBody(
  standings: MatchResultBody["standings"],
  overrides: Partial<Omit<MatchResultBody, "standings">> = {},
): MatchResultBody {
  const matchId = overrides.matchId ?? randomUUID();
  trackedMatchIds.push(matchId);
  const winnerId = overrides.winnerId ?? standings[0]?.playerId;
  if (!winnerId) throw new Error("standings must be non-empty");
  return {
    matchId,
    roomCode: overrides.roomCode ?? "ABCD",
    endedAt: overrides.endedAt ?? "2026-12-01T12:00:00.000Z",
    winnerId,
    standings,
  };
}

const standing = (
  playerId: string,
  points: number,
  linked = true,
  placement = 1,
): MatchResultBody["standings"][number] => ({
  playerId,
  handle: "ignored",
  linked,
  points,
  answers: 1,
  placement,
});

describe("recordMatchResult", () => {
  it("credits each linked player one point per 10 room points, and the winner the win bonus", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody([standing(a, 500), standing(b, 300, true, 2), standing(c, 100, true, 3)]);

    const result = await recordMatchResult(db, body);

    expect(result.recorded).toBe(true);
    expect(result.credited).toEqual(
      expect.arrayContaining([
        { playerId: a, points: 50 + ROOM_WIN_BONUS },
        { playerId: b, points: 30 },
        { playerId: c, points: 10 },
      ]),
    );
    expect(result.credited).toHaveLength(3);
    expect(await balanceOf(db, a)).toBe(50 + ROOM_WIN_BONUS);
    expect(await balanceOf(db, b)).toBe(30);
    expect(await balanceOf(db, c)).toBe(10);
  });

  it("credits nothing for a player whose points are under one rate unit, or negative", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const guest = randomUUID();
    trackedPlayerIds.push(guest);
    // The winner is a guest, so no win bonus can hide a wrong answer-point calculation.
    const body = makeBody(
      [
        standing(guest, 0, false),
        standing(a, 9, true, 2),
        standing(b, -20, true, 3),
        standing(c, 0, true, 4),
      ],
      { winnerId: guest },
    );

    const result = await recordMatchResult(db, body);

    expect(result).toEqual({ recorded: true, credited: [] });
    expect(await balanceOf(db, a)).toBe(0);
    expect(await balanceOf(db, b)).toBe(0);
    expect(await balanceOf(db, c)).toBe(0);
  });

  it("a guest winner gets no win bonus, and the linked players still get their answer points", async () => {
    const guestWinner = randomUUID();
    trackedPlayerIds.push(guestWinner);
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const body = makeBody(
      [standing(guestWinner, 900, false), standing(a, 200, true, 2), standing(b, 100, true, 3)],
      { winnerId: guestWinner },
    );

    const result = await recordMatchResult(db, body);

    expect(result.credited).toEqual(
      expect.arrayContaining([
        { playerId: a, points: 20 },
        { playerId: b, points: 10 },
      ]),
    );
    expect(result.credited.some((c) => c.playerId === guestWinner)).toBe(false);
    expect(await balanceOf(db, a)).toBe(20);
  });

  it("with the same matchId twice, the second call records nothing and credits nothing", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody([standing(a, 500), standing(b, 300, true, 2), standing(c, 100, true, 3)]);

    await recordMatchResult(db, body);
    const again = await recordMatchResult(db, body);

    expect(again).toEqual({ recorded: false, credited: [] });
    expect(await balanceOf(db, a)).toBe(50 + ROOM_WIN_BONUS);
    const stored = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored).toHaveLength(1);
  });

  it("stores the match but credits nothing with fewer than 3 distinct players", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const code = "WXYZ";
    trackedRoomCodes.push(code);
    await db.insert(rooms).values({
      code,
      hostId: a,
      visibility: "public",
      lastActivityAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    const body = makeBody([standing(a, 500), standing(b, 300, true, 2)], { roomCode: code });

    const result = await recordMatchResult(db, body);

    expect(result).toEqual({ recorded: true, credited: [] });
    expect(await balanceOf(db, a)).toBe(0);
    const [stored] = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored?.standings).toHaveLength(2);
    const [room] = await db.select().from(rooms).where(eq(rooms.code, code));
    expect(room?.lastActivityAt.getTime()).toBeGreaterThan(Date.parse("2026-01-01T00:00:00.000Z"));
  });

  it("credits a player listed twice only once", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody([
      standing(a, 500),
      standing(a, 500, true, 1),
      standing(b, 300, true, 2),
      standing(c, 100, true, 3),
    ]);

    const result = await recordMatchResult(db, body);

    expect(result.credited.filter((x) => x.playerId === a)).toEqual([
      { playerId: a, points: 50 + ROOM_WIN_BONUS },
    ]);
    expect(await balanceOf(db, a)).toBe(50 + ROOM_WIN_BONUS);
  });

  it("caps one player's room credit at ROOM_POINTS_DAILY_MAX for the day", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody([
      standing(a, 9_000),
      standing(b, 100, true, 2),
      standing(c, 100, true, 3),
    ]);

    const result = await recordMatchResult(db, body);

    expect(result.credited).toEqual(
      expect.arrayContaining([{ playerId: a, points: ROOM_POINTS_DAILY_MAX }]),
    );
    expect(await balanceOf(db, a)).toBe(ROOM_POINTS_DAILY_MAX);
  });

  it("creates a players row for a winner it has never seen, with no login", async () => {
    const stranger = randomUUID();
    trackedPlayerIds.push(stranger);
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const body = makeBody(
      [standing(stranger, 0, false), standing(a, 100, true, 2), standing(b, 50, true, 3)],
      {
        winnerId: stranger,
      },
    );

    await recordMatchResult(db, body);

    const [row] = await db.select().from(players).where(eq(players.id, stranger));
    expect(row?.linkedProvider).toBeNull();
    expect(row?.handle.length).toBeGreaterThan(0);
  });

  it("stores the handle as Player when the saved handle is blank", async () => {
    const a = await makePlayer("   ");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody([standing(a, 0), standing(b, 0, true, 2), standing(c, 0, true, 3)], {
      winnerId: b,
    });

    await recordMatchResult(db, body);

    const [stored] = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored?.standings).toEqual(
      expect.arrayContaining([expect.objectContaining({ playerId: a, handle: "Player" })]),
    );
  });

  it("records the match without error when the room row does not exist", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody(
      [standing(a, 500), standing(b, 300, true, 2), standing(c, 100, true, 3)],
      {
        roomCode: "NONE",
      },
    );

    await expect(recordMatchResult(db, body)).resolves.toMatchObject({ recorded: true });
  });
});
