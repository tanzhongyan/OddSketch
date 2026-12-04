import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HOME_COPY } from "../copy";
import { DEMO_DAILY, DEMO_REQUEST, makeDemoRooms } from "../demo";
import { HomeModes } from "./home-modes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

function render() {
  return renderToStaticMarkup(
    createElement(HomeModes, {
      daily: DEMO_DAILY,
      rooms: makeDemoRooms(2),
      request: DEMO_REQUEST,
    }),
  );
}

/** Every anchor in the markup as its href and its text with tags removed. */
function anchors(html: string): { href: string; text: string }[] {
  return [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1] ?? "",
    text: (m[2] ?? "").replace(/<[^>]*>/g, "").trim(),
  }));
}

const signs = [
  { title: HOME_COPY.daily.title, href: "/daily", line: HOME_COPY.daily.line },
  { title: HOME_COPY.multiplayer.title, href: "/rooms", line: HOME_COPY.multiplayer.line },
  { title: HOME_COPY.draw.title, href: "/board", line: HOME_COPY.draw.line },
] as const;

describe("home signs", () => {
  it.each(signs)("makes $title a link to $href named by its title only", ({ title, href }) => {
    const found = anchors(render()).filter((a) => a.text === title);
    expect(found).toEqual([{ href, text: title }]);
  });

  it.each(signs)("keeps the line of $title as plain text", ({ line }) => {
    expect(render()).toContain(line);
  });

  it("keeps the daily facts as plain text", () => {
    const html = render();
    for (const fact of HOME_COPY.daily.facts) expect(html).toContain(fact);
    for (const fact of HOME_COPY.draw.facts) expect(html).toContain(fact);
  });
});

describe("home hill row placement", () => {
  it("places the hill row after the buttons row, at the bottom of the page", () => {
    const html = render();
    const row = html.indexOf("data-hill-row");
    expect(row).toBeGreaterThan(-1);
    expect(row).toBeGreaterThan(html.lastIndexOf("See all Requests"));
  });

  it("grows the desktop land by the row height and reserves that height on the row", () => {
    const html = render();
    expect(html).toContain('viewBox="0 0 1440 697"');
    expect(html).toMatch(/data-hill-row=""[^>]*style="height:227px"/);
  });

  it("moves the sun and moon left of the Doodle Requests sign at 1180 px and up, and leaves the phone class alone", () => {
    const html = render();
    expect(html).toContain("min-[1180px]:left-[calc(61.3%+51px)]");
    expect(html).toContain("min-[1180px]:right-auto");
  });
});

describe("home legal links", () => {
  /** Class tokens of the legal nav under the Daily Dig button and of the wrapper of the bottom one. */
  function legalParts(html: string) {
    const navs = [...html.matchAll(/<nav\b[^>]*aria-label="Legal"[^>]*class="([^"]*)"/g)];
    const bottom = html.match(/<div class="([^"]*)"[^>]*><nav[^>]*aria-label="Legal"/);
    return {
      count: navs.length,
      dailyTokens: (navs[0]?.[1] ?? "").split(" "),
      bottomWrapperTokens: (bottom?.[1] ?? "").split(" "),
      bottomIndex: bottom?.index ?? -1,
    };
  }

  it("shows one legal nav below 1180 px, after the bottom billboard, and hides the Daily Dig copy there", () => {
    const html = render();
    const { count, dailyTokens, bottomWrapperTokens, bottomIndex } = legalParts(html);
    expect(count).toBe(2);
    expect(dailyTokens).toContain("max-[1179px]:hidden");
    expect(dailyTokens).toContain("min-[1180px]:invisible");
    expect(bottomWrapperTokens).toContain("flex");
    expect(bottomWrapperTokens).not.toContain("hidden");
    expect(bottomIndex).toBeGreaterThan(html.indexOf("data-bottom-reserved"));
  });

  it("keeps the Daily Dig copy present but invisible at 1180 px and up", () => {
    const { dailyTokens } = legalParts(render());
    expect(dailyTokens).toContain("min-[1180px]:invisible");
    expect(dailyTokens).not.toContain("hidden");
  });
});

describe("home billboards on the server", () => {
  it("mounts no billboard before the width is known, so no slot claims a view on the server", () => {
    const renderBillboard = vi.fn(
      (slot: "home-billboard" | "home-hill-2" | "home-hill-3", pinned: 0 | 1 | 2) =>
        createElement("i", { "data-probe": `${slot}-${pinned}` }),
    );
    const html = renderToStaticMarkup(
      createElement(HomeModes, {
        daily: DEMO_DAILY,
        rooms: makeDemoRooms(2),
        request: DEMO_REQUEST,
        renderBillboard,
      }),
    );
    expect(renderBillboard).not.toHaveBeenCalled();
    expect(html).not.toContain("data-probe");
  });
});

describe("home one hill", () => {
  const count = (html: string, attr: string) => html.split(attr).length - 1;

  /** The opening tag of the element carrying `attr`, so its class list can be checked. */
  const tagOf = (html: string, attr: string) =>
    html.match(new RegExp(`<[^>]*${attr}[^>]*>`))?.[0] ?? "";

  it("renders one grass layer below 1180 px and hides it from 1180 px up", () => {
    const html = render();
    expect(count(html, "data-grass-layer")).toBe(1);
    expect(tagOf(html, "data-grass-layer")).toContain("min-[1180px]:hidden");
  });

  it("renders two river bands below 1180 px and hides them from 1180 px up", () => {
    const html = render();
    expect(count(html, "data-river-band")).toBe(2);
    for (const band of html.match(/<[^>]*data-river-band[^>]*>/g) ?? []) {
      expect(band).toContain("min-[1180px]:hidden");
    }
  });
});
