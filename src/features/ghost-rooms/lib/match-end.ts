import type { UserId } from "@repo/shared/contract";
import type { MatchEndMsg, MatchState, Standing } from "../schemas/messages";
import { rankStandings } from "./standings";

export type EvaluateEndContext = {
  joinedAt: Readonly<Record<UserId, number>>;
  poolExhausted: boolean;
};

export type EvaluateEndResult =
  | { ended: false }
  | {
      ended: true;
      reason: MatchEndMsg["reason"];
      winnerId: UserId | null;
      standings: Standing[];
    };

/**
 * Evaluates whether the match has ended according to R8 and A18.
 * - Pool exhausted: reason is "pool_exhausted", winner is top of standings (never null).
 * - Max points: reason is "max_points", winner is top of standings who reached maxPoints.
 *   Takes precedence over last_standing when both apply.
 * - One remaining: reason is "last_standing", winner is that player.
 * - Zero remaining: reason is "nobody_left", winnerId is null.
 * - Otherwise: ended is false.
 */
export function evaluateEnd(state: MatchState, ctx: EvaluateEndContext): EvaluateEndResult {
  const standings = rankStandings(Object.values(state.players), ctx.joinedAt);

  if (ctx.poolExhausted) {
    const winner = standings[0];
    return {
      ended: true,
      reason: "pool_exhausted",
      winnerId: winner ? winner.id : null,
      standings,
    };
  }

  if (state.settings.maxPoints !== null) {
    const maxPoints = state.settings.maxPoints;
    const maxPointsWinner = standings.find((s) => s.points >= maxPoints);
    if (maxPointsWinner) {
      return {
        ended: true,
        reason: "max_points",
        winnerId: maxPointsWinner.id,
        standings,
      };
    }
  }

  const remaining = Object.values(state.players).filter((p) => !p.out);

  if (remaining.length === 1) {
    const soleSurvivor = remaining[0];
    return {
      ended: true,
      reason: "last_standing",
      winnerId: soleSurvivor ? soleSurvivor.id : null,
      standings,
    };
  }

  if (remaining.length === 0) {
    return {
      ended: true,
      reason: "nobody_left",
      winnerId: null,
      standings,
    };
  }

  return { ended: false };
}
