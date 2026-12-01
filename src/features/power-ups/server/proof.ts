import { createProofKey, type ProofClaims, type ProofKey, signProof } from "@repo/shared/contract";
import { env } from "~/shared/config/env";

let cached: { secret: string; key: Promise<ProofKey> } | null = null;

/** The HMAC-SHA256 key for `secret`, built once per secret. */
export function proofKey(secret: string): Promise<ProofKey> {
  if (cached?.secret !== secret) cached = { secret, key: createProofKey(secret) };
  return cached.key;
}

/** Signs a Purchase_Proof with `POWERUP_PROOF_SECRET`. Never log the result. */
export async function issueProof(claims: ProofClaims): Promise<string> {
  const secret = env.POWERUP_PROOF_SECRET;
  if (!secret) throw new Error("POWERUP_PROOF_SECRET is not set");
  return signProof(claims, await proofKey(secret));
}
