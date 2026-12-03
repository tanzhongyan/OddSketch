import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FramedDrawing } from "./framed-drawing";

const html = (frame: string | null) =>
  renderToStaticMarkup(
    <FramedDrawing frame={frame}>
      <span data-drawing="yes">drawing</span>
    </FramedDrawing>,
  );

describe("FramedDrawing", () => {
  it("draws the frame art from the cosmetics folder, hidden from assistive tech", () => {
    const out = html("washi-tape");
    expect(out).toContain('src="/cosmetics/washi-tape.svg"');
    expect(out).toContain('aria-hidden="true"');
  });

  it("keeps the drawing inside a padded box so the frame never covers it", () => {
    const out = html("washi-tape");
    expect(out).toMatch(/data-frame-inset[^>]*/);
    expect(out).toContain('data-drawing="yes"');
  });

  it("pads each frame by its own measured inset, so a heavy frame keeps the drawing clear", () => {
    expect(html("keyhole-frame")).toContain("padding:41%");
    expect(html("washi-tape")).toContain("padding:24%");
  });

  it("shows the Doodle Box starter as a plain border with no frame art", () => {
    const out = html("doodle-box");
    expect(out).not.toContain("<img");
    expect(out).toContain('data-drawing="yes"');
  });

  it("falls back to Doodle Box for a missing or unknown frame id", () => {
    expect(html(null)).not.toContain("<img");
    expect(html("not-a-frame")).not.toContain("<img");
  });
});
