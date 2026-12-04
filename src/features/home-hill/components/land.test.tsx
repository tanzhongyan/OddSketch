import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DesktopLand, GrassLayer, RiverBand } from "./land";

describe("GrassLayer", () => {
  it("fills its box with the front hill colour and speckles", () => {
    const html = renderToStaticMarkup(createElement(GrassLayer, { id: "one-grass" }));
    expect(html).toContain("data-grass-layer");
    expect(html).toContain("fill-hill-front");
    expect(html).toContain('id="one-grass-front"');
    expect(html).toContain('fill="url(#one-grass-front)"');
  });
});

describe("RiverBand", () => {
  it("draws the river in today's river style across the full width", () => {
    const html = renderToStaticMarkup(createElement(RiverBand, {}));
    expect(html).toContain("data-river-band");
    expect(html).toContain("stroke-river");
    expect(html).toContain("stroke-shadow");
    expect(html).toContain('preserveAspectRatio="none"');
  });
});

describe("DesktopLand", () => {
  it("has no SVG filter on the crests, the river or the road", () => {
    const html = renderToStaticMarkup(createElement(DesktopLand, {}));
    expect(html).toContain("<path");
    expect(html).not.toContain("filter=");
  });
});
