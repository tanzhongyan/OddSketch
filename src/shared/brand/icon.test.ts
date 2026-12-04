import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { tokenRgb } from "./colour";
import { faviconSvg, iconFiles, iconSvg, iconTileSvg } from "./icon";

const root = resolve(import.meta.dirname, "../../..");
const file = (path: string) => readFileSync(resolve(root, path));

/** Width and height from a PNG's IHDR chunk. */
function pngSize(data: Buffer): { width: number; height: number } {
  expect(data.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

describe("the favicon SVG", () => {
  it("is the committed src/app/icon.svg, so make icons has run since the drawing changed", () => {
    expect(file(iconFiles.svg.path).toString("utf8")).toBe(faviconSvg());
  });

  it("switches to the dark crayon and ink under prefers-color-scheme: dark", () => {
    const [light, dark] = faviconSvg().split("@media (prefers-color-scheme:dark)");
    expect(light).toContain(tokenRgb("scribble-1", "light"));
    expect(dark).toContain(tokenRgb("scribble-1", "dark"));
    expect(dark).toContain(tokenRgb("foreground", "dark"));
  });

  it("keeps the raster drawing light with a paper halo, and the tile on the paper colour", () => {
    expect(iconSvg()).not.toContain("prefers-color-scheme");
    expect(iconSvg()).toContain(`.h{stroke:${tokenRgb("card")}}`);
    expect(iconTileSvg(0.8)).toContain(`fill="${tokenRgb("background")}"`);
  });
});

describe("the rendered icon files", () => {
  it.each([iconFiles.apple, iconFiles.any192, iconFiles.any512, iconFiles.maskable])(
    "$path is a $size px square PNG",
    ({ path, size }) => {
      expect(pngSize(file(path))).toEqual({ width: size, height: size });
    },
  );

  it("favicon.ico holds a 48, 32 and 16 px PNG, largest first", () => {
    const ico = file(iconFiles.favicon.path);
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => {
      const entry = 6 + 16 * i;
      const offset = ico.readUInt32LE(entry + 12);
      const length = ico.readUInt32LE(entry + 8);
      const png = pngSize(ico.subarray(offset, offset + length));
      expect(png.width).toBe(ico.readUInt8(entry));
      return png.width;
    });
    expect(sizes).toEqual([...iconFiles.favicon.sizes]);
  });

  it("serves each public file at its stable URL", () => {
    for (const icon of [iconFiles.any192, iconFiles.any512, iconFiles.maskable]) {
      expect(icon.path).toBe(`public${icon.url}`);
    }
  });
});
