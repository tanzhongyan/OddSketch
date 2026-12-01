import { fnv1a32 } from "@repo/shared/contract";

export type DuelCandidate = { id: string; playerId: string; votes: number; elo: number };

export function canonicalPair(a: string, b: string): { low: string; high: string } {
  return a < b ? { low: a, high: b } : { low: b, high: a };
}

export function pairKey(a: string, b: string): string {
  const { low, high } = canonicalPair(a, b);
  return `${low}:${high}`;
}

/** Stable sides for one voter and pair: the top bit of a hash decides whether `low` sits left. */
export function duelSides(voterId: string, a: string, b: string): { left: string; right: string } {
  const { low, high } = canonicalPair(a, b);
  return fnv1a32(`${voterId}:${low}:${high}`) >>> 31 === 1
    ? { left: low, right: high }
    : { left: high, right: low };
}

function pickOne<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))] as T;
}

// shortcut: O(n^2) pair scan over approved ads; switch to a query-side pick if a campaign passes ~500 approved ads.
export function pickDuel(input: {
  ads: readonly DuelCandidate[];
  voterId: string;
  voted: ReadonlySet<string>;
  skip: ReadonlySet<string>;
  random: () => number;
}): { left: string; right: string } | null {
  const { ads, voterId, voted, skip, random } = input;
  const eligible: [DuelCandidate, DuelCandidate][] = [];
  for (let i = 0; i < ads.length; i++) {
    for (let j = i + 1; j < ads.length; j++) {
      const a = ads[i] as DuelCandidate;
      const b = ads[j] as DuelCandidate;
      if (a.id === b.id || a.playerId === voterId || b.playerId === voterId) continue;
      if (voted.has(pairKey(a.id, b.id))) continue;
      eligible.push([a, b]);
    }
  }
  // A skipped pair is offered only when no other eligible pair exists (4.8).
  const fresh = eligible.filter(([a, b]) => !skip.has(pairKey(a.id, b.id)));
  const pool = fresh.length > 0 ? fresh : eligible;
  if (pool.length === 0) return null;

  // Start from the least-voted ad that has a pair in the pool; the opponent is the closest in Elo.
  const inPool = [...new Set(pool.flat())];
  const fewest = Math.min(...inPool.map((x) => x.votes));
  const first = pickOne(
    inPool.filter((x) => x.votes === fewest),
    random,
  );
  const partners = pool
    .filter(([a, b]) => a === first || b === first)
    .map(([a, b]) => (a === first ? b : a));
  const gap = Math.min(...partners.map((p) => Math.abs(p.elo - first.elo)));
  const opponent = pickOne(
    partners.filter((p) => Math.abs(p.elo - first.elo) === gap),
    random,
  );

  return random() < 0.5
    ? { left: first.id, right: opponent.id }
    : { left: opponent.id, right: first.id };
}
