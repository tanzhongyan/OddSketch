import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { MATCH_RESULT_PATH, WORKER_SECRET_HEADER } from "@repo/shared/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deliver, GIVE_UP_MS, RETRY_MAX_MS } from "./result-client";
import { connect, initRoom, roomSettings, tick, USERS } from "./test-support";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const row = (attempts = 0, firstTry = 0) => ({
  id: 1,
  kind: "result" as const,
  body: "{}",
  attempts,
  nextTry: 0,
  firstTry,
});

const answer = (status: number, body: unknown = { recorded: true, credited: [] }) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("deliver", () => {
  it("posts to the result path with the Worker secret and reads the credit", async () => {
    const spy = answer(200, { recorded: true, credited: [{ playerId: USERS.a, points: 12 }] });
    expect(await deliver(row(), env, 0)).toEqual({
      kind: "done",
      credited: [{ playerId: USERS.a, points: 12 }],
    });
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${env.APP_URL}${MATCH_RESULT_PATH}`);
    expect(new Headers(init?.headers).get(WORKER_SECRET_HEADER)).toBe(env.WORKER_SECRET);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("retries a 5xx, a 429 and a network error with doubling delays up to 10 minutes", async () => {
    answer(500);
    expect(await deliver(row(0), env, 1000)).toEqual({ kind: "retry", at: 3000 });
    answer(429);
    expect(await deliver(row(3), env, 1000)).toEqual({ kind: "retry", at: 17_000 });
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down"));
    expect(await deliver(row(20), env, 1000)).toEqual({ kind: "retry", at: 1000 + RETRY_MAX_MS });
  });

  it("retries a 404 while the app route is not deployed, up to the 24 hour limit", async () => {
    answer(404);
    expect(await deliver(row(0), env, 1000)).toEqual({ kind: "retry", at: 3000 });
    answer(404);
    expect(await deliver(row(9, 0), env, GIVE_UP_MS)).toEqual({ kind: "drop" });
  });

  it("retries a 401 with the same backoff until 24 hours after the first try", async () => {
    answer(401);
    expect(await deliver(row(2, 5000), env, 6000)).toEqual({ kind: "retry", at: 14_000 });
    answer(401);
    expect(await deliver(row(30, 5000), env, 5000 + GIVE_UP_MS)).toEqual({ kind: "drop" });
  });

  it("drops a 400 and anything still failing after 24 hours", async () => {
    answer(400);
    expect(await deliver(row(), env, 0)).toEqual({ kind: "drop" });
    answer(503);
    expect(await deliver(row(9, 0), env, GIVE_UP_MS)).toEqual({ kind: "drop" });
  });
});

describe("match result delivery", () => {
  async function endMatch(code: string, statuses: number[]) {
    vi.useFakeTimers({ toFake: ["Date"] });
    const calls: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      calls.push(JSON.parse(String(init?.body)));
      const status = statuses.shift() ?? 200;
      return new Response(
        JSON.stringify({ recorded: true, credited: [{ playerId: USERS.b, points: 3 }] }),
        {
          status,
        },
      );
    });
    await initRoom(code, USERS.a, roomSettings({ startingLives: 1, fuseSeconds: 8 }));
    const a = await connect(code, USERS.a);
    const b = await connect(code, USERS.b);
    b.send({ type: "ready", ready: true });
    await tick();
    a.send({ type: "start" });
    await a.waitFor("turn_start");
    const stub = env.ROOM.getByName(code);
    const flush = async (ms: number) => {
      vi.setSystemTime(Date.now() + ms);
      await runDurableObjectAlarm(stub);
      await tick();
    };
    await flush(8000);
    await a.waitFor("match_end");
    return { a, b, calls, flush };
  }

  it("sends a result again after a 500 and clears it after a 200, then credits the players", async () => {
    const t = await endMatch("RESF", [500, 200]);
    await t.flush(0);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]).toMatchObject({ roomCode: "RESF", winnerId: USERS.b });
    await t.flush(2000);
    expect(t.calls).toHaveLength(2);
    expect((await t.b.waitFor("match_credited")).credited).toEqual([
      { playerId: USERS.b, points: 3 },
    ]);
    await t.flush(60_000);
    expect(t.calls).toHaveLength(2);
  });

  it("keeps a result that kept failing for 24 hours in the failed table, past the room's end", async () => {
    const t = await endMatch("RESK", [401, 401, 401]);
    await t.flush(0);
    await t.flush(GIVE_UP_MS);
    const failed = await runInDurableObject(env.ROOM.getByName("RESK"), (_i, state) =>
      state.storage.sql.exec("SELECT kind FROM failed").toArray(),
    );
    expect(failed).toEqual([{ kind: "result" }]);
  });

  it("keeps a 401 result for retry after the room is destroyed, and credits nobody until it lands", async () => {
    const t = await endMatch("RESG", [401, 200]);
    await t.flush(0);
    const pending = await runInDurableObject(env.ROOM.getByName("RESG"), (_i, state) =>
      state.storage.sql.exec("SELECT COUNT(*) AS n FROM pending").toArray(),
    );
    expect(pending).toEqual([{ n: 1 }]);
    await t.flush(2000);
    expect(t.calls).toHaveLength(2);
  });

  it("sends a result once and drops it after a 400", async () => {
    const t = await endMatch("RESD", [400]);
    await t.flush(0);
    await t.flush(60_000);
    expect(t.calls).toHaveLength(1);
    expect(t.a.last("match_credited")).toBeUndefined();
  });
});
