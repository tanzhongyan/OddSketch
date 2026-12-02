import { randomUUID } from "node:crypto";
import {
  type MatchResultBody,
  matchResultResponseSchema,
  ROOM_POINTS_DAILY_MAX,
  ROOM_POINTS_RATE,
  ROOM_WIN_BONUS,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { eq, inArray } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { POST } from "~/app/api/internal/rooms/match-result/route";
import { balanceOf } from "~/features/points";
import { db } from "~/server/db";
import { matchResults, players } from "~/server/db/schema";
import { env } from "~/shared/config/env";
import { roomsRouter } from "./router";

const trackedMatchIds: string[] = [];
const trackedPlayerIds: string[] = [];

afterEach(async () => {
  if (trackedMatchIds.length > 0) {
    await db.delete(matchResults).where(inArray(matchResults.matchId, trackedMatchIds));
    trackedMatchIds.length = 0;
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
    endedAt: overrides.endedAt ?? new Date().toISOString(),
    winnerId,
    standings,
  };
}

const post = (body: unknown, secret = env.WORKER_SECRET ?? "") =>
  POST(
    new Request("http://localhost/api/internal/rooms/match-result", {
      method: "POST",
      headers: { "content-type": "application/json", [WORKER_SECRET_HEADER]: secret },
      body: JSON.stringify(body),
    }),
  );

describe("POST /api/internal/rooms/match-result", () => {
  it("exposes no rooms.recordMatch browser procedure", () => {
    expect("recordMatch" in roomsRouter).toBe(false);
  });

  it("answers 401 without a valid Worker secret and writes nothing", async () => {
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const c = await makePlayer("Cara");
    const body = makeBody([
      { playerId: a, handle: "SpoofA", linked: true, points: 500, answers: 4, placement: 1 },
      { playerId: b, handle: "SpoofB", linked: true, points: 300, answers: 2, placement: 2 },
      { playerId: c, handle: "SpoofC", linked: true, points: 100, answers: 1, placement: 3 },
    ]);

    expect((await post(body, "wrong-secret")).status).toBe(401);
    expect((await post(body, "")).status).toBe(401);
    expect(
      await db.select().from(matchResults).where(eq(matchResults.matchId, body.matchId)),
    ).toEqual([]);
    expect(await balanceOf(db, a)).toBe(0);
  });

  it("answers 400 when the body fails matchResultBodySchema", async () => {
    const res = await post({ matchId: "not-a-uuid", standings: [] });
    expect(res.status).toBe(400);
  });

  it("stores match_results with server handles, credits linked players, and is idempotent", async () => {
    const a = await makePlayer("RealAlice");
    const b = await makePlayer("RealBob");
    const missingPlayerId = randomUUID();
    const body = makeBody([
      { playerId: a, handle: "ClientA", linked: true, points: 645, answers: 5, placement: 1 },
      { playerId: b, handle: "ClientB", linked: true, points: 219, answers: 2, placement: 2 },
      {
        playerId: missingPlayerId,
        handle: "ClientMissing",
        linked: false,
        points: 100,
        answers: 1,
        placement: 3,
      },
    ]);

    const first = await post(body);
    expect(first.status).toBe(200);
    const firstJson = await first.json();
    expect(matchResultResponseSchema.safeParse(firstJson).success).toBe(true);
    expect(firstJson).toEqual({
      recorded: true,
      credited: [
        { playerId: a, points: Math.floor(645 / ROOM_POINTS_RATE) + ROOM_WIN_BONUS },
        { playerId: b, points: Math.floor(219 / ROOM_POINTS_RATE) },
      ],
    });

    const [stored] = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored).toBeDefined();
    expect(stored?.roomCode).toBe("ABCD");
    expect(stored?.winnerId).toBe(a);
    expect(stored?.standings).toEqual([
      { playerId: a, handle: "RealAlice", points: 645, answers: 5, placement: 1 },
      { playerId: b, handle: "RealBob", points: 219, answers: 2, placement: 2 },
    ]);

    expect(await balanceOf(db, a)).toBe(64 + 25);
    expect(await balanceOf(db, b)).toBe(21);
    expect(await balanceOf(db, missingPlayerId)).toBe(0);

    // Repeat call is idempotent
    const second = await post(body);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ recorded: false, credited: [] });
    expect(await balanceOf(db, a)).toBe(64 + 25);
    expect(await balanceOf(db, b)).toBe(21);
  });

  it("credits nothing for guests or matches with fewer than 3 distinct players, yet still stores match_results", async () => {
    const a = await makePlayer("TwoPlayerA");
    const b = await makePlayer("TwoPlayerB");
    const twoPlayerBody = makeBody([
      { playerId: a, handle: "A", linked: true, points: 500, answers: 5, placement: 1 },
      { playerId: b, handle: "B", linked: true, points: 400, answers: 4, placement: 2 },
    ]);

    const twoRes = await post(twoPlayerBody);
    expect(twoRes.status).toBe(200);
    expect(await twoRes.json()).toEqual({ recorded: true, credited: [] });
    expect(await balanceOf(db, a)).toBe(0);
    expect(await balanceOf(db, b)).toBe(0);
    expect(
      await db.select().from(matchResults).where(eq(matchResults.matchId, twoPlayerBody.matchId)),
    ).toHaveLength(1);

    // 3 standings but only 2 distinct user ids -> credits nothing
    const dupBody = makeBody([
      { playerId: a, handle: "A", linked: true, points: 500, answers: 5, placement: 1 },
      { playerId: b, handle: "B", linked: true, points: 400, answers: 4, placement: 2 },
      { playerId: b, handle: "B", linked: true, points: 100, answers: 1, placement: 3 },
    ]);
    const dupRes = await post(dupBody);
    expect(dupRes.status).toBe(200);
    expect(await dupRes.json()).toEqual({ recorded: true, credited: [] });
    expect(await balanceOf(db, a)).toBe(0);

    // 3 distinct players where winner is a guest -> guest gets 0, linked players get credited
    const guestWinner = await makePlayer("GuestWin", null);
    const guestBody = makeBody(
      [
        {
          playerId: guestWinner,
          handle: "GW",
          linked: false,
          points: 800,
          answers: 6,
          placement: 1,
        },
        { playerId: a, handle: "A", linked: true, points: 300, answers: 3, placement: 2 },
        { playerId: b, handle: "B", linked: false, points: 100, answers: 1, placement: 3 },
      ],
      { winnerId: guestWinner },
    );
    const guestRes = await post(guestBody);
    expect(guestRes.status).toBe(200);
    expect(await guestRes.json()).toEqual({
      recorded: true,
      credited: [{ playerId: a, points: 30 }],
    });
    expect(await balanceOf(db, guestWinner)).toBe(0);
    expect(await balanceOf(db, a)).toBe(30);
    expect(await balanceOf(db, b)).toBe(0);
  });

  it("stores a guest winner in winner_id and keeps guests out of the stored standings (room-results-guests 1.1, 1.2)", async () => {
    const guestWinner = await makePlayer("GuestWin", null);
    const a = await makePlayer("Alice");
    const b = await makePlayer("Bob");
    const body = makeBody(
      [
        {
          playerId: guestWinner,
          handle: "GW",
          linked: false,
          points: 800,
          answers: 6,
          placement: 1,
        },
        { playerId: a, handle: "A", linked: true, points: 300, answers: 3, placement: 2 },
        { playerId: b, handle: "B", linked: true, points: 100, answers: 1, placement: 3 },
      ],
      { winnerId: guestWinner },
    );
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      recorded: true,
      credited: [
        { playerId: a, points: 30 },
        { playerId: b, points: 10 },
      ],
    });
    const [stored] = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored?.winnerId).toBe(guestWinner);
    expect(stored?.standings).toEqual([
      { playerId: a, handle: "Alice", points: 300, answers: 3, placement: 2 },
      { playerId: b, handle: "Bob", points: 100, answers: 1, placement: 3 },
    ]);
    expect(await balanceOf(db, guestWinner)).toBe(0);
  });

  it("stores only Linked_Players in a mixed match and still counts guests toward the 3 players (room-results-guests 1.1, 2.2)", async () => {
    const a = await makePlayer("Alice");
    const g1 = await makePlayer("G1", null);
    const g2 = await makePlayer("G2", null);
    const body = makeBody([
      { playerId: a, handle: "A", linked: true, points: 400, answers: 4, placement: 1 },
      { playerId: g1, handle: "G1", linked: false, points: 200, answers: 2, placement: 2 },
      { playerId: g2, handle: "G2", linked: false, points: 100, answers: 1, placement: 3 },
    ]);
    const res = await post(body);
    expect(await res.json()).toEqual({
      recorded: true,
      credited: [{ playerId: a, points: 40 + ROOM_WIN_BONUS }],
    });
    const [stored] = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored?.winnerId).toBe(a);
    expect(stored?.standings).toEqual([
      { playerId: a, handle: "Alice", points: 400, answers: 4, placement: 1 },
    ]);
  });

  it("stores an empty standings list when every player is a guest", async () => {
    const g1 = await makePlayer("G1", null);
    const g2 = await makePlayer("G2", null);
    const body = makeBody([
      { playerId: g1, handle: "G1", linked: false, points: 200, answers: 2, placement: 1 },
      { playerId: g2, handle: "G2", linked: false, points: 100, answers: 1, placement: 2 },
    ]);
    const res = await post(body);
    expect(await res.json()).toEqual({ recorded: true, credited: [] });
    const [stored] = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.matchId, body.matchId));
    expect(stored?.winnerId).toBe(g1);
    expect(stored?.standings).toEqual([]);
  });

  it("caps two concurrent matches for the same player at ROOM_POINTS_DAILY_MAX without deadlocking", async () => {
    const p1 = await makePlayer("Conc1");
    const p2 = await makePlayer("Conc2");
    const p3 = await makePlayer("Conc3");

    // Standing orders intentionally reversed between the two concurrent matches to exercise lock ordering.
    const matchA = makeBody(
      [
        { playerId: p1, handle: "1", linked: true, points: 2000, answers: 10, placement: 1 },
        { playerId: p2, handle: "2", linked: true, points: 2000, answers: 10, placement: 2 },
        { playerId: p3, handle: "3", linked: true, points: 100, answers: 1, placement: 3 },
      ],
      { winnerId: p1 },
    );
    const matchB = makeBody(
      [
        { playerId: p3, handle: "3", linked: true, points: 100, answers: 1, placement: 3 },
        { playerId: p2, handle: "2", linked: true, points: 2000, answers: 10, placement: 1 },
        { playerId: p1, handle: "1", linked: true, points: 2000, answers: 10, placement: 2 },
      ],
      { winnerId: p2 },
    );

    const [resA, resB] = await Promise.all([post(matchA), post(matchB)]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    const jsonA = (await resA.json()) as {
      recorded: boolean;
      credited: { playerId: string; points: number }[];
    };
    const jsonB = (await resB.json()) as {
      recorded: boolean;
      credited: { playerId: string; points: number }[];
    };

    expect(jsonA.recorded).toBe(true);
    expect(jsonB.recorded).toBe(true);

    const sumFor = (id: string) =>
      (jsonA.credited.find((c) => c.playerId === id)?.points ?? 0) +
      (jsonB.credited.find((c) => c.playerId === id)?.points ?? 0);

    expect(sumFor(p1)).toBe(ROOM_POINTS_DAILY_MAX);
    expect(sumFor(p2)).toBe(ROOM_POINTS_DAILY_MAX);
    expect(await balanceOf(db, p1)).toBe(ROOM_POINTS_DAILY_MAX);
    expect(await balanceOf(db, p2)).toBe(ROOM_POINTS_DAILY_MAX);
    expect(await balanceOf(db, p3)).toBe(20);
  });

  it("ensures a winner without a prior players row succeeds without FK violation and credits linked players", async () => {
    const missingWinnerId = randomUUID();
    trackedPlayerIds.push(missingWinnerId);
    const linkedPeer = await makePlayer("PeerLinked");
    const guestPeer = await makePlayer("PeerGuest", null);

    const body = makeBody(
      [
        {
          playerId: missingWinnerId,
          handle: "InviteGuest",
          linked: false,
          points: 700,
          answers: 5,
          placement: 1,
        },
        { playerId: linkedPeer, handle: "LP", linked: true, points: 320, answers: 3, placement: 2 },
        { playerId: guestPeer, handle: "GP", linked: false, points: 100, answers: 1, placement: 3 },
      ],
      { winnerId: missingWinnerId },
    );

    const res = await post(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      recorded: true,
      credited: [{ playerId: linkedPeer, points: 32 }],
    });
    expect(await balanceOf(db, missingWinnerId)).toBe(0);
    expect(await balanceOf(db, linkedPeer)).toBe(32);
  });

  it("serializes and caps ROOM_POINTS_DAILY_MAX concurrently even for linked players without prior players rows", async () => {
    const p1 = randomUUID();
    const p2 = randomUUID();
    const p3 = randomUUID();
    trackedPlayerIds.push(p1, p2, p3);

    const matchA = makeBody(
      [
        { playerId: p1, handle: "New1", linked: true, points: 2000, answers: 8, placement: 1 },
        { playerId: p2, handle: "New2", linked: true, points: 500, answers: 2, placement: 2 },
        { playerId: p3, handle: "New3", linked: false, points: 100, answers: 1, placement: 3 },
      ],
      { winnerId: p1 },
    );
    const matchB = makeBody(
      [
        { playerId: p3, handle: "New3", linked: false, points: 100, answers: 1, placement: 3 },
        { playerId: p1, handle: "New1", linked: true, points: 2000, answers: 8, placement: 1 },
        { playerId: p2, handle: "New2", linked: true, points: 500, answers: 2, placement: 2 },
      ],
      { winnerId: p1 },
    );

    const [resA, resB] = await Promise.all([post(matchA), post(matchB)]);
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    const jsonA = (await resA.json()) as {
      recorded: boolean;
      credited: { playerId: string; points: number }[];
    };
    const jsonB = (await resB.json()) as {
      recorded: boolean;
      credited: { playerId: string; points: number }[];
    };
    const totalP1 =
      (jsonA.credited.find((c) => c.playerId === p1)?.points ?? 0) +
      (jsonB.credited.find((c) => c.playerId === p1)?.points ?? 0);
    expect(totalP1).toBe(ROOM_POINTS_DAILY_MAX);
    expect(await balanceOf(db, p1)).toBe(ROOM_POINTS_DAILY_MAX);
  });

  it("P9: wanted credit is floor(points/10) + win bonus, daily room total never exceeds 300, and every match is stored", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            points: fc.integer({ min: 0, max: 2500 }),
            isWinner: fc.boolean(),
            linked: fc.boolean(),
            hasThreePlayers: fc.boolean(),
          }),
          { minLength: 1, maxLength: 5 },
        ),
        async (matches) => {
          const subject = await makePlayer("PropSubject");
          const peerA = await makePlayer("PropPeerA");
          const peerB = await makePlayer("PropPeerB");

          let expectedUncapped = 0;
          let totalReported = 0;

          for (const m of matches) {
            const standings: MatchResultBody["standings"] = [
              {
                playerId: subject,
                handle: "Sub",
                linked: m.linked,
                points: m.points,
                answers: 1,
                placement: m.isWinner ? 1 : 2,
              },
              {
                playerId: peerA,
                handle: "PA",
                linked: false,
                points: 100,
                answers: 1,
                placement: m.isWinner ? 2 : 1,
              },
            ];
            if (m.hasThreePlayers) {
              standings.push({
                playerId: peerB,
                handle: "PB",
                linked: false,
                points: 50,
                answers: 1,
                placement: 3,
              });
            }
            const body = makeBody(standings, { winnerId: m.isWinner ? subject : peerA });
            const res = await post(body);
            expect(res.status).toBe(200);
            const json = (await res.json()) as {
              recorded: boolean;
              credited: { playerId: string; points: number }[];
            };
            expect(json.recorded).toBe(true);

            // Every match row is stored regardless of cap or eligibility.
            const rows = await db
              .select({ id: matchResults.id })
              .from(matchResults)
              .where(eq(matchResults.matchId, body.matchId));
            expect(rows).toHaveLength(1);

            const got = json.credited.find((c) => c.playerId === subject)?.points ?? 0;
            totalReported += got;

            if (m.linked && m.hasThreePlayers) {
              expectedUncapped +=
                Math.floor(m.points / ROOM_POINTS_RATE) + (m.isWinner ? ROOM_WIN_BONUS : 0);
            }
          }

          const expectedTotal = Math.min(ROOM_POINTS_DAILY_MAX, expectedUncapped);
          expect(totalReported).toBe(expectedTotal);
          expect(totalReported).toBeLessThanOrEqual(ROOM_POINTS_DAILY_MAX);
          expect(await balanceOf(db, subject)).toBe(expectedTotal);
        },
      ),
      { numRuns: 8 },
    );
  });
});
