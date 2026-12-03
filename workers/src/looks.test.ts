import { env } from "cloudflare:workers";
import { WORKER_SECRET_HEADER } from "@repo/shared/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLooks, ROOM_LOOKS_PATH } from "./looks";
import { USERS } from "./test-support";

afterEach(() => {
  vi.restoreAllMocks();
});

const answer = (status: number, body: unknown) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
    );

describe("fetchLooks", () => {
  it("asks the app with the Worker secret and returns the equipped character and pen", async () => {
    const spy = answer(200, { character: "lil-cloud", pen: "comet-crayon" });
    expect(await fetchLooks(USERS.a, env)).toEqual({ character: "lil-cloud", pen: "comet-crayon" });
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${env.APP_URL}${ROOM_LOOKS_PATH}?user=${USERS.a}`);
    expect(new Headers(init?.headers).get(WORKER_SECRET_HEADER)).toBe(env.WORKER_SECRET);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("returns only the fields the app sent, so a null id keeps the room default", async () => {
    answer(200, { character: null, pen: "rainbow-smear" });
    expect(await fetchLooks(USERS.a, env)).toEqual({ pen: "rainbow-smear" });
  });

  it("returns nothing when the app answers 401, 404 or 500", async () => {
    for (const status of [401, 404, 500]) {
      answer(status, { character: "lil-cloud", pen: "comet-crayon" });
      expect(await fetchLooks(USERS.a, env)).toEqual({});
    }
  });

  it("returns nothing for bad JSON", async () => {
    answer(200, "not json");
    expect(await fetchLooks(USERS.a, env)).toEqual({});
  });

  it("drops an id of the wrong type or an empty id, and keeps the rest", async () => {
    answer(200, { character: 42, pen: "" });
    expect(await fetchLooks(USERS.a, env)).toEqual({});
  });

  it("returns nothing when the call fails or times out", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect(await fetchLooks(USERS.a, env)).toEqual({});
  });
});
