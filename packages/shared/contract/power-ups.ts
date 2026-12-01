import { z } from "zod";
import { roomCodeSchema, userIdSchema } from "./ids";
import { MOONSTONE, TIER_METRES } from "./prompt-tiers";
import { turnIdSchema } from "./room-state";

export const POWER_UP_IDS = ["peek", "hint", "extra_time"] as const;
export const powerUpIdSchema = z.enum(POWER_UP_IDS);
export type PowerUpId = z.infer<typeof powerUpIdSchema>;

export const POWER_UP_MODES = ["ranked", "practice", "room"] as const;
export const powerUpModeSchema = z.enum(POWER_UP_MODES);
export type PowerUpMode = z.infer<typeof powerUpModeSchema>;

/** Name, dialog effect line and allowed modes. Prices are data in Postgres, seeded below. */
export const POWER_UP_DEFS: Record<
  PowerUpId,
  { name: string; effect: string; modes: readonly PowerUpMode[] }
> = {
  peek: {
    name: "Peek",
    effect: "See how real people drew the deepest answer.",
    modes: ["ranked", "practice", "room"],
  },
  hint: {
    name: "Depth hint",
    effect: "See how deep every answer in this theme digs.",
    modes: ["ranked", "practice", "room"],
  },
  extra_time: {
    name: "Extra time",
    effect: "Get 10 more seconds this round.",
    modes: ["practice"],
  },
};

export const POWER_UP_SEED_PRICES: Record<PowerUpId, number> = {
  peek: 150,
  hint: 100,
  extra_time: 50,
};

/**
 * A power-up allowed in the ranked Daily or in rooms must cost more than this: the Moonstone depth,
 * the most points one ranked round can pay. Staff edits at or below it are refused.
 */
export const POWER_UP_PRICE_FLOOR = TIER_METRES[MOONSTONE];

export const EXTRA_TIME_MS = 10_000;
export const PEEK_DOODLES_PER_CLASS = 6;

/** A proof lives 30 s: long enough to reach the Room object, too short to hoard. */
export const POWERUP_PROOF_TTL_MS = 30_000;
/** Clock drift allowed between the app and the Worker when checking `iat`. */
export const POWERUP_PROOF_SKEW_MS = 2_000;
/** Proofs longer than this are refused before any other check. */
export const POWERUP_PROOF_MAX_CHARS = 512;

const PROOF_PREFIX = "oddsketch.powerup.";

/** 16 random bytes in base64url without padding. */
export const proofNonceSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

const epochMsSchema = z.number().int().min(0);

/** Claims of a Purchase_Proof. Key order is fixed, so one claims object has one encoding. */
export const proofClaimsSchema = z.strictObject({
  sub: userIdSchema,
  room: roomCodeSchema,
  turn: turnIdSchema,
  pu: powerUpIdSchema,
  iat: epochMsSchema,
  exp: epochMsSchema,
  nonce: proofNonceSchema,
});
export type ProofClaims = z.infer<typeof proofClaimsSchema>;

export const POWER_UP_REJECT_REASONS = [
  "malformed",
  "bad_signature",
  "expired",
  "wrong_player",
  "wrong_room",
  "wrong_turn",
  "not_holder",
  "not_allowed",
  "power_up_limit",
  "replayed",
] as const;
export type PowerUpRejectReason = (typeof POWER_UP_REJECT_REASONS)[number];

/** Rejections that refund the player through the void route. A forged or replayed proof refunds nothing. */
export const POWER_UP_VOID_REASONS = [
  "expired",
  "wrong_player",
  "wrong_room",
  "wrong_turn",
  "not_holder",
  "not_allowed",
  "power_up_limit",
] as const satisfies readonly PowerUpRejectReason[];

/** Server-only app route the Room object posts a rejected proof's nonce to, so the player is refunded. */
export const POWERUP_VOID_PATH = "/api/internal/powerups/void";

/** Body the Room object posts to `POWERUP_VOID_PATH`. */
export const powerUpVoidBodySchema = z.strictObject({
  nonce: proofNonceSchema,
  reason: z.enum(POWER_UP_VOID_REASONS),
});
export const powerUpVoidResponseSchema = z.strictObject({ refunded: z.boolean() });
export type PowerUpVoidBody = z.infer<typeof powerUpVoidBodySchema>;

/** HMAC-SHA256 under `POWERUP_PROOF_SECRET`. `verify` must compare in constant time. */
export interface ProofKey {
  sign(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>>;
  verify(data: Uint8Array<ArrayBuffer>, mac: Uint8Array<ArrayBuffer>): Promise<boolean>;
}

/** The Web Crypto key the app signer and the Worker verifier both use. */
export async function createProofKey(secret: string): Promise<ProofKey> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  return {
    sign: async (data) => new Uint8Array(await crypto.subtle.sign("HMAC", key, data)),
    verify: (data, mac) => crypto.subtle.verify("HMAC", key, mac, data),
  };
}

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> | null => {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
};

const signedPart = (body: string) =>
  new Uint8Array(new TextEncoder().encode(`${PROOF_PREFIX}${body}`));

/** 16 random bytes for a proof nonce. */
export function newProofNonce(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
}

/** base64url of the claims JSON, keys in schema order. */
export function encodeClaims(claims: ProofClaims): string {
  const { sub, room, turn, pu, iat, exp, nonce } = claims;
  const json = JSON.stringify({ sub, room, turn, pu, iat, exp, nonce });
  return toBase64Url(new TextEncoder().encode(json));
}

/** Splits and parses a token without checking its signature. Null for anything malformed. */
export function decodeProof(
  token: string,
): { body: string; mac: Uint8Array<ArrayBuffer>; claims: ProofClaims } | null {
  if (token.length > POWERUP_PROOF_MAX_CHARS) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, macText] = parts as [string, string];
  const bodyBytes = fromBase64Url(body);
  const mac = fromBase64Url(macText);
  if (!bodyBytes || !mac || mac.length === 0) return null;
  let value: unknown;
  try {
    value = JSON.parse(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bodyBytes),
    );
  } catch {
    return null;
  }
  const parsed = proofClaimsSchema.safeParse(value);
  return parsed.success ? { body, mac, claims: parsed.data } : null;
}

export async function signProof(claims: ProofClaims, key: ProofKey): Promise<string> {
  const body = encodeClaims(claims);
  return `${body}.${toBase64Url(await key.sign(signedPart(body)))}`;
}

export type ProofCheck =
  | { ok: true; claims: ProofClaims }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" };

/**
 * Checks, in order: length, two parts, claims, signature, `iat` not ahead of `now` past the skew,
 * `exp - iat` equal to the TTL, and `now` before `exp`. The Room object checks the rest.
 */
export async function verifyProof(
  token: string,
  options: { key: ProofKey; now: number },
): Promise<ProofCheck> {
  const decoded = decodeProof(token);
  if (!decoded) return { ok: false, reason: "malformed" };
  const { body, mac, claims } = decoded;
  if (!(await options.key.verify(signedPart(body), mac))) {
    return { ok: false, reason: "bad_signature" };
  }
  if (claims.iat > options.now + POWERUP_PROOF_SKEW_MS) return { ok: false, reason: "malformed" };
  if (claims.exp - claims.iat !== POWERUP_PROOF_TTL_MS) return { ok: false, reason: "malformed" };
  if (options.now >= claims.exp) return { ok: false, reason: "expired" };
  return { ok: true, claims };
}
