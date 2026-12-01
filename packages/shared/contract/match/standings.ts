import type { RoomSettings } from "../room-settings";
import type { Standing } from "../room-state";

/** The part of a player that orders the standings and ends the match. */
export interface RankedPlayer {
  id: string;
  handle: string;
  points: number;
  answers: number;
  hearts: number;
  joinedAt: number;
  linked: boolean;
  out: boolean;
}

const byId = (a: RankedPlayer, b: RankedPlayer) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Points descending, answers descending, earliest join, then user id; places are unique from 1. */
export function rankStandings(players: readonly RankedPlayer[]): Standing[] {
  return [...players]
    .sort(
      (a, b) =>
        b.points - a.points || b.answers - a.answers || a.joinedAt - b.joinedAt || byId(a, b),
    )
    .map((p, index) => ({
      playerId: p.id,
      handle: p.handle,
      place: index + 1,
      points: p.points,
      answers: p.answers,
      linked: p.linked,
    }));
}

export type MatchEnd =
  | { ended: false }
  | {
      ended: true;
      reason: "last_standing" | "max_points" | "nobody_left" | "pool_exhausted";
      winnerId: string | null;
      standings: Standing[];
    };

/**
 * Checks the end of a match: someone at `maxPoints`, then one or no player left with hearts, then
 * a pool with no playable theme. Nobody left names no winner; an exhausted pool names the leader
 * by points, then hearts, then earliest join.
 */
export function evaluateEnd(
  players: readonly RankedPlayer[],
  settings: Pick<RoomSettings, "maxPoints">,
  poolExhausted: boolean,
): MatchEnd {
  const standings = rankStandings(players);
  const { maxPoints } = settings;
  if (maxPoints !== null) {
    const top = standings.find((s) => s.points >= maxPoints);
    if (top) return { ended: true, reason: "max_points", winnerId: top.playerId, standings };
  }
  const living = players.filter((p) => !p.out && p.hearts > 0);
  if (living.length === 1) {
    return {
      ended: true,
      reason: "last_standing",
      winnerId: living[0]?.id ?? null,
      standings,
    };
  }
  if (living.length === 0) return { ended: true, reason: "nobody_left", winnerId: null, standings };
  if (poolExhausted) {
    const leader = [...players].sort(
      (a, b) => b.points - a.points || b.hearts - a.hearts || a.joinedAt - b.joinedAt || byId(a, b),
    )[0];
    return { ended: true, reason: "pool_exhausted", winnerId: leader?.id ?? null, standings };
  }
  return { ended: false };
}
