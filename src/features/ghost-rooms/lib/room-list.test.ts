import { type LobbyCard, ROOM_NAMES } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type RoomState, roomCardState, sortRoomCards } from "./room-list";

const STATE_RANK: Record<RoomState, number> = { open: 0, mid_match: 1, full: 2 };

function card(overrides: Partial<LobbyCard> = {}): LobbyCard {
  return {
    code: "ABCD",
    name: "Creaky Attic",
    hostHandle: "Ghost",
    playerCount: 2,
    maxPlayers: 8,
    poolSize: 4,
    phase: "lobby",
    ...overrides,
  };
}

describe("roomCardState", () => {
  it("returns full when playerCount >= maxPlayers, even mid-match", () => {
    expect(roomCardState(card({ playerCount: 4, maxPlayers: 4, phase: "lobby" }))).toBe("full");
    expect(roomCardState(card({ playerCount: 8, maxPlayers: 8, phase: "playing" }))).toBe("full");
  });

  it("returns mid_match when playing with free seats", () => {
    expect(roomCardState(card({ playerCount: 3, maxPlayers: 8, phase: "playing" }))).toBe(
      "mid_match",
    );
  });

  it("returns open for an empty lobby room or non-full non-playing room", () => {
    expect(roomCardState(card({ playerCount: 0, maxPlayers: 8, phase: "lobby" }))).toBe("open");
    expect(roomCardState(card({ playerCount: 2, maxPlayers: 8, phase: "ended" }))).toBe("open");
  });
});

describe("sortRoomCards", () => {
  it("orders open, then mid_match, then full, breaking ties by players desc, name asc, code asc", () => {
    const input: LobbyCard[] = [
      card({ code: "FULL", name: "Amber Crypt", playerCount: 4, maxPlayers: 4, phase: "lobby" }),
      card({ code: "MID1", name: "Belfry", playerCount: 5, maxPlayers: 8, phase: "playing" }),
      card({ code: "OPN4", name: "Cobweb Hall", playerCount: 3, maxPlayers: 8, phase: "lobby" }),
      card({ code: "OPN3", name: "Attic Loft", playerCount: 3, maxPlayers: 8, phase: "lobby" }),
      card({ code: "OPN2", name: "Attic Loft", playerCount: 3, maxPlayers: 8, phase: "lobby" }),
      card({ code: "OPN1", name: "Zesty Vault", playerCount: 6, maxPlayers: 8, phase: "lobby" }),
      card({ code: "MID2", name: "Attic Loft", playerCount: 2, maxPlayers: 8, phase: "playing" }),
      card({ code: "FUL2", name: "Belfry", playerCount: 8, maxPlayers: 8, phase: "playing" }),
    ];
    const snapshot = [...input];
    const sorted = sortRoomCards(input);

    expect(input).toEqual(snapshot);
    expect(sorted.map((c) => c.code)).toEqual([
      "OPN1", // open, 6 players
      "OPN2", // open, 3 players, Attic Loft, OPN2
      "OPN3", // open, 3 players, Attic Loft, OPN3
      "OPN4", // open, 3 players, Cobweb Hall
      "MID1", // mid_match, 5 players
      "MID2", // mid_match, 2 players
      "FUL2", // full, 8 players
      "FULL", // full, 4 players
    ]);
  });

  it("P12: returns a permutation in non-decreasing state order independent of input order", () => {
    const codeArb = fc
      .array(fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"), { minLength: 4, maxLength: 4 })
      .map((chars) => chars.join(""));

    const cardArb = fc
      .record({
        code: codeArb,
        name: fc.constantFrom(...ROOM_NAMES),
        hostHandle: fc.constantFrom("Mo", "Ash", "Pip"),
        maxPlayers: fc.integer({ min: 2, max: 8 }),
        poolSize: fc.integer({ min: 1, max: 10 }),
        phase: fc.constantFrom<"lobby" | "playing" | "ended">("lobby", "playing", "ended"),
      })
      .chain((base) =>
        fc.integer({ min: 0, max: base.maxPlayers }).map(
          (playerCount): LobbyCard => ({
            ...base,
            playerCount,
          }),
        ),
      );

    fc.assert(
      fc.property(
        fc
          .uniqueArray(cardArb, { selector: (c) => c.code, maxLength: 20 })
          .chain((cards) =>
            fc
              .shuffledSubarray(cards, { minLength: cards.length, maxLength: cards.length })
              .map((shuffled) => ({ cards, shuffled })),
          ),
        ({ cards, shuffled }) => {
          const sorted = sortRoomCards(cards);
          const sortedShuffled = sortRoomCards(shuffled);

          // Permutation check
          expect(sorted).toHaveLength(cards.length);
          expect(sorted.map((c) => c.code).sort()).toEqual(cards.map((c) => c.code).sort());

          // Monotonic RoomState check
          for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1];
            const curr = sorted[i];
            if (!prev || !curr) continue;
            expect(STATE_RANK[roomCardState(prev)]).toBeLessThanOrEqual(
              STATE_RANK[roomCardState(curr)],
            );
          }

          // Input-order independence check
          expect(sortedShuffled).toEqual(sorted);
        },
      ),
      { numRuns: 100 },
    );
  });
});
