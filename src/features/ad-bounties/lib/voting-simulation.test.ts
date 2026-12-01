import { seededRandom, VOTE_MIN_DUELS } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { type SimEntry, simulateVoting } from "../testing/voting-simulation";
import { rankEntries } from "./ranking";
import { replayVotes } from "./ratings";
import { countedDuels, oneSidedVoters } from "./side-bias";

const entriesOf = (n: number, strength: (i: number) => number = () => 0): SimEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `e${String(i).padStart(2, "0")}`,
    playerId: `artist${i}`,
    strength: strength(i),
  }));
const honest = (n: number, prefix = "v") =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, kind: "honest" as const }));

const ranking = (entries: SimEntry[], votes: ReturnType<typeof simulateVoting>["votes"]) => {
  const dropped = oneSidedVoters(votes);
  const counted = votes.filter((vote) => !dropped.has(vote.voterId));
  const duels = countedDuels(votes, dropped);
  const ratings = replayVotes(
    entries.map((e) => e.id),
    counted,
    "request",
  );
  return rankEntries(
    entries.map((e) => ({
      id: e.id,
      duels: duels.get(e.id) ?? 0,
      createdAt: new Date(0),
      ...(ratings.get(e.id) as { mu: number; sigma: number }),
    })),
    VOTE_MIN_DUELS,
  );
};

describe("voting simulations", () => {
  it("late entries reach the minimum, and every duel holds a drawing below it", () => {
    const entries = entriesOf(30, (i) => (i % 5) - 2);
    const late = new Set(entries.slice(22).map((e) => e.id));
    let duelsChecked = 0;
    const { votes } = simulateVoting({
      entries,
      voters: honest(30),
      duelsPerVoter: 15,
      random: seededRandom("late-entries"),
      late: { ids: late, afterVoters: 12 },
      onDuel: (duel, pool) => {
        const below = pool.filter((e) => e.duels < VOTE_MIN_DUELS).map((e) => e.id);
        if (below.length > 0) {
          duelsChecked += 1;
          expect(below.includes(duel.left) || below.includes(duel.right)).toBe(true);
        }
      },
    });
    const duels = countedDuels(votes, oneSidedVoters(votes));
    for (const entry of entries) expect(duels.get(entry.id) ?? 0).toBeGreaterThanOrEqual(10);
    expect(duelsChecked).toBeGreaterThan(0);
  });

  it("lucky early wins do not lift the weakest drawing out of the bottom half", () => {
    const entries = entriesOf(20, (i) => -2 + (4 * i) / 19);
    const weakest = "e00";
    let forced = 0;
    const { votes } = simulateVoting({
      entries,
      voters: honest(200),
      duelsPerVoter: 10,
      random: seededRandom("lucky-wins"),
      force: (left, right) => {
        if (forced >= 3 || (left !== weakest && right !== weakest)) return null;
        forced += 1;
        return weakest;
      },
    });
    expect(forced).toBe(3);
    const ranked = ranking(entries, votes);
    expect(ranked).toHaveLength(20);
    expect(ranked.findIndex((e) => e.id === weakest)).toBeGreaterThanOrEqual(10);

    const shortRanking = rankEntries(
      [{ id: weakest, mu: 40, sigma: 1, duels: 3, createdAt: new Date(0) }],
      VOTE_MIN_DUELS,
    );
    expect(shortRanking).toEqual([]);
  });

  it("catches every voter who always taps left and no honest voter", () => {
    const entries = entriesOf(20, (i) => -2 + (4 * i) / 19);
    const mashers = Array.from({ length: 6 }, (_, i) => ({
      id: `left${i}`,
      kind: "left" as const,
    }));
    const voters = [...honest(40), ...mashers].sort((a, b) => (a.id < b.id ? -1 : 1));
    const { votes } = simulateVoting({
      entries,
      voters,
      duelsPerVoter: 12,
      random: seededRandom("side-bias"),
    });
    const dropped = oneSidedVoters(votes);
    expect([...dropped].sort()).toEqual(mashers.map((m) => m.id).sort());

    const ids = entries.map((e) => e.id);
    const counted = votes.filter((vote) => !dropped.has(vote.voterId));
    const honestOnly = votes.filter((vote) => vote.voterId.startsWith("v"));
    expect(replayVotes(ids, counted, "request")).toEqual(replayVotes(ids, honestOnly, "request"));
  });
});
