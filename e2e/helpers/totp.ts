import { createHmac } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Decodes an RFC 4648 base32 string (ignoring spaces, hyphens, padding, and case). */
export function decodeBase32(input: string): Buffer {
  const cleaned = input.replace(/[\s=-]+/g, "").toUpperCase();
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error(`Invalid base32 character: ${char}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }

  return Buffer.from(bytes);
}

/**
 * Computes an RFC 6238 TOTP code (HMAC-SHA1, 30s period, 6 digits by default).
 * @public
 */
export function totp(
  secret: string,
  at: number = Date.now(),
  options?: { period?: number; digits?: number },
): string {
  const period = options?.period ?? 30;
  const digits = options?.digits ?? 6;
  const counter = BigInt(Math.floor(at / 1000 / period));

  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(counter, 0);

  const key = decodeBase32(secret);
  const digest = createHmac("sha1", key).update(counterBuf).digest();

  const lastByte = digest[digest.length - 1] ?? 0;
  const offset = lastByte & 0x0f;
  const b0 = digest[offset] ?? 0;
  const b1 = digest[offset + 1] ?? 0;
  const b2 = digest[offset + 2] ?? 0;
  const b3 = digest[offset + 3] ?? 0;

  const binary = ((b0 & 0x7f) << 24) | ((b1 & 0xff) << 16) | ((b2 & 0xff) << 8) | (b3 & 0xff);
  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, "0");
}
