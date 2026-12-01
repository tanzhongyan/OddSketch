import { ONE_SIDED_MIN_VOTES } from "@repo/shared/contract";

export type SidedVote = {
  voterId: string;
  adLowId: string;
  adHighId: string;
  winnerSide: "left" | "right";
};

/** Voters with ONE_SIDED_MIN_VOTES or more votes in a Request, every one won by the same side. */
export function oneSidedVoters(votes: readonly SidedVote[]): Set<string> {
  const byVoter = new Map<string, { count: number; sides: Set<string> }>();
  for (const vote of votes) {
    const entry = byVoter.get(vote.voterId) ?? { count: 0, sides: new Set<string>() };
    entry.count += 1;
    entry.sides.add(vote.winnerSide);
    byVoter.set(vote.voterId, entry);
  }
  const dropped = new Set<string>();
  for (const [voterId, { count, sides }] of byVoter) {
    if (count >= ONE_SIDED_MIN_VOTES && sides.size === 1) dropped.add(voterId);
  }
  return dropped;
}

/** Each drawing's duels, counting only votes from voters outside `dropped`. */
export function countedDuels(
  votes: readonly SidedVote[],
  dropped: ReadonlySet<string>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const vote of votes) {
    if (dropped.has(vote.voterId)) continue;
    counts.set(vote.adLowId, (counts.get(vote.adLowId) ?? 0) + 1);
    counts.set(vote.adHighId, (counts.get(vote.adHighId) ?? 0) + 1);
  }
  return counts;
}
