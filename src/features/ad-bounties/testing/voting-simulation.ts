import { VOTE_MIN_DUELS } from "@repo/shared/contract";
import { pairKey, pickDuel } from "../lib/pairing";
import { type Rating, rateDuel, START_RATING } from "../lib/ratings";
import { countedDuels, oneSidedVoters, type SidedVote } from "../lib/side-bias";

export type SimEntry = { id: string; playerId: string; strength: number };
export type SimVoter = { id: string; kind: "honest" | "left" };
export type SimVote = SidedVote & { id: number; winnerId: string; loserId: string };
type PoolEntry = { id: string; playerId: string; duels: number; mu: number; sigma: number };

/**
 * Runs voters one after another through `pickDuel`. An honest voter picks the stronger drawing
 * with Bradley-Terry odds; a "left" voter always taps the left drawing. Entries in `late` join
 * the pool once `lateAfterVoters` voters are done. `force` may name a winner for a duel.
 */
export function simulateVoting(input: {
  entries: readonly SimEntry[];
  voters: readonly SimVoter[];
  duelsPerVoter: number;
  random: () => number;
  late?: { ids: ReadonlySet<string>; afterVoters: number };
  force?: (left: string, right: string) => string | null;
  onDuel?: (duel: { left: string; right: string }, pool: readonly PoolEntry[]) => void;
}): { votes: SimVote[]; cache: Map<string, Rating> } {
  const strength = new Map(input.entries.map((e) => [e.id, e.strength]));
  const cache = new Map(input.entries.map((e) => [e.id, START_RATING]));
  const votes: SimVote[] = [];

  input.voters.forEach((voter, voterIndex) => {
    const voted = new Set<string>();
    for (let d = 0; d < input.duelsPerVoter; d += 1) {
      const counts = countedDuels(votes, oneSidedVoters(votes));
      const pool = input.entries
        .filter((e) => !input.late?.ids.has(e.id) || voterIndex >= input.late.afterVoters)
        .map((e) => ({
          id: e.id,
          playerId: e.playerId,
          duels: counts.get(e.id) ?? 0,
          ...(cache.get(e.id) as Rating),
        }));
      const duel = pickDuel({
        entries: pool,
        voterId: voter.id,
        voted,
        skip: new Set(),
        minDuels: VOTE_MIN_DUELS,
        random: input.random,
      });
      if (duel === null) break;
      input.onDuel?.(duel, pool);

      const gap = (strength.get(duel.left) ?? 0) - (strength.get(duel.right) ?? 0);
      const winnerId =
        input.force?.(duel.left, duel.right) ??
        (voter.kind === "left" || input.random() < 1 / (1 + Math.exp(-gap))
          ? duel.left
          : duel.right);
      const loserId = winnerId === duel.left ? duel.right : duel.left;
      const [adLowId, adHighId] = pairKey(winnerId, loserId).split(":") as [string, string];
      votes.push({
        id: votes.length + 1,
        voterId: voter.id,
        adLowId,
        adHighId,
        winnerId,
        loserId,
        winnerSide: winnerId === duel.left ? "left" : "right",
      });
      voted.add(pairKey(winnerId, loserId));
      const next = rateDuel(cache.get(winnerId) as Rating, cache.get(loserId) as Rating);
      cache.set(winnerId, next.winner);
      cache.set(loserId, next.loser);
    }
  });

  return { votes, cache };
}
