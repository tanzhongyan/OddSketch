import { describe, expect, it } from "vitest";
import { site } from "~/shared/config/site";
import { faqItems } from "./faq";
import { llmsFullText, llmsText } from "./llms";
import { seoRoutes } from "./routes";

const indexable = seoRoutes.filter((route) => route.index);
const hidden = seoRoutes.filter((route) => !route.index);
const urlOf = (path: string) => `${site.url}${path === "/" ? "" : path}`;

describe("llmsText", () => {
  const text = llmsText();

  it("starts with the site name as an H1 and a summary blockquote", () => {
    expect(text.startsWith(`# ${site.name}\n\n> `)).toBe(true);
  });

  it("links every indexable route and no hidden one", () => {
    for (const route of indexable) expect(text).toContain(`](${urlOf(route.path)})`);
    for (const route of hidden) expect(text).not.toContain(`](${urlOf(route.path)})`);
  });

  it("names the game modes and the price in plain words", () => {
    for (const word of ["Daily Dig", "Ghost Rooms", "Doodle Requests", "free"]) {
      expect(text).toContain(word);
    }
  });
});

describe("llmsFullText", () => {
  it("adds every FAQ answer to the summary", () => {
    const text = llmsFullText();
    expect(text.startsWith(llmsText())).toBe(true);
    for (const item of faqItems) {
      expect(text).toContain(item.question);
      expect(text).toContain(item.answer);
    }
  });
});
