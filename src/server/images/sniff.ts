import {
  REFERENCE_IMAGE_MAX_BYTES,
  REFERENCE_IMAGE_MAX_SIDE_PX,
  type REFERENCE_IMAGE_TYPES,
} from "@repo/shared/contract";

export type ImageContentType = (typeof REFERENCE_IMAGE_TYPES)[number];

export type SniffedImage = {
  contentType: ImageContentType;
  width: number;
  height: number;
};

export interface SniffLimits {
  maxBytes?: number;
  maxSidePx?: number;
  allowedTypes?: readonly ImageContentType[];
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SOF = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

const at = (bytes: Uint8Array, i: number) => bytes[i] ?? 0;
const u16be = (bytes: Uint8Array, i: number) => (at(bytes, i) << 8) | at(bytes, i + 1);
const u16le = (bytes: Uint8Array, i: number) => at(bytes, i) | (at(bytes, i + 1) << 8);
const u24le = (bytes: Uint8Array, i: number) => u16le(bytes, i) | (at(bytes, i + 2) << 16);
const u32be = (bytes: Uint8Array, i: number) =>
  ((u16be(bytes, i) << 16) | u16be(bytes, i + 2)) >>> 0;
const tag = (bytes: Uint8Array, i: number) => String.fromCharCode(...bytes.subarray(i, i + 4));
const startsWith = (bytes: Uint8Array, prefix: readonly number[]) =>
  bytes.length >= prefix.length && prefix.every((b, i) => bytes[i] === b);

function pngSize(bytes: Uint8Array) {
  if (bytes.length < 24 || tag(bytes, 12) !== "IHDR") return null;
  return { width: u32be(bytes, 16), height: u32be(bytes, 20) };
}

function jpegSize(bytes: Uint8Array) {
  let i = 2;
  while (i + 3 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = at(bytes, i + 1);
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = u16be(bytes, i + 2);
    if (length < 2) return null;
    if (JPEG_SOF.has(marker)) {
      if (i + 8 >= bytes.length) return null;
      return { width: u16be(bytes, i + 7), height: u16be(bytes, i + 5) };
    }
    i += 2 + length;
  }
  return null;
}

function webpSize(bytes: Uint8Array) {
  if (bytes.length < 16 || tag(bytes, 0) !== "RIFF" || tag(bytes, 8) !== "WEBP") return null;
  const kind = tag(bytes, 12);
  if (kind === "VP8X" && bytes.length >= 30) {
    return { width: u24le(bytes, 24) + 1, height: u24le(bytes, 27) + 1 };
  }
  if (kind === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
    const bits = (u16le(bytes, 21) | (u16le(bytes, 23) << 16)) >>> 0;
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (kind === "VP8 " && bytes.length >= 30 && startsWith(bytes.subarray(23), [0x9d, 0x01, 0x2a])) {
    return { width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff };
  }
  return null;
}

/**
 * The type and pixel size of a PNG, JPEG or WebP, read from the file's own header bytes.
 * Null for any other file, disallowed type, or one past the byte or side limit.
 */
export function sniffImage(bytes: Uint8Array, limits: SniffLimits = {}): SniffedImage | null {
  const maxBytes = limits.maxBytes ?? REFERENCE_IMAGE_MAX_BYTES;
  const maxSidePx = limits.maxSidePx ?? REFERENCE_IMAGE_MAX_SIDE_PX;
  const allowed = limits.allowedTypes;

  if (bytes.length === 0 || bytes.length > maxBytes) return null;
  let found: SniffedImage | null = null;
  if (startsWith(bytes, PNG_SIGNATURE)) {
    const size = pngSize(bytes);
    if (size) found = { contentType: "image/png", ...size };
  } else if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    const size = jpegSize(bytes);
    if (size) found = { contentType: "image/jpeg", ...size };
  } else {
    const size = webpSize(bytes);
    if (size) found = { contentType: "image/webp", ...size };
  }
  if (!found) return null;
  if (allowed && !allowed.includes(found.contentType)) return null;
  const inLimit = (side: number) => side >= 1 && side <= maxSidePx;
  return inLimit(found.width) && inLimit(found.height) ? found : null;
}
