import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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

  it("names the back link with backLabel and points it at backHref", () => {
    const links = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)];
    expect(links).toHaveLength(1);
    expect(links[0]?.[1]).toContain('href="/"');
    expect(links[0]?.[1]).not.toContain("aria-label");
    expect(textOf(links[0]?.[2] ?? "")).toBe("All modes");
  });
});
