import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { tokenFor } from "./test-support";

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

describe("room code probing", () => {
  const probe = async (token: string, code: string) =>
    (await exports.default.fetch(`http://rooms.test/rooms/${code}?token=${token}`)).status;

  it("answers 429 once a user has missed 10 room codes within a minute", async () => {
    const token = await tokenFor("99999999-9999-4999-8999-999999999999");
    for (let i = 0; i < 10; i++) expect(await probe(token, "ZZZA")).toBe(404);
    expect(await probe(token, "ZZZA")).toBe(429);
    const other = await tokenFor("88888888-8888-4888-8888-888888888888");
    expect(await probe(other, "ZZZA")).toBe(404);
  });
});
