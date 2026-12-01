import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CREDIT_LINE, PEEK_DOODLES_PER_CLASS, THEMES } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { peekFileSchema, peekSlug } from "../src/features/power-ups/peek-file";
import {
  PEEK_FILE_MAX_BYTES,
  pickPeekDoodles,
  renderContactSheet,
  serializePeekFile,
} from "./select-peek-doodles";

function makeRawLine(
  keyId: string,
  overrides: {
    recognized?: boolean;
    drawing?: [number[], number[]][];
  } = {},
): string {
  return JSON.stringify({
    key_id: keyId,
    recognized: overrides.recognized ?? true,
    drawing: overrides.drawing ?? [
      [
        [20, 120, 220],
        [30, 130, 210],
      ],
      [
        [40, 140, 200],
        [200, 100, 40],
      ],
    ],
  });
}

describe("pickPeekDoodles", () => {
  it("filters out unrecognised, too-few/too-many strokes, >600 points, tiny bbox, and skip keys", () => {
    const tooFewStrokes = makeRawLine("bad-1stroke", {
      drawing: [
        [
          [0, 200],
          [0, 200],
        ],
      ],
    });
    const tooManyStrokes = makeRawLine("bad-25strokes", {
      drawing: Array.from({ length: 25 }, (_, i) => [
        [i * 5, i * 5 + 100],
        [i * 5, i * 5 + 100],
      ]),
    });
    const tooManyPoints = makeRawLine("bad-601pts", {
      drawing: [
        [
          Array.from({ length: 301 }, (_, i) => i % 256),
          Array.from({ length: 301 }, (_, i) => i % 256),
        ],
        [
          Array.from({ length: 300 }, (_, i) => i % 256),
          Array.from({ length: 300 }, (_, i) => i % 256),
        ],
      ],
    });
    const tinyBox = makeRawLine("bad-tiny", {
      drawing: [
        [
          [10, 50],
          [10, 50],
        ],
        [
          [20, 60],
          [20, 60],
        ],
      ],
    });
    const unrecognised = makeRawLine("bad-unrec", { recognized: false });
    const skipped = makeRawLine("skip-me");

    const valid = Array.from({ length: 8 }, (_, i) => makeRawLine(`good-${i}`));
    const lines = [
      tooFewStrokes,
      tooManyStrokes,
      tooManyPoints,
      tinyBox,
      unrecognised,
      skipped,
      ...valid,
    ];

    const picked = pickPeekDoodles(lines, "cat", new Set(["skip-me"]));
    expect(peekFileSchema.safeParse(picked).success).toBe(true);
    expect(picked.class).toBe("cat");
    expect(picked.credit).toBe(CREDIT_LINE);
    expect(picked.doodles).toHaveLength(PEEK_DOODLES_PER_CLASS);
    for (const d of picked.doodles) {
      expect(d.key.startsWith("good-")).toBe(true);
    }
  });

  it("produces identical picks on rerun with the same class name", () => {
    const lines = Array.from({ length: 20 }, (_, i) => makeRawLine(`k-${i}`));
    const first = pickPeekDoodles(lines, "flying_saucer", new Set());
    const second = pickPeekDoodles(lines, "flying_saucer", new Set());
    expect(first).toEqual(second);
  });

  it("throws when fewer than 6 qualifying doodles exist", () => {
    const lines = Array.from({ length: 5 }, (_, i) => makeRawLine(`only-${i}`));
    expect(() => pickPeekDoodles(lines, "owl", new Set())).toThrow(/fewer than/i);
  });
});

describe("serializePeekFile and renderContactSheet", () => {
  it("enforces the 16 KB file size cap", () => {
    const small = pickPeekDoodles(
      Array.from({ length: 6 }, (_, i) => makeRawLine(`s-${i}`)),
      "cat",
      new Set(),
    );
    const json = serializePeekFile(small);
    expect(Buffer.byteLength(json, "utf8")).toBeLessThanOrEqual(PEEK_FILE_MAX_BYTES);

    const huge = {
      ...small,
      doodles: small.doodles.map((d) => ({
        ...d,
        strokes: Array.from(
          { length: 24 },
          () =>
            [Array.from({ length: 250 }, () => 123), Array.from({ length: 250 }, () => 234)] as [
              number[],
              number[],
            ],
        ),
      })),
    };
    expect(() => serializePeekFile(huge)).toThrow(/16 KB|bytes/i);
  });

  it("renders a contact sheet HTML containing class names and doodle keys", () => {
    const file = pickPeekDoodles(
      Array.from({ length: 6 }, (_, i) => makeRawLine(`sheet-${i}`)),
      "cat",
      new Set(),
    );
    const html = renderContactSheet([file]);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("cat");
    expect(html).toContain("sheet-0");
  });
});

describe("committed public/peek files", () => {
  const peekDir = path.resolve(import.meta.dirname, "../public/peek");
  const allClasses = [...new Set(THEMES.flatMap((t) => t.classes.map((c) => c.label)))].sort();

  it("provides a valid peek JSON file under 16 KB for every class in THEMES", () => {
    expect(allClasses).toHaveLength(328);
    for (const label of allClasses) {
      const filePath = path.join(peekDir, `${peekSlug(label)}.json`);
      expect(existsSync(filePath), `missing ${filePath}`).toBe(true);
      const raw = readFileSync(filePath, "utf8");
      expect(Buffer.byteLength(raw, "utf8"), filePath).toBeLessThanOrEqual(PEEK_FILE_MAX_BYTES);
      const parsed = peekFileSchema.safeParse(JSON.parse(raw));
      expect(parsed.success, `${filePath} failed peekFileSchema`).toBe(true);
      if (parsed.success) {
        expect(parsed.data.class).toBe(label);
        expect(parsed.data.credit).toBe(CREDIT_LINE);
        for (const doodle of parsed.data.doodles) {
          expect(doodle.strokes[0]).not.toEqual([
            [24, 128, 224],
            [32, 120, 216],
          ]);
        }
      }
    }
  });
});
