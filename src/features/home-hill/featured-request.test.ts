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

describe("featuredRequest edge cases", () => {
  it("treats a Request whose deadline is exactly now as closed", () => {
    const atNow = makeRequest({ id: "at-now", status: "live", drawEndsAt: NOW.toISOString() });
    const voting = makeRequest({
      id: "vote",
      status: "voting",
      voteEndsAt: "2026-12-02T12:00:00.000Z",
    });
    expect(featuredRequest([atNow, voting], NOW)?.id).toBe("vote");
  });

  it("returns null when the only voting Request has already closed", () => {
    const closed = makeRequest({
      id: "closed",
      status: "voting",
      voteEndsAt: "2026-12-01T11:00:00.000Z",
    });
    expect(featuredRequest([closed], NOW)).toBeNull();
  });
});

describe("formatPhaseClosesIn edge cases", () => {
  it("shows minutes alone and hours with minutes below a day", () => {
    expect(formatPhaseClosesIn("voting", "2026-12-01T12:30:00.000Z", NOW)).toBe(
      "Voting closes in 30m",
    );
    expect(formatPhaseClosesIn("drawing", "2026-12-01T14:05:00.000Z", NOW)).toBe(
      "Drawing closes in 2h 5m",
    );
  });

  it("says under a minute at the 60 second boundary, when past, and for an invalid date", () => {
    expect(formatPhaseClosesIn("drawing", "2026-12-01T12:01:00.000Z", NOW)).toBe(
      "Drawing closes in under a minute",
    );
    expect(formatPhaseClosesIn("voting", "2026-12-01T11:00:00.000Z", NOW)).toBe(
      "Voting closes in under a minute",
    );
    expect(formatPhaseClosesIn("voting", "not a date", NOW)).toBe(
      "Voting closes in under a minute",
    );
  });
});

describe("formatNoticePrizeLine edge cases", () => {
  it("lists each distinct non-blank cosmetic once", () => {
    const line = formatNoticePrizeLine({
      entryPoints: 20,
      topThree: ["Espresso Auger", " ", "Espresso Auger", "Gold Frame"],
    });
    expect(line).toBe(
      "Everyone who takes part earns 20 points. The top 3 win cosmetics including Espresso Auger, Gold Frame.",
    );
  });

  it("falls back to the generic line when every name is blank", () => {
    const line = formatNoticePrizeLine({ entryPoints: 5, topThree: ["  ", ""] });
    expect(line).toBe("Everyone who takes part earns 5 points. The top 3 win cosmetics.");
  });
});

describe("toHomeRequest edge cases", () => {
  it("returns null when no Request is open", () => {
    expect(toHomeRequest([makeRequest({ status: "pinned" })], NOW)).toBeNull();
  });

  it("shows the voting deadline and vote link for a voting-phase pick", () => {
    const vote = makeRequest({
      id: "v1",
      status: "voting",
      voteEndsAt: "2026-12-02T18:00:00.000Z",
      referenceImage: { url: "https://example.com/ref.png", alt: "Reference" },
    });
    const home = toHomeRequest([vote], NOW);
    expect(home).toMatchObject({
      id: "v1",
      phase: "voting",
      endsAt: "2026-12-02T18:00:00.000Z",
      requesterName: "Toaster Town",
      moreOpen: 0,
      referenceImage: { url: "https://example.com/ref.png", alt: "Reference" },
      voteHref: "/board/v1/vote",
    });
  });

  it("counts only open Requests in moreOpen and skips blank cosmetic ids", () => {
    const pick = makeRequest({
      id: "a",
      status: "live",
      drawEndsAt: "2026-12-02T12:00:00.000Z",
      prizes: {
        entryPoints: 10,
        places: [
          { place: 1, cosmeticId: "espresso-auger-bean", points: 1 },
          { place: 3, cosmeticId: "espresso-auger-bean", points: 1 },
        ],
      },
    });
    const otherOpen = makeRequest({ id: "b", status: "voting" });
    const expired = makeRequest({
      id: "c",
      status: "live",
      drawEndsAt: "2026-12-01T00:00:00.000Z",
    });
    const home = toHomeRequest([pick, otherOpen, expired], NOW);
    expect(home?.moreOpen).toBe(1);
    expect(home?.prizes.topThree).toEqual(["Espresso Auger Bean"]);
    expect(home?.referenceImage).toBeNull();
  });
});
