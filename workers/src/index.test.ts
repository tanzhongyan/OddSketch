import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("worker", () => {
  it("answers the health check with no state read", async () => {
    const response = await exports.default.fetch("http://rooms.test/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("answers 404 for an unknown path", async () => {
    expect((await exports.default.fetch("http://rooms.test/nope")).status).toBe(404);
  });
});
