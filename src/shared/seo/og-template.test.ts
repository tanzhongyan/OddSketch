import { describe, expect, it } from "vitest";
import { dailyResultImage, ogImageFor, roomInviteImage, size } from "./og-template";
import { seoRoutes } from "./routes";

const MAX_BYTES = 300 * 1024;

async function png(response: Promise<Response>): Promise<Buffer> {
  const res = await response;
  expect(res.headers.get("content-type")).toBe("image/png");
  return Buffer.from(await res.arrayBuffer());
}

function dimensions(data: Buffer): { width: number; height: number } {
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

const sectionCards = seoRoutes.filter((route) => route.index).map((route) => route.path);

describe("share cards", () => {
  it.each(sectionCards)(
    "the %s card is a 1200x630 PNG under 300 KB",
    async (path) => {
      const data = await png(ogImageFor(path));
      expect(dimensions(data)).toEqual(size);
      expect(data.length).toBeLessThan(MAX_BYTES);
    },
    30_000,
  );

  it("the room invite card is a 1200x630 PNG under 300 KB", async () => {
    const data = await png(roomInviteImage("GHST"));
    expect(dimensions(data)).toEqual(size);
    expect(data.length).toBeLessThan(MAX_BYTES);
  }, 30_000);

  it("the Daily result card is a 1200x630 PNG under 300 KB", async () => {
    const data = await png(
      dailyResultImage({ metres: 490, layerName: "Candy Core", layerIndex: 8 }),
    );
    expect(dimensions(data)).toEqual(size);
    expect(data.length).toBeLessThan(MAX_BYTES);
  }, 30_000);
});
