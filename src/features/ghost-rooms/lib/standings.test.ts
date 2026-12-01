import type { UserId } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import type { PlayerState } from "../schemas/messages";
import { rankStandings } from "./standings";

describe("rankStandings", () => {
  it("sorts by points, then answers, then earliest joinedAt, then user id", () => {
    const players: PlayerState[] = [
      { id: "p2", points: 100, answers: 2, lives: 2, out: false },
      { id: "p1", points: 100, answers: 2, lives: 2, out: false },
      { id: "p3", points: 100, answers: 2, lives: 2, out: false },
      { id: "p4", points: 100, answers: 3, lives: 2, out: false },
      { id: "p5", points: 200, answers: 1, lives: 2, out: false },
    ];
    const joinedAt: Record<UserId, number> = {
      p1: 1000,
      p2: 1000,
      p3: 500,
      p4: 2000,
      p5: 3000,
    };

    const standings = rankStandings(players, joinedAt);

    expect(standings.map((s) => s.id)).toEqual(["p5", "p4", "p3", "p1", "p2"]);
    expect(standings.map((s) => s.placement)).toEqual([1, 2, 3, 4, 5]);
  });

  it("placement is 1..n with no ties", () => {
    const players: PlayerState[] = [
      { id: "b", points: 0, answers: 0, lives: 2, out: false },
      { id: "a", points: 0, answers: 0, lives: 2, out: false },
      { id: "c", points: 0, answers: 0, lives: 2, out: false },
    ];
    const joinedAt: Record<UserId, number> = { a: 100, b: 100, c: 100 };

    const standings = rankStandings(players, joinedAt);

    expect(standings).toEqual([
      { id: "a", points: 0, answers: 0, placement: 1 },
      { id: "b", points: 0, answers: 0, placement: 2 },
      { id: "c", points: 0, answers: 0, placement: 3 },
    ]);
  });
});
