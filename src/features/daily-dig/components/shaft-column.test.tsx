import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SHAFT_PX_PER_METRE } from "./motion";
import { ShaftView } from "./shaft-column";

/** Height of the sky drawn above the ground at the top of the shaft view. */
function skyPx(html: string): number {
  const match = html.match(/class="relative bg-sky-scene" style="height:(\d+(?:\.\d+)?)px"/);
  if (!match) throw new Error("sky not found");
  return Number(match[1]);
}

/** The `top` of the element that wraps `marker`, in px. */
function topOf(html: string, marker: string): number {
  const match = html.match(new RegExp(`style="top:(-?\\d+(?:\\.\\d+)?)px"><i ${marker}`));
  if (!match) throw new Error(`${marker} not found`);
  return Number(match[1]);
}

function render(metres: number) {
  return renderToStaticMarkup(
    createElement(ShaftView, {
      metres,
      seed: "2026-12-04",
      tool: createElement("i", { "data-tool": "" }),
      overlay: createElement("i", { "data-overlay": "" }),
    }),
  );
}

describe("ShaftView", () => {
  it.each([0, 1, 70, 210, 399])("stands the tool on the ground at %i m, below the sky", (m) => {
    const html = render(m);
    // The server render has no measured width, so the shaft is drawn at scale 1.
    const face = skyPx(html) + m * SHAFT_PX_PER_METRE;
    expect(topOf(html, "data-tool")).toBe(face);
    expect(topOf(html, "data-overlay")).toBe(face);
  });

  it.each([70, 210, 280])("cuts the hole only down to the dig face at %i m, with no cover", (m) => {
    const html = render(m);
    expect(html).not.toMatch(/<rect[^>]*fill="var\(--color-hole\)"/);
    const holes = [...html.matchAll(/<div[^>]*data-dig-hole=""[^>]*>/g)].map((r) => r[0]);
    expect(holes).toHaveLength(1);
    expect(holes[0]).toContain(`top:${skyPx(html)}px;height:${m * SHAFT_PX_PER_METRE}px`);
    // Nothing in a layer's colour is drawn over the hole below the face.
    expect(html).not.toMatch(/style="[^"]*background:var\(--color-stratum/);
  });

  it("keeps the hit flash inside the hole's width", () => {
    const html = render(70);
    expect(html).toMatch(
      /class="pointer-events-none absolute h-3 bg-white opacity-0" style="left:30%;width:40%;/,
    );
  });
});
