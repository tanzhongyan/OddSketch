import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/log", () => ({ logError: () => {} }));

import { createConsoleFlagCache } from "./console-flags";

type Rows = { name: string; value: boolean }[];

/** A load the test settles by hand. */
function deferred() {
  let resolve: (rows: Rows) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<Rows>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createConsoleFlagCache", () => {
  it("does not hold a cold read past 500 ms when the database is slow", async () => {
    vi.useFakeTimers();
    const slow = deferred();
    const cache = createConsoleFlagCache({ load: () => slow.promise, now: () => 0 });

    let answered: Record<string, boolean> | null = null;
    const read = cache.read().then((values) => {
      answered = values;
    });
    await vi.advanceTimersByTimeAsync(499);
    expect(answered).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await read;
    expect(answered).toEqual({});

    slow.resolve([{ name: "partner_form", value: false }]);
    await cache.refreshing();
    expect(await cache.read()).toEqual({ partner_form: false });
  });

  it("serves the last values at once while a refresh is still running", async () => {
    let clock = 0;
    const second = deferred();
    const load = vi
      .fn<() => Promise<Rows>>()
      .mockResolvedValueOnce([{ name: "partner_form", value: false }])
      .mockReturnValueOnce(second.promise);
    const cache = createConsoleFlagCache({ load, now: () => clock });

    expect(await cache.read()).toEqual({ partner_form: false });
    clock = 9_999;
    expect(await cache.read()).toEqual({ partner_form: false });
    expect(load).toHaveBeenCalledTimes(1);

    clock = 10_000;
    expect(await cache.read()).toEqual({ partner_form: false });
    expect(load).toHaveBeenCalledTimes(2);

    second.resolve([{ name: "partner_form", value: true }]);
    await cache.refreshing();
    expect(await cache.read()).toEqual({ partner_form: true });
  });

  it("keeps the last good values after a failed load and retries 5 seconds later", async () => {
    let clock = 0;
    const load = vi
      .fn<() => Promise<Rows>>()
      .mockResolvedValueOnce([{ name: "partner_form", value: false }])
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce([{ name: "partner_form", value: true }]);
    const cache = createConsoleFlagCache({ load, now: () => clock });

    expect(await cache.read()).toEqual({ partner_form: false });
    clock = 10_000;
    expect(await cache.read()).toEqual({ partner_form: false });
    await cache.refreshing();
    expect(await cache.read()).toEqual({ partner_form: false });
    expect(load).toHaveBeenCalledTimes(2);

    clock = 14_999;
    await cache.read();
    expect(load).toHaveBeenCalledTimes(2);
    clock = 15_000;
    await cache.read();
    await cache.refreshing();
    expect(await cache.read()).toEqual({ partner_form: true });
  });

  it("reload waits for a fresh read, so a console write shows at once", async () => {
    const load = vi
      .fn<() => Promise<Rows>>()
      .mockResolvedValueOnce([{ name: "partner_form", value: true }])
      .mockResolvedValueOnce([{ name: "partner_form", value: false }]);
    const cache = createConsoleFlagCache({ load, now: () => 0 });

    expect(await cache.read()).toEqual({ partner_form: true });
    await cache.reload();
    expect(await cache.read()).toEqual({ partner_form: false });
  });
});
