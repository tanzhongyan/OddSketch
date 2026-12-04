import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { tokenRgb } from "~/shared/brand/colour";
import { site } from "~/shared/config/site";
import manifest from "./manifest";

const root = resolve(import.meta.dirname, "../..");

describe("web app manifest", () => {
  const result = manifest();

  it("names the app and takes its colours from the paper token", () => {
    expect(result).toMatchObject({
      name: site.name,
      short_name: site.name,
      start_url: "/",
      display: "standalone",
      background_color: tokenRgb("background"),
      theme_color: tokenRgb("background"),
    });
  });

  it("lists the SVG, 192 and 512 px icons and one maskable icon", () => {
    const icons = result.icons ?? [];
    expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual([
      "any any",
      "192x192 any",
      "512x512 any",
      "512x512 maskable",
    ]);
  });

  it("points every icon at a file the app serves", () => {
    for (const icon of result.icons ?? []) {
      const file = icon.src === "/icon.svg" ? "src/app/icon.svg" : `public${icon.src}`;
      expect(existsSync(resolve(root, file)), icon.src).toBe(true);
    }
  });
});
