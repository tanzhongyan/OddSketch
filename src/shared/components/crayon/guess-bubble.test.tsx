import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GuessBubble } from "./guess-bubble";

describe("GuessBubble reserve", () => {
  it("keeps its space while empty: invisible and aria-hidden, not display none", () => {
    const html = renderToStaticMarkup(<GuessBubble guess={null} reserve />);
    expect(html).toMatch(/<p[^>]*invisible/);
    expect(html).toMatch(/<p[^>]*aria-hidden="true"/);
    expect(html).not.toMatch(/<p[^>]*\shidden[\s>=]/);
    expect(html).not.toContain("Ghost says: <b");
  });

  it("reserves a typical guess width while empty, so the row never wraps when a guess appears", () => {
    const html = renderToStaticMarkup(<GuessBubble guess={null} reserve />);
    expect(html).toMatch(/<p[^>]*min-w-\[17rem\]/);
  });

  it("still shows the guess normally when reserved", () => {
    const html = renderToStaticMarkup(
      <GuessBubble guess={{ label: "pizza", confidence: 0.62 }} reserve />,
    );
    expect(html).toContain(">pizza</b>");
    expect(html).not.toMatch(/<p[^>]*invisible/);
    expect(html).not.toMatch(/<p[^>]*aria-hidden/);
  });

  it("stays hidden with no guess when not reserved (Ghost Rooms unchanged)", () => {
    const html = renderToStaticMarkup(<GuessBubble guess={null} />);
    expect(html).toMatch(/<p[^>]*\shidden[\s>=]/);
    expect(html).not.toMatch(/<p[^>]*invisible/);
  });
});
