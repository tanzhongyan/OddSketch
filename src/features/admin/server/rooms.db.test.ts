import { randomUUID } from "node:crypto";
import { workerBodyFixtures } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { createTRPCRouter } from "~/server/api/trpc";
import { db } from "~/server/db";
import { adminAudit } from "~/server/db/schema";
import { createWorkerClient } from "~/server/worker-client";
import { createRoomRoutes } from "./rooms";

function makeCaller(staffId: string, fetchFn: typeof fetch, timeoutMs = 5000) {
  const client = createWorkerClient({
    baseUrl: "http://worker.test",
    secret: "s".repeat(32),
    fetch: fetchFn,
    timeoutMs,
  });
  const router = createTRPCRouter({ rooms: createTRPCRouter(createRoomRoutes(client)) });
  return callerAs(aal2Session(staffId), router);
}

describe("admin room routes", () => {
  it("lists public rooms and gets a room view, mapping 404 to NOT_FOUND", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);

    const listFetch = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify(workerBodyFixtures.lobbyCards), { status: 200 }),
    );
    expect(await makeCaller(staffId, listFetch).rooms.list()).toEqual(
      workerBodyFixtures.lobbyCards.cards,
    );

    const viewFetch = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify(workerBodyFixtures.adminRoomView), { status: 200 }),
    );
    expect(await makeCaller(staffId, viewFetch).rooms.get({ code: "ABCD" })).toEqual(
      workerBodyFixtures.adminRoomView,
    );

    const missingFetch = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ error: "not_found" }), { status: 404 }),
    );
    await expect(
      makeCaller(staffId, missingFetch).rooms.get({ code: "ZZZZ" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("close and kick forward to the Worker and write audit rows holding the Worker answer", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);

    const okFetch = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ closed: true }), { status: 200 }),
    );
    await expect(
      makeCaller(staffId, okFetch).rooms.close({
        code: "ABCD",
        reason: "Abusive drawings in public lobby",
      }),
    ).resolves.toEqual({ ok: true });

    const closeAudits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.action, "room.close")));
    expect(closeAudits).toHaveLength(1);
    expect(closeAudits[0]).toMatchObject({
      targetId: "ABCD",
      result: "ok",
      detail: {
        reason: "Abusive drawings in public lobby",
        workerStatus: 200,
        workerAnswer: { closed: true },
      },
    });

    const kickFetch = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ kicked: true }), { status: 200 }),
    );
    const targetUser = randomUUID();
    await expect(
      makeCaller(staffId, kickFetch).rooms.kick({
        code: "ABCD",
        userId: targetUser,
        reason: "Disrupting turns repeatedly",
      }),
    ).resolves.toEqual({ ok: true });

    const kickAudits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.action, "room.kick")));
    expect(kickAudits).toHaveLength(1);
    expect(kickAudits[0]).toMatchObject({
      targetId: "ABCD",
      result: "ok",
      detail: {
        userId: targetUser,
        reason: "Disrupting turns repeatedly",
        workerStatus: 200,
        workerAnswer: { kicked: true },
      },
    });
  });

  it("audits Worker timeout/failure as error and returns INTERNAL_SERVER_ERROR", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);

    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    await expect(
      makeCaller(staffId, hang, 25).rooms.close({
        code: "WXYZ",
        reason: "Testing timeout handling",
      }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.action, "room.close")));
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ targetId: "WXYZ", result: "error" });
  });
});

describe("admin room routes failure paths", () => {
  const hangFetch = () =>
    vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

  it("maps a Worker timeout on list and get to INTERNAL_SERVER_ERROR", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    await expect(makeCaller(staffId, hangFetch(), 25).rooms.list()).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });
    await expect(
      makeCaller(staffId, hangFetch(), 25).rooms.get({ code: "ABCD" }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });

  it("a Worker 500 on close audits the error with the status and returns INTERNAL_SERVER_ERROR", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    const fail = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ error: "boom" }), { status: 500 }),
    );
    await expect(
      makeCaller(staffId, fail).rooms.close({ code: "FAIL", reason: "Worker failing for test" }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.action, "room.close")));
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      targetId: "FAIL",
      result: "error",
      detail: { workerStatus: 500 },
    });
  });

  it("a Worker 404 on kick audits the error and returns NOT_FOUND", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    const gone = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ error: "not_found" }), { status: 404 }),
    );
    await expect(
      makeCaller(staffId, gone).rooms.kick({
        code: "GONE",
        userId: randomUUID(),
        reason: "Room already closed by someone",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.action, "room.kick")));
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ targetId: "GONE", result: "error" });
  });

  it("refuses a caller who is not staff before any Worker call or audit write", async () => {
    const outsider = randomUUID();
    const fetchSpy = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ closed: true }), { status: 200 }),
    );
    await expect(
      makeCaller(outsider, fetchSpy).rooms.close({ code: "NOPE", reason: "Not staff at all" }),
    ).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, outsider), eq(adminAudit.targetId, "NOPE")));
    expect(audits).toHaveLength(0);
  });
});
