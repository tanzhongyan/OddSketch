import type { z } from "zod";
import type { PartnerApplication } from "../api/partners";
import type { DoodleRequest, ReferenceImage, RequestPrizes } from "../api/requests";
import type {
  AdminRoomView,
  LobbyCardsResponse,
  MatchResultBody,
  MatchResultResponse,
  RoomInitBody,
  RoomKickBody,
  roomInitConflictSchema,
  roomInitResponseSchema,
} from "../api/rooms";
import type { RouteOutput, RoutePath } from "../api/routes";
import type { drawingSchema } from "../drawing";
import { defaultSettings } from "../room-settings";
import { FIXTURE_IDS } from "./ids";
import { purchaseProofFixture } from "./purchase-proof";
import { FIXTURE_THEME_POOL } from "./room-themes";

const USER_A = FIXTURE_IDS.userA;
const USER_B = FIXTURE_IDS.userB;
const CAMPAIGN_ID = FIXTURE_IDS.campaign;
const AD_LEFT = FIXTURE_IDS.adLeft;
const AD_RIGHT = FIXTURE_IDS.adRight;

/** One partner application as staff see it. */
export const partnerApplicationFixture = {
  id: "5b0f3c1e-8a47-4d2b-9f61-3c2e7a9d1b40",
  brand: "Grave Grounds Coffee",
  contactName: "Ada Lee",
  email: "ada@gravegrounds.example",
  website: "https://gravegrounds.example/",
  idea: "Draw our ghost mug at the beach",
  timing: "month",
  status: "new",
  adminNote: null,
  handledBy: null,
  createdAt: "2026-11-20T09:00:00.000Z",
  updatedAt: "2026-11-20T09:00:00.000Z",
} satisfies PartnerApplication;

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

/** 50 points per approved drawing, the Request reward to places 1 to 3, points on top for 1st and 2nd. */
export const fixturePrizes: RequestPrizes = {
  entryPoints: 50,
  places: [
    { place: 1, cosmeticId: "espresso-auger", points: 300 },
    { place: 2, cosmeticId: "espresso-auger", points: 150 },
    { place: 3, cosmeticId: "espresso-auger", points: null },
  ],
};

const baseRequest: DoodleRequest = {
  id: CAMPAIGN_ID,
  description: "Draw a cup of coffee for a skeleton",
  referenceImage: fixtureReferenceImage,
  requesterName: "Grave Grounds Coffee",
  requesterLink: "https://example.com/grave-grounds",
  prizes: fixturePrizes,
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
  outcome: "confirmed",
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
      { round: 1, drawing: fixtureDrawing, label: "hot_dog", tier: 3, metres: 15, powerUp: "hint" },
      { round: 2, drawing: null, label: null, tier: null, metres: 0, powerUp: null },
    ],
    totalMetres: 15,
    layer: "wormy-soil",
    streak: 4,
    assisted: true,
    beatPercent: 62,
  },
  "daily.history": [
    { date: "2026-11-20", totalMetres: 15, layer: "wormy-soil", roundsPlayed: 2, assisted: true },
    {
      date: "2026-11-19",
      totalMetres: 180,
      layer: "clay-cellar",
      roundsPlayed: 7,
      assisted: false,
    },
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
        place: 1,
        strokes: fixtureDrawing,
        requesterName: "Grave Grounds Coffee",
        requesterLink: "https://example.com/grave-grounds",
        artistHandle: "Moody Teapot 4821",
        artistCharacter: "blobby",
      },
    ],
  },
  "ads.submit": { adId: AD_LEFT, moderationState: "approved" },
  "ads.report": { ok: true },
  "ads.view": { counted: true },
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
        description: "Orange crayon spade with a lopsided blade",
        image: "/cosmetics/wobble-spade.svg",
        rarity: "common",
        obtain: "starter",
        pricePoints: null,
        sponsorTier: null,
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
      },
      {
        id: "big-spoon",
        kind: "tool",
        name: "Big Spoon",
        description: "Silver dinner spoon taped to a stick",
        image: "/cosmetics/big-spoon.svg",
        rarity: "common",
        obtain: "points",
        pricePoints: 300,
        sponsorTier: null,
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
      },
      {
        id: "chonk-digger",
        kind: "tool",
        name: "Chonk Digger",
        description: "Fat toy digger truck with one big wheel",
        image: "/cosmetics/chonk-digger.svg",
        rarity: "limited",
        obtain: "points",
        pricePoints: 2800,
        sponsorTier: null,
        stock: 250,
        endsAt: "2027-01-31",
        grantsPowerUp: null,
      },
      {
        id: "goldie",
        kind: "character",
        name: "Goldie",
        description: "Blobby in a gold-foil sheet and a paper crown",
        image: "/cosmetics/goldie.svg",
        rarity: "unobtainable",
        obtain: "sponsor",
        pricePoints: null,
        sponsorTier: "usd-4",
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
      },
    ],
    inventory: [
      {
        cosmeticId: "wobble-spade",
        source: "starter",
        equipped: true,
        revoked: false,
        suspended: false,
      },
    ],
    balance: 420,
  },
  "cosmetics.buy": {
    balance: 120,
    item: {
      cosmeticId: "big-spoon",
      source: "shop",
      equipped: false,
      revoked: false,
      suspended: false,
    },
  },
  "cosmetics.equip": { equipped: { ...equipped, tool: "big-spoon" } },
  "profile.me": {
    id: USER_A,
    handle: "Moody Teapot 4821",
    tag: null,
    linked: true,
    provider: "google",
    equipped,
    wins: 3,
    matches: 9,
  },
  "profile.rename": { handle: "Pixel Pal" },
  "powerups.list": {
    powerUps: [
      {
        id: "peek",
        name: "Peek",
        effect: "See how real people drew the deepest answer.",
        modes: ["ranked", "practice", "room"],
        pricePoints: 150,
        held: 1,
        freeToday: 0,
      },
      {
        id: "hint",
        name: "Depth hint",
        effect: "See how deep every answer in this theme digs.",
        modes: ["ranked", "practice", "room"],
        pricePoints: 100,
        held: 0,
        freeToday: 1,
      },
      {
        id: "extra_time",
        name: "Extra time",
        effect: "Get 10 more seconds this round.",
        modes: ["practice"],
        pricePoints: 50,
        held: 0,
        freeToday: 0,
      },
    ],
    balance: 420,
    usesLeftToday: 3,
  },
  "powerups.buy": { balance: 270, held: 2 },
  "powerups.use": { balance: 420, held: 0, paidWith: "held", proof: purchaseProofFixture.token },
  "sponsor.tiers": {
    tiers: [
      {
        tier: "usd-4",
        priceMinor: 400,
        currency: "USD",
        items: [
          {
            cosmetic: {
              id: "goldie",
              kind: "character",
              name: "Goldie",
              description: "Blobby in a gold-foil sheet and a paper crown",
              image: "/cosmetics/goldie.svg",
              rarity: "unobtainable",
              obtain: "sponsor",
              pricePoints: null,
              sponsorTier: "usd-4",
              stock: null,
              endsAt: null,
              grantsPowerUp: null,
            },
            owned: false,
          },
        ],
        bonusPoints: 500,
      },
    ],
    open: true,
  },
  "sponsor.checkoutStatus": { status: "paid" },
  "sponsor.checkout": { url: "https://checkout.example.com/session/cs_test_123" },
  "flags.get": {
    cosmetics_shop: true,
    sponsor_page: false,
    password_login: false,
    partner_form: true,
  },
  "account.mergeGuest": { merged: true, points: 120, items: 1 },
  "admin.whoami": { step: "ready", role: "staff" },
  "admin.hideAd": { ok: true },
  "admin.approveAd": { ok: true },
  "admin.rejectAd": { ok: true },
  "admin.restoreAd": { ok: true },
  "admin.reviewReports": {
    items: [
      {
        adId: AD_LEFT,
        campaignId: CAMPAIGN_ID,
        reports: 3,
        latestReportAt: "2026-11-20T10:00:00.000Z",
        state: "hidden",
        strokes: fixtureDrawing,
      },
    ],
    nextCursor: null,
  },
  "admin.seedCampaign": { campaignId: CAMPAIGN_ID },
  "admin.requests.list": {
    items: [
      {
        campaignId: CAMPAIGN_ID,
        status: "draft",
        description: "Draw a cup of coffee for a skeleton",
        requesterName: "Grave Grounds Coffee",
        link: "https://example.com/grave-grounds",
        referenceImage: fixtureReferenceImage,
        prizes: fixturePrizes,
        startsAt: "2026-11-18T12:00:00.000Z",
        endsAt: "2026-11-20T12:00:00.000Z",
        votingEndsAt: "2026-11-22T12:00:00.000Z",
        slots: 6,
        entryCount: 0,
        reportCount: 0,
      },
    ],
    nextCursor: null,
  },
  "admin.requests.get": {
    request: {
      campaignId: CAMPAIGN_ID,
      status: "voting",
      description: "Draw a cup of coffee for a skeleton",
      requesterName: null,
      link: null,
      referenceImage: null,
      prizes: fixturePrizes,
      startsAt: "2026-11-18T12:00:00.000Z",
      endsAt: "2026-11-20T12:00:00.000Z",
      votingEndsAt: "2026-11-22T12:00:00.000Z",
      slots: 6,
      entryCount: 2,
      reportCount: 1,
    },
    entries: [
      {
        adId: AD_LEFT,
        artistHandle: "Moody Teapot 4821",
        state: "approved",
        reports: 0,
        rank: 1,
        strokes: fixtureDrawing,
      },
      {
        adId: AD_RIGHT,
        artistHandle: "Soggy Biscuit 17",
        state: "pending",
        reports: 1,
        rank: null,
        strokes: fixtureDrawing,
      },
    ],
  },
  "admin.requests.updateDraft": { campaignId: CAMPAIGN_ID },
  "admin.advanceCampaign": { campaignId: CAMPAIGN_ID, status: "voting" },
  "admin.daily.schedule": [
    {
      date: "2026-11-20",
      themeIds: ["theme-1", "theme-2", "theme-3", "theme-4", "theme-5", "theme-6", "theme-7"],
      source: "rotation",
      played: true,
    },
    {
      date: "2026-11-21",
      themeIds: ["theme-8", "theme-2", "theme-3", "theme-4", "theme-5", "theme-6", "theme-7"],
      source: "override",
      played: false,
      override: { by: USER_A, at: "2026-11-19T08:00:00.000Z" },
    },
  ],
  "admin.daily.override": {
    date: "2026-11-21",
    themeIds: ["theme-8", "theme-2", "theme-3", "theme-4", "theme-5", "theme-6", "theme-7"],
    source: "override",
    played: false,
    override: { by: USER_A, at: "2026-11-19T08:00:00.000Z" },
  },
  "admin.daily.clearOverride": {
    date: "2026-11-21",
    themeIds: ["theme-1", "theme-2", "theme-3", "theme-4", "theme-5", "theme-6", "theme-7"],
    source: "rotation",
    played: false,
  },
  "admin.staff.list": {
    superAdmins: [USER_A],
    staff: [{ userId: USER_B, grantedBy: USER_A, grantedAt: "2026-11-20T09:00:00.000Z" }],
  },
  "admin.staff.grant": { userId: USER_B, grantedBy: USER_A, grantedAt: "2026-11-20T09:00:00.000Z" },
  "admin.staff.revoke": { ok: true },
  "admin.staff.resetFactor": { ok: true },
  "admin.themeFailRates": [
    {
      themeId: "theme-1",
      rounds: 240,
      failRounds: 43,
      failRate: 0.18,
      timeoutShare: 0.05,
      classes: [{ label: "pizza", confirmed: 120 }],
    },
  ],
  "admin.rooms.list": [
    {
      code: "ABCD",
      name: "Creaky Attic",
      hostHandle: "Moody Teapot 4821",
      playerCount: 3,
      maxPlayers: 8,
      poolSize: 4,
      phase: "lobby",
    },
  ],
  "admin.rooms.get": {
    code: "ABCD",
    name: "Creaky Attic",
    hostId: USER_A,
    settings: defaultSettings(FIXTURE_THEME_POOL),
    phase: "playing",
    players: [
      { id: USER_A, handle: "Moody Teapot 4821", hearts: 2, linked: true },
      { id: USER_B, handle: "Soggy Biscuit 17", hearts: 1, linked: false },
    ],
  },
  "admin.rooms.close": { ok: true },
  "admin.rooms.kick": { ok: true },
  "admin.catalog.list": {
    items: [
      {
        id: "big-spoon",
        kind: "tool",
        name: "Big Spoon",
        description: "Silver dinner spoon taped to a stick",
        image: "/cosmetics/big-spoon.svg",
        rarity: "common",
        obtain: "points",
        pricePoints: 300,
        sponsorTier: null,
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
        unitsSold: 12,
        state: "on_sale",
        retiredAt: null,
      },
    ],
    nextCursor: null,
  },
  "admin.catalog.create": {
    id: "big-spoon",
    kind: "tool",
    name: "Big Spoon",
    description: "Silver dinner spoon taped to a stick",
    image: "/cosmetics/big-spoon.svg",
    rarity: "common",
    obtain: "points",
    pricePoints: 300,
    sponsorTier: null,
    stock: null,
    endsAt: null,
    grantsPowerUp: null,
    unitsSold: 0,
    state: "on_sale",
    retiredAt: null,
  },
  "admin.catalog.update": {
    id: "big-spoon",
    kind: "tool",
    name: "Big Spoon",
    description: "Silver dinner spoon taped to a stick",
    image: "/cosmetics/big-spoon.svg",
    rarity: "common",
    obtain: "points",
    pricePoints: 350,
    sponsorTier: null,
    stock: null,
    endsAt: null,
    grantsPowerUp: null,
    unitsSold: 12,
    state: "on_sale",
    retiredAt: null,
  },
  "admin.catalog.retire": {
    id: "big-spoon",
    kind: "tool",
    name: "Big Spoon",
    description: "Silver dinner spoon taped to a stick",
    image: "/cosmetics/big-spoon.svg",
    rarity: "common",
    obtain: "points",
    pricePoints: 350,
    sponsorTier: null,
    stock: null,
    endsAt: null,
    grantsPowerUp: null,
    unitsSold: 12,
    state: "retired",
    retiredAt: "2026-11-20T12:00:00.000Z",
  },
  "admin.catalog.uploadArt": {
    artId: CAMPAIGN_ID,
    url: `/api/item-art/${CAMPAIGN_ID}`,
    width: 128,
    height: 128,
  },
  "admin.powerups.list": [
    {
      id: "peek",
      name: "Peek",
      effect: "See how real people drew the deepest answer.",
      pricePoints: 150,
      enabled: true,
      bought: 24,
      used: 18,
    },
    {
      id: "hint",
      name: "Depth hint",
      effect: "See how deep every answer in this theme digs.",
      pricePoints: 100,
      enabled: true,
      bought: 40,
      used: 35,
    },
    {
      id: "extra_time",
      name: "Extra time",
      effect: "Get 10 more seconds this round.",
      pricePoints: 50,
      enabled: true,
      bought: 10,
      used: 8,
    },
  ],
  "admin.powerups.update": {
    id: "peek",
    name: "Peek",
    effect: "See how real people drew the deepest answer.",
    pricePoints: 180,
    enabled: true,
    bought: 24,
    used: 18,
  },
  "admin.users.lookup": {
    items: [
      {
        id: USER_A,
        handle: "Moody Teapot 4821",
        linked: true,
        provider: "google",
        createdAt: "2026-11-01T09:00:00.000Z",
        banned: false,
      },
    ],
    nextCursor: null,
  },
  "admin.users.get": {
    user: {
      id: USER_A,
      handle: "Moody Teapot 4821",
      linked: true,
      provider: "google",
      createdAt: "2026-11-01T09:00:00.000Z",
      banned: false,
    },
    balance: 420,
    voteCount: 15,
    role: null,
    sections: {
      ledger: {
        items: [
          {
            id: 1,
            delta: 50,
            reason: "daily",
            refKey: "2026-11-20#1",
            createdAt: "2026-11-20T09:00:00.000Z",
          },
        ],
        nextCursor: null,
      },
      daily: {
        items: [{ date: "2026-11-20", roundsPlayed: 7, totalMetres: 180 }],
        nextCursor: null,
      },
      matches: {
        items: [
          {
            matchId: FIXTURE_IDS.match,
            roomCode: "ABCD",
            endedAt: "2026-11-20T12:30:00.000Z",
            placement: 1,
            points: 640,
            won: true,
          },
        ],
        nextCursor: null,
      },
      entries: {
        items: [
          {
            adId: AD_LEFT,
            campaignId: CAMPAIGN_ID,
            state: "approved",
            pinned: true,
            place: 1,
            createdAt: "2026-11-19T10:00:00.000Z",
          },
        ],
        nextCursor: null,
      },
      inventory: {
        items: [
          {
            cosmeticId: "big-spoon",
            source: "shop",
            revokedAt: null,
            suspendedAt: null,
            createdAt: "2026-11-18T10:00:00.000Z",
          },
        ],
        nextCursor: null,
      },
      orders: {
        items: [
          {
            orderId: CAMPAIGN_ID,
            tier: "usd-4",
            status: "paid",
            amountMinor: 400,
            currency: "USD",
            createdAt: "2026-11-18T11:00:00.000Z",
          },
        ],
        nextCursor: null,
      },
      feedback: {
        items: [
          {
            id: 1,
            kind: "idea",
            score: null,
            body: "More pens",
            page: "/",
            createdAt: "2026-11-20T09:00:00.000Z",
            handledAt: null,
          },
        ],
        nextCursor: null,
      },
      bans: {
        items: [],
        nextCursor: null,
      },
    },
  },
  "admin.users.section": {
    items: [
      {
        id: 1,
        delta: 50,
        reason: "daily",
        refKey: "2026-11-20#1",
        createdAt: "2026-11-20T09:00:00.000Z",
      },
    ],
    nextCursor: null,
  },
  "admin.users.adjustPoints": { balance: 470, ledgerId: 10, auditId: 42 },
  "admin.users.ban": { banned: true },
  "admin.users.unban": { banned: false },
  "admin.feedback.list": {
    items: [
      {
        id: 1,
        ownerId: USER_A,
        senderHandle: "Moody Teapot 4821",
        senderLinked: true,
        kind: "idea",
        score: null,
        body: "More pens",
        page: "/",
        createdAt: "2026-11-20T09:00:00.000Z",
        handledAt: null,
        handledBy: null,
      },
    ],
    nextCursor: null,
  },
  "admin.feedback.counts": {
    byDay: [{ date: "2026-11-20", count: 3 }],
    byPage: [{ page: "/", count: 3 }],
  },
  "admin.feedback.mark": {
    id: 1,
    ownerId: USER_A,
    senderHandle: "Moody Teapot 4821",
    senderLinked: true,
    kind: "idea",
    score: null,
    body: "More pens",
    page: "/",
    createdAt: "2026-11-20T09:00:00.000Z",
    handledAt: "2026-11-20T10:00:00.000Z",
    handledBy: USER_B,
  },
  "admin.analytics.overview": [
    {
      date: "2026-11-20",
      dailyDiggers: 42,
      firstTimePlayers: 10,
      activationRate: 0.7,
      shareRate: 0.25,
      roomMatchesFinished: 8,
      requestVotesCast: 95,
    },
  ],
  "admin.analytics.topLabels": [{ label: "pizza", count: 60 }],
  "admin.analytics.ads": [
    {
      date: "2026-11-20",
      slot: "home-billboard",
      impressions: 100,
      houseCards: 20,
      houseCardRate: 0.1667,
    },
  ],
  "admin.analytics.revenue": [
    {
      month: "2026-11",
      tier: "usd-4",
      currency: "USD",
      paidCount: 4,
      paidMinor: 6000,
      refundedCount: 1,
      refundedMinor: 1500,
      disputedCount: 0,
      disputedMinor: 0,
      netMinor: 4500,
    },
  ],
  "admin.audit.list": {
    items: [
      {
        id: 1,
        at: "2026-11-20T09:00:00.000Z",
        actorId: USER_A,
        actorRole: "super_admin",
        action: "staff.grant",
        targetType: "user",
        targetId: USER_B,
        detail: {},
        result: "ok",
        requestId: "req-1",
      },
    ],
    nextCursor: null,
  },
  "admin.payments.issues": {
    items: [
      {
        orderId: CAMPAIGN_ID,
        provider: "stripe",
        playerId: USER_A,
        tier: "usd-4",
        amountMinor: 400,
        currency: "USD",
        storedStatus: "pending",
        providerStatus: null,
        issue: "stuck_pending",
        createdAt: "2026-11-20T08:00:00.000Z",
      },
    ],
    nextCursor: null,
  },
  "admin.payments.reconcile": { before: "pending", after: "paid" },
  "admin.flags.list": [
    { name: "cosmetics_shop", value: false, safeDefault: false, source: "default" },
    { name: "sponsor_page", value: false, safeDefault: false, source: "default" },
    { name: "password_login", value: false, safeDefault: false, source: "default" },
    { name: "partner_form", value: true, safeDefault: true, source: "default" },
  ],
  "admin.flags.set": { name: "partner_form", value: false, safeDefault: true, source: "console" },
  "partners.submit": { ok: true },
  "admin.partners.list": {
    items: [partnerApplicationFixture],
    nextCursor: null,
    newCount: 1,
  },
  "admin.partners.update": {
    ...partnerApplicationFixture,
    status: "approved",
    adminNote: "Call on Monday",
    handledBy: USER_B,
    updatedAt: "2026-11-21T09:00:00.000Z",
  },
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
} satisfies { [P in RoutePath]: RouteOutput<P> };

/** The body the Room object posts to `MATCH_RESULT_PATH`, and the answer. */
export const matchResultBodyFixture: MatchResultBody = {
  matchId: FIXTURE_IDS.match,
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
/** The Worker bodies the app sends and reads. */
export const workerBodyFixtures = {
  roomInit: { hostId: USER_A, settings: defaultSettings(FIXTURE_THEME_POOL) },
  roomInitResponse: { code: "ABCD" },
  roomInitConflict: { code: "public_rooms_full" },
  roomKick: { userId: USER_B },
  lobbyCards: {
    cards: [
      {
        code: "ABCD",
        name: "Creaky Attic",
        hostHandle: "Moody Teapot 4821",
        playerCount: 3,
        maxPlayers: 8,
        poolSize: 4,
        phase: "lobby",
      },
    ],
  },
  adminRoomView: {
    code: "ABCD",
    name: "Creaky Attic",
    hostId: USER_A,
    settings: defaultSettings(FIXTURE_THEME_POOL),
    phase: "playing",
    players: [
      { id: USER_A, handle: "Moody Teapot 4821", hearts: 2, linked: true },
      { id: USER_B, handle: "Soggy Biscuit 17", hearts: 1, linked: false },
    ],
  },
} satisfies {
  roomInit: RoomInitBody;
  roomInitResponse: z.input<typeof roomInitResponseSchema>;
  roomInitConflict: z.input<typeof roomInitConflictSchema>;
  roomKick: RoomKickBody;
  lobbyCards: LobbyCardsResponse;
  adminRoomView: AdminRoomView;
};

export const matchResultResponseFixture: MatchResultResponse = {
  recorded: true,
  credited: [{ playerId: USER_A, points: 640 }],
};
