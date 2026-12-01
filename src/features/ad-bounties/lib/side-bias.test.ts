import { ONE_SIDED_MIN_VOTES } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { countedDuels, oneSidedVoters, type SidedVote } from "./side-bias";

const vote = (voterId: string, n: number, winnerSide: "left" | "right"): SidedVote => ({
  voterId,
  adLowId: `a${n}`,
  adHighId: `b${n}`,
  winnerSide,
});
const votesOf = (voterId: string, sides: ("left" | "right")[]) =>
  sides.map((side, n) => vote(voterId, n, side));

describe("oneSidedVoters", () => {
  it("keeps 9 one-sided votes", () => {
    const votes = votesOf("v", Array(9).fill("left"));
    expect(oneSidedVoters(votes).size).toBe(0);
  });

  it("drops a voter whose 10 votes are all on one side", () => {
    const votes = votesOf("v", Array(10).fill("left"));
    expect([...oneSidedVoters(votes)]).toEqual(["v"]);
  });

  it("keeps a voter again after one pick on the other side", () => {
    const votes = votesOf("v", [...Array(10).fill("left"), "right"]);
    expect(oneSidedVoters(votes).size).toBe(0);
  });

  it("P9: drops a voter exactly when they have 10 or more votes, all on one side", () => {
    const sides = fc.constantFrom<"left" | "right">("left", "right");
    fc.assert(
      fc.property(
        fc.dictionary(fc.constantFrom("v1", "v2", "v3", "v4"), fc.array(sides, { maxLength: 25 })),
        (byVoter) => {
          const votes = Object.entries(byVoter).flatMap(([voter, s]) => votesOf(voter, s));
          const dropped = oneSidedVoters(votes);
          for (const [voter, s] of Object.entries(byVoter)) {
            const expected = s.length >= ONE_SIDED_MIN_VOTES && new Set(s).size === 1;
            if (dropped.has(voter) !== expected) return false;
          }
          return [...dropped].every((voter) => voter in byVoter);
        },
      ),
    );
  });
});

describe("countedDuels", () => {
  it("counts each drawing's votes from voters who are not dropped", () => {
    const votes: SidedVote[] = [
      { voterId: "honest", adLowId: "a", adHighId: "b", winnerSide: "left" },
      { voterId: "honest", adLowId: "a", adHighId: "c", winnerSide: "right" },
      { voterId: "masher", adLowId: "b", adHighId: "c", winnerSide: "left" },
    ];
    const counts = countedDuels(votes, new Set(["masher"]));
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBe(1);
    expect(counts.get("c")).toBe(1);
  });
});
