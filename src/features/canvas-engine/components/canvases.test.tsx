import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DrawingController } from "../hooks/use-drawing-canvas";
import { makeFakeDrawing } from "../testing/fake-drawing";
import { DrawingCanvas } from "./drawing-canvas";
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

describe("pen effect layer", () => {
  it("adds no second canvas without a pen", () => {
    const html = renderToStaticMarkup(<StaticCanvas strokes={makeFakeDrawing(1)} />);
    expect(html.match(/<canvas/g)).toHaveLength(1);
  });

  it("puts a pointer-transparent effect canvas over the base canvas", () => {
    const html = renderToStaticMarkup(<StaticCanvas strokes={makeFakeDrawing(1)} pen="crumbs" />);
    expect(html.match(/<canvas/g)).toHaveLength(2);
    expect(html).toContain("pointer-events-none");
    const [base, overlay] = html.split("<canvas").slice(1);
    expect(base).toContain("touch-action:none");
    expect(overlay).not.toContain("touch-action");
    expect(overlay).toContain('aria-hidden="true"');
  });

  it("passes the pen through a replay", () => {
    const html = renderToStaticMarkup(
      <ReplayCanvas strokes={makeFakeDrawing(1)} pen="confetti-pop" />,
    );
    expect(html.match(/<canvas/g)).toHaveLength(2);
  });
});

describe("DrawingCanvas pen layer", () => {
  it("keeps the base canvas taking pointer input and the effect layer out of it", () => {
    const controller = {
      canvasProps: { style: { touchAction: "none" } },
      disabled: false,
      strokes: makeFakeDrawing(2),
    } as unknown as DrawingController;
    const html = renderToStaticMarkup(<DrawingCanvas controller={controller} pen="glow-snail" />);
    expect(html.match(/<canvas/g)).toHaveLength(2);
    const [base, overlay] = html.split("<canvas").slice(1);
    expect(base).toContain("cursor-crosshair");
    expect(base).not.toContain("pointer-events-none");
    expect(overlay).toContain("pointer-events-none");
  });
});
