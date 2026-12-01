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

describe("workerClient.roomView", () => {
  it("reads a live room view with the secret and maps 404 to null", async () => {
    const fetchFn = reply(200, workerBodyFixtures.adminRoomView);
    expect(await client(fetchFn).roomView("ABCD")).toEqual(workerBodyFixtures.adminRoomView);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("http://worker.test/rooms/ABCD/view");
    expect(new Headers(init?.headers).get(WORKER_SECRET_HEADER)).toBe("s".repeat(32));

    expect(await client(reply(404, { error: "not_found" })).roomView("ZZZZ")).toBeNull();
  });

  it("throws WorkerUnavailableError on invalid view payload or 5xx", async () => {
    await expect(client(reply(200, { bad: true })).roomView("ABCD")).rejects.toThrow(
      WorkerUnavailableError,
    );
    await expect(client(reply(500, {})).roomView("ABCD")).rejects.toThrow(WorkerUnavailableError);
  });
});
