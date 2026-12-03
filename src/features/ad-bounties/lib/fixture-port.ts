import { makeFakeDrawing } from "~/features/canvas-engine";
import type {
  AdsListOutput,
  DoodleRequest,
  Duel,
  DuelAd,
  PinnedDrawing,
  ReportedAd,
} from "../types";
import { pairKey } from "./pairing";
import { PortError, type RequestsPort } from "./requests-port";

function fakeStrokes(seed: number): PinnedDrawing["strokes"] {
  return makeFakeDrawing(seed).map((stroke) => ({
    color: stroke.color,
    size: stroke.size,
    points: stroke.points.map(([x, y, t]) => [x, y, t] as [number, number, number]),
  }));
}

const FIXTURE_LIVE_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001";
const FIXTURE_VOTING_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002";
const FIXTURE_PINNED_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0003";
const FIXTURE_NO_PIC_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0004";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Fictional requesters only (decision S18). Dates are relative to `now`, so countdowns look live. */
function fixtureRequests(now: Date): DoodleRequest[] {
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
  return [
    {
      id: FIXTURE_LIVE_ID,
      description: "Draw a ghost enjoying a very large cup of cocoa.",
      referenceImage: {
        url: "/requests/cocoa-ghost.webp",
        alt: "A smiling crayon ghost peeking out of a giant steaming cup of cocoa.",
      },
      requesterName: "Grave Grounds Coffee",
      requesterLink: "https://example.com/grave-grounds",
      prizes: {
        entryPoints: 50,
        places: [
          { place: 1, cosmeticId: "espresso-auger", points: 300 },
          { place: 2, cosmeticId: "espresso-auger", points: 150 },
          { place: 3, cosmeticId: "espresso-auger", points: null },
        ],
      },
      status: "live",
      drawEndsAt: at(18 * HOUR),
      voteEndsAt: at(3 * DAY),
      slots: 5,
    },
    {
      id: FIXTURE_VOTING_ID,
      description: "A haunted loaf of bread, mid-escape.",
      referenceImage: {
        url: "/requests/haunted-loaf.webp",
        alt: "A wide-eyed loaf of bread running away on tiny legs with ghostly wisps.",
      },
      requesterName: "Bonebreak Bikes",
      requesterLink: "https://example.com/bonebreak-bikes",
      prizes: {
        entryPoints: 50,
        places: [
          { place: 1, cosmeticId: "spoke-pick", points: 250 },
          { place: 2, cosmeticId: "spoke-pick", points: 100 },
          { place: 3, cosmeticId: "spoke-pick", points: null },
        ],
      },
      status: "voting",
      drawEndsAt: at(-DAY),
      voteEndsAt: at(DAY + 3 * HOUR),
      slots: 4,
    },
    {
      id: FIXTURE_NO_PIC_ID,
      description: "A sneaky sock escaping from a bubbling washing machine.",
      referenceImage: null,
      requesterName: "Mothball Laundromat",
      requesterLink: null,
      prizes: {
        entryPoints: 50,
        places: [
          { place: 1, cosmeticId: "suds-scoop", points: 200 },
          { place: 2, cosmeticId: "suds-scoop", points: null },
          { place: 3, cosmeticId: "suds-scoop", points: null },
        ],
      },
      status: "live",
      drawEndsAt: at(2 * DAY + 6 * HOUR),
      voteEndsAt: at(4 * DAY + 6 * HOUR),
      slots: 4,
    },
    {
      id: FIXTURE_PINNED_ID,
      description: "A grumpy bubble-gum monster blowing a giant pink bubble.",
      referenceImage: {
        url: "/requests/gloomy-gum.webp",
        alt: "A grumpy purple monster blowing a huge shiny pink bubble-gum bubble.",
      },
      requesterName: "Mothball Laundromat",
      requesterLink: "https://example.com/mothball-laundromat",
      prizes: {
        entryPoints: 50,
        places: [
          { place: 1, cosmeticId: "suds-scoop", points: 300 },
          { place: 2, cosmeticId: "suds-scoop", points: 150 },
          { place: 3, cosmeticId: "suds-scoop", points: null },
        ],
      },
      status: "pinned",
      drawEndsAt: at(-5 * DAY),
      voteEndsAt: at(-2 * DAY),
      slots: 4,
    },
  ];
}

const HANDLES = [
  ["Mossy Ghost", "blobby"],
  ["Unknown ghost", "blobby"],
  ["Sleepy Pumpkin", "jack-o-lil"],
  ["Tiny Bat", "mewsper"],
] as const;

const PINNED_IDS = [
  "0b6f1c1e-3c7e-4f0a-9d53-3a3a3a3a0001",
  "0b6f1c1e-3c7e-4f0a-9d53-3a3a3a3a0002",
  "0b6f1c1e-3c7e-4f0a-9d53-3a3a3a3a0003",
  "0b6f1c1e-3c7e-4f0a-9d53-3a3a3a3a0004",
] as const;

function pinnedDrawings(request: DoodleRequest): PinnedDrawing[] {
  return HANDLES.map(([artistHandle, artistCharacter], i) => ({
    id: PINNED_IDS[i] ?? `0b6f1c1e-3c7e-4f0a-9d53-3a3a3a3a000${i + 1}`,
    campaignId: request.id,
    rank: i + 1,
    place: i < 3 ? i + 1 : null,
    strokes: fakeStrokes(100 + i),
    requesterName: request.requesterName,
    requesterLink: request.requesterLink,
    artistHandle,
    artistCharacter,
    frame: ["washi-tape", "crust-frame", "sticker-sheet", "doodle-box"][i % 4] ?? null,
  }));
}

/** Six approved drawings yield 15 distinct pairs, matching the seed pool. */
const DUEL_POOL: DuelAd[] = [0, 1, 2, 3, 4, 5].map((i) => ({
  adId: `0b6f1c1e-3c7e-4f0a-9d53-2a2a2a2a000${i + 1}`,
  strokes: fakeStrokes(200 + i),
  frame: i % 2 === 0 ? "washi-tape" : "crust-frame",
}));

const REVIEW_SEED: ReportedAd[] = [
  { adId: "fixture-report-1", reports: 5, state: "hidden", strokes: makeFakeDrawing(301) },
  { adId: "fixture-report-2", reports: 3, state: "pending", strokes: makeFakeDrawing(302) },
  { adId: "fixture-report-3", reports: 0, state: "pending", strokes: makeFakeDrawing(303) },
];

/** In-memory stand-in for the `ads`, `votes` and `admin` routes, with the server's error codes. */
export function createFixtureRequestsPort(
  now: () => Date = () => new Date(),
  delayMs = 120,
): RequestsPort {
  const wait = () => new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  const entered = new Set<string>();
  const voted = new Set<string>();
  const reviews = new Map(REVIEW_SEED.map((ad) => [ad.adId, { ...ad }]));

  const find = (campaignId: string) =>
    fixtureRequests(now()).find((r) => r.id === campaignId) ?? null;

  const review = (adId: string) => {
    const ad = reviews.get(adId);
    if (!ad) throw new PortError("NOT_FOUND", "That drawing is gone");
    return ad;
  };

  const decide = (adId: string, state: ReportedAd["state"]) => {
    const ad = review(adId);
    if (ad.state !== "pending") throw new PortError("CONFLICT", "Already reviewed");
    ad.state = state;
  };

  return {
    async billboard({ campaignId }): Promise<AdsListOutput> {
      await wait();
      const all = fixtureRequests(now());
      if (campaignId === undefined) {
        const requests = all.filter((r) => r.status === "live" || r.status === "voting");
        const pinned = all.filter((r) => r.status === "pinned").flatMap(pinnedDrawings);
        return { requests, pinned };
      }
      const request = all.find((r) => r.id === campaignId);
      if (!request) throw new PortError("NOT_FOUND", "That Request does not exist");
      return {
        requests: [request],
        pinned: request.status === "pinned" ? pinnedDrawings(request) : [],
      };
    },

    async submit({ campaignId, strokes }) {
      await wait();
      const request = find(campaignId);
      if (!request) throw new PortError("NOT_FOUND", "That Request does not exist");
      if (request.status !== "live") {
        throw new PortError(
          "CONFLICT",
          "This Request is not accepting drawings",
          "request_not_open",
        );
      }
      if (strokes.length === 0) throw new PortError("BAD_REQUEST", "Draw something first");
      if (entered.has(campaignId)) {
        throw new PortError("CONFLICT", "You already drew this Request");
      }
      entered.add(campaignId);
      return {
        adId: `0b6f1c1e-3c7e-4f0a-9d53-4a4a4a4a000${entered.size}`,
        moderationState: "pending",
      };
    },

    async duel({ campaignId, skip }): Promise<Duel> {
      await wait();
      const request = find(campaignId);
      if (!request) throw new PortError("NOT_FOUND", "That Request does not exist");
      if (request.status !== "voting") {
        throw new PortError("CONFLICT", "Voting is not open yet", "request_not_open");
      }
      const pairs: [DuelAd, DuelAd][] = [];
      for (const [i, a] of DUEL_POOL.entries()) {
        for (const b of DUEL_POOL.slice(i + 1)) pairs.push([a, b]);
      }
      const open = pairs.filter(([a, b]) => !voted.has(pairKey(a.adId, b.adId)));
      const fresh = open.filter(([a, b]) => !skip.includes(pairKey(a.adId, b.adId)));
      const next = fresh[0] ?? open[0];
      if (!next) return { done: true };
      return {
        done: false,
        campaignId: request.id,
        left: next[0],
        right: next[1],
        description: request.description,
        referenceImage: request.referenceImage,
        requesterName: request.requesterName,
      };
    },

    async cast({ campaignId, winnerId, loserId }) {
      await wait();
      const request = find(campaignId);
      if (!request) throw new PortError("NOT_FOUND", "That Request does not exist");
      if (request.status !== "voting") {
        throw new PortError("CONFLICT", "Voting is not open yet", "request_not_open");
      }
      const key = pairKey(winnerId, loserId);
      if (voted.has(key)) throw new PortError("CONFLICT", "You already voted on that pair");
      voted.add(key);
      return { ok: true };
    },

    async viewAd() {
      return { counted: true };
    },

    async report({ adId }) {
      await wait();
      if (!DUEL_POOL.some((ad) => ad.adId === adId)) {
        throw new PortError("NOT_FOUND", "That drawing is gone");
      }
      return { ok: true };
    },

    async reviewReports() {
      await wait();
      return [...reviews.values()].sort((a, b) => b.reports - a.reports);
    },

    async approve({ adId }) {
      await wait();
      decide(adId, "approved");
      return { ok: true };
    },

    async reject({ adId }) {
      await wait();
      decide(adId, "rejected");
      return { ok: true };
    },

    async hide({ adId }) {
      await wait();
      review(adId).state = "hidden";
      return { ok: true };
    },
  };
}
