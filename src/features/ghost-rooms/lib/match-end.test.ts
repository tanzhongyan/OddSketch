import type { RoomSettings, UserId } from "@repo/shared/contract";
import { defaultSettings } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { MatchState, PlayerState } from "../schemas/messages";
import { evaluateEnd } from "./match-end";
import { rankStandings } from "./standings";

function createMatchState(
  players: Record<UserId, PlayerState>,
  settingsOverride: Partial<RoomSettings> = {},
): MatchState {
  const playerIds = Object.keys(players);
  const firstId = playerIds[0] ?? "p1";
  return {
    matchId: "test-match",
    settings: {
      ...defaultSettings(),
      ...settingsOverride,
    },
    hostId: "host-1",
    order: playerIds,
    players,
    lap: 0,
    turnNo: 1,
    turnId: "turn-1",
    holderId: firstId,
    theme: {
      id: "farm",
      prompt: "Farm animals",
      classes: ["cow", "pig", "sheep", "horse", "chicken"],
    },
    themeSeed: 42,
    tombstones: [],
    phase: "playing",
  };
}

describe("evaluateEnd", () => {
  it("two remaining and no max points is not ended", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 100, answers: 1, lives: 2, out: false },
      p2: { id: "p2", points: 50, answers: 0, lives: 1, out: false },
    };
    const state = createMatchState(players, { maxPoints: null });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(false);
  });

  it("one remaining is last_standing with that winner", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 100, answers: 1, lives: 2, out: false },
      p2: { id: "p2", points: 50, answers: 0, lives: 0, out: true },
    };
    const state = createMatchState(players, { maxPoints: null });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(true);
    if (result.ended) {
      expect(result.reason).toBe("last_standing");
      expect(result.winnerId).toBe("p1");
      expect(result.standings).toHaveLength(2);
    }
  });

  it("zero remaining is nobody_left with winnerId null", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 100, answers: 1, lives: 0, out: true },
      p2: { id: "p2", points: 50, answers: 0, lives: 0, out: true },
    };
    const state = createMatchState(players, { maxPoints: null });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(true);
    if (result.ended) {
      expect(result.reason).toBe("nobody_left");
      expect(result.winnerId).toBeNull();
    }
  });

  it("a player at maxPoints ends the match as max_points", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 500, answers: 3, lives: 2, out: false },
      p2: { id: "p2", points: 100, answers: 1, lives: 2, out: false },
    };
    const state = createMatchState(players, { maxPoints: 500 });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(true);
    if (result.ended) {
      expect(result.reason).toBe("max_points");
      expect(result.winnerId).toBe("p1");
    }
  });

  it("max points wins when it and last standing both apply", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 600, answers: 3, lives: 2, out: false },
      p2: { id: "p2", points: 100, answers: 1, lives: 0, out: true },
    };
    const state = createMatchState(players, { maxPoints: 500 });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(true);
    if (result.ended) {
      expect(result.reason).toBe("max_points");
      expect(result.winnerId).toBe("p1");
    }
  });

  it("maxPoints null never ends on points", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 5000, answers: 10, lives: 2, out: false },
      p2: { id: "p2", points: 4000, answers: 8, lives: 2, out: false },
    };
    const state = createMatchState(players, { maxPoints: null });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(false);
  });

  it("poolExhausted gives pool_exhausted with the top of the standings as winner, never null", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 100, answers: 1, lives: 2, out: false },
      p2: { id: "p2", points: 200, answers: 2, lives: 2, out: false },
    };
    const state = createMatchState(players, { maxPoints: null });
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: true });
    expect(result.ended).toBe(true);
    if (result.ended) {
      expect(result.reason).toBe("pool_exhausted");
      expect(result.winnerId).toBe("p2");
      expect(result.winnerId).not.toBeNull();
    }
  });

  it("a player who is disconnected but not out still counts as remaining", () => {
    const players: Record<UserId, PlayerState> = {
      p1: { id: "p1", points: 100, answers: 1, lives: 2, out: false },
      p2: { id: "p2", points: 50, answers: 0, lives: 2, out: false },
    };
    const state = createMatchState(players, { maxPoints: null });
    // In presence p2 might be missing, but in state out is false
    const joinedAt: Record<UserId, number> = { p1: 100, p2: 200 };

    const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
    expect(result.ended).toBe(false);
  });
});

describe("P5 end condition property test", () => {
  it("satisfies P5 end condition invariants", () => {
    const playerStateArb = fc.record({
      id: fc.string({ minLength: 1, maxLength: 8 }),
      lives: fc.integer({ min: 0, max: 5 }),
      points: fc.integer({ min: 0, max: 6000 }),
      answers: fc.integer({ min: 0, max: 20 }),
      out: fc.boolean(),
    });

    const matchSetupArb = fc
      .uniqueArray(playerStateArb, {
        minLength: 2,
        maxLength: 8,
        selector: (p) => p.id,
      })
      .chain((playersList) => {
        const joinedAtArb = fc.record(
          Object.fromEntries(
            playersList.map((p) => [p.id, fc.integer({ min: 0, max: 1_000_000 })]),
          ),
        );
        const maxPointsArb = fc.constantFrom(null, 500, 1000, 2000, 3000, 5000);
        return fc.tuple(fc.constant(playersList), joinedAtArb, maxPointsArb);
      });

    fc.assert(
      fc.property(matchSetupArb, ([playersList, joinedAt, maxPoints]) => {
        const players: Record<UserId, PlayerState> = Object.fromEntries(
          playersList.map((p) => [p.id, p]),
        );
        const state = createMatchState(players, { maxPoints });

        // Test poolExhausted: false
        const result = evaluateEnd(state, { joinedAt, poolExhausted: false });
        const remaining = playersList.filter((p) => !p.out);
        const standings = rankStandings(playersList, joinedAt);
        const reachedMax = maxPoints !== null && playersList.some((p) => p.points >= maxPoints);

        const expectedEnded = remaining.length <= 1 || reachedMax;
        expect(result.ended).toBe(expectedEnded);

        if (result.ended) {
          if (reachedMax) {
            expect(result.reason).toBe("max_points");
            const firstMax = standings.find((s) => maxPoints !== null && s.points >= maxPoints);
            expect(result.winnerId).toBe(firstMax ? firstMax.id : null);
          } else if (remaining.length === 1) {
            expect(result.reason).toBe("last_standing");
            const survivor = remaining[0];
            expect(result.winnerId).toBe(survivor ? survivor.id : null);
          } else {
            expect(remaining.length).toBe(0);
            expect(result.reason).toBe("nobody_left");
            expect(result.winnerId).toBeNull();
          }
        }

        // Test poolExhausted: true
        const exhaustedResult = evaluateEnd(state, { joinedAt, poolExhausted: true });
        expect(exhaustedResult.ended).toBe(true);
        if (exhaustedResult.ended) {
          expect(exhaustedResult.reason).toBe("pool_exhausted");
          const topStanding = standings[0];
          expect(exhaustedResult.winnerId).toBe(topStanding ? topStanding.id : null);
          expect(exhaustedResult.winnerId).not.toBeNull();
        }

        // Permuting the players array gives the same winner
        const permutedList = [...playersList].reverse();
        const permutedPlayers = Object.fromEntries(permutedList.map((p) => [p.id, p]));
        const permutedState = createMatchState(permutedPlayers, { maxPoints });
        const permutedExhaustedResult = evaluateEnd(permutedState, {
          joinedAt,
          poolExhausted: true,
        });
        if (exhaustedResult.ended && permutedExhaustedResult.ended) {
          expect(permutedExhaustedResult.winnerId).toBe(exhaustedResult.winnerId);
        }
      }),
    );
  });
});
