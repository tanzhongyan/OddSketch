import type { LobbyCard } from "@repo/shared/contract";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StackedVillage, Village } from "./village";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

function room(code: number): LobbyCard {
  return {
    code: `RM${code}`,
    name: `Room ${code}`,
    hostHandle: "Host",
    playerCount: 2,
    maxPlayers: 8,
    poolSize: 4,
    phase: "lobby",
  };
}

function rooms(n: number): LobbyCard[] {
  return Array.from({ length: n }, (_, i) => room(i));
}

/** Room links (`/rooms/CODE`) and the "more" link (`/rooms`), in document order. */
function links(html: string): string[] {
  return [...html.matchAll(/href="(\/rooms(?:\/[A-Z0-9]+)?)"/g)].map((m) => m[1] ?? "");
}

const renderers = { Village, StackedVillage } as const;

describe.each(Object.entries(renderers))("%s home cap", (_name, Component) => {
  it.each([
    [8, 8, 0],
    [9, 8, 1],
    [20, 8, 12],
  ])("with %i live rooms shows %i houses and +%i more", (live, shown, more) => {
    const html = renderToStaticMarkup(createElement(Component, { rooms: rooms(live) }));
    const hrefs = links(html);
    const roomLinks = hrefs.filter((h) => h.startsWith("/rooms/"));
    expect(new Set(roomLinks).size).toBe(shown);
    if (more === 0) {
      expect(html).not.toContain("more rooms");
      expect(hrefs).not.toContain("/rooms");
    } else {
      const label = more === 1 ? "+1 more room" : `+${more} more rooms`;
      expect(html).toContain(`>${label}</a>`);
      if (more === 1) expect(html).not.toContain("more rooms");
      expect(hrefs.filter((h) => h === "/rooms")).toHaveLength(1);
    }
  });

  it("puts the more-rooms link after the last house in tab order", () => {
    const html = renderToStaticMarkup(createElement(Component, { rooms: rooms(9) }));
    const hrefs = links(html);
    expect(hrefs.at(-1)).toBe("/rooms");
    expect(hrefs.slice(0, -1).every((h) => h.startsWith("/rooms/"))).toBe(true);
  });

  it("makes the more-rooms link at least 44px tall", () => {
    const html = renderToStaticMarkup(createElement(Component, { rooms: rooms(9) }));
    const tag = html.match(/<a[^>]*href="\/rooms"[^>]*>/)?.[0] ?? "";
    expect(tag).toContain("min-h-11");
  });
});
