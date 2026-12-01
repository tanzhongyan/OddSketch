import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { dailySubmissions, players, pointsLedger } from "~/server/db/schema";
import type { SubmitInput } from "../schemas/daily";

const createdPlayerIds: string[] = [];

const fakeInputDrawing = (seed: number): SubmitInput["drawing"] =>
  makeFakeDrawing(seed) as unknown as SubmitInput["drawing"];

const newPlayerId = (): string => {
  const id = randomUUID();
  createdPlayerIds.push(id);
  return id;
};

const guest = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: false,
  provider: null,
});

afterEach(async () => {
  vi.useRealTimers();
  if (createdPlayerIds.length > 0) {
    await db.delete(pointsLedger).where(inArray(pointsLedger.playerId, createdPlayerIds));
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, createdPlayerIds));
    await db.delete(players).where(inArray(players.id, createdPlayerIds));
    createdPlayerIds.length = 0;
  }
});

describe("dailyRouter (db)", () => {
  it("every daily procedure is UNAUTHORIZED without a session", async () => {
    const caller = callerAs(null);

    await expect(caller.daily.today()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        drawing: fakeInputDrawing(1),
        label: "apple",
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    await expect(caller.daily.distribution({ date: "2027-06-15" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    await expect(caller.daily.history({})).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    await expect(caller.daily.labelRarity({ labels: ["apple"] })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("a guest session (linked false) can call every procedure", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    const todayRes = await caller.daily.today();
    expect(todayRes.date).toBe("2027-06-15");
    expect(todayRes.played).toBeNull();

    const chosenLabel = todayRes.classes[0] ?? "apple";
    const submitRes = await caller.daily.submit({
      date: "2027-06-15",
      drawing: fakeInputDrawing(2),
      label: chosenLabel,
      confidence: 0.85,
    });
    expect(submitRes.date).toBe("2027-06-15");
    expect(submitRes.valid).toBe(true);

    const distRes = await caller.daily.distribution({ date: "2027-06-15" });
    expect(distRes.date).toBe("2027-06-15");
    expect(distRes.total).toBeGreaterThanOrEqual(1);

    const histRes = await caller.daily.history({});
    expect(histRes).toHaveLength(1);
    expect(histRes[0]?.date).toBe("2027-06-15");

    const rarityRes = await caller.daily.labelRarity({
      labels: [chosenLabel],
    });
    expect(rarityRes[chosenLabel]).toBeTypeOf("number");
  });

  it("submit rejects a label of 65 characters, confidence 1.5 and a 201-stroke drawing with BAD_REQUEST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    // 1. label of 65 characters
    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        drawing: fakeInputDrawing(3),
        label: "a".repeat(65),
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    // 2. confidence 1.5
    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        drawing: fakeInputDrawing(3),
        label: "apple",
        confidence: 1.5,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    // 3. 201-stroke drawing
    const baseDrawing = makeFakeDrawing(3);
    const strokeSample = baseDrawing[0] ?? {
      color: 0,
      size: 2 as const,
      points: [[10, 10, 0] as const],
    };
    const oversizedDrawing = Array.from({ length: 201 }, (_, idx) => ({
      ...strokeSample,
      points: [[10, 10, idx * 10] as [number, number, number]],
    }));

    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        drawing: oversizedDrawing,
        label: "apple",
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("submit for yesterday at 01:59:59 UTC succeeds and at 02:00:00 UTC is BAD_REQUEST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    // Yesterday is 2027-06-14, Today is 2027-06-15
    vi.setSystemTime(new Date("2027-06-15T01:59:59.000Z"));
    const player1 = newPlayerId();
    const caller1 = callerAs(guest(player1));

    const res = await caller1.daily.submit({
      date: "2027-06-14",
      drawing: fakeInputDrawing(4),
      label: null,
      confidence: 0,
    });
    expect(res.date).toBe("2027-06-14");

    // At 02:00:00 UTC yesterday is no longer submittable
    vi.setSystemTime(new Date("2027-06-15T02:00:00.000Z"));
    const player2 = newPlayerId();
    const caller2 = callerAs(guest(player2));

    await expect(
      caller2.daily.submit({
        date: "2027-06-14",
        drawing: fakeInputDrawing(5),
        label: null,
        confidence: 0,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("the 11th submit in a minute by one player is TOO_MANY_REQUESTS (retries of an already-played date still count)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));
    const payload = {
      date: "2027-06-15",
      drawing: fakeInputDrawing(6),
      label: "apple",
      confidence: 0.8,
    };

    for (let i = 0; i < 10; i++) {
      const res = await caller.daily.submit(payload);
      expect(res.date).toBe("2027-06-15");
    }

    await expect(caller.daily.submit(payload)).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("the 121st read in a minute is TOO_MANY_REQUESTS", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    for (let i = 0; i < 120; i++) {
      const res = await caller.daily.today();
      expect(res.date).toBe("2027-06-15");
    }

    await expect(caller.daily.today()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
  });

  it("labelRarity returns null for an unknown label and a number for a known one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    const today = await caller.daily.today();
    const knownLabel = today.classes[0] ?? "known-label";

    await caller.daily.submit({
      date: "2027-06-15",
      drawing: fakeInputDrawing(7),
      label: knownLabel,
      confidence: 0.9,
    });

    const rarity = await caller.daily.labelRarity({
      labels: [knownLabel, "unknown-label-xyz"],
    });

    expect(rarity[knownLabel]).toBeTypeOf("number");
    expect(rarity[knownLabel]).toBeGreaterThan(0);
    expect(rarity["unknown-label-xyz"]).toBeNull();
  });

  it("distribution for an unplayed date is FORBIDDEN through the router", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    await expect(caller.daily.distribution({ date: "2027-06-15" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("no response contains another player's id", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const playerAId = newPlayerId();
    const playerBId = newPlayerId();

    const callerA = callerAs(guest(playerAId));
    const callerB = callerAs(guest(playerBId));

    const todayA = await callerA.daily.today();
    const labelA = todayA.classes[0] ?? "apple";

    await callerB.daily.submit({
      date: "2027-06-15",
      drawing: fakeInputDrawing(8),
      label: labelA,
      confidence: 0.9,
    });

    const submitResA = await callerA.daily.submit({
      date: "2027-06-15",
      drawing: fakeInputDrawing(9),
      label: labelA,
      confidence: 0.85,
    });
    expect(JSON.stringify(submitResA)).not.toContain(playerBId);

    const todayAfter = await callerA.daily.today();
    expect(JSON.stringify(todayAfter)).not.toContain(playerBId);

    const dist = await callerA.daily.distribution({ date: "2027-06-15" });
    expect(JSON.stringify(dist)).not.toContain(playerBId);

    const hist = await callerA.daily.history({});
    expect(JSON.stringify(hist)).not.toContain(playerBId);

    const rarity = await callerA.daily.labelRarity({ labels: [labelA] });
    expect(JSON.stringify(rarity)).not.toContain(playerBId);
  });
});
