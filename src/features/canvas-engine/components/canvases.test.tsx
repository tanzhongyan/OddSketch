import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "../testing/fake-drawing";
import { ReplayCanvas } from "./replay-canvas";
import { StaticCanvas } from "./static-canvas";

describe("StaticCanvas", () => {
  it("renders a hidden, pixelated 320 by 240 canvas", () => {
    const html = renderToStaticMarkup(<StaticCanvas strokes={makeFakeDrawing(1)} />);
    expect(html).toContain('width="320"');
    expect(html).toContain('height="240"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("image-rendering:pixelated");
    expect(html).toContain("touch-action:none");
  });

  it("renders blank paper for an empty list", () => {
    expect(renderToStaticMarkup(<StaticCanvas strokes={[]} />)).toContain("<canvas");
  });
});

describe("ReplayCanvas", () => {
  it("shows a Replay control unless it is switched off", () => {
    const strokes = makeFakeDrawing(1);
    expect(renderToStaticMarkup(<ReplayCanvas strokes={strokes} />)).toContain(">Replay<");
    expect(
      renderToStaticMarkup(<ReplayCanvas strokes={strokes} showControl={false} />),
    ).not.toContain(">Replay<");
  });
});
