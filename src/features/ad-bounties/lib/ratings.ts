import { seededRandom } from "@repo/shared/contract";
import { rate, rating } from "openskill";

export type Rating = { mu: number; sigma: number };

export const START_RATING: Rating = Object.freeze(rating());
export const CONSERVATIVE_SIGMAS = 2;
export const REPLAY_ORDERS = 10;

/** One OpenSkill duel. `tau: 0` because a drawing's quality does not drift, so sigma only shrinks. */
export function rateDuel(winner: Rating, loser: Rating): { winner: Rating; loser: Rating } {
  const [[w], [l]] = rate([[{ ...winner }], [{ ...loser }]], { tau: 0 });
  return {
    winner: { mu: (w as Rating).mu, sigma: (w as Rating).sigma },
    loser: { mu: (l as Rating).mu, sigma: (l as Rating).sigma },
  };
}

export function conservativeScore(r: Rating): number {
  return r.mu - CONSERVATIVE_SIGMAS * r.sigma;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Replays the votes in REPLAY_ORDERS shuffles seeded by `seed` and averages mu and sigma, so
 * early lucky wins weigh no more than late ones. Votes naming an id outside `entryIds` are ignored.
 */
export function replayVotes(
  entryIds: readonly string[],
  votes: readonly { id: number; winnerId: string; loserId: string }[],
  seed: string,
): Map<string, Rating> {
  const known = new Set(entryIds);
  const counted = votes
    .filter((vote) => known.has(vote.winnerId) && known.has(vote.loserId))
    .sort((a, b) => a.id - b.id);
  const voted = new Set(counted.flatMap((vote) => [vote.winnerId, vote.loserId]));
  const sums = new Map(entryIds.map((id) => [id, { mu: 0, sigma: 0 }]));

  for (let order = 0; order < REPLAY_ORDERS; order += 1) {
    const ratings = new Map<string, Rating>(entryIds.map((id) => [id, START_RATING]));
    for (const vote of shuffled(counted, seededRandom(`${seed}:${order}`))) {
      const next = rateDuel(
        ratings.get(vote.winnerId) as Rating,
        ratings.get(vote.loserId) as Rating,
      );
      ratings.set(vote.winnerId, next.winner);
      ratings.set(vote.loserId, next.loser);
    }
    for (const [id, r] of ratings) {
      const sum = sums.get(id) as Rating;
      sum.mu += r.mu;
      sum.sigma += r.sigma;
    }
  }

  return new Map(
    [...sums].map(([id, sum]) => [
      id,
      !voted.has(id)
        ? START_RATING
        : { mu: sum.mu / REPLAY_ORDERS, sigma: sum.sigma / REPLAY_ORDERS },
    ]),
  );
}
