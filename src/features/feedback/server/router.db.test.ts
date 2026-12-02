import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callerAs } from "~/server/api/test-session";

afterEach(() => {
  vi.useRealTimers();
});

describe("feedback router", () => {
  // Session ids are Supabase user ids (uuid), so each test name maps to one random uuid.
  const uuids = new Map<string, string>();
  const idFor = (name: string) => {
    const existing = uuids.get(name);
    if (existing) return existing;
    const id = randomUUID();
    uuids.set(name, id);
    return id;
  };
  const callerFor = (name: string) =>
    callerAs({ id: idFor(name), linked: true, provider: null, aal: "aal1", totpAt: null });

  it("submit stores feedback and listMine isolates by owner", async () => {
    const alice = callerFor("feedback-alice");
    const bob = callerFor("feedback-bob");
    const aliceBody = `alice feedback ${Date.now()}`;
    const bobBody = `bob feedback ${Date.now()}`;

    const created = await alice.feedback.submit({
      kind: "idea",
      body: aliceBody,
      page: "/examples",
    });
    expect(created.success).toBe(true);
    await bob.feedback.submit({ kind: "bug", body: bobBody, page: "/examples" });

    const aliceRows = await alice.feedback.listMine();
    expect(aliceRows.some((row) => row.body === aliceBody)).toBe(true);
    expect(aliceRows.some((row) => row.ownerId !== idFor("feedback-alice"))).toBe(false);
    expect(aliceRows.some((row) => row.body === bobBody)).toBe(false);
  });

  it("rejects an empty body and an out-of-range score", async () => {
    const caller = callerFor("feedback-owner");
    await expect(caller.feedback.submit({ kind: "bug", body: "", page: "/" })).rejects.toThrow();
    await expect(
      caller.feedback.submit({ kind: "rating", score: 4, body: "", page: "/" }),
    ).rejects.toThrow();
  });

  it("stores the score of a rating and no score for a note", async () => {
    const caller = callerFor(`feedback-rating-${Date.now()}`);
    await caller.feedback.submit({ kind: "rating", score: 3, body: "", page: "/daily" });
    await caller.feedback.submit({ kind: "praise", body: "Lovely", page: "/" });
    const rows = await caller.feedback.listMine();
    expect(rows.find((row) => row.kind === "rating")?.score).toBe(3);
    expect(rows.find((row) => row.kind === "praise")?.score).toBeNull();
  });

  it("rate-limits feedback submissions per caller with the write class", async () => {
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] }); // keep the burst in one rate-limit window
    const caller = callerFor(`feedback-ratelimit-${Date.now()}`);
    for (let i = 0; i < 30; i++) {
      await caller.feedback.submit({ kind: "idea", body: `item ${i}`, page: "/" });
    }
    await expect(
      caller.feedback.submit({ kind: "idea", body: "over limit", page: "/" }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});
