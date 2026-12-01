import {
  createProofKey,
  newProofNonce,
  POWERUP_PROOF_TTL_MS,
  type ProofClaims,
  verifyProof,
} from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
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
});
