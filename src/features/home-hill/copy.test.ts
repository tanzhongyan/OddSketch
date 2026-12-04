import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeModes } from "./components/home-modes";
import { BANNED_WORDS, dailyCopy, dailyStage, HOME_COPY, roomsLine } from "./copy";
import { DEMO_DAILY, DEMO_REQUEST, DEMO_ROOMS, DEMO_VOTING_REQUEST, FRESH_DAILY } from "./demo";
import { homeRoomCap } from "./room-cap";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("~/shared/config/env", () => ({
  env: { NODE_ENV: "test" },
  isEnvTrue: (value: unknown) => value === true || value === "true",
}));

const text = (html: string) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

const drawingHtml = () =>
  renderToStaticMarkup(
    createElement(HomeModes, {
      daily: DEMO_DAILY,
      rooms: DEMO_ROOMS,
      request: DEMO_REQUEST,
      supportHref: "/sponsor",
    }),
  );
const votingHtml = () =>
  renderToStaticMarkup(
    createElement(HomeModes, {
      daily: DEMO_DAILY,
      rooms: DEMO_ROOMS,
      request: DEMO_VOTING_REQUEST,
      supportHref: "/sponsor",
    }),
  );
const emptyHtml = () =>
  renderToStaticMarkup(
    createElement(HomeModes, {
      daily: FRESH_DAILY,
      rooms: [],
      request: null,
      supportHref: "/sponsor",
    }),
  );

describe("home copy", () => {
  it("never uses the banned words across drawing, voting and empty board states (S58)", () => {
    expect(text(drawingHtml())).not.toMatch(BANNED_WORDS);
    expect(text(votingHtml())).not.toMatch(BANNED_WORDS);
    expect(text(emptyHtml())).not.toMatch(BANNED_WORDS);
    expect(JSON.stringify(HOME_COPY)).not.toMatch(BANNED_WORDS);
  });

  it("invites players to scribble in the intro", () => {
    expect(HOME_COPY.intro).toBe("Three ways to play. Drag on the paper or the grass to scribble.");
  });

  it("matches the banned words as whole words only", () => {
    expect("ad".match(BANNED_WORDS)).not.toBeNull();
    expect("a sponsor".match(BANNED_WORDS)).not.toBeNull();
    expect("Doodle Requests, already loaded".match(BANNED_WORDS)).toBeNull();
  });

  it("names the Daily button after today's progress", () => {
    expect(dailyStage(FRESH_DAILY)).toBe("fresh");
    expect(dailyCopy(FRESH_DAILY).action).toBe("Start today's dig");
    expect(dailyCopy({ results: [1, 3], depthM: 19, layer: "Wormy Soil" })).toEqual({
      status: "Round 3 of 7",
      action: "Continue round 3",
    });
    const done = { results: [1, 2, 3, null, 5, 6, 4], depthM: 200, layer: "Gold Vein" };
    expect(dailyStage(done)).toBe("done");
    expect(dailyCopy(done).action).toBe("See today's dig");
  });

  it("counts live rooms and players", () => {
    expect(roomsLine(DEMO_ROOMS)).toEqual({ lead: "9 rooms live", rest: "38 players" });
    expect(roomsLine(DEMO_ROOMS.slice(0, 1))).toEqual({
      lead: "1 room live",
      rest: "5 players",
    });
    expect(roomsLine([])).toEqual({ lead: "No rooms live yet", rest: null });
  });
});

describe("home hill", () => {
  it("renders NoticeBoard in drawing phase with reference picture, prize line, Draw it, See all Requests and home-billboard", () => {
    const html = drawingHtml();
    const hrefs = new Set([...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]));
    expect(hrefs).toContain("/daily");
    expect(hrefs).toContain("/board");
    expect(hrefs).toContain(DEMO_REQUEST.drawHref);
    expect(hrefs).toContain("/rooms");
    const { shown, more } = homeRoomCap(DEMO_ROOMS);
    for (const room of shown) {
      if (room.playerCount >= room.maxPlayers) {
        expect(hrefs).not.toContain(`/rooms/${room.code}`);
      } else {
        expect(hrefs).toContain(`/rooms/${room.code}`);
      }
    }
    for (const room of DEMO_ROOMS.filter((r) => !shown.includes(r))) {
      expect(hrefs).not.toContain(`/rooms/${room.code}`);
    }
    expect(html).toContain(`>+${more} more ${more === 1 ? "room" : "rooms"}</a>`);
    for (const path of ["/privacy", "/terms", "/refund"]) expect(hrefs).toContain(path);
    expect(html).toContain(`alt="${DEMO_REQUEST.referenceImage?.alt}"`);
    expect(html).toContain("Everyone who takes part earns 50 points.");
    expect(html).toContain("Drawing closes in");
    expect(html).toContain("See all Requests");
    expect(html).not.toContain('data-board-slot="home-billboard"');
    expect(html).toContain('data-bottom-reserved=""');
    expect(html).not.toContain("Up on the board");
    expect(html).not.toContain("Looks only, never score.");
  });

  it("renders Vote on drawings as the primary action when Featured_Request is in voting phase", () => {
    const html = votingHtml();
    expect(html).toContain(`href="${DEMO_VOTING_REQUEST.voteHref}"`);
    expect(html).toContain("Vote on drawings");
    expect(html).toContain("Voting closes in");
    expect(html).toContain("See all Requests");
  });

  it("shows the empty plot, empty board prompt and fresh dig with no live data", () => {
    const html = emptyHtml();
    expect(html).toContain("No rooms live yet");
    expect(html).not.toContain("For sale");
    expect(html).not.toContain("Empty plot");
    expect(html).toContain("Start today&#x27;s dig");
    expect(html).toContain(HOME_COPY.draw.emptyBoard);
    expect(html).not.toContain("Reference picture");
  });
});
