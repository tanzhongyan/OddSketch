import { WORKER_SECRET_HEADER, workerBodyFixtures } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { createWorkerClient, WorkerUnavailableError } from "./worker-client";

const reply = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

const client = (fetchFn: typeof fetch) =>
  createWorkerClient({ baseUrl: "http://worker.test/", secret: "s".repeat(32), fetch: fetchFn });

describe("workerClient.initRoom", () => {
  it("posts the contract body with the secret and returns the code on 201", async () => {
    const fetchFn = reply(201, workerBodyFixtures.roomInitResponse);
    expect(await client(fetchFn).initRoom("ABCD", workerBodyFixtures.roomInit)).toEqual({
      ok: true,
      code: "ABCD",
    });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("http://worker.test/rooms/ABCD/init");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get(WORKER_SECRET_HEADER)).toBe("s".repeat(32));
    expect(JSON.parse(String(init?.body))).toEqual(workerBodyFixtures.roomInit);
  });

  it("maps a 409 to public_rooms_full or room_exists", async () => {
    expect(
      await client(reply(409, workerBodyFixtures.roomInitConflict)).initRoom(
        "ABCD",
        workerBodyFixtures.roomInit,
      ),
    ).toEqual({ ok: false, reason: "public_rooms_full" });
    expect(
      await client(reply(409, { code: "room_exists" })).initRoom(
        "ABCD",
        workerBodyFixtures.roomInit,
      ),
    ).toEqual({ ok: false, reason: "room_exists" });
  });

  it("throws WorkerUnavailableError on any other answer, a network error or no config", async () => {
    for (const fetchFn of [
      reply(500, {}),
      reply(401, null),
      reply(409, { code: "other" }),
      vi.fn<typeof fetch>(async () => {
        throw new Error("down");
      }),
    ]) {
      await expect(client(fetchFn).initRoom("ABCD", workerBodyFixtures.roomInit)).rejects.toThrow(
        WorkerUnavailableError,
      );
    }
    const unset = createWorkerClient({
      baseUrl: undefined,
      secret: undefined,
      fetch: reply(201, {}),
    });
    await expect(unset.lobbyCards()).rejects.toThrow(WorkerUnavailableError);
  });
});

describe("worker call timeout", () => {
  it("aborts a Worker call that hangs past its timeout", async () => {
    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const slow = createWorkerClient({
      baseUrl: "http://worker.test",
      secret: "s".repeat(32),
      fetch: hang,
      timeoutMs: 20,
    });
    await expect(slow.lobbyCards()).rejects.toThrow(WorkerUnavailableError);
    expect(hang.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("workerClient.lobbyCards", () => {
  it("reads the cards with the secret and refuses a body off the contract", async () => {
    const fetchFn = reply(200, workerBodyFixtures.lobbyCards);
    expect(await client(fetchFn).lobbyCards()).toEqual(workerBodyFixtures.lobbyCards.cards);
    expect(new Headers(fetchFn.mock.calls[0]?.[1]?.headers).get(WORKER_SECRET_HEADER)).toBe(
      "s".repeat(32),
    );
    await expect(client(reply(200, { cards: "nope" })).lobbyCards()).rejects.toThrow(
      WorkerUnavailableError,
    );
  });
});

describe("workerClient admin room endpoints", () => {
  it("roomView reads the admin view, returns null on 404 and rejects invalid shapes", async () => {
    const fetchFn = reply(200, workerBodyFixtures.adminRoomView);
    expect(await client(fetchFn).roomView("ABCD")).toEqual(workerBodyFixtures.adminRoomView);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("http://worker.test/rooms/ABCD/view");
    expect(new Headers(init?.headers).get(WORKER_SECRET_HEADER)).toBe("s".repeat(32));

    expect(await client(reply(404, { error: "not_found" })).roomView("ZZZZ")).toBeNull();
    await expect(client(reply(200, { code: "BAD" })).roomView("ABCD")).rejects.toThrow(
      WorkerUnavailableError,
    );
    await expect(client(reply(500, {})).roomView("ABCD")).rejects.toThrow(WorkerUnavailableError);
  });

  it("closeRoom posts to /rooms/<CODE>/close and returns the Worker status and body", async () => {
    const fetchFn = reply(200, { closed: true });
    expect(await client(fetchFn).closeRoom("ABCD")).toEqual({
      ok: true,
      status: 200,
      body: { closed: true },
    });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("http://worker.test/rooms/ABCD/close");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get(WORKER_SECRET_HEADER)).toBe("s".repeat(32));

    expect(await client(reply(404, { error: "gone" })).closeRoom("ZZZZ")).toEqual({
      ok: false,
      status: 404,
      body: { error: "gone" },
    });
  });

  it("kickPlayer posts { userId } to /rooms/<CODE>/kick", async () => {
    const fetchFn = reply(200, { kicked: true });
    expect(await client(fetchFn).kickPlayer("ABCD", workerBodyFixtures.roomKick.userId)).toEqual({
      ok: true,
      status: 200,
      body: { kicked: true },
    });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("http://worker.test/rooms/ABCD/kick");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(workerBodyFixtures.roomKick);
  });
});
