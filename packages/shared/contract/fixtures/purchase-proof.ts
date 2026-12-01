import type { ProofClaims } from "../power-ups";
import { FIXTURE_IDS } from "./ids";

/**
 * One Purchase_Proof both sides test against: the app signer must produce `token` from `claims`
 * under `secret`, and the Worker verifier must accept it at `now`. The secret is a test value only.
 */
export const purchaseProofFixture = {
  secret: "fixture-proof-secret-not-for-production",
  claims: {
    sub: FIXTURE_IDS.userA,
    room: "ABCD",
    turn: "turn-7",
    pu: "hint",
    iat: 1_763_640_100_000,
    exp: 1_763_640_130_000,
    nonce: "AAECAwQFBgcICQoLDA0ODw",
  } satisfies ProofClaims,
  token:
    "eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJyb29tIjoiQUJDRCIsInR1cm4iOiJ0dXJuLTciLCJwdSI6ImhpbnQiLCJpYXQiOjE3NjM2NDAxMDAwMDAsImV4cCI6MTc2MzY0MDEzMDAwMCwibm9uY2UiOiJBQUVDQXdRRkJnY0lDUW9MREEwT0R3In0.StoZG6CuCRhBvoKBpliBzNlOsVjgytgtWHwHpR-dzOU",
  /** A moment inside the proof's life. */
  now: 1_763_640_110_000,
} as const;
