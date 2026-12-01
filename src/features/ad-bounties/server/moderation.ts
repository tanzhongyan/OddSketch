import { deflateSync } from "node:zlib";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type Drawing,
  indexBufferToRgba,
  rasterizeStrokes,
} from "~/features/canvas-engine";
import { env } from "~/shared/config/env";

export type ModerationVerdict = "approved" | "pending" | "rejected";

export const REPORT_AUTO_HIDE_THRESHOLD = 3;

const MODERATION_URL = "https://api.openai.com/v1/moderations";
const MODERATION_TIMEOUT_MS = 3_000;

export type ModerationDeps = { fetch?: typeof fetch; apiKey?: string; timeoutMs?: number };

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** An 8-bit RGBA PNG of the drawing at the canvas's logical size. */
function drawingToPng(strokes: Drawing): Buffer {
  const rgba = new Uint8ClampedArray(CANVAS_WIDTH * CANVAS_HEIGHT * 4);
  indexBufferToRgba(rasterizeStrokes(strokes), rgba);
  const rowBytes = CANVAS_WIDTH * 4;
  const raw = Buffer.alloc((rowBytes + 1) * CANVAS_HEIGHT);
  for (let y = 0; y < CANVAS_HEIGHT; y += 1) {
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(CANVAS_WIDTH, 0);
  header.writeUInt32BE(CANVAS_HEIGHT, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ]);
}

/** Sends one image to omni-moderation and returns its flag. Throws on any failure. */
async function isFlagged(dataUrl: string, deps: ModerationDeps): Promise<boolean> {
  const apiKey = "apiKey" in deps ? deps.apiKey : env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("Moderation is not configured");
  const response = await (deps.fetch ?? fetch)(MODERATION_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: "omni-moderation-latest",
      input: [{ type: "image_url", image_url: { url: dataUrl } }],
    }),
    signal: AbortSignal.timeout(deps.timeoutMs ?? MODERATION_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Moderation answered ${response.status}`);
  const body = (await response.json()) as { results?: { flagged?: unknown }[] };
  const flagged = body.results?.[0]?.flagged;
  if (typeof flagged !== "boolean") throw new Error("Moderation answered without a verdict");
  return flagged;
}

/** Screens a Request drawing. A failed or slow call leaves it for staff. */
export async function moderateAd(
  entry: { strokes: Drawing },
  deps: ModerationDeps = {},
): Promise<ModerationVerdict> {
  const png = drawingToPng(entry.strokes).toString("base64");
  try {
    return (await isFlagged(`data:image/png;base64,${png}`, deps)) ? "rejected" : "approved";
  } catch {
    return "pending";
  }
}

/** Screens a Request reference picture. Throws when the call fails, so nothing is stored. */
export async function moderateImage(
  image: { bytes: Uint8Array; contentType: string },
  deps: ModerationDeps = {},
): Promise<"clean" | "flagged"> {
  const base64 = Buffer.from(image.bytes).toString("base64");
  return (await isFlagged(`data:${image.contentType};base64,${base64}`, deps))
    ? "flagged"
    : "clean";
}
