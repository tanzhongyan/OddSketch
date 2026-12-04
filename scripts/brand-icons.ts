// Renders every icon file from the one drawing in src/shared/brand/icon.ts. Run with `make icons`.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { faviconSvg, iconFiles, iconSvg, iconTileSvg, svgDataUrl } from "../src/shared/brand/icon";

const root = join(import.meta.dirname, "..");

async function png(markup: string, size: number): Promise<Buffer> {
  const image = createElement("img", { src: svgDataUrl(markup), width: size, height: size });
  const frame = createElement(
    "div",
    { style: { display: "flex", width: size, height: size } },
    image,
  );
  const response = new ImageResponse(frame, { width: size, height: size });
  return Buffer.from(await response.arrayBuffer());
}

/** An ICO file whose entries are PNG images, which every current browser reads. */
function ico(images: readonly { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)]);
}

const write = (rel: string, data: Buffer | string) => {
  writeFileSync(join(root, rel), data);
  console.log(`icons: wrote ${rel}`);
};

const { favicon, svg, apple, any192, any512, maskable } = iconFiles;
write(svg.path, faviconSvg());
write(
  favicon.path,
  ico(
    await Promise.all(
      favicon.sizes.map(async (size) => ({ size, data: await png(iconSvg(), size) })),
    ),
  ),
);
write(apple.path, await png(iconTileSvg(apple.tileScale), apple.size));
write(any192.path, await png(iconSvg(), any192.size));
write(any512.path, await png(iconSvg(), any512.size));
write(maskable.path, await png(iconTileSvg(maskable.tileScale), maskable.size));
