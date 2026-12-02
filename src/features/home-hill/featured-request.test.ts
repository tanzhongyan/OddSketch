import { describe, expect, it } from "vitest";
import type { DoodleRequest } from "~/features/ad-bounties";
import { BANNED_WORDS } from "./copy";
import {
  featuredRequest,
  formatNoticePrizeLine,
  formatPhaseClosesIn,
  toHomeRequest,
} from "./featured-request";

const NOW = new Date("2026-12-01T12:00:00.000Z");

function makeRequest(overrides: Partial<DoodleRequest>): DoodleRequest {
  return {
    id: "req-1",
    description: "A cheerful toaster running a marathon.",
    referenceImage: null,
    requesterName: "Toaster Town",
    requesterLink: null,
    prizes: {
      entryPoints: 50,
      places: [
        { place: 1, cosmeticId: "espresso-auger", points: 250 },
        { place: 2, cosmeticId: "espresso-auger", points: 100 },
        { place: 3, cosmeticId: "espresso-auger", points: null },
      ],
    },
    status: "live",
    drawEndsAt: "2026-12-04T18:00:00.000Z",
    voteEndsAt: "2026-12-06T18:00:00.000Z",
    slots: 4,
    ...overrides,
  };
}

describe("featuredRequest", () => {
  it("picks the drawing-phase Request that closes first over any voting-phase Request", () => {
    const votingSoon = makeRequest({
      id: "vote-1",
      status: "voting",
      drawEndsAt: "2026-12-01T00:00:00.000Z",
      voteEndsAt: "2026-12-01T15:00:00.000Z",
    });
    const drawingLater = makeRequest({
      id: "draw-2",
      status: "live",
      drawEndsAt: "2026-12-05T12:00:00.000Z",
    });
    const drawingSooner = makeRequest({
      id: "draw-1",
      status: "live",
      drawEndsAt: "2026-12-03T12:00:00.000Z",
    });

    expect(featuredRequest([votingSoon, drawingLater, drawingSooner], NOW)?.id).toBe("draw-1");
  });

  it("falls back to the voting-phase Request that closes first when none are in drawing", () => {
    const pinned = makeRequest({ id: "pinned-1", status: "pinned" });
    const voteLate = makeRequest({
      id: "vote-2",
      status: "voting",
      voteEndsAt: "2026-12-03T12:00:00.000Z",
    });
    const voteEarly = makeRequest({
      id: "vote-1",
      status: "voting",
      voteEndsAt: "2026-12-02T06:00:00.000Z",
    });

    expect(featuredRequest([pinned, voteLate, voteEarly], NOW)?.id).toBe("vote-1");
  });

  it("breaks deadline ties by id", () => {
    const b = makeRequest({ id: "req-b", drawEndsAt: "2026-12-03T12:00:00.000Z" });
    const a = makeRequest({ id: "req-a", drawEndsAt: "2026-12-03T12:00:00.000Z" });
    expect(featuredRequest([b, a], NOW)?.id).toBe("req-a");
  });

  it("returns null when no open drawing or voting Request remains", () => {
    const expired = makeRequest({
      id: "old",
      status: "live",
      drawEndsAt: "2026-12-01T11:59:00.000Z",
    });
    const pinned = makeRequest({ id: "pin", status: "pinned" });
    expect(featuredRequest([expired, pinned], NOW)).toBeNull();
    expect(featuredRequest([], NOW)).toBeNull();
  });
});

describe("formatting helpers", () => {
  it("formats closing time for drawing and voting phases without banned words", () => {
    const drawLine = formatPhaseClosesIn("drawing", "2026-12-04T18:00:00.000Z", NOW);
    const voteLine = formatPhaseClosesIn("voting", "2026-12-02T14:00:00.000Z", NOW);
    expect(drawLine).toBe("Drawing closes in 3d 6h");
    expect(voteLine).toBe("Voting closes in 1d 2h");
    expect(drawLine).not.toMatch(BANNED_WORDS);
    expect(voteLine).not.toMatch(BANNED_WORDS);
  });

  it("formats the prize line with entry points and top 3 cosmetics without banned words", () => {
    const one = formatNoticePrizeLine({ entryPoints: 50, topThree: ["Espresso Auger"] });
    const empty = formatNoticePrizeLine({ entryPoints: 50, topThree: [] });
    expect(one).toBe(
      "Everyone who takes part earns 50 points. The top 3 win the Espresso Auger cosmetic.",
    );
    expect(empty).toBe("Everyone who takes part earns 50 points. The top 3 win cosmetics.");
    expect(one).not.toMatch(BANNED_WORDS);
    expect(empty).not.toMatch(BANNED_WORDS);
  });

  it("maps DoodleRequest[] to HomeRequest with draw/vote routes and moreOpen count", () => {
    const req1 = makeRequest({ id: "r1", status: "live", drawEndsAt: "2026-12-04T18:00:00.000Z" });
    const req2 = makeRequest({
      id: "r2",
      status: "voting",
      voteEndsAt: "2026-12-02T18:00:00.000Z",
    });
    const home = toHomeRequest([req1, req2], NOW);
    expect(home).toMatchObject({
      id: "r1",
      phase: "drawing",
      moreOpen: 1,
      drawHref: "/board/r1/draw",
      voteHref: "/board/r1/vote",
      prizes: { entryPoints: 50, topThree: ["Espresso Auger"] },
    });
  });
});
