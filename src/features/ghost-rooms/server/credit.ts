import { type MatchResultBody, ROOM_POINTS_RATE, ROOM_WIN_BONUS } from "@repo/shared/contract";
import { asc, eq, inArray } from "drizzle-orm";
import { earnPlayPoints } from "~/features/points";
import { generateHandle } from "~/server/auth/players";
import type { Db } from "~/server/db";
import { matchResults, players, rooms } from "~/server/db/schema";

const MIN_PLAYERS_FOR_CREDIT = 3;

export type RecordMatchResultOutput = {
  recorded: boolean;
  credited: { playerId: string; points: number }[];
};

/**
 * Stores a finished room match once (idempotent on `matchId`) and credits Linked_Players
 * through `earnPlayPoints` inside one transaction with deterministic row locks.
 */
export async function recordMatchResult(
  db: Db,
  body: MatchResultBody,
): Promise<RecordMatchResultOutput> {
  return db.transaction(async (tx) => {
    const ensureIds = [
      ...new Set([body.winnerId, ...body.standings.filter((s) => s.linked).map((s) => s.playerId)]),
    ].sort();
    if (ensureIds.length > 0) {
      await tx
        .insert(players)
        .values(
          ensureIds.map((id) => ({
            id,
            handle: generateHandle(Math.random),
            linkedProvider: null,
          })),
        )
        .onConflictDoNothing({ target: players.id });
    }

    const lockIds = [...new Set([...body.standings.map((s) => s.playerId), body.winnerId])].sort();
    const playerRows =
      lockIds.length === 0
        ? []
        : await tx
            .select({ id: players.id, handle: players.handle })
            .from(players)
            .where(inArray(players.id, lockIds))
            .orderBy(asc(players.id))
            .for("update");

    const handleById = new Map(playerRows.map((row) => [row.id, row.handle]));
    // Guests are dropped here, whatever the Room_DO sent (room-results-guests 1.1).
    const storedStandings = body.standings
      .filter((s) => s.linked)
      .map((s) => ({
        playerId: s.playerId,
        handle: handleById.get(s.playerId)?.trim() || "Player",
        points: s.points,
        answers: s.answers,
        placement: s.placement,
      }));

    const inserted = await tx
      .insert(matchResults)
      .values({
        matchId: body.matchId,
        roomCode: body.roomCode,
        endedAt: new Date(body.endedAt),
        winnerId: body.winnerId,
        standings: storedStandings,
      })
      .onConflictDoNothing({ target: matchResults.matchId })
      .returning({ id: matchResults.id });

    if (inserted.length === 0) {
      return { recorded: false, credited: [] };
    }

    // A finished match shows the room is in use, so its row must not expire under it.
    await tx.update(rooms).set({ lastActivityAt: new Date() }).where(eq(rooms.code, body.roomCode));

    const distinctStandingIds = new Set(body.standings.map((s) => s.playerId));
    if (distinctStandingIds.size < MIN_PLAYERS_FOR_CREDIT) {
      return { recorded: true, credited: [] };
    }

    const credited: { playerId: string; points: number }[] = [];
    const seen = new Set<string>();

    for (const standing of body.standings) {
      if (seen.has(standing.playerId)) continue;
      seen.add(standing.playerId);
      if (!standing.linked) continue;

      const refKey = `match:${body.matchId}:${standing.playerId}`;
      let total = 0;

      const answerPoints = Math.floor(standing.points / ROOM_POINTS_RATE);
      if (answerPoints > 0) {
        const res = await earnPlayPoints(tx, {
          playerId: standing.playerId,
          source: "room_answer",
          amount: answerPoints,
          refKey,
        });
        total += res.credited;
      }

      if (standing.playerId === body.winnerId && ROOM_WIN_BONUS > 0) {
        const res = await earnPlayPoints(tx, {
          playerId: standing.playerId,
          source: "room_win",
          amount: ROOM_WIN_BONUS,
          refKey,
        });
        total += res.credited;
      }

      if (total > 0) {
        credited.push({ playerId: standing.playerId, points: total });
      }
    }

    return { recorded: true, credited };
  });
}
