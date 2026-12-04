import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Look, ProfilePortrait, TryOnScene } from "./cosmetic-scene";

const look: Look = {
  character: "/c/character.svg",
  tool: "/c/tool.svg",
  pen: "/c/pen.svg",
  frame: "/c/frame.svg",
};

/** The attributes of the first tag matching `pattern`, as a name -> value map. */
function attrsOf(markup: string, pattern: RegExp): Record<string, number> {
  const tag = markup.match(pattern)?.[0];
  if (!tag) throw new Error(`no tag matches ${pattern}`);
  const out: Record<string, number> = {};
  for (const m of tag.matchAll(/([\w-]+)="([^"]*)"/g)) {
    out[m[1] ?? ""] = Number(m[2]);
  }
  return out;
}

const imageOf = (href: string) => new RegExp(`<image[^>]*href="${href}"[^>]*>`);
const chip = /<rect[^>]*class="fill-chip"[^>]*>/;

/** Expects a box to sit at the given x, y, and size, within 0.5 units. */
function expectBox(box: Record<string, number>, want: { x: number; y: number; size: number }) {
  expect(box.x).toBeCloseTo(want.x, 0);
  expect(box.y).toBeCloseTo(want.y, 0);
  expect(box.width).toBeCloseTo(want.size, 0);
  expect(box.height).toBeCloseTo(want.size, 0);
}

describe("Portrait without scale()", () => {
  it("ProfilePortrait (size 240 at 30,14) places the chip, character and frame at final units", () => {
    const out = renderToStaticMarkup(<ProfilePortrait look={look} label="x" />);
    expect(out).not.toContain("scale(");
    // k = 240 / 64 = 3.75
    expectBox(attrsOf(out, chip), { x: 63.75, y: 47.75, size: 172.5 });
    expectBox(attrsOf(out, imageOf(look.character)), { x: 75, y: 74, size: 157.5 });
    expectBox(attrsOf(out, imageOf(look.frame)), { x: 30, y: 14, size: 240 });
  });

  it("TryOnScene (size 62 in its translate(170 6) group) places the chip, character and frame at final units", () => {
    const out = renderToStaticMarkup(<TryOnScene look={look} label="x" />);
    expect(out).not.toContain("scale(");
    expect(out).toContain('transform="translate(170 6)"');
    // The portrait is the markup from its translate(170 6) group on; the big
    // character picture earlier in the scene shares the same href.
    const portrait = out.slice(out.indexOf('transform="translate(170 6)"'));
    // k = 62 / 64 = 0.96875, local to the translate group
    expectBox(attrsOf(portrait, chip), { x: 8.71875, y: 8.71875, size: 44.5625 });
    expectBox(attrsOf(portrait, imageOf(look.character)), { x: 11.625, y: 15.5, size: 40.6875 });
    expectBox(attrsOf(portrait, imageOf(look.frame)), { x: 0, y: 0, size: 62 });
  });
});
