import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Kite } from "./landmarks";

interface El {
  tag: string;
  attrs: string;
  ancestors: El[];
}

/** Lists every element in the markup with its ancestor chain. The markup is well-formed SVG. */
function elements(html: string): El[] {
  const out: El[] = [];
  const stack: El[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const [, closing, tag = "", attrs = "", selfClosing] = m;
    if (closing) {
      stack.pop();
      continue;
    }
    const el: El = { tag, attrs, ancestors: [...stack] };
    out.push(el);
    if (!selfClosing) stack.push(el);
  }
  return out;
}

const isAnimated = (el: El) => /class="[^"]*animate-/.test(el.attrs);
const hasFilter = (el: El) => /\sfilter="/.test(el.attrs);

describe("Kite wobble and animation", () => {
  const els = elements(renderToStaticMarkup(createElement(Kite)));

  it("keeps the wobble filter on the art", () => {
    expect(els.some(hasFilter)).toBe(true);
  });

  it("never puts a wobble filter on an animated element or above one", () => {
    const animated = els.filter(isAnimated);
    expect(animated.length).toBeGreaterThan(0);
    for (const el of animated) {
      expect(hasFilter(el)).toBe(false);
      expect(el.ancestors.some(hasFilter)).toBe(false);
    }
  });
});
