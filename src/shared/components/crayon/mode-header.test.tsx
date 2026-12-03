import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "~/shared/components/ui/button";
import { ModeHeader } from "./mode-header";

const html = renderToStaticMarkup(
  <ModeHeader
    mode="daily"
    title="Daily Dig"
    line="Solo · new dig in 07:42:10"
    backHref="/"
    backLabel="All modes"
  />,
);

const textOf = (fragment: string) => fragment.replace(/<[^>]+>/g, "").trim();

describe("ModeHeader", () => {
  it("renders one heading that holds the title", () => {
    const headings = [...html.matchAll(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/g)];
    expect(headings).toHaveLength(1);
    expect(textOf(headings[0]?.[2] ?? "")).toBe("Daily Dig");
  });

  it("renders extra just before the back link", () => {
    const withExtra = renderToStaticMarkup(
      <ModeHeader
        mode="multiplayer"
        title="Ghost Rooms"
        line="Live room"
        backHref="/rooms"
        backLabel="Leave room"
        extra={<Button>Sound</Button>}
      />,
    );
    const extraAt = withExtra.indexOf("<button");
    expect(extraAt).toBeGreaterThan(-1);
    expect(extraAt).toBeLessThan(withExtra.indexOf("<a "));
  });

  it("renders no extra markup when extra is not passed", () => {
    expect(html).not.toContain("<button");
  });

  it("names the back link with backLabel and points it at backHref", () => {
    const links = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)];
    expect(links).toHaveLength(1);
    expect(links[0]?.[1]).toContain('href="/"');
    expect(links[0]?.[1]).not.toContain("aria-label");
    expect(textOf(links[0]?.[2] ?? "")).toBe("All modes");
  });
});
