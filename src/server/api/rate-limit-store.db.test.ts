import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "~/server/db";
import { consumeRateLimit, IP_LIMIT_FACTOR } from "./rate-limit";

// Recent, so the 24-hour purge of old counters never touches the test rows; 10 s into a window.
const START = Math.floor(Date.now() / 60_000) * 60_000 + 10_000;
const base = { limit: 3, windowMs: 60_000 };
const fresh = () => ({ class: `t-${randomUUID()}`, ...base });

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("consumeRateLimit", () => {
  it("allows the limit, refuses the next call, and counts in the database", async () => {
    const spec = fresh();
    const userId = randomUUID();
    for (let call = 0; call < 3; call++) {
      expect((await consumeRateLimit(db, { ...spec, userId, ip: "203.0.113.1" })).allowed).toBe(
        true,
      );
    }
    const refused = await consumeRateLimit(db, { ...spec, userId, ip: "203.0.113.1" });
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(refused.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("opens again in the next window", async () => {
    const spec = fresh();
    const userId = randomUUID();
    for (let call = 0; call < 4; call++) await consumeRateLimit(db, { ...spec, userId, ip: null });
    vi.setSystemTime(START + 60_000);
    expect((await consumeRateLimit(db, { ...spec, userId, ip: null })).allowed).toBe(true);
  });

  it("a new guest account on the same address does not reset the limit", async () => {
    const spec = fresh();
    const ip = "203.0.113.2";
    let allowed = 0;
    for (let guest = 0; guest < IP_LIMIT_FACTOR * 3 + 5; guest++) {
      const result = await consumeRateLimit(db, { ...spec, userId: randomUUID(), ip });
      if (result.allowed) allowed++;
    }
    expect(allowed).toBe(IP_LIMIT_FACTOR * 3);
  });

  it("limits a caller with no session by address alone", async () => {
    const spec = fresh();
    for (let call = 0; call < 3; call++) {
      expect(
        (await consumeRateLimit(db, { ...spec, userId: null, ip: "203.0.113.3" })).allowed,
      ).toBe(true);
    }
    expect((await consumeRateLimit(db, { ...spec, userId: null, ip: "203.0.113.3" })).allowed).toBe(
      false,
    );
  });

  it("pools signed-in callers whose address is unknown at 5x the limit", async () => {
    const spec = fresh();
    const results: boolean[] = [];
    for (let user = 0; user < IP_LIMIT_FACTOR * 3 + 2; user++) {
      results.push(
        (await consumeRateLimit(db, { ...spec, userId: randomUUID(), ip: "unknown" })).allowed,
      );
    }
    expect(results.slice(0, IP_LIMIT_FACTOR * 3).every(Boolean)).toBe(true);
    expect(results.slice(IP_LIMIT_FACTOR * 3).some(Boolean)).toBe(false);
  });

  it("fails open when the store cannot be reached", async () => {
    const broken = {
      insert: () => {
        throw new Error("connection refused");
      },
    } as unknown as typeof db;
    expect(
      (await consumeRateLimit(broken, { ...fresh(), userId: randomUUID(), ip: "x" })).allowed,
    ).toBe(true);
  });
});
