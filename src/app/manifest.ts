import type { MetadataRoute } from "next";
import { tokenRgb } from "~/shared/brand/colour";
import { iconFiles } from "~/shared/brand/icon";
import { site } from "~/shared/config/site";

function png(file: { url: string; size: number }, purpose: "any" | "maskable") {
  return { src: file.url, sizes: `${file.size}x${file.size}`, type: "image/png", purpose };
}

/** The web app manifest: name, colours from the paper token and the crayon icons. */
export default function manifest(): MetadataRoute.Manifest {
  const { svg, any192, any512, maskable } = iconFiles;
  return {
    name: site.name,
    short_name: site.name,
    description: site.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: tokenRgb("background"),
    theme_color: tokenRgb("background"),
    icons: [
      { src: svg.url, sizes: "any", type: "image/svg+xml", purpose: "any" },
      png(any192, "any"),
      png(any512, "any"),
      png(maskable, "maskable"),
    ],
  };
}
