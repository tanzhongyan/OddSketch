import { afterEach, describe, expect, it, vi } from "vitest";
import { brandFonts } from "./og-fonts";

describe("brandFonts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads every brand face from the repo without the network", async () => {
    const fetch = vi.fn(() => Promise.reject(new Error("no network")));
    vi.stubGlobal("fetch", fetch);
    const fonts = await brandFonts();
    expect(fonts.map((font) => `${font.name} ${font.weight}`).sort()).toEqual([
      "Caveat Brush 400",
      "Pixelify Sans 500",
      "Shantell Sans 500",
      "Shantell Sans 700",
    ]);
    for (const font of fonts) expect(font.data.byteLength).toBeGreaterThan(10_000);
    expect(fetch).not.toHaveBeenCalled();
  });
});
