import { makeFakeDrawing } from "~/features/canvas-engine";
import type { BillboardAd, BillboardCampaign, Duel, DuelAd, ReportedAd } from "../types";

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.UTC(2026, 10, 1, 12) + hours * HOUR);

/** A Request in the given phase, for stories and component tests. */
export function fixtureCampaign(
  status: BillboardCampaign["status"],
  overrides: Partial<BillboardCampaign> = {},
): BillboardCampaign {
  return {
    id: `request-${status}`,
    brand: "Pumpkin Peak Cafe",
    brief: "Draw a ghost enjoying a very large cup of cocoa.",
    link: "https://example.com/pumpkin-peak",
    prize: "Cocoa Ghost pen",
    status,
    endsAt: at(52),
    votingEndsAt: at(96),
    slots: 5,
    ...overrides,
  };
}

/** A pinned drawing at the given rank. */
export function fixtureAd(rank: number, overrides: Partial<BillboardAd> = {}): BillboardAd {
  return {
    id: `ad-${rank}`,
    campaignId: "request-pinned",
    rank,
    strokes: makeFakeDrawing(rank),
    brand: "Pumpkin Peak Cafe",
    link: "https://example.com/pumpkin-peak",
    prize: "Cocoa Ghost pen",
    artistHandle:
      ["Mossy Ghost", "Sleepy Pumpkin", "Tiny Bat", "Cheeky Skull"][rank % 4] ?? "Ghost",
    artistCharacter: ["ghost", "pumpkin", "bat", "skull"][rank % 4] ?? "ghost",
    ...overrides,
  };
}

export function fixtureDuelAd(seed: number): DuelAd {
  return { adId: `duel-${seed}`, strokes: makeFakeDrawing(40 + seed) };
}

export function fixtureDuel(): Extract<Duel, { done: false }> {
  return {
    done: false,
    left: fixtureDuelAd(1),
    right: fixtureDuelAd(2),
    brand: "Moonlit Bakery",
    brief: "A haunted loaf of bread, mid-escape.",
  };
}

export function fixtureReported(state: ReportedAd["state"], reports: number, seed = 1): ReportedAd {
  return { adId: `report-${seed}`, reports, state, strokes: makeFakeDrawing(60 + seed) };
}
