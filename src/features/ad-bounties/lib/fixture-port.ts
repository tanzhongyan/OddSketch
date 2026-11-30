import { makeFakeDrawing } from "~/features/canvas-engine";
import type {
  BillboardAd,
  BillboardCampaign,
  BillboardResult,
  Duel,
  DuelAd,
  ReportedAd,
} from "../types";
import { pairKey } from "./pairing";
import { PortError, type RequestsPort } from "./requests-port";

const FIXTURE_LIVE_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001";
const FIXTURE_VOTING_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002";
const FIXTURE_PINNED_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0003";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Fictional requesters only (decision S18). Dates are relative to `now`, so countdowns look live. */
function fixtureCampaigns(now: Date): BillboardCampaign[] {
  const at = (ms: number) => new Date(now.getTime() + ms);
  return [
    {
      id: FIXTURE_LIVE_ID,
      brand: "Pumpkin Peak Cafe",
      brief: "Draw a ghost enjoying a very large cup of cocoa.",
      link: "https://example.com/pumpkin-peak",
      prize: "Cocoa Ghost pen",
      status: "live",
      endsAt: at(2 * DAY + 4 * HOUR),
      votingEndsAt: at(4 * DAY),
      slots: 5,
    },
    {
      id: FIXTURE_VOTING_ID,
      brand: "Moonlit Bakery",
      brief: "A haunted loaf of bread, mid-escape.",
      link: "https://example.com/moonlit-bakery",
      prize: "Crusty Crown frame",
      status: "voting",
      endsAt: at(-DAY),
      votingEndsAt: at(DAY + 3 * HOUR),
      slots: 4,
    },
    {
      id: FIXTURE_PINNED_ID,
      brand: "Lantern Lane Books",
      brief: "A skeleton reading a very long book.",
      link: "https://example.com/lantern-lane",
      prize: "Bookworm tool skin",
      status: "pinned",
      endsAt: at(-5 * DAY),
      votingEndsAt: at(-2 * DAY),
      slots: 4,
    },
  ];
}

const HANDLES = [
  ["Mossy Ghost", "ghost"],
  ["Unknown ghost", "ghost"],
  ["Sleepy Pumpkin", "pumpkin"],
  ["Tiny Bat", "bat"],
] as const;

function pinnedAds(campaign: BillboardCampaign): BillboardAd[] {
  return HANDLES.map(([artistHandle, artistCharacter], i) => ({
    id: `fixture-ad-${i + 1}`,
    campaignId: campaign.id,
    rank: i + 1,
    strokes: makeFakeDrawing(100 + i),
    brand: campaign.brand,
    link: campaign.link,
    prize: campaign.prize,
    artistHandle,
    artistCharacter,
  }));
}

const DUEL_POOL: DuelAd[] = [0, 1, 2, 3].map((i) => ({
  adId: `fixture-duel-${i + 1}`,
  strokes: makeFakeDrawing(200 + i),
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
    fixtureCampaigns(now()).find((c) => c.id === campaignId) ?? null;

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
    async billboard({ campaignId }): Promise<BillboardResult> {
      await wait();
      const all = fixtureCampaigns(now());
      if (campaignId === undefined) {
        const pinned = all.filter((c) => c.status === "pinned").flatMap(pinnedAds);
        return { campaigns: all, ads: pinned };
      }
      const campaign = all.find((c) => c.id === campaignId);
      if (!campaign) throw new PortError("NOT_FOUND", "That Request does not exist");
      return {
        campaigns: [campaign],
        ads: campaign.status === "pinned" ? pinnedAds(campaign) : [],
      };
    },

    async submit({ campaignId, strokes }) {
      await wait();
      const campaign = find(campaignId);
      if (!campaign) throw new PortError("NOT_FOUND", "That Request does not exist");
      if (campaign.status !== "live") {
        throw new PortError("FORBIDDEN", "This Request is not accepting drawings");
      }
      if (strokes.length === 0) throw new PortError("BAD_REQUEST", "Draw something first");
      if (entered.has(campaignId)) {
        throw new PortError("CONFLICT", "You already drew this Request");
      }
      entered.add(campaignId);
      return { adId: `fixture-entry-${entered.size}`, moderationState: "pending" };
    },

    async duel({ campaignId, skip }): Promise<Duel> {
      await wait();
      const campaign = find(campaignId);
      if (!campaign) throw new PortError("NOT_FOUND", "That Request does not exist");
      if (campaign.status !== "voting") throw new PortError("FORBIDDEN", "Voting is not open");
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
        left: next[0],
        right: next[1],
        brand: campaign.brand,
        brief: campaign.brief,
      };
    },

    async cast({ winnerId, loserId }) {
      await wait();
      const key = pairKey(winnerId, loserId);
      if (voted.has(key)) throw new PortError("CONFLICT", "You already voted on that pair");
      voted.add(key);
      return { ok: true };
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
