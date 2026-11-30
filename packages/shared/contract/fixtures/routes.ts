import type { z } from "zod";
import type { DoodleRequest, ReferenceImage } from "../api/requests";
import type { MatchResultBody, MatchResultResponse } from "../api/rooms";
import type { RouteOutput, RoutePath } from "../api/routes";
import type { drawingSchema } from "../drawing";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const CAMPAIGN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const AD_LEFT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const AD_RIGHT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

/** A short valid drawing: one diagonal stroke. */
export const fixtureDrawing: z.output<typeof drawingSchema> = [
  {
    color: 4,
    size: 5,
    points: [
      [20, 20, 0],
      [120, 90, 400],
      [220, 200, 900],
    ],
  },
];

const equipped = {
  tool: "wobble-spade",
  character: "blobby",
  pen: "plain-crayon",
  frame: "doodle-box",
} as const;

export const fixtureReferenceImage: ReferenceImage = {
  url: `/api/requests/${CAMPAIGN_ID}/reference`,
  alt: "A steaming cup of coffee with a bone for a handle",
};

const baseRequest: DoodleRequest = {
  id: CAMPAIGN_ID,
  description: "Draw a cup of coffee for a skeleton",
  referenceImage: fixtureReferenceImage,
  requesterName: "Grave Grounds Coffee",
  requesterLink: "https://example.com/grave-grounds",
  rewardCosmeticId: "espresso-auger",
  status: "live",
  drawEndsAt: "2026-11-20T12:00:00.000Z",
  voteEndsAt: "2026-11-22T12:00:00.000Z",
  slots: 6,
};

/** The Request variants the screens must render (requirements R3.6, decision S58). */
export const requestVariants = {
  withPicture: baseRequest,
  descriptionOnly: { ...baseRequest, referenceImage: null },
  withoutRequesterName: {
    ...baseRequest,
    requesterName: null,
    requesterLink: null,
    referenceImage: null,
  },
  longestDescription: { ...baseRequest, description: "x".repeat(140), referenceImage: null },
} satisfies Record<string, DoodleRequest>;

const dailyResult = {
  date: "2026-11-20",
  dayNumber: 12,
  round: 1,
  valid: true,
  label: "hot_dog",
  tier: 3,
  metres: 15,
  totalMetres: 15,
  layer: "wormy-soil",
  streak: 4,
  points: { depth: 15, streakBonus: 2 },
} as const;

/** One output fixture per `routeContract` key. */
export const routeFixtures = {
  "daily.today": {
    date: "2026-11-20",
    dayNumber: 12,
    themes: Array.from({ length: 7 }, (_, index) => ({
      round: index + 1,
      themeId: `theme-${index + 1}`,
      prompt: `Prompt ${index + 1}`,
      classes: ["hot_dog", "pizza", "cake"],
    })),
    challenge: false,
    nextPromptAt: "2026-11-21T00:00:00.000Z",
    rounds: [dailyResult],
  },
  "daily.submit": dailyResult,
  "daily.distribution": {
    date: "2026-11-20",
    round: 1,
    themeId: "theme-1",
    total: 120,
    top: [
      { label: "pizza", count: 60, percent: 50 },
      { label: "hot_dog", count: 24, percent: 20 },
    ],
    other: { count: 36, percent: 30 },
  },
  "daily.summary": {
    date: "2026-11-20",
    dayNumber: 12,
    rounds: [
      { round: 1, drawing: fixtureDrawing, label: "hot_dog", tier: 3, metres: 15 },
      { round: 2, drawing: null, label: null, tier: null, metres: 0 },
    ],
    totalMetres: 15,
    layer: "wormy-soil",
    streak: 4,
    beatPercent: 62,
  },
  "daily.history": [
    { date: "2026-11-20", totalMetres: 15, layer: "wormy-soil", roundsPlayed: 2 },
    { date: "2026-11-19", totalMetres: 180, layer: "clay-cellar", roundsPlayed: 7 },
  ],
  "rooms.create": { code: "ABCD" },
  "rooms.lookup": {
    code: "ABCD",
    visibility: "public",
    phase: "lobby",
    players: 3,
    maxPlayers: 8,
  },
  "ads.list": {
    requests: [requestVariants.withPicture, requestVariants.withoutRequesterName],
    pinned: [
      {
        id: AD_LEFT,
        campaignId: CAMPAIGN_ID,
        rank: 1,
        strokes: fixtureDrawing,
        requesterName: "Grave Grounds Coffee",
        requesterLink: "https://example.com/grave-grounds",
        rewardCosmeticId: "espresso-auger",
        artistHandle: "Moody Teapot 4821",
        artistCharacter: "blobby",
      },
    ],
  },
  "ads.submit": { adId: AD_LEFT, moderationState: "approved" },
  "ads.report": { ok: true },
  "votes.duel": {
    done: false,
    campaignId: CAMPAIGN_ID,
    left: { adId: AD_LEFT, strokes: fixtureDrawing },
    right: { adId: AD_RIGHT, strokes: fixtureDrawing },
    description: baseRequest.description,
    referenceImage: fixtureReferenceImage,
    requesterName: "Grave Grounds Coffee",
  },
  "votes.cast": { ok: true },
  "points.balance": { balance: 420 },
  "cosmetics.list": {
    catalogue: [
      {
        id: "wobble-spade",
        kind: "tool",
        name: "Wobble Spade",
        image: "/cosmetics/wobble-spade.png",
        rarity: "common",
        pricePoints: null,
        sponsorTier: null,
        stock: null,
      },
      {
        id: "big-spoon",
        kind: "tool",
        name: "Big Spoon",
        image: "/cosmetics/big-spoon.png",
        rarity: "common",
        pricePoints: 300,
        sponsorTier: null,
        stock: null,
      },
      {
        id: "goldie",
        kind: "character",
        name: "Goldie",
        image: "/cosmetics/goldie.png",
        rarity: "legendary",
        pricePoints: null,
        sponsorTier: "sgd-15",
        stock: null,
      },
    ],
    inventory: [{ cosmeticId: "wobble-spade", source: "starter", equipped: true, revoked: false }],
    balance: 420,
  },
  "cosmetics.buy": {
    balance: 120,
    item: { cosmeticId: "big-spoon", source: "shop", equipped: false, revoked: false },
  },
  "cosmetics.equip": { equipped: { ...equipped, tool: "big-spoon" } },
  "profile.me": {
    id: USER_A,
    handle: "Moody Teapot 4821",
    linked: true,
    provider: "google",
    equipped,
    wins: 3,
    matches: 9,
  },
  "admin.whoami": { role: "staff" },
  "admin.hideAd": { ok: true },
  "admin.approveAd": { ok: true },
  "admin.rejectAd": { ok: true },
  "admin.reviewReports": [{ adId: AD_LEFT, reports: 3, state: "hidden", strokes: fixtureDrawing }],
  "admin.seedCampaign": { campaignId: CAMPAIGN_ID },
  "admin.advanceCampaign": { campaignId: CAMPAIGN_ID, status: "voting" },
  "admin.themeFailRates": [{ themeId: "theme-1", rounds: 240, failRate: 0.18 }],
  "feedback.submit": { success: true, id: 1 },
  "feedback.listMine": [
    {
      id: 1,
      ownerId: USER_A,
      kind: "idea",
      score: null,
      body: "More pens",
      page: "/",
      createdAt: "2026-11-20T09:00:00.000Z",
    },
  ],
  "feedback.listAll": [],
} satisfies { [P in RoutePath]: RouteOutput<P> };

/** The body the Room object posts to `MATCH_RESULT_PATH`, and the answer. */
export const matchResultBodyFixture: MatchResultBody = {
  matchId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  roomCode: "ABCD",
  endedAt: "2026-11-20T12:30:00.000Z",
  winnerId: USER_A,
  standings: [
    {
      playerId: USER_A,
      handle: "Moody Teapot 4821",
      linked: true,
      points: 640,
      answers: 5,
      placement: 1,
    },
    {
      playerId: USER_B,
      handle: "Soggy Biscuit 17",
      linked: false,
      points: 210,
      answers: 2,
      placement: 2,
    },
  ],
};
export const matchResultResponseFixture: MatchResultResponse = {
  credited: [{ playerId: USER_A, points: 640 }],
};
