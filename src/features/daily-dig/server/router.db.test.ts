import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { callerAs } from "~/server/api/test-session";
import { RateLimitError } from "~/server/api/trpc";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { dailySubmissions, players } from "~/server/db/schema";
import type { SubmitInput } from "../schemas/daily";
import { dailyRouter } from "./router";
import { getDistribution } from "./service";

vi.mock("./service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./service")>();
  return { ...actual, getDistribution: vi.fn(actual.getDistribution) };
});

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
    // points_ledger is append-only (no FK to players); rows stay under unique random player ids.
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, createdPlayerIds));
    await db.delete(players).where(inArray(players.id, createdPlayerIds));
    createdPlayerIds.length = 0;
  }
});

describe("dailyRouter (db)", { timeout: 30_000 }, () => {
  it("every daily procedure is UNAUTHORIZED without a session", async () => {
    const caller = callerAs(null);

    await expect(caller.daily.today()).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        round: 1,
        drawing: fakeInputDrawing(1),
        label: "apple",
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    await expect(caller.daily.distribution({ date: "2027-06-15", round: 1 })).rejects.toMatchObject(
      { code: "UNAUTHORIZED" },
    );

    await expect(caller.daily.summary({ date: "2027-06-15" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    await expect(caller.daily.history({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("a guest session (linked false) can call every procedure", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    const todayRes = await caller.daily.today();
    expect(todayRes.date).toBe("2027-06-15");
    expect(todayRes.themes).toHaveLength(7);
    expect(todayRes.rounds).toEqual([]);

    for (let round = 1; round <= 7; round++) {
      const chosenLabel = todayRes.themes[round - 1]?.classes[0] ?? "apple";
      const submitRes = await caller.daily.submit({
        date: "2027-06-15",
        round,
        drawing: fakeInputDrawing(round),
        label: chosenLabel,
        confidence: 0.85,
      });
      expect(submitRes.date).toBe("2027-06-15");
      expect(submitRes.round).toBe(round);
      expect(submitRes.valid).toBe(true);
      expect(submitRes.distribution).toEqual(
        await caller.daily.distribution({ date: "2027-06-15", round }),
      );
    }

    const distRes = await caller.daily.distribution({ date: "2027-06-15", round: 1 });
    expect(distRes.date).toBe("2027-06-15");
    expect(distRes.round).toBe(1);
    expect(distRes.total).toBeGreaterThanOrEqual(1);

    const summaryRes = await caller.daily.summary({ date: "2027-06-15" });
    expect(summaryRes.date).toBe("2027-06-15");
    expect(summaryRes.rounds).toHaveLength(7);
    expect(summaryRes.assisted).toBe(false);

    const histRes = await caller.daily.history({});
    expect(histRes).toHaveLength(1);
    expect(histRes[0]?.date).toBe("2027-06-15");
    expect(histRes[0]?.roundsPlayed).toBe(7);
  });

  it("submit rejects a label of 65 characters, confidence 1.5, round 8 and a 201-stroke drawing with BAD_REQUEST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        round: 1,
        drawing: fakeInputDrawing(3),
        label: "a".repeat(65),
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        round: 1,
        drawing: fakeInputDrawing(3),
        label: "apple",
        confidence: 1.5,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.daily.submit({
        date: "2027-06-15",
        round: 8,
        drawing: fakeInputDrawing(3),
        label: "apple",
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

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
        round: 1,
        drawing: oversizedDrawing,
        label: "apple",
        confidence: 0.9,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("submit for yesterday at 01:59:59 UTC succeeds and at 02:00:00 UTC is BAD_REQUEST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    vi.setSystemTime(new Date("2027-06-15T01:59:59.000Z"));
    const player1 = newPlayerId();
    const caller1 = callerAs(guest(player1));

    const res = await caller1.daily.submit({
      date: "2027-06-14",
      round: 1,
      drawing: fakeInputDrawing(4),
      label: null,
      confidence: 0,
    });
    expect(res.date).toBe("2027-06-14");

    vi.setSystemTime(new Date("2027-06-15T02:00:00.000Z"));
    const player2 = newPlayerId();
    const caller2 = callerAs(guest(player2));

    await expect(
      caller2.daily.submit({
        date: "2027-06-14",
        round: 1,
        drawing: fakeInputDrawing(5),
        label: null,
        confidence: 0,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("the 11th submit in a minute by one player is TOO_MANY_REQUESTS with retryAfterSeconds (retries of an already-played round still count)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));
    const payload = {
      date: "2027-06-15",
      round: 1,
      drawing: fakeInputDrawing(6),
      label: null,
      confidence: 0,
    };

    for (let i = 0; i < 10; i++) {
      const res = await caller.daily.submit(payload);
      expect(res.date).toBe("2027-06-15");
    }

    const err = await caller.daily.submit(payload).then(
      () => null,
      (e: unknown) => e as { code?: string; cause?: unknown },
    );
    expect(err?.code).toBe("TOO_MANY_REQUESTS");
    expect(err?.cause).toBeInstanceOf(RateLimitError);
    if (err?.cause instanceof RateLimitError) {
      expect(err.cause.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    }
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

    await expect(caller.daily.today()).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("distribution for a round not yet submitted is FORBIDDEN through the router, and for tomorrow BAD_REQUEST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    await expect(caller.daily.distribution({ date: "2027-06-15", round: 1 })).rejects.toMatchObject(
      { code: "FORBIDDEN" },
    );

    await expect(caller.daily.distribution({ date: "2027-06-16", round: 1 })).rejects.toMatchObject(
      { code: "BAD_REQUEST" },
    );
  });

  it("summary after 7 submits returns the run, and after 6 is FORBIDDEN", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const id = newPlayerId();
    const caller = callerAs(guest(id));

    for (let round = 1; round <= 6; round++) {
      await caller.daily.submit({
        date: "2027-06-15",
        round,
        drawing: fakeInputDrawing(round),
        label: null,
        confidence: 0,
      });
    }

    await expect(caller.daily.summary({ date: "2027-06-15" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    await caller.daily.submit({
      date: "2027-06-15",
      round: 7,
      drawing: fakeInputDrawing(7),
      label: null,
      confidence: 0,
    });

    const summary = await caller.daily.summary({ date: "2027-06-15" });
    expect(summary.rounds).toHaveLength(7);
    expect(summary.totalMetres).toBe(0);
    expect(summary.layer).toBe("sunny-lawn");
  });

  it("no response contains another player's id", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));

    const playerAId = newPlayerId();
    const playerBId = newPlayerId();

    const callerA = callerAs(guest(playerAId));
    const callerB = callerAs(guest(playerBId));

    const todayA = await callerA.daily.today();
    const labelA = todayA.themes[0]?.classes[0] ?? "apple";

    await callerB.daily.submit({
      date: "2027-06-15",
      round: 1,
      drawing: fakeInputDrawing(8),
      label: labelA,
      confidence: 0.9,
    });

    const submitResA = await callerA.daily.submit({
      date: "2027-06-15",
      round: 1,
      drawing: fakeInputDrawing(9),
      label: labelA,
      confidence: 0.85,
    });
    expect(JSON.stringify(submitResA)).not.toContain(playerBId);

    const todayAfter = await callerA.daily.today();
    expect(JSON.stringify(todayAfter)).not.toContain(playerBId);

    const dist = await callerA.daily.distribution({ date: "2027-06-15", round: 1 });
    expect(JSON.stringify(dist)).not.toContain(playerBId);

    const hist = await callerA.daily.history({});
    expect(JSON.stringify(hist)).not.toContain(playerBId);
  });

  it("the router exposes exactly today, submit, distribution, summary and history", () => {
    expect(Object.keys(dailyRouter._def.procedures).sort()).toEqual([
      "distribution",
      "history",
      "submit",
      "summary",
      "today",
    ]);
  });
});

describe("dailyRouter submit when the result-screen read fails", { timeout: 30_000 }, () => {
  it("returns the saved round without a distribution when the distribution read fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-15T12:00:00.000Z"));
    const caller = callerAs(guest(newPlayerId()));
    vi.mocked(getDistribution).mockRejectedValueOnce(new Error("read failed"));

    const result = await caller.daily.submit({
      date: "2027-06-15",
      round: 1,
      drawing: fakeInputDrawing(1),
      label: "apple",
      confidence: 0.9,
    });

    expect(result).toMatchObject({ date: "2027-06-15", round: 1 });
    expect(result).not.toHaveProperty("distribution");
  });
});
