import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { purchaseProofFixture } from "./fixtures/purchase-proof";
import {
  createProofKey,
  decodeProof,
  encodeClaims,
  newProofNonce,
  POWER_UP_DEFS,
  POWER_UP_IDS,
  POWER_UP_PRICE_FLOOR,
  POWER_UP_SEED_PRICES,
  POWERUP_PROOF_MAX_CHARS,
  POWERUP_PROOF_SKEW_MS,
  POWERUP_PROOF_TTL_MS,
  powerUpVoidBodySchema,
  ROOM_POINTS_RATE,
  ROOM_WIN_BONUS,
  signProof,
  verifyProof,
} from "./index";

const { secret, claims, token, now } = purchaseProofFixture;
const key = () => createProofKey(secret);

/** Flips one character of the token at `index` to another base64url character. */
const flip = (text: string, index: number) =>
  `${text.slice(0, index)}${text[index] === "A" ? "B" : "A"}${text.slice(index + 1)}`;

describe("power-up definitions", () => {
  it("defines three power-ups; extra time is practice only", () => {
    expect(POWER_UP_IDS).toEqual(["peek", "hint", "extra_time"]);
    expect(POWER_UP_DEFS.extra_time.modes).toEqual(["practice"]);
    expect(POWER_UP_SEED_PRICES).toEqual({ peek: 150, hint: 100, extra_time: 50 });
  });

  it("prices every ranked or room power-up above the best credit it could save", () => {
    const roomBest = Math.floor((100 + 200) / ROOM_POINTS_RATE) + ROOM_WIN_BONUS;
    for (const id of POWER_UP_IDS) {
      const { modes } = POWER_UP_DEFS[id];
      if (modes.includes("ranked"))
        expect(POWER_UP_SEED_PRICES[id]).toBeGreaterThan(POWER_UP_PRICE_FLOOR);
      if (modes.includes("room")) expect(POWER_UP_SEED_PRICES[id]).toBeGreaterThan(roomBest);
    }
  });
});

describe("Purchase_Proof", () => {
  it("signs the fixture claims into the fixture token", async () => {
    expect(await signProof(claims, await key())).toBe(token);
  });

  it("matches an independent HMAC-SHA256 over the prefixed body", () => {
    const [body, mac] = token.split(".") as [string, string];
    const expected = createHmac("sha256", secret)
      .update(`oddsketch.powerup.${body}`)
      .digest("base64url");
    expect(mac).toBe(expected);
    expect(body).toBe(encodeClaims(claims));
  });

  it("accepts the fixture inside its life and reports expiry at exp", async () => {
    expect(await verifyProof(token, { key: await key(), now })).toEqual({ ok: true, claims });
    expect(await verifyProof(token, { key: await key(), now: claims.exp })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("refuses a changed field as a bad signature", async () => {
    const changed = { ...claims, room: "WXYZ" };
    const forged = `${encodeClaims(changed)}.${token.split(".")[1]}`;
    expect(await verifyProof(forged, { key: await key(), now })).toEqual({
      ok: false,
      reason: "bad_signature",
    });
    const otherKey = await createProofKey("another-secret");
    expect(await verifyProof(token, { key: otherKey, now })).toEqual({
      ok: false,
      reason: "bad_signature",
    });
    expect((await verifyProof(flip(token, token.length - 3), { key: await key(), now })).ok).toBe(
      false,
    );
  });

  it.each([
    ["over the length cap", `${token}${"A".repeat(POWERUP_PROOF_MAX_CHARS)}`],
    ["three parts", `${token}.AAAA`],
    ["one part", token.split(".")[0] ?? ""],
    ["not base64url", `${token.split(".")[0]}.***`],
    ["empty", ""],
  ])("refuses a token with %s as malformed", async (_name, bad) => {
    expect(await verifyProof(bad, { key: await key(), now })).toEqual({
      ok: false,
      reason: "malformed",
    });
  });

  it("refuses an iat ahead of the skew and a life other than the TTL as malformed", async () => {
    const k = await key();
    const ahead = await signProof(claims, k);
    expect(
      await verifyProof(ahead, { key: k, now: claims.iat - POWERUP_PROOF_SKEW_MS - 1 }),
    ).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect((await verifyProof(ahead, { key: k, now: claims.iat - POWERUP_PROOF_SKEW_MS })).ok).toBe(
      true,
    );
    const long = await signProof({ ...claims, exp: claims.iat + POWERUP_PROOF_TTL_MS + 1 }, k);
    expect(await verifyProof(long, { key: k, now })).toEqual({ ok: false, reason: "malformed" });
  });

  it("decodes the claims without checking the signature", () => {
    expect(decodeProof(token)?.claims).toEqual(claims);
    expect(decodeProof("x.y")).toBeNull();
  });

  it("makes 22-character nonces that differ", () => {
    const a = newProofNonce();
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newProofNonce()).not.toBe(a);
  });

  it("voids only reasons that refund", () => {
    for (const reason of ["malformed", "bad_signature", "replayed"]) {
      expect(powerUpVoidBodySchema.safeParse({ nonce: claims.nonce, reason }).success).toBe(false);
    }
    expect(
      powerUpVoidBodySchema.safeParse({ nonce: claims.nonce, reason: "expired" }).success,
    ).toBe(true);
  });
});
