import type { UserId } from "@repo/shared/contract";
import type { PlayerState, Standing } from "../schemas/messages";

function comparePlayers(
  a: PlayerState,
  b: PlayerState,
  joinedAt: Readonly<Record<UserId, number>>,
): number {
  if (a.points !== b.points) {
    return b.points - a.points;
  }
  if (a.answers !== b.answers) {
    return b.answers - a.answers;
  }
  const ja = joinedAt[a.id] ?? Number.POSITIVE_INFINITY;
  const jb = joinedAt[b.id] ?? Number.POSITIVE_INFINITY;
  if (ja !== jb) {
    return ja - jb;
  }
  if (a.id < b.id) {
    return -1;
  }
  if (a.id > b.id) {
    return 1;
  }
  return 0;
}

/**
 * Order standings and assign placement by points descending, then answers descending,
 * then earliest joinedAt, then user id (A18).
 * Placement is 1-based and unique, ties are broken, never shared.
 */
export function rankStandings(
  players: readonly PlayerState[],
  joinedAt: Readonly<Record<UserId, number>>,
): Standing[] {
  const sorted = [...players].sort((a, b) => comparePlayers(a, b, joinedAt));
  return sorted.map((player, index) => ({
    id: player.id,
    points: player.points,
    answers: player.answers,
    placement: index + 1,
  }));
}
