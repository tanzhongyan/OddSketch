import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  WORKER_SECRET: "test-worker-secret-0123456789abcdef" as string | undefined,
}));
vi.mock("~/shared/config/env", () => ({ env }));

import { WORKER_SECRET_HEADER } from "@repo/shared/contract";
import { workerAuthorized } from "./worker-auth";

const SECRET = "test-worker-secret-0123456789abcdef";

const requestWith = (secret?: string) =>
  new Request("https://app.example/api/worker", {
    headers: secret === undefined ? {} : { [WORKER_SECRET_HEADER]: secret },
  });

beforeEach(() => {
  env.WORKER_SECRET = SECRET;
});

describe("workerAuthorized", () => {
  it("accepts the exact worker secret in the worker header", () => {
    expect(workerAuthorized(requestWith(SECRET))).toBe(true);
  });

  it("refuses a request with no worker header", () => {
    expect(workerAuthorized(requestWith())).toBe(false);
  });

  it("refuses an empty header", () => {
    expect(workerAuthorized(requestWith(""))).toBe(false);
  });

  it("refuses a secret of the same length but different content", () => {
    const wrong = `x${SECRET.slice(1)}`;
    expect(wrong.length).toBe(SECRET.length);
    expect(workerAuthorized(requestWith(wrong))).toBe(false);
  });

  it("refuses a prefix or an extension of the secret", () => {
    expect(workerAuthorized(requestWith(SECRET.slice(0, -1)))).toBe(false);
    expect(workerAuthorized(requestWith(`${SECRET}0`))).toBe(false);
  });

  it("refuses every request when the server has no worker secret configured", () => {
    env.WORKER_SECRET = undefined;
    expect(workerAuthorized(requestWith(SECRET))).toBe(false);
    expect(workerAuthorized(requestWith(""))).toBe(false);
  });
});
