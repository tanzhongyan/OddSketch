import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// No Supabase mock here: this proves verifyAccessToken really checks signature and expiry.
// The host is unique to this file because auth-js caches JWKS in a module-global keyed by URL.
const URL_BASE = "https://jwks-test.example.test";
const envMock = vi.hoisted(() => ({
  NEXT_PUBLIC_SUPABASE_URL: "https://jwks-test.example.test",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
}));
vi.mock("~/shared/config/env", () => ({ env: envMock }));

import { verifyAccessToken } from "./verify";

const b64url = (input: ArrayBuffer | string) =>
  Buffer.from(typeof input === "string" ? input : new Uint8Array(input)).toString("base64url");

const makeKey = async () =>
  crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);

async function sign(
  privateKey: CryptoKey,
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: "ES256", typ: "JWT", kid: "k1" },
): Promise<string> {
  const head = b64url(JSON.stringify(header));
  const body = b64url(JSON.stringify(payload));
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    new TextEncoder().encode(`${head}.${body}`),
  );
  return `${head}.${body}.${b64url(sig)}`;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);
const claims = (extra: Record<string, unknown> = {}) => ({
  sub: "11111111-1111-4111-8111-111111111111",
  aud: "authenticated",
  role: "authenticated",
  is_anonymous: false,
  exp: nowSeconds() + 600,
  iat: nowSeconds(),
  ...extra,
});

describe("verifyAccessToken with a real signature check", () => {
  let good: CryptoKeyPair;
  let other: CryptoKeyPair;
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    good = await makeKey();
    other = await makeKey();
    const jwk = {
      ...(await crypto.subtle.exportKey("jwk", good.publicKey)),
      kid: "k1",
      alg: "ES256",
    };
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === `${URL_BASE}/auth/v1/.well-known/jwks.json`) {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
  });

  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  it("returns claims for a token signed by the project key", async () => {
    const result = await verifyAccessToken(await sign(good.privateKey, claims()));
    expect(result?.sub).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("returns null for a token signed by another key with the same kid", async () => {
    await expect(verifyAccessToken(await sign(other.privateKey, claims()))).resolves.toBeNull();
  });

  it("returns null for an expired token", async () => {
    const expired = claims({ exp: nowSeconds() - 60 });
    await expect(verifyAccessToken(await sign(good.privateKey, expired))).resolves.toBeNull();
  });

  it("returns null when the payload is tampered after signing", async () => {
    const token = await sign(good.privateKey, claims());
    const [head, , sig] = token.split(".");
    const forged = b64url(JSON.stringify(claims({ sub: "22222222-2222-4222-8222-222222222222" })));
    await expect(verifyAccessToken(`${head}.${forged}.${sig}`)).resolves.toBeNull();
  });

  it("rejects alg none with a kid on the algorithm check, not via the /user fallback", async () => {
    const token = `${b64url(JSON.stringify({ alg: "none", typ: "JWT", kid: "k1" }))}.${b64url(JSON.stringify(claims()))}.`;
    // auth-js throws "Invalid alg claim" here; getServerSession catches it and answers null.
    await expect(verifyAccessToken(token)).rejects.toThrow("Invalid alg claim");
  });

  it("returns null for a token without kid or alg", async () => {
    const token = `${b64url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64url(JSON.stringify(claims()))}.`;
    await expect(verifyAccessToken(token)).resolves.toBeNull();
  });
});
