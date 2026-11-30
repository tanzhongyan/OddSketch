import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeModes } from "./components/home-modes";
import { BANNED_WORDS, dailyLine, HOME_COPY } from "./copy";

const text = (html: string) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("home copy", () => {
  it("never uses the banned words (S58)", () => {
    const html = renderToStaticMarkup(
      createElement(HomeModes, {
        siteName: "OddSketch",
        tagline: "Doodle, dig, share.",
        streak: 4,
      }),
    );
    expect(text(html)).not.toMatch(BANNED_WORDS);
    for (const copy of Object.values(HOME_COPY)) {
      expect(`${copy.title} ${copy.line} ${copy.action}`).not.toMatch(BANNED_WORDS);
    }
    expect(dailyLine(null)).not.toMatch(BANNED_WORDS);
  });

  it("matches the banned words as whole words only", () => {
    expect("ad".match(BANNED_WORDS)).not.toBeNull();
    expect("a sponsor".match(BANNED_WORDS)).not.toBeNull();
    expect("Doodle Requests, already loaded".match(BANNED_WORDS)).toBeNull();
  });

  it("shows the streak or the ready line", () => {
    expect(dailyLine(4)).toContain("4-day streak");
    expect(dailyLine(0)).toContain("Today's run is ready");
    expect(dailyLine(undefined)).toContain("Today's run is ready");
  });

  it("links the landmarks and cards in the order Daily, Rooms, Requests", () => {
    const html = renderToStaticMarkup(
      createElement(HomeModes, { siteName: "OddSketch", tagline: "t" }),
    );
    const hrefs = [...html.matchAll(/href="(\/[a-z]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(["/daily", "/daily", "/rooms", "/rooms", "/board", "/board"]);
    expect(html.match(/<svg[^>]*aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
