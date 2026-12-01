/**
 * Offline peek doodle selector for power-ups (B7).
 *
 * Streams Quick, Draw! simplified NDJSON files, filters recognised drawings, drops keys listed
 * in `scripts/peek-skip.json`, deterministically picks 6 doodles per class seeded by class name,
 * writes `public/peek/<class-slug>.json` (enforcing <= 16 KB), and emits a review contact sheet
 * HTML in the system temp folder.
 *
 * Usage:
 *   bun scripts/select-peek-doodles.ts [--class <name>] [--offline]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CREDIT_LINE, PEEK_DOODLES_PER_CLASS, seededRandom, THEMES } from "@repo/shared/contract";
import {
  type PeekDoodle,
  type PeekFile,
  type PeekStroke,
  peekFileSchema,
  peekSlug,
} from "../src/features/power-ups/peek-file";

export const MAX_LINES_PER_CLASS = 5_000;
export const MIN_STROKES = 2;
export const MAX_STROKES = 24;
export const MAX_POINTS = 600;
export const MIN_BBOX_SIDE = 64;
export const PEEK_FILE_MAX_BYTES = 16 * 1024;

const QUICKDRAW_BASE_URL = "https://storage.googleapis.com/quickdraw_dataset/full/simplified";

interface RawQuickDrawEntry {
  key_id?: unknown;
  recognized?: unknown;
  drawing?: unknown;
}

function parseQualifyingDoodle(rawLine: string, skip: ReadonlySet<string>): PeekDoodle | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  let parsed: RawQuickDrawEntry;
  try {
    parsed = JSON.parse(trimmed) as RawQuickDrawEntry;
  } catch {
    return null;
  }

  if (parsed.recognized !== true) return null;
  if (typeof parsed.key_id !== "string" && typeof parsed.key_id !== "number") return null;
  const key = String(parsed.key_id);
  if (!key || skip.has(key)) return null;

  if (!Array.isArray(parsed.drawing)) return null;
  if (parsed.drawing.length < MIN_STROKES || parsed.drawing.length > MAX_STROKES) return null;

  const strokes: PeekStroke[] = [];
  let totalPoints = 0;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const rawStroke of parsed.drawing) {
    if (!Array.isArray(rawStroke) || rawStroke.length < 2) return null;
    const rawXs = rawStroke[0];
    const rawYs = rawStroke[1];
    if (!Array.isArray(rawXs) || !Array.isArray(rawYs) || rawXs.length !== rawYs.length) {
      return null;
    }
    if (rawXs.length === 0) return null;

    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < rawXs.length; i++) {
      const x = rawXs[i];
      const y = rawYs[i];
      if (
        typeof x !== "number" ||
        typeof y !== "number" ||
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        x > 255 ||
        y < 0 ||
        y > 255
      ) {
        return null;
      }
      xs.push(x);
      ys.push(y);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    totalPoints += xs.length;
    if (totalPoints > MAX_POINTS) return null;
    strokes.push([xs, ys]);
  }

  if (maxX - minX < MIN_BBOX_SIDE || maxY - minY < MIN_BBOX_SIDE) {
    return null;
  }

  return { key, strokes };
}

/**
 * Pure selector: filters Quick, Draw! simplified NDJSON lines for `className`, removes
 * skipped keys, and deterministically picks `PEEK_DOODLES_PER_CLASS` (6) doodles seeded
 * by `className`.
 */
export function pickPeekDoodles(
  lines: Iterable<string>,
  className: string,
  skip: ReadonlySet<string> = new Set(),
): PeekFile {
  const candidates: PeekDoodle[] = [];
  let seen = 0;

  for (const line of lines) {
    if (seen >= MAX_LINES_PER_CLASS) break;
    seen += 1;
    const doodle = parseQualifyingDoodle(line, skip);
    if (doodle) candidates.push(doodle);
  }

  if (candidates.length < PEEK_DOODLES_PER_CLASS) {
    throw new Error(
      `Class "${className}": found ${candidates.length} qualifying doodles (fewer than ${PEEK_DOODLES_PER_CLASS})`,
    );
  }

  const rand = seededRandom(`peek:${className}`);
  const pool = [...candidates];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j] as PeekDoodle, pool[i] as PeekDoodle];
  }

  const file: PeekFile = {
    class: className,
    credit: CREDIT_LINE,
    doodles: pool.slice(0, PEEK_DOODLES_PER_CLASS),
  };

  const validated = peekFileSchema.parse(file);
  return validated;
}

/** Validates and serializes a `PeekFile` to compact JSON, failing if it exceeds 16 KB. */
export function serializePeekFile(file: PeekFile): string {
  const validated = peekFileSchema.parse(file);
  const json = `${JSON.stringify(validated)}\n`;
  const bytes = Buffer.byteLength(json, "utf8");
  if (bytes > PEEK_FILE_MAX_BYTES) {
    throw new Error(
      `Peek file for "${validated.class}" is ${bytes} bytes (exceeds ${PEEK_FILE_MAX_BYTES} byte / 16 KB limit)`,
    );
  }
  return json;
}

/** Streams up to `limit` lines from the public Quick, Draw! simplified NDJSON bucket. */
async function streamQuickDrawLines(
  className: string,
  limit = MAX_LINES_PER_CLASS,
  fetcher: typeof fetch = fetch,
): Promise<string[]> {
  const datasetStem = className.replace(/_/g, " ");
  const url = `${QUICKDRAW_BASE_URL}/${encodeURIComponent(`${datasetStem}.ndjson`)}`;
  const response = await fetcher(url);
  if (!response.ok || !response.body) {
    throw new Error(`Quick, Draw! fetch failed for "${className}" (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const lines: string[] = [];
  let buffer = "";

  try {
    while (lines.length < limit) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let nl = buffer.indexOf("\n");
      while (nl !== -1 && lines.length < limit) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) lines.push(line);
        nl = buffer.indexOf("\n");
      }
    }
    const tail = buffer.trim();
    if (tail && lines.length < limit) lines.push(tail);
  } finally {
    await reader.cancel().catch(() => {});
  }

  return lines;
}

/**
 * Generates deterministic offline NDJSON candidates when `--offline` is passed so every
 * class in `THEMES` has a valid schema-conformant peek file without network access.
 */
function syntheticOfflineLines(className: string): string[] {
  const rand = seededRandom(`offline-peek:${className}`);
  const lines: string[] = [];

  for (let d = 0; d < PEEK_DOODLES_PER_CLASS + 4; d++) {
    const strokeCount = 2 + Math.floor(rand() * 4);
    const drawing: PeekStroke[] = [];
    for (let s = 0; s < strokeCount; s++) {
      const pointCount = 4 + Math.floor(rand() * 5);
      const xs: number[] = [];
      const ys: number[] = [];
      let x = 24 + Math.floor(rand() * 140);
      let y = 24 + Math.floor(rand() * 140);
      for (let p = 0; p < pointCount; p++) {
        xs.push(Math.max(8, Math.min(247, x)));
        ys.push(Math.max(8, Math.min(247, y)));
        x += Math.floor((rand() - 0.35) * 60);
        y += Math.floor((rand() - 0.35) * 60);
      }
      drawing.push([xs, ys]);
    }
    // Guarantee bounding box >= 64 on both axes.
    drawing[0] = [
      [24, 128, 224],
      [32, 120, 216],
    ];
    const key = String(Math.floor(1_000_000_000_000 + rand() * 8_999_999_999_999));
    lines.push(JSON.stringify({ key_id: key, recognized: true, drawing }));
  }

  return lines;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function doodleToSvg(strokes: readonly PeekStroke[]): string {
  const paths = strokes
    .map(([xs, ys]) => {
      const cmds = xs.map((x, i) => `${i === 0 ? "M" : "L"}${x} ${ys[i]}`).join(" ");
      return `<path d="${cmds}" fill="none" stroke="#111" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join("");
  return `<svg viewBox="0 0 256 256" width="96" height="96" style="border:1px solid #ccc;background:#fff">${paths}</svg>`;
}

/** Renders a self-contained contact sheet HTML for team visual review before committing. */
export function renderContactSheet(files: readonly PeekFile[]): string {
  const sections = files
    .map((file) => {
      const cards = file.doodles
        .map(
          (d) =>
            `<figure style="margin:4px;text-align:center">${doodleToSvg(d.strokes)}<figcaption style="font:11px monospace">${escapeHtml(d.key)}</figcaption></figure>`,
        )
        .join("");
      return `<section style="margin-bottom:16px"><h2 style="font:600 14px sans-serif;margin:0 0 6px">${escapeHtml(file.class)}</h2><div style="display:flex;flex-wrap:wrap;gap:8px">${cards}</div></section>`;
    })
    .join("\n");

  return [
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8"><title>OddSketch Peek Contact Sheet</title></head>',
    `<body style="font-family:sans-serif;padding:16px"><h1>OddSketch Peek Contact Sheet (${files.length} classes)</h1><p>${escapeHtml(CREDIT_LINE)}</p>`,
    sections,
    "</body></html>",
  ].join("\n");
}

function loadSkipMap(skipPath: string): Record<string, string[]> {
  if (!existsSync(skipPath)) return {};
  return JSON.parse(readFileSync(skipPath, "utf8")) as Record<string, string[]>;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const offline = args.includes("--offline");
  const classFlagIdx = args.indexOf("--class");
  const singleClass = classFlagIdx >= 0 ? args[classFlagIdx + 1] : undefined;

  const root = path.resolve(import.meta.dirname, "..");
  const peekDir = path.join(root, "public", "peek");
  const skipPath = path.join(import.meta.dirname, "peek-skip.json");
  mkdirSync(peekDir, { recursive: true });

  const skipMap = loadSkipMap(skipPath);
  const allClasses = [...new Set(THEMES.flatMap((t) => t.classes.map((c) => c.label)))].sort();
  const targetClasses = singleClass ? [singleClass] : allClasses;

  const built: PeekFile[] = [];
  for (const className of targetClasses) {
    const skip = new Set(skipMap[className] ?? []);
    const lines = offline
      ? syntheticOfflineLines(className)
      : await streamQuickDrawLines(className);
    const file = pickPeekDoodles(lines, className, skip);
    const serialized = serializePeekFile(file);
    const outPath = path.join(peekDir, `${peekSlug(className)}.json`);
    writeFileSync(outPath, serialized, "utf8");
    built.push(file);
  }

  const sheetPath = path.join(tmpdir(), "oddsketch-peek-contact-sheet.html");
  writeFileSync(sheetPath, renderContactSheet(built), "utf8");
  process.stdout.write(`Wrote ${built.length} peek files to ${peekDir}\n`);
  process.stdout.write(`Contact sheet: ${sheetPath}\n`);
  return 0;
}

if (import.meta.main) {
  const code = await main();
  process.exit(code);
}
