import { env, exports } from "cloudflare:workers";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { verifyAccessToken } from "./auth";

const USER = "11111111-1111-4111-8111-111111111111";
const issuer = `${env.SUPABASE_URL}/auth/v1`;

async function token(
  over: { secret?: string; issuer?: string; exp?: number; sub?: string; anonymous?: boolean } = {},
) {
  const key = new TextEncoder().encode(over.secret ?? env.SUPABASE_JWT_SECRET ?? "");
  return new SignJWT({ is_anonymous: over.anonymous ?? false })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(over.sub ?? USER)
    .setIssuer(over.issuer ?? issuer)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(over.exp ?? Math.floor(Date.now() / 1000) + 3600)
    .sign(key);
}

describe("verifyAccessToken", () => {
  it("reads the user id and linked state from a valid token", async () => {
    expect(await verifyAccessToken(await token(), env)).toEqual({ id: USER, linked: true });
    expect(await verifyAccessToken(await token({ anonymous: true }), env)).toEqual({
      id: USER,
      linked: false,
    });
  });

  it("refuses missing, malformed, expired, wrong-issuer, forged and non-UUID tokens", async () => {
    const bad = [
      null,
      "not-a-jwt",
      await token({ exp: Math.floor(Date.now() / 1000) - 60 }),
      await token({ issuer: "https://evil.example/auth/v1" }),
      await token({ secret: "another-secret-that-is-at-least-32-chars" }),
      await token({ sub: "player-1" }),
    ];
    for (const value of bad) expect(await verifyAccessToken(value, env)).toBeNull();
  });

  it("refuses an HS256 token when no shared secret is bound", async () => {
    expect(
      await verifyAccessToken(await token(), { ...env, SUPABASE_JWT_SECRET: undefined }),
    ).toBeNull();
  });
});

describe("upgrade routing", () => {
  const upgrade = (path: string) =>
    exports.default.fetch(`http://rooms.test${path}`, { headers: { upgrade: "websocket" } });

  it("answers 401 with no body and opens no socket for a bad token", async () => {
    for (const path of ["/rooms/ABCD", "/rooms/ABCD?token=nope", "/lobby", "/lobby?token=x.y.z"]) {
      const response = await upgrade(path);
      expect(response.status, path).toBe(401);
      expect(response.webSocket).toBeNull();
      expect(await response.text()).toBe("");
    }
    const expired = await token({ exp: Math.floor(Date.now() / 1000) - 60 });
    expect((await upgrade(`/rooms/ABCD?token=${expired}`)).status).toBe(401);
  });

  it("answers 404 for a room code that was never initialised", async () => {
    const valid = await token();
    expect((await upgrade(`/rooms/NONE?token=${valid}`)).status).toBe(404);
    expect((await upgrade(`/rooms/abcd?token=${valid}`)).status).toBe(404);
    expect(
      (await exports.default.fetch(`http://rooms.test/rooms/NONE?token=${valid}`)).status,
    ).toBe(404);
  });
});
