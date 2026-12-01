import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  createProofKey,
  decodeProof,
  encodeClaims,
  POWER_UP_IDS,
  POWERUP_PROOF_TTL_MS,
  type ProofClaims,
  signProof,
  verifyProof,
} from "./index";

const claims: fc.Arbitrary<ProofClaims> = fc
  .record({
    sub: fc.uuid(),
    room: fc.stringMatching(/^[A-Z]{4}$/),
    turn: fc.string({ minLength: 1, maxLength: 64 }),
    pu: fc.constantFrom(...POWER_UP_IDS),
    iat: fc.integer({ min: 0, max: 4_000_000_000_000 }),
    nonce: fc.stringMatching(/^[A-Za-z0-9_-]{22}$/),
  })
  .map((value) => ({ ...value, exp: value.iat + POWERUP_PROOF_TTL_MS }));

describe("Purchase_Proof properties", () => {
  it("decodes what it encodes for any valid claims", () => {
    fc.assert(
      fc.property(claims, (value) => {
        expect(decodeProof(`${encodeClaims(value)}.AA`)?.claims).toEqual(value);
      }),
      { numRuns: 300 },
    );
  });

  it("verifies any signed claims inside their life and refuses them once changed", async () => {
    const key = await createProofKey("property-secret");
    await fc.assert(
      fc.asyncProperty(claims, fc.nat({ max: POWERUP_PROOF_TTL_MS - 1 }), async (value, age) => {
        const token = await signProof(value, key);
        expect(await verifyProof(token, { key, now: value.iat + age })).toEqual({
          ok: true,
          claims: value,
        });
        const other = { ...value, pu: value.pu === "peek" ? ("hint" as const) : ("peek" as const) };
        const forged = `${encodeClaims(other)}.${token.split(".")[1]}`;
        expect((await verifyProof(forged, { key, now: value.iat + age })).ok).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it("refuses a token with any one character changed unless its bytes are unchanged", async () => {
    const key = await createProofKey("property-secret");
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.";
    const bytes = (part: string | undefined) =>
      Buffer.from(part ?? "", "base64url").toString("hex");
    await fc.assert(
      fc.asyncProperty(claims, fc.nat(), fc.nat(), async (value, at, pick) => {
        const token = await signProof(value, key);
        const index = at % token.length;
        const swap = alphabet[pick % alphabet.length] ?? "A";
        fc.pre(swap !== token[index]);
        const changed = `${token.slice(0, index)}${swap}${token.slice(index + 1)}`;
        const [body, mac] = token.split(".");
        const [changedBody, changedMac] = changed.split(".");
        const sameBytes = bytes(body) === bytes(changedBody) && bytes(mac) === bytes(changedMac);
        const result = await verifyProof(changed, { key, now: value.iat });
        expect(result.ok).toBe(sameBytes && changed.split(".").length === 2);
      }),
      { numRuns: 200 },
    );
  });
});
