import { createProofKey, type ProofKey } from "@repo/shared/contract";

let cached: { secret: string; key: Promise<ProofKey> } | null = null;

/** The HMAC key under `POWERUP_PROOF_SECRET` that the contract's `verifyProof` takes, built once per isolate. */
export function proofKey(env: Pick<Env, "POWERUP_PROOF_SECRET">): Promise<ProofKey> {
  if (cached?.secret !== env.POWERUP_PROOF_SECRET) {
    cached = { secret: env.POWERUP_PROOF_SECRET, key: createProofKey(env.POWERUP_PROOF_SECRET) };
  }
  return cached.key;
}
