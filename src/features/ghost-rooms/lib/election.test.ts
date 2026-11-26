import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { RoomPresence } from "../schemas/messages";
import type { UserId } from "../schemas/settings";
import { electHost } from "./election";

describe("electHost", () => {
  it("elects the earliest joinedAt, ties by user id", () => {
    const presence: Record<UserId, Pick<RoomPresence, "joinedAt">> = {
      userB: { joinedAt: 200 },
      userA: { joinedAt: 100 },
      userC: { joinedAt: 100 },
    };
    // userA and userC tied at 100, userA < userC
    expect(electHost(presence)).toBe("userA");
  });

  it("does not depend on key order", () => {
    const p1: Record<UserId, Pick<RoomPresence, "joinedAt">> = {
      u1: { joinedAt: 50 },
      u2: { joinedAt: 20 },
      u3: { joinedAt: 100 },
    };
    const p2: Record<UserId, Pick<RoomPresence, "joinedAt">> = {
      u3: { joinedAt: 100 },
      u1: { joinedAt: 50 },
      u2: { joinedAt: 20 },
    };
    expect(electHost(p1)).toBe("u2");
    expect(electHost(p2)).toBe("u2");
  });

  it("returns null for an empty list", () => {
    expect(electHost({})).toBeNull();
  });

  it("P4 election agrees: for any presence record of 1 to 8 users and any permutation of keys, electHost returns the same id with minimum (joinedAt, id)", () => {
    fc.assert(
      fc.property(
        fc
          .uniqueArray(
            fc.record({
              id: fc.string({ minLength: 1, maxLength: 10 }),
              joinedAt: fc.integer({ min: 0, max: 1_000_000 }),
            }),
            { minLength: 1, maxLength: 8, selector: (item) => item.id },
          )
          .chain((users) =>
            fc.record({
              users: fc.constant(users),
              shuffled: fc.shuffledSubarray(users, {
                minLength: users.length,
                maxLength: users.length,
              }),
            }),
          ),
        ({ users, shuffled }) => {
          const rec1: Record<UserId, Pick<RoomPresence, "joinedAt">> = {};
          for (const u of users) {
            rec1[u.id] = { joinedAt: u.joinedAt };
          }

          const rec2: Record<UserId, Pick<RoomPresence, "joinedAt">> = {};
          for (const u of shuffled) {
            rec2[u.id] = { joinedAt: u.joinedAt };
          }

          const elected1 = electHost(rec1);
          const elected2 = electHost(rec2);

          expect(elected1).not.toBeNull();
          expect(elected1).toBe(elected2);

          // Verify it matches the minimum (joinedAt, id)
          const expected = [...users].sort((a, b) => {
            if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
            return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
          })[0];

          expect(elected1).toBe(expected?.id);
        },
      ),
      { numRuns: 100 },
    );
  });
});
