export const K = 32;
export const START_ELO = 1000;

export function expectedScore(own: number, other: number): number {
  return 1 / (1 + 10 ** ((other - own) / 400));
}

// No clamp: the loser loses exactly the winner's gain, so the sum of ratings is conserved.
export function applyVote(winner: number, loser: number): { winner: number; loser: number } {
  const gain = Math.round(K * (1 - expectedScore(winner, loser)));
  return { winner: winner + gain, loser: loser - gain };
}
