import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { callerAs } from "~/server/api/test-session";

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
  const callerFor = (name: string, role: "user" | "admin" = "user") =>
    callerAs({ id: idFor(name), role, linked: true, provider: null });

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

  it("restricts listAll to admin callers", async () => {
    const member = callerFor("feedback-member", "user");
    await expect(member.feedback.listAll()).rejects.toMatchObject({ code: "FORBIDDEN" });

    const admin = callerFor("feedback-admin", "admin");
    const allRows = await admin.feedback.listAll();
    expect(Array.isArray(allRows)).toBe(true);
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

  it("rate-limits excessive feedback submissions per caller", async () => {
    const caller = callerFor(`feedback-ratelimit-${Date.now()}`);
    for (let i = 0; i < 10; i++) {
      await caller.feedback.submit({ kind: "idea", body: `item ${i}`, page: "/" });
    }
    await expect(
      caller.feedback.submit({ kind: "idea", body: "over limit", page: "/" }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});
