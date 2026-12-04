import { readFile } from "node:fs/promises";
import { join } from "node:path";

type Font = { name: string; data: Buffer; weight: 400 | 500 | 700; style: "normal" };

const faces = [
  { name: "Caveat Brush", weight: 400, file: "CaveatBrush-Regular.ttf" },
  { name: "Shantell Sans", weight: 500, file: "ShantellSans-Medium.ttf" },
  { name: "Shantell Sans", weight: 700, file: "ShantellSans-Bold.ttf" },
  { name: "Pixelify Sans", weight: 500, file: "PixelifySans-Medium.ttf" },
] as const;

let fonts: Promise<Font[]> | null = null;

/** The brand fonts as TrueType, read once from the repo for share cards. */
export function brandFonts(): Promise<Font[]> {
  fonts ??= Promise.all(
    faces.map(async ({ name, weight, file }) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(process.cwd(), "src/shared/seo/fonts", file)),
    })),
  );
  return fonts;
}
