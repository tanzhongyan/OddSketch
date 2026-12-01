import { fnv1a32 } from "@repo/shared/contract";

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

export type DuelEntry = { id: string; playerId: string; duels: number; mu: number; sigma: number };

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * The next duel for one voter, or null when no allowed pair remains. While any drawing sits
 * below `minDuels`, every pair holds one, and a pair of two such drawings comes first.
 */
export function pickDuel(input: {
  entries: readonly DuelEntry[];
  voterId: string;
  voted: ReadonlySet<string>;
  skip: ReadonlySet<string>;
  minDuels: number;
  random: () => number;
}): { left: string; right: string } | null {
  const { entries, voterId, voted, skip, minDuels, random } = input;
  const below = (entry: DuelEntry) => entry.duels < minDuels;
  const eligible = entries.filter((entry) => entry.playerId !== voterId);

  let pairs: [DuelEntry, DuelEntry][] = [];
  for (let i = 0; i < eligible.length; i += 1) {
    for (let j = i + 1; j < eligible.length; j += 1) {
      const a = eligible[i] as DuelEntry;
      const b = eligible[j] as DuelEntry;
      if (a.id !== b.id && !voted.has(pairKey(a.id, b.id))) pairs.push([a, b]);
    }
  }
  if (entries.some(below)) pairs = pairs.filter(([a, b]) => below(a) || below(b));
  const unskipped = pairs.filter(([a, b]) => !skip.has(pairKey(a.id, b.id)));
  if (unskipped.length > 0) pairs = unskipped;
  const bothBelow = pairs.filter(([a, b]) => below(a) && below(b));
  if (bothBelow.length > 0) pairs = bothBelow;
  if (pairs.length === 0) return null;

  const judged = new Set([...voted].flatMap((key) => key.split(":")));
  const order = (x: DuelEntry, y: DuelEntry) =>
    Number(below(y)) - Number(below(x)) ||
    Number(judged.has(x.id)) - Number(judged.has(y.id)) ||
    x.duels - y.duels ||
    y.sigma - x.sigma;

  const inPairs = [...new Set(pairs.flat())];
  const [first] = shuffled(inPairs, random).sort(order) as [DuelEntry];
  const partners = pairs
    .filter(([a, b]) => a === first || b === first)
    .map(([a, b]) => (a === first ? b : a));
  const [opponent] = shuffled(partners, random).sort(
    (x, y) => order(x, y) || Math.abs(x.mu - first.mu) - Math.abs(y.mu - first.mu),
  ) as [DuelEntry];

  return duelSides(voterId, first.id, opponent.id);
}
