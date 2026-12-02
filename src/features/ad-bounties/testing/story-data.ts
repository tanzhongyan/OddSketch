import { makeFakeDrawing } from "~/features/canvas-engine";
import type { DoodleRequest, Duel, DuelAd, PinnedDrawing, ReportedAd } from "../types";

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.UTC(2026, 10, 1, 12) + hours * HOUR).toISOString();

export function fixtureStrokes(seed: number): PinnedDrawing["strokes"] {
  return makeFakeDrawing(seed).map((stroke) => ({
    color: stroke.color,
    size: stroke.size,
    points: stroke.points.map(([x, y, t]) => [x, y, t] as [number, number, number]),
  }));
}

const STORY_IDS: Record<DoodleRequest["status"], string> = {
  live: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001",
  voting: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002",
  pinned: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0003",
};

/** A Request in the given phase, for stories and component tests. */
export function fixtureRequest(
  status: DoodleRequest["status"],
  overrides: Partial<DoodleRequest> = {},
): DoodleRequest {
  return {
    id: STORY_IDS[status],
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
    status,
    drawEndsAt: at(52),
    voteEndsAt: at(96),
    slots: 5,
    ...overrides,
  };
}

/** A pinned drawing at the given rank. */
export function fixturePinned(rank: number, overrides: Partial<PinnedDrawing> = {}): PinnedDrawing {
  return {
    id: `0b6f1c1e-3c7e-4f0a-9d53-3a3a3a3a000${rank}`,
    campaignId: STORY_IDS.pinned,
    rank,
    place: rank <= 3 ? rank : null,
    strokes: fixtureStrokes(rank),
    requesterName: "Grave Grounds Coffee",
    requesterLink: "https://example.com/grave-grounds",
    artistHandle:
      ["Mossy Ghost", "Sleepy Pumpkin", "Tiny Bat", "Cheeky Skull"][rank % 4] ?? "Ghost",
    artistCharacter: ["blobby", "jack-o-lil", "mewsper", "toast-ghost"][rank % 4] ?? "blobby",
    ...overrides,
  };
}

export function fixtureDuelAd(seed: number): DuelAd {
  return {
    adId: `0b6f1c1e-3c7e-4f0a-9d53-2a2a2a2a000${seed}`,
    strokes: fixtureStrokes(40 + seed),
  };
}

export function fixtureDuel(
  overrides: Partial<Extract<Duel, { done: false }>> = {},
): Extract<Duel, { done: false }> {
  return {
    done: false,
    campaignId: STORY_IDS.voting,
    left: fixtureDuelAd(1),
    right: fixtureDuelAd(2),
    description: "A haunted loaf of bread, mid-escape.",
    referenceImage: {
      url: "/requests/haunted-loaf.webp",
      alt: "A wide-eyed loaf of bread running away on tiny legs with ghostly wisps.",
    },
    requesterName: "Bonebreak Bikes",
    ...overrides,
  };
}

export function fixtureReported(state: ReportedAd["state"], reports: number, seed = 1): ReportedAd {
  return { adId: `report-${seed}`, reports, state, strokes: makeFakeDrawing(60 + seed) };
}
