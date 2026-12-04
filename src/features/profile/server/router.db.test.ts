import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "~/features/cosmetics/server";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { matchResults, players } from "~/server/db/schema";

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
    const player = session(true, "google");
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
      provider: "google",
      wins: 2,
      matches: 2,
    });
  });

  it("maps a stored discord provider to null", async () => {
    await expect(callerAs(session(true, "discord")).profile.me()).resolves.toMatchObject({
      provider: null,
    });
  });
});

const handleOf = async (id: string) =>
  (await db.select({ handle: players.handle }).from(players).where(eq(players.id, id)))[0]?.handle;

const appCodeOf = (error: unknown) =>
  (error as { cause?: { appCode?: string } } | null)?.cause?.appCode ?? null;

describe("profile.rename", () => {
  it("stores the trimmed name for the caller and profile.me returns it", async () => {
    const guest = session(false);
    const caller = callerAs(guest);
    await caller.profile.me();
    await expect(caller.profile.rename({ name: "  Pixel  Pal " })).resolves.toEqual({
      handle: "Pixel Pal",
    });
    expect(await handleOf(guest.id)).toBe("Pixel Pal");
    await expect(caller.profile.me()).resolves.toMatchObject({ handle: "Pixel Pal" });
  });

  it("renames only the caller, never another player", async () => {
    const owner = session(true, "google");
    const other = session(true, "google");
    await callerAs(owner).profile.me();
    await callerAs(other).profile.me();
    const before = await handleOf(other.id);
    await callerAs(owner).profile.rename({ name: "Owner Only" });
    expect(await handleOf(owner.id)).toBe("Owner Only");
    expect(await handleOf(other.id)).toBe(before);
    await expect(
      callerAs(owner).profile.rename({ name: "Sneaky", id: other.id } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await handleOf(other.id)).toBe(before);
  });

  it("refuses an invalid name with name_invalid and stores nothing", async () => {
    const player = session(true, "google");
    const caller = callerAs(player);
    await caller.profile.me();
    const before = await handleOf(player.id);
    for (const name of ["ab", "x".repeat(21), "bad!name", "big shit"]) {
      const error = await caller.profile.rename({ name }).catch((e: unknown) => e);
      expect(error, name).toMatchObject({ code: "BAD_REQUEST" });
      expect(appCodeOf(error), name).toBe("name_invalid");
    }
    expect(await handleOf(player.id)).toBe(before);
  });

  it("allows three changes per day, then refuses with rate_limited", async () => {
    const player = session(true, "google");
    const caller = callerAs(player);
    await caller.profile.me();
    await caller.profile.rename({ name: "One Name" });
    await caller.profile.rename({ name: "Two Name" });
    await caller.profile.rename({ name: "Three Name" });
    const error = await caller.profile.rename({ name: "Four Name" }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(appCodeOf(error)).toBe("rate_limited");
    expect(await handleOf(player.id)).toBe("Three Name");
  });

  it("does not count a rename to the current name", async () => {
    const player = session(true, "google");
    const caller = callerAs(player);
    await caller.profile.me();
    await caller.profile.rename({ name: "Same Name" });
    await caller.profile.rename({ name: "Same Name" });
    await caller.profile.rename({ name: "Same Name" });
    await expect(caller.profile.rename({ name: "New Name" })).resolves.toEqual({
      handle: "New Name",
    });
  });

  it("refuses a caller with no session", async () => {
    await expect(callerAs(null).profile.rename({ name: "Nobody" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});

describe("profile.me tag", () => {
  it("is null for a unique name and the id suffix when another player shares it", async () => {
    const name = `Twin ${randomUUID().slice(0, 8)}`;
    const first = session(true, "google");
    const second = session(true, "google");
    await callerAs(first).profile.me();
    await callerAs(second).profile.me();
    await callerAs(first).profile.rename({ name });
    await expect(callerAs(first).profile.me()).resolves.toMatchObject({ tag: null });
    await callerAs(second).profile.rename({ name: name.toUpperCase() });
    await expect(callerAs(first).profile.me()).resolves.toMatchObject({
      tag: first.id.replaceAll("-", "").slice(-4),
    });
  });
});
