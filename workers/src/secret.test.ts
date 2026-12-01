import { WORKER_SECRET_HEADER } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { hasWorkerSecret, safeEqual } from "./secret";

const env = { WORKER_SECRET: "s3cret-value" };
const request = (value?: string) =>
  new Request("http://rooms.test/x", { headers: value ? { [WORKER_SECRET_HEADER]: value } : {} });

describe("hasWorkerSecret", () => {
  it("accepts only the exact secret", () => {
    expect(hasWorkerSecret(request("s3cret-value"), env)).toBe(true);
    expect(hasWorkerSecret(request("s3cret-valuE"), env)).toBe(false);
    expect(hasWorkerSecret(request("s3cret"), env)).toBe(false);
    expect(hasWorkerSecret(request(), env)).toBe(false);
    expect(hasWorkerSecret(request(""), { WORKER_SECRET: "" })).toBe(false);
  });

  it("compares strings of different lengths as unequal", () => {
    expect(safeEqual("a", "ab")).toBe(false);
    expect(safeEqual("ab", "ab")).toBe(true);
  });
});
