import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeModes } from "./components/home-modes";
import { layoutVillage } from "./components/village";
import { BANNED_WORDS, dailyCopy, dailyStage, HOME_COPY, roomsLine } from "./copy";
import { DEMO_DAILY, DEMO_REQUEST, DEMO_ROOMS, FRESH_DAILY } from "./demo";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("~/shared/config/env", () => ({ env: { NODE_ENV: "test" } }));

const text = (html: string) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

const demoHtml = () =>
  renderToStaticMarkup(
    createElement(HomeModes, { daily: DEMO_DAILY, rooms: DEMO_ROOMS, request: DEMO_REQUEST }),
  );
const emptyHtml = () =>
  renderToStaticMarkup(createElement(HomeModes, { daily: FRESH_DAILY, rooms: [], request: null }));

describe("home copy", () => {
  it("never uses the banned words (S58)", () => {
    expect(text(demoHtml())).not.toMatch(BANNED_WORDS);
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
    expect(roomsLine(DEMO_ROOMS)).toEqual({ lead: "9 rooms live", rest: "37 players" });
    expect(roomsLine(DEMO_ROOMS.slice(0, 1))).toEqual({
      lead: "1 room live",
      rest: "5 players",
    });
    expect(roomsLine([])).toEqual({ lead: "No rooms live yet", rest: null });
  });
});

describe("home hill", () => {
  it("links each place into its mode and every house to its room", () => {
    const html = demoHtml();
    const hrefs = new Set([...html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]));
    expect(hrefs).toContain("/daily");
    expect(hrefs).toContain("/board");
    expect(hrefs).toContain("/rooms");
    for (const room of DEMO_ROOMS) expect(hrefs).toContain(`/rooms/${room.code}`);
    for (const path of ["/privacy", "/terms", "/refund"]) expect(hrefs).toContain(path);
    expect(text(html)).toContain("Wheels of Doom 5 of 8 · Join");
    expect(text(html)).toContain("Broom Closet, 2/8 players. Join");
    expect(html).toContain("Continue round 3");
  });

  it("shows the empty plot and the fresh dig with no live data", () => {
    const html = emptyHtml();
    expect(html).toContain("No rooms live yet");
    expect(html).toContain("Build a room");
    expect(html).toContain("Start today&#x27;s dig");
    expect(html).not.toContain("Reference picture");
  });
});

describe("layoutVillage", () => {
  const rooms = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      code: `R${String(i).padStart(3, "0")}`,
      name: `Room ${i}`,
      players: (i * 5) % 8 || 1,
      maxPlayers: 8,
    }));

  it.each([1, 3, 6, 9, 12])("gives %i rooms the same layout every time", (n) => {
    expect(layoutVillage(rooms(n))).toEqual(layoutVillage(rooms(n)));
  });

  it("tags every house up to six rooms and the five busiest above that", () => {
    expect(layoutVillage(rooms(6)).filter((p) => p.tag).length).toBe(6);
    const nine = layoutVillage(rooms(9));
    const tagged = nine.filter((p) => p.tag);
    expect(tagged.length).toBe(5);
    const minTagged = Math.min(...tagged.map((p) => p.room.players));
    const maxUntagged = Math.max(...nine.filter((p) => !p.tag).map((p) => p.room.players));
    expect(minTagged).toBeGreaterThanOrEqual(maxUntagged);
  });

  it.each([2, 5, 6, 9, 12])("never overlaps two tags on one level for %i rooms", (n) => {
    const tags = layoutVillage(rooms(n)).flatMap((p) => (p.tag ? [p.tag] : []));
    for (const a of tags) {
      for (const b of tags) {
        if (a === b || a.top !== b.top) continue;
        expect(Math.abs(a.left - b.left)).toBeGreaterThanOrEqual(32);
      }
    }
  });
});
