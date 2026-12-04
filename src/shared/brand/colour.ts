import { oklchToSrgb, type TokenName, tokens } from "@repo/shared/tokens";

/** A token as `rgb()`, for renderers with no `oklch()` such as share cards and icon files. */
export function tokenRgb(name: TokenName, theme: "light" | "dark" = "light"): string {
  const { r, g, b } = oklchToSrgb(tokens[name][theme]);
  const channel = (v: number) => Math.min(255, Math.max(0, Math.round(v * 255)));
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
}
