import {
  createProofKey,
  encodeClaims,
  newProofNonce,
  POWERUP_PROOF_TTL_MS,
  type ProofClaims,
  verifyProof,
} from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { env } from "~/shared/config/env";
import { issueProof, proofKey } from "./proof";

const iat = Date.parse("2026-12-01T12:00:00.000Z");
const claims: ProofClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  room: "ABCD",
  turn: "turn-1",
  pu: "hint",
  iat,
  exp: iat + POWERUP_PROOF_TTL_MS,
  nonce: newProofNonce(),
};

describe("power-up proof signing", () => {
  it("issues a proof the Worker verifies with the same secret", async () => {
    const token = await issueProof(claims);
    const key = await createProofKey(env.POWERUP_PROOF_SECRET ?? "");
    await expect(verifyProof(token, { key, now: iat + 1000 })).resolves.toEqual({
      ok: true,
      claims,
    });
  });

  it("a proof fails under another secret", async () => {
    const token = await issueProof(claims);
    const key = await createProofKey("another-secret-that-is-long-enough-0000");
    await expect(verifyProof(token, { key, now: iat + 1000 })).resolves.toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("the same claims give the same token, so a repeat use re-signs to one proof", async () => {
    expect(await issueProof(claims)).toBe(await issueProof(claims));
  });

  it("builds one key per secret", () => {
    expect(proofKey("s".repeat(32))).toBe(proofKey("s".repeat(32)));
  });

  it("refuses a proof at its exp and accepts it one millisecond before", async () => {
    const token = await issueProof(claims);
    const key = await createProofKey(env.POWERUP_PROOF_SECRET ?? "");
    await expect(verifyProof(token, { key, now: claims.exp - 1 })).resolves.toMatchObject({
      ok: true,
    });
    await expect(verifyProof(token, { key, now: claims.exp })).resolves.toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("refuses a token whose claims were edited after signing", async () => {
    const token = await issueProof(claims);
    const [, mac] = token.split(".") as [string, string];
    const forged = encodeClaims({ ...claims, pu: "extra_time" });
    const key = await createProofKey(env.POWERUP_PROOF_SECRET ?? "");
    await expect(verifyProof(`${forged}.${mac}`, { key, now: iat })).resolves.toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("returns the room and player the proof was issued for, so the Room object can compare them", async () => {
    const token = await issueProof(claims);
    const key = await createProofKey(env.POWERUP_PROOF_SECRET ?? "");
    const result = await verifyProof(token, { key, now: iat });
    expect(result).toMatchObject({ ok: true, claims: { room: "ABCD", sub: claims.sub } });
  });

  it("refuses a proof issued further ahead than the clock skew allows", async () => {
    const future = { ...claims, iat: iat + 10_000, exp: iat + 10_000 + POWERUP_PROOF_TTL_MS };
    const token = await issueProof(future);
    const key = await createProofKey(env.POWERUP_PROOF_SECRET ?? "");
    await expect(verifyProof(token, { key, now: iat })).resolves.toEqual({
      ok: false,
      reason: "malformed",
    });
  });
});

describe("issueProof without a secret", () => {
  it("throws and signs nothing when POWERUP_PROOF_SECRET is unset", async () => {
    vi.stubEnv("POWERUP_PROOF_SECRET", "");
    vi.resetModules();
    try {
      const { issueProof: issueWithoutSecret } = await import("./proof");
      await expect(issueWithoutSecret(claims)).rejects.toThrow("POWERUP_PROOF_SECRET is not set");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
