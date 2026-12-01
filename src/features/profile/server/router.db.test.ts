import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "~/features/cosmetics/server";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { matchResults } from "~/server/db/schema";

const session = (linked: boolean, provider: string | null = null): SessionUser => ({
  id: randomUUID(),
  linked,
  provider,
  aal: "aal1",
  totpAt: null,
});

const standing = (playerId: string, placement: number) => ({
  playerId,
  handle: "Someone",
  linked: true,
  points: 10,
  answers: 2,
  placement,
});

beforeAll(async () => {
  await seedCatalogue(db);
});

describe("profile.me", () => {
  it("shows a guest with the starter set and zero room stats", async () => {
    const guest = session(false);
    const me = await callerAs(guest).profile.me();
    expect(me).toMatchObject({
      id: guest.id,
      linked: false,
      provider: null,
      wins: 0,
      matches: 0,
      equipped: {
        tool: "wobble-spade",
        character: "blobby",
        pen: "plain-crayon",
        frame: "doodle-box",
      },
    });
    expect(me.handle.length).toBeGreaterThan(0);
  });

  it("counts room wins and matches for a linked player", async () => {
    const player = session(true, "discord");
    const other = randomUUID();
    const caller = callerAs(player);
    await caller.profile.me();
    await db.insert(matchResults).values([
      {
        matchId: randomUUID(),
        roomCode: "WXYZ",
        endedAt: new Date(),
        winnerId: player.id,
        standings: [standing(player.id, 1), standing(other, 2)],
      },
      {
        matchId: randomUUID(),
        roomCode: "WXYZ",
        endedAt: new Date(),
        winnerId: player.id,
        standings: [standing(other, 1), standing(player.id, 2)],
      },
    ]);
    await expect(caller.profile.me()).resolves.toMatchObject({
      linked: true,
      provider: "discord",
      wins: 2,
      matches: 2,
    });
  });

  it("maps a provider other than Google or Discord to null", async () => {
    await expect(callerAs(session(true, "email")).profile.me()).resolves.toMatchObject({
      provider: null,
    });
  });
});
