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

function render(metres: number, targetMetres = metres) {
  return renderToStaticMarkup(
    createElement(ShaftView, {
      metres,
      targetMetres,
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

  it("puts the undug ground of a dig in progress right under the tool", () => {
    const html = render(210, 280);
    const face = skyPx(html) + 210 * SHAFT_PX_PER_METRE;
    expect(html).toMatch(new RegExp(`top:${face}px;height:${70 * SHAFT_PX_PER_METRE + 2}px`));
  });
});
