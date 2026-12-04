import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Shaft } from "./shaft";

function render() {
  return renderToStaticMarkup(
    createElement(Shaft, {
      totalMetres: 120,
      seed: "2026-12-04",
      showScale: true,
      markers: [
        {
          metres: 60,
          node: createElement("button", { type: "button", "aria-label": "Round 1" }),
        },
      ],
    }),
  );
}

/** The markup of the element with role="img", from its opening tag to its matching close. */
function imageMarkup(html: string): string {
  const start = html.indexOf('role="img"');
  if (start < 0) throw new Error("no image role");
  const open = html.lastIndexOf("<div", start);
  let depth = 0;
  const tags = /<(\/?)div\b[^>]*>/g;
  tags.lastIndex = open;
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index + m[0].length);
  }
  throw new Error("unclosed image");
}

describe("Shaft", () => {
  it("names the picture by its depth and layer", () => {
    expect(render()).toContain('role="img" aria-label="Dug to 120 metres,');
  });

  it("keeps marker buttons outside the image so they keep their own names", () => {
    const html = render();
    expect(html).toContain('<button type="button" aria-label="Round 1">');
    expect(imageMarkup(html)).not.toContain("<button");
  });
});
